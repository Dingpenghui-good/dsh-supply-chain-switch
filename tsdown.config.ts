import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, relative, resolve as resolvePath, sep } from 'node:path'
import { defineConfig } from 'tsdown'
import { transform } from 'lightningcss'

const PLUGIN_ID = '@dingpenghui/dsh-supply-chain-switch'

const CSS_VIRTUAL_PREFIX = '\0dsh-scc-css:'
const CSS_VIRTUAL_SUFFIX = '.mjs'
const CSS_META_PLACEHOLDER = '__DSH_CSS_STYLESHEETS__'
/** Stylesheet text collected while bundling, keyed by the path within the package. */
const collectedStylesheets = new Map<string, string>()
const CLIENT_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/cosmokit',
  '@deepseek-ai/schemastery',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-slots/client',
  '@deepseek-ai/dsh-client-locale',
  '@deepseek-ai/dsh-client-locale/client',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-primitives/client',
  '@deepseek-ai/dsh-client-ui-renderer',
  '@deepseek-ai/dsh-client-ui-renderer/client',
  '@deepseek-ai/dsh-client-ui-settings',
  '@deepseek-ai/dsh-client-ui-settings/client',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-plugin-manager',
  '@deepseek-ai/dsh-client-ui-plugin-manager/client',
] as const

const INLINE_SAFE = /^@deepseek-ai\/dsh-(host-apiproxy|session|llm|tools|brand)(\/|$)/
const VENDORED_LIBRARY = /^@deepseek-ai\/(cosmokit|schemastery)(\/|$)/
const GENERATED_REMOTE = /^@deepseek-ai\/dsh-[a-z0-9]+(?:-[a-z0-9]+)*\/remote$/

function sourceAssetPath(source: string, importer: string): string {
  const emitted = resolvePath(dirname(importer), source)
  if (existsSync(emitted)) return emitted
  const marker = `${sep}lib${sep}types${sep}`
  const boundary = emitted.indexOf(marker)
  if (boundary < 0) return emitted
  return resolvePath(emitted.slice(0, boundary), 'src', emitted.slice(boundary + marker.length))
}

export default defineConfig([
  {
    name: PLUGIN_ID,
    entry: ['src/index.ts'],
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    fixedExtension: false,
    dts: true,
    sourcemap: true,
    clean: true,
  },
  {
    name: `${PLUGIN_ID}/client`,
    entry: { client: 'src/client/index.ts' },
    outDir: 'lib',
    format: ['cjs'],
    platform: 'browser',
    dts: false,
    sourcemap: true,
    clean: false,
    external: [...CLIENT_EXTERNALS],
    noExternal: (id: string) => (CLIENT_EXTERNALS.includes(id) ? undefined : true),
    define: {
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production'),
      'import.meta.env.MODE': JSON.stringify(process.env.NODE_ENV ?? 'production'),
      'import.meta.env': JSON.stringify({ MODE: process.env.NODE_ENV ?? 'production' }),
    },
    plugins: [
      {
        name: 'dsh-client-bundle-purity',
        resolveId(source: string) {
          if (!source.startsWith('@deepseek-ai/')) return null
          if ((CLIENT_EXTERNALS as readonly string[]).includes(source)) return null
          if (VENDORED_LIBRARY.test(source)) return null
          if (INLINE_SAFE.test(source) || GENERATED_REMOTE.test(source)) return null
          throw new Error(
            `client bundle purity: "${source}" is not a platform module, an inline-safe wire layer, or a generated /remote contribution — cross-plugin value imports are forbidden; collaborate through cordis services`,
          )
        },
      },
      {
        name: 'dsh-css-modules-inline',
        resolveId(source: string, importer: string | undefined) {
          if (!source.endsWith('.module.css')) return null
          const abs = importer !== undefined ? sourceAssetPath(source, importer) : source
          return CSS_VIRTUAL_PREFIX + abs + CSS_VIRTUAL_SUFFIX
        },
        async load(virtualId: string) {
          if (!virtualId.startsWith(CSS_VIRTUAL_PREFIX)) return null
          const fileId = virtualId.slice(CSS_VIRTUAL_PREFIX.length, -CSS_VIRTUAL_SUFFIX.length)
          this.addWatchFile(fileId)
          const source = await readFile(fileId)
          const { code, exports: cssExports } = transform({
            filename: fileId,
            code: source,
            cssModules: { pattern: '[hash]_[local]' },
            minify: true,
          })
          const classMap: Record<string, string> = {}
          for (const [local, exp] of Object.entries(cssExports ?? {})) classMap[local] = exp.name
          // DSH 0.2.2-rc.2+ installs package styles from registration `meta`
          // (the renderer owns the <style> elements and removes them on
          // eviction/replacement). The factory only contributes the class map;
          // the stylesheet text reaches `meta` through the placeholder below.
          const packagePath = relative(process.cwd(), fileId).split(sep).join('/')
          collectedStylesheets.set(packagePath, code.toString())
          return `export default ${JSON.stringify(classMap)};`
        },
      },
      {
        name: 'dsh-css-meta',
        generateBundle(_options: unknown, bundle: Record<string, { type?: string; code?: string }>) {
          const stylesheets = [...collectedStylesheets.entries()]
            .map(([path, css]) => `${JSON.stringify(path)}:{text:()=>${JSON.stringify(css)}}`)
            .join(',')
          const literal = `{${stylesheets}}`
          let replaced = 0
          for (const output of Object.values(bundle)) {
            if (output.type !== 'chunk' || typeof output.code !== 'string') continue
            if (!output.code.includes(CSS_META_PLACEHOLDER)) continue
            output.code = output.code.split(CSS_META_PLACEHOLDER).join(literal)
            replaced++
          }
          if (replaced === 0) {
            throw new Error(`client bundle: "${CSS_META_PLACEHOLDER}" was not found; the stylesheet meta was not wired`)
          }
        },
      },
      {
        name: 'dsh-css-stub',
        resolveId(source: string) {
          if (!source.endsWith('.css') || source.endsWith('.module.css')) return null
          return `\0dsh-scc-css-stub:${source}.mjs`
        },
        load(id: string) {
          if (!id.startsWith('\0dsh-scc-css-stub:')) return null
          return 'export default {};'
        },
      },
    ],
    outputOptions: {
      entryFileNames: 'client.js',
      banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(PLUGIN_ID)}, factory: (require) => {`,
      footer: `return module.exports; }, meta: () => ({ stylesheets: ${CSS_META_PLACEHOLDER} }) });`,
      intro: 'var module = { exports: {} }; var exports = module.exports;',
    },
  },
])
