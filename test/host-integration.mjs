/**
 * Host runtime regression for the built plugin (lib/index.js).
 *
 * Uses a fake Cordis context plus isolated profile directories under the OS
 * temp directory (DSH_PROFILE_DIR), so it never touches a real DSH profile or
 * the repository's own pnpm-workspace.yaml. It exercises the compiled Host
 * entry because that is what DSH actually loads from the tarball.
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const { apply, Config, DEFAULT_CONFIG, SUPPLY_CHAIN_NAMESPACE } = await import(
  pathToFileURL(join(root, 'lib', 'index.js')).href
)

const base = mkdtempSync(join(tmpdir(), 'dsh-supply-chain-switch-test-'))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function makeProfile(name) {
  const dir = join(base, name)
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, 'pnpm-workspace.yaml'),
    'packages:\n  - .\nminimumReleaseAge: 1440\nminimumReleaseAgeStrict: true\nminimumReleaseAgeExclude:\n  - some-old-package\n',
    'utf8',
  )
  return dir
}

const readYaml = (dir) => readFileSync(join(dir, 'pnpm-workspace.yaml'), 'utf8')
const stateOf = (dir) => JSON.parse(readFileSync(join(dir, '.dsh-supply-chain-switch.json'), 'utf8'))

async function withSettings() {
  const dir = makeProfile('with-settings')
  process.env.DSH_PROFILE_DIR = dir
  const settingsState = { minimumReleaseAge: 1440, minimumReleaseAgeStrict: true }
  const warnings = []
  let registered
  const settings = {
    describe() {
      return [{ ns: 'supply-chain-switch', value: { ...settingsState } }]
    },
    async update(ns, patch) {
      assert.equal(ns, 'supply-chain-switch')
      Object.assign(settingsState, patch)
    },
  }
  const ctx = {
    get(name) {
      if (name === 'settings') return settings
      if (name === 'commands') return { register(definition) { registered = definition; return () => {} } }
      return undefined
    },
    effect(fn) {
      const dispose = fn()
      return typeof dispose === 'function' ? dispose : undefined
    },
    logger: { warn: (message) => warnings.push(message) },
  }
  const registeredEffects = []
  const originalEffect = ctx.effect
  ctx.effect = (fn) => {
    const dispose = originalEffect(fn)
    if (typeof dispose === 'function') registeredEffects.push(dispose)
    return dispose
  }

  apply(ctx)
  assert.ok(registered, 'apply must register /supply-chain')
  assert.equal(registered.name, 'supply-chain')
  assert.equal(typeof registered.handler, 'function')

  let result = registered.handler({ rawInput: ' status' })
  assert.equal(result.kind, 'success')
  assert.match(result.text, /默认（24h 冷却）/)

  result = registered.handler({ rawInput: ' on' })
  await sleep(50)
  assert.equal(result.kind, 'success')
  assert.match(result.text, /宽松模式/)
  assert.deepEqual(settingsState, { minimumReleaseAge: 0, minimumReleaseAgeStrict: false })
  assert.match(readYaml(dir), /^minimumReleaseAge: 0$/m)
  assert.match(readYaml(dir), /^minimumReleaseAgeStrict: false$/m)
  assert.match(readYaml(dir), /minimumReleaseAgeExclude:\n  - some-old-package/)
  assert.equal(stateOf(dir).relaxed, true)

  assert.match(registered.handler({ rawInput: ' status' }).text, /宽松（允许刚发布的 npm 包）/)
  assert.match(registered.handler({ rawInput: '' }).text, /DSH Supply-Chain Switch 状态/)
  assert.match(registered.handler({ rawInput: 'bogus' }).text, /DSH Supply-Chain Switch 状态/)

  result = registered.handler({ rawInput: ' off' })
  await sleep(50)
  assert.match(result.text, /默认模式/)
  assert.deepEqual(settingsState, { minimumReleaseAge: 1440, minimumReleaseAgeStrict: true })
  assert.match(readYaml(dir), /^minimumReleaseAge: 1440$/m)
  assert.match(readYaml(dir), /^minimumReleaseAgeStrict: true$/m)
  assert.equal(stateOf(dir).relaxed, false)

  // The detail-page form writes through the same settings namespace; the
  // polling effect must pick that change up without a /supply-chain command.
  settingsState.minimumReleaseAge = 0
  settingsState.minimumReleaseAgeStrict = false
  await sleep(3400)
  assert.match(readYaml(dir), /^minimumReleaseAge: 0$/m)
  assert.match(readYaml(dir), /^minimumReleaseAgeStrict: false$/m)
  assert.equal(stateOf(dir).relaxed, true)
  assert.deepEqual(warnings, [], `unexpected warnings: ${warnings.join('; ')}`)
  for (const dispose of registeredEffects) dispose()
}

async function withoutSettings() {
  const dir = makeProfile('without-settings')
  process.env.DSH_PROFILE_DIR = dir
  let registered
  const disposed = []
  const ctx = {
    get(name) {
      if (name === 'commands') return { register(definition) { registered = definition; return () => {} } }
      return undefined
    },
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') disposed.push(dispose)
      return dispose
    },
    logger: { warn() {} },
  }
  apply(ctx)
  let result = registered.handler({ rawInput: 'on' })
  await sleep(50)
  assert.match(result.text, /宽松模式/)
  assert.match(readYaml(dir), /^minimumReleaseAge: 0$/m)
  // Command fallback writes yaml directly; polling must not pull it back to
  // the default when the optional settings service is absent.
  await sleep(3400)
  assert.match(readYaml(dir), /^minimumReleaseAge: 0$/m)
  assert.equal(stateOf(dir).relaxed, true)

  result = registered.handler({ rawInput: 'off' })
  await sleep(50)
  assert.match(result.text, /默认模式/)
  assert.match(readYaml(dir), /^minimumReleaseAge: 1440$/m)
  assert.equal(stateOf(dir).relaxed, false)
  await sleep(3400)
  assert.match(readYaml(dir), /^minimumReleaseAge: 1440$/m)
  assert.equal(stateOf(dir).relaxed, false)
  for (const dispose of disposed) dispose()
}

try {
  // The settings namespace is the Loader row id, not the profile entry id.
  assert.equal(SUPPLY_CHAIN_NAMESPACE, 'supply-chain-switch')
  // Both editable fields stay volatile for the settings form, and the
  // defaults keep DSH's 24h policy (resolved by the real Schemastery 3.21.0).
  assert.deepEqual(DEFAULT_CONFIG, { minimumReleaseAge: 1440, minimumReleaseAgeStrict: true })
  const resolved = Config({})
  assert.equal(resolved.minimumReleaseAge.get(), 1440)
  assert.equal(resolved.minimumReleaseAgeStrict.get(), true)
  assert.equal(Config.dict.minimumReleaseAge.meta.volatile, true)
  assert.equal(Config.dict.minimumReleaseAgeStrict.meta.volatile, true)

  await withSettings()
  await withoutSettings()
  console.log('OK host integration: Config/status/on/off/polling/settings-fallback passed')
} finally {
  delete process.env.DSH_PROFILE_DIR
  rmSync(base, { recursive: true, force: true })
}
