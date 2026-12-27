/**
 * DSH 兼容性与本次 0.4.0-rc.1 适配的回归检查。
 *
 * 覆盖：
 *   1. `engines.dsh` 与 DSH 安装门禁的语义一致（semver.satisfies，含 prerelease），
 *      放行 0.4.0-rc.1 及其 0.4 版本线，拒绝 0.2/0.3 与 0.5 版本线；
 *   2. `engines.node`、`peerDependencies` / `devDependencies` 与 0.4.0-rc.1
 *      实际运行时的 Cordis 4.3.0 / Schemastery 3.21.0 匹配；
 *   3. 已发布的 npm 版本不会被当前 package.json 重复占用；
 *   4. `dsh.client` 清单只引用 0.4.0-rc.1 仍存在的包行，客户端产物使用新的
 *      `{ id, factory, meta }` 注册格式（样式经 meta 提供，不再由 factory
 *      注入 DOM），并已从 `/client` 子路径导入；
 *   5. 仓库内的 defuser-preset 已去掉 0.4.0-rc.1 移除的 workflow /
 *      list-agents 行与过时的 `modelSelectionSettings` / `workflowEngine` 配置。
 *
 * 无外部依赖：内置一个够用的 semver 区间比较器，避免检查脚本本身需要装包。
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = dirname(fileURLToPath(import.meta.url))
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8').replace(/^\uFEFF/, ''))

/** 本次适配并实际验证过的运行时。 */
const VERIFIED_DSH = '0.4.0-rc.1'
const VERIFIED_NODE = '24.22.3'

/** 查询 npm registry 得到的已发布版本（2026-12-27）。 */
const PUBLISHED_VERSIONS = ['1.0.0', '1.1.0', '1.1.1', '1.1.2']

/** 0.4.0-rc.1 仍存在的 dsh.client 包行。 */
const KNOWN_CLIENT_ROWS = new Set([
  '@deepseek-ai/dsh-client-locale',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-renderer',
  '@deepseek-ai/dsh-client-ui-settings',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-plugin-manager',
])

/** 解析 `X.Y.Z[-pre]`。 */
function parse(text) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(text.trim())
  if (m === null) return null
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] === undefined ? [] : m[4].split('.') }
}

/** 按 SemVer 优先级比较两个已解析版本。 */
function compare(a, b) {
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1
  }
  if (a.pre.length === 0 || b.pre.length === 0) {
    return a.pre.length === b.pre.length ? 0 : (a.pre.length === 0 ? 1 : -1)
  }
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i]
    const y = b.pre[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    const nx = /^\d+$/.test(x)
    const ny = /^\d+$/.test(y)
    if (nx && ny && +x !== +y) return +x < +y ? -1 : 1
    if (nx !== ny) return nx ? -1 : 1
    if (x !== y) return x < y ? -1 : 1
  }
  return 0
}

/** 把 `^X.Y.Z[-pre]` 展开为语义等价的比较器集合（`includePrerelease: true` 语义）。 */
function expandCaret(token) {
  const bound = parse(token.slice(1))
  if (bound === null) return null
  let upper
  if (bound.major > 0) upper = { major: bound.major + 1, minor: 0, patch: 0, pre: ['0'] }
  else if (bound.minor > 0) upper = { major: 0, minor: bound.minor + 1, patch: 0, pre: ['0'] }
  else upper = { major: 0, minor: 0, patch: bound.patch + 1, pre: ['0'] }
  return [`>=${token.slice(1)}`, `<${upper.major}.${upper.minor}.${upper.patch}-${upper.pre.join('.')}`]
}

/** 判定 version 是否满足单个比较器 token（支持 ^ 与 &gt;= &lt;= &gt; &lt; =）。 */
function satisfiesToken(version, token) {
  const target = parse(version)
  if (target === null) return false
  const expanded = token.startsWith('^') ? expandCaret(token) : [token]
  if (expanded === null) return false
  return expanded.every((part) => {
    const m = /^(>=|<=|>|<|=)?(.+)$/.exec(part)
    if (m === null) return false
    const bound = parse(m[2])
    if (bound === null) return false
    const delta = compare(target, bound)
    switch (m[1] ?? '=') {
      case '>=': return delta >= 0
      case '<=': return delta <= 0
      case '>': return delta > 0
      case '<': return delta < 0
      default: return delta === 0
    }
  })
}

/** 判定 version 是否满足 `||` 连接的比较器集合。 */
function satisfies(version, range) {
  return range.split('||').some((part) => {
    const tokens = part.trim().split(/\s+/).filter(Boolean)
    return tokens.length > 0 && tokens.every((token) => satisfiesToken(version, token))
  })
}

// 1) engines.dsh 是唯一的 DSH 兼容性来源
assert.equal(
  typeof manifest.engines?.dsh,
  'string',
  'package.json must declare engines.dsh so the DSH install gate reads one authoritative range',
)
const dshRange = manifest.engines.dsh

// 2) 放行实际验证过的 0.4.0-rc.1 与 0.4 版本线
for (const runtime of [VERIFIED_DSH, '0.4.0', '0.4.0-rc.2', '0.4.1', '0.4.99']) {
  assert.ok(satisfies(runtime, dshRange), `engines.dsh must admit dsh ${runtime}`)
}

// 3) 拒绝旧版本线与未验证的 0.5 版本线
for (const runtime of ['0.2.0-rc.1', '0.2.1-rc.2', '0.3.0', '0.3.0-rc.5', '0.4.0-alpha.3', '0.4.0-rc.0', '0.5.0-rc.1', '0.5.0']) {
  assert.ok(!satisfies(runtime, dshRange), `engines.dsh must reject dsh ${runtime}`)
}

// 4) Node 下限与 DSH 0.4.0-rc.1 一致（^24.22.3 || >=26.13.1）
const nodeRange = manifest.engines?.node
assert.equal(typeof nodeRange, 'string', 'package.json must declare engines.node')
for (const runtime of [VERIFIED_NODE, '24.22.4', '24.99.0', '26.13.1', '27.0.0']) {
  assert.ok(satisfies(runtime, nodeRange), `engines.node must admit node ${runtime}`)
}
for (const runtime of ['22.0.0', '24.19.0', '24.22.2', '25.0.0', '26.13.0']) {
  assert.ok(!satisfies(runtime, nodeRange), `engines.node must reject node ${runtime}`)
}

// 5) 依赖与 0.4.0-rc.1 安装树中的版本匹配
assert.equal(manifest.peerDependencies?.['@deepseek-ai/cordis'], '~4.3.0')
assert.equal(manifest.peerDependencies?.['@deepseek-ai/schemastery'], '~3.21.0')
assert.equal(manifest.devDependencies?.['@deepseek-ai/cordis'], '4.3.0')
assert.equal(manifest.devDependencies?.['@deepseek-ai/schemastery'], '3.21.0')
assert.ok(
  !Object.hasOwn(manifest.devDependencies ?? {}, '@deepseek-ai/dsh-client-store'),
  'dsh-client-store is not a 0.4.0-rc.1 package row and must not be a devDependency',
)
for (const [name, version] of Object.entries(manifest.devDependencies ?? {})) {
  if (name.startsWith('@deepseek-ai/dsh-')) {
    assert.equal(version, VERIFIED_DSH, `${name} must match the verified DSH runtime ${VERIFIED_DSH}`)
  }
}

// 6) 当前版本不得是 npm 上已发布的版本
assert.ok(
  !PUBLISHED_VERSIONS.includes(manifest.version),
  `version ${manifest.version} is already published; bump to a new version before releasing`,
)

// 7) dsh 清单与产物
assert.equal(manifest.dsh?.bundle?.patch, './cordis.patch.yml')
assert.equal(manifest.dsh?.client?.platform, 'web')
for (const name of manifest.dsh?.client?.inject ?? []) {
  assert.ok(KNOWN_CLIENT_ROWS.has(name), `dsh.client.inject names ${name}, which is not a 0.4.0-rc.1 client row`)
}
assert.deepEqual(manifest.dsh?.client?.external ?? [], [], 'all runtime imports of this client are baseline modules')
assert.equal(manifest.files?.includes('lib'), true, 'the npm tarball must include lib (lib/client.js is required)')
assert.equal(manifest.files?.includes('engines-check.mjs'), true, 'the npm tarball must include the compatibility check')
assert.equal(manifest.files?.includes('test'), true, 'the npm tarball must include the host regression test')
assert.equal(manifest.exports?.['./client']?.default, './lib/client.js')

assert.ok(existsSync(join(root, 'lib', 'client.js')), 'lib/client.js must exist; run `pnpm build` first')
assert.ok(existsSync(join(root, 'lib', 'index.js')), 'lib/index.js must exist; run `pnpm build` first')
const client = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
assert.match(client, /window\.__ModuleLoader__\.load\(/, 'client bundle must register with the module loader')
assert.ok(client.includes('@dingpenghui/dsh-supply-chain-switch'), 'client registration id must be the package name')
assert.match(client, /meta:\s*\(\)\s*=>\s*\(\{\s*stylesheets:/, 'client registration must expose styles through meta')
assert.ok(client.includes('src/client/PluginDetailPage.module.css'), 'client meta must declare the page stylesheet')
assert.ok(!client.includes('data-plugin-css'), 'client bundle must not use the legacy DOM style injection marker')
assert.ok(!/createElement\(["']style["']\)/.test(client), 'client factory must not create style elements')
assert.ok(client.includes('@deepseek-ai/dsh-client-ui-primitives/client'), 'client must import primitives from /client')
assert.ok(!client.includes('@deepseek-ai/dsh-client-store'), 'client bundle must not reference the retired client-store package id')

const host = readFileSync(join(root, 'lib', 'index.js'), 'utf8')
assert.ok(host.includes('supply-chain-switch'), 'host bundle must register the supply-chain-switch plugin')
assert.ok(host.includes('minimumReleaseAge'), 'host bundle must still sync minimumReleaseAge')

const changelog = existsSync(join(root, 'CHANGELOG.md')) ? readFileSync(join(root, 'CHANGELOG.md'), 'utf8') : ''
if (changelog !== '') {
  assert.ok(changelog.includes(`## [${manifest.version}]`), `CHANGELOG.md must document ${manifest.version}`)
}

// 8) defuser-preset 的 0.4.0-rc.1 适配（发布包里不含该目录时跳过）
const defuserDir = join(root, 'defuser-preset')
if (existsSync(defuserDir)) {
  const defuserPkg = JSON.parse(readFileSync(join(defuserDir, 'package.json'), 'utf8'))
  assert.equal(defuserPkg.dsh?.bundle?.patch, './cordis.patch.yml')
  const patch = readFileSync(join(defuserDir, 'cordis.patch.yml'), 'utf8')
  const retired = [
    '@deepseek-ai/dsh-workflow-ptc',
    '@deepseek-ai/dsh-tool-workflow',
    '@deepseek-ai/dsh-tool-ralph',
    '@deepseek-ai/dsh-experimental-ralph-bundle',
    '@deepseek-ai/dsh-client-ui-workflow-run',
    '@deepseek-ai/dsh-tool-subagent-control/list-agents',
    '@deepseek-ai/dsh-agent-tool-presentation',
    'workflowEngine',
    'modelSelectionSettings',
  ]
  for (const item of retired) {
    assert.ok(!patch.includes(item), `defuser-preset/cordis.patch.yml still references retired item ${item}`)
  }
  assert.ok(patch.includes("'@deepseek-ai/dsh-tool-subagent-control'"), 'defuser preset must keep subagent control')
  assert.match(patch, /modelSelection:\s*true/, 'defuser preset must use modelSelection instead of modelSelectionSettings')
}

console.log(`OK compatibility checks passed (dsh=${dshRange}, node=${nodeRange}, version=${manifest.version})`)
