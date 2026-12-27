# Changelog

本项目的所有重要变更都记录在此文件。
All notable changes to this project are documented in this file.

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [2.0.0] - 2026-12-27

### 破坏性变更 Changed

- **仅支持 DSH 0.4.0-rc.1 及 0.4 版本线**：`engines.dsh` 改为 `^0.4.0-rc.1`，不再支持 DSH 0.2.x / 0.3.x（那些版本请继续使用 1.1.2）。Node 要求同步为 `^24.22.3 || >=26.13.1`。
  **DSH 0.4.0-rc.1 and the 0.4 line only**: `engines.dsh` is now `^0.4.0-rc.1`; DSH 0.2.x / 0.3.x are no longer supported (stay on 1.1.2 there). Node is now `^24.22.3 || >=26.13.1`.
- **运行时依赖升级**：Cordis 4.3.0、Schemastery 3.21.0；客户端开发依赖升级到 0.4.0-rc.1，并更新 lockfile。
  **Runtime dependencies**: Cordis 4.3.0 and Schemastery 3.21.0; client dev dependencies and the lockfile now target 0.4.0-rc.1.

### 适配 DSH 0.4.0-rc.1 Fixed

- **客户端 bundle 样式迁移到注册 `meta`**：`lib/client.js` 以 `{ id, factory, meta: () => ({ stylesheets: { ... } }) }` 注册，CSS 由 DSH renderer 在模块物化时安装、在禁用/替换时移除；不再由 factory 注入 `<style data-plugin-css>` 元素，并移除 `data-plugin-css` 兼容残留。
  **Client bundle styles move to registration `meta`**: `lib/client.js` now registers `{ id, factory, meta: () => ({ stylesheets: ... }) }`; the DSH renderer installs the CSS on materialization and removes it on disable/replace. The factory no longer injects legacy `<style data-plugin-css>` elements.
- **React 19 与 `/client` 子路径**：客户端按 React 19 类型编译（`@types/react` ~19.3 / `@types/react-dom` ~19.3）；值/类型导入改用 `@deepseek-ai/dsh-client-ui-primitives/client` 与 `@deepseek-ai/dsh-client-ui-slots/client`。
  **React 19 and `/client` subpaths**: the client compiles against React 19 types, and value/type imports use the recommended `/client` specifiers.
- **移除不存在的 `dsh-client-store` 依赖与 inject 行**：0.4.0-rc.1 的 client 包行里不再有 `@deepseek-ai/dsh-client-store`；本插件并未使用它，已从 `dsh.client.inject` 与 devDependencies 移除。
  **Removed the obsolete `dsh-client-store` inject row and devDependency**: it is not a 0.4.0-rc.1 client package row, and this plugin never used it.
- **详情页表单来源收敛为宿主 `form` prop**：`plugins.row.config` 的 owner props（`PluginConfigViewProps`）已直接提供 `form`（`state` + `mutate`）。移除了错误的 `ctx.configForms.get('include:<row id>')` 回退（`ConfigForm` 没有 `state` 属性，且 settings namespace 是行 id 而不是 `include:` 前缀的 profile 条目 id）。
  **Detail page uses the owner `form` prop only**: `plugins.row.config` owner props supply `form` (`state` + `mutate`). The incorrect `ctx.configForms.get('include:<row id>')` fallback was removed: `ConfigForm` has no `state`, and the settings namespace is the row id, not the `include:`-prefixed profile entry id.
- **profile 目录定位适配 pnpm 布局**：优先使用 `DSH_PROFILE_DIR`，否则从模块真实路径向上查找最近的 `pnpm-workspace.yaml`，兼容 pnpm 虚拟 store 与 `link:` 安装，不再写死向上四级。
  **Profile directory discovery for pnpm layouts**: prefers `DSH_PROFILE_DIR`, then walks up from the module's real path to the nearest `pnpm-workspace.yaml`; no longer assumes a fixed four-level depth.
- **可选服务延迟解析，去掉无用的 `fs` 硬注入**：`settings`/`commands` 通过 `ctx.get()` 按需获取，`settings` 晚于插件挂载时仍可工作；插件实际只用 `node:fs`，不再声明未使用的 `fs` 注入。
  **Optional services resolve lazily**: `settings`/`commands` are read through `ctx.get()` when needed; the unused `fs` injection was dropped.
- **`defuser-preset/` 同步到 0.4.0-rc.1**：移除已删除的 `@deepseek-ai/dsh-workflow-ptc`、`@deepseek-ai/dsh-tool-workflow`、`@deepseek-ai/dsh-tool-subagent-control/list-agents` 行与 `workflowEngine` 隔离；`modelSelectionSettings: true` 改为 `modelSelection: true` 并补上 `modelDiscovery: true`。
  **`defuser-preset/` updated for 0.4.0-rc.1**: removed the deleted workflow / list-agents rows and `workflowEngine` isolation; `modelSelectionSettings` became `modelSelection` plus `modelDiscovery`.

### 测试与发布 Added

- `engines-check.mjs` 改为按 DSH 的门禁语义校验 `^0.4.0-rc.1`（放行 0.4 版本线、拒绝 0.2/0.3/0.5）、Node、依赖版本、已发布版本去重、`dsh.client` 行、客户端 `meta` 产物与 `defuser-preset/` 的已移除引用。
- 新增 `test/host-integration.mjs`：在隔离 profile 上加载编译后的 `lib/index.js`，覆盖 `Config` 的 volatile 字段、`/supply-chain status|on|off`、settings 同步、3s 轮询、无 settings 时的直写回退与 yaml 其他 key 保留。
- `files` 加入 `engines-check.mjs` 与 `test/`，`pnpm test` 串联两项回归，`prepublishOnly` 在发布前全部运行。

## [1.1.2] - 2026-10-18

### 新增 Added

- 为插件清单加入 `engines.dsh: ">=0.2.0-rc.1 <0.3.0-0"`，并提供 `engines-check.mjs` 回归检查；运行时行为不变。
  Added `engines.dsh: ">=0.2.0-rc.1 <0.3.0-0"` to the plugin manifest and an `engines-check.mjs` regression check; no runtime behavior change.

## [1.1.1] - 2026-10-03

### 修复 Fixed

- **npm 包缺失 `lib/client.js`**：1.0.0 的 npm 包没有发布客户端 bundle（`exports` 声明了 `./client` 但文件未包含在 `files` 里），导致宿主客户端 loader 报 `failed to import`（10-02 三次启动失败的直接原因）。现在 `lib/client.js` 随包发布。
  **`lib/client.js` missing from the npm package**: the 1.0.0 release shipped without the client bundle, causing `failed to import` in the host client loader. Now included.
- **`package.json` 缺少 `./client` 导出条目**：`exports` 声明了但 npm 包里没有对应文件。现在补上 `"./client": {"default": "./lib/client.js"}`。
  **Missing `./client` export in `package.json`**: the `exports` field declared it but the npm package had no corresponding file. Now added.
- **移除 `@deepseek-ai/dsh-web` 硬依赖**：npm 1.0.0 把它写成了运行时 `dependencies`，导致插件树里出现第二份宿主模块实例，Symbol 身份分裂风险。本插件源码不导入 `dsh-web`，该依赖纯属误加，已移除。
  **Removed the `@deepseek-ai/dsh-web` hard dependency**: npm 1.0.0 had it as a runtime `dependencies`, creating a second host-module instance in the plugin tree with Symbol-identity-split risk. The source does not import `dsh-web` at all, so this was spurious and has been removed.

### 说明 Notes

- `lib/client.js` 现在显式外部化 `@deepseek-ai/schemastery` 与 `@deepseek-ai/cosmokit`（`tsdown.config.ts` 的 `CLIENT_EXTERNALS`），确保客户端 bundle 不内嵌宿主模块副本，与内置宿主保持单实例。
  The client bundle now explicitly externalizes `@deepseek-ai/schemastery` and `@deepseek-ai/cosmokit` (in `CLIENT_EXTERNALS` in `tsdown.config.ts`) so it never inlines host-module copies and stays single-instance with the built-in host.

## [1.1.0] - 2026-10-02

### 新增 Added

- 插件详情页开关：在 DSH GUI 的「插件」页打开本插件后，用「宽松模式」开关 + 保存即可切换供应链策略，无需记命令。
  Plugin detail-page switch: open this plugin on the DSH GUI **Plugins** page and use the **Relaxed mode** switch plus Save, with no command to remember.
- `/supply-chain` 斜杠命令（后备入口）：`on` / `off` / `status`。
  `/supply-chain` slash command as a fallback entry point: `on` / `off` / `status`.
- 宿主轮询同步（3s）：把 settings 行 config 同步进 profile 的 `pnpm-workspace.yaml`，无需重启 DSH 即对下一次 pnpm 安装生效。
  Host-side polling sync (3s): mirrors the settings row config into the profile's `pnpm-workspace.yaml`, effective for the next pnpm install without restarting DSH.
- 状态记录：每次切换写入 profile 根目录的 `.dsh-supply-chain-switch.json`。
  State record: every switch writes `.dsh-supply-chain-switch.json` in the profile root.

### 修复 Fixed

- **行模块名**：patch 行原先声明 `@local/dsh-supply-chain-switch`（DSH 文档模板里的占位名），在 profile 中解析不到，导致该条目 `failed to import`。现改为真实包名 `@dingpenghui/dsh-supply-chain-switch`。
  **Row module name**: the patch row declared `@local/dsh-supply-chain-switch` (a placeholder from the DSH docs template) which resolves nowhere in a profile, so the entry failed to import. It now names the real package, `@dingpenghui/dsh-supply-chain-switch`.
- **可编辑表单**：宿主导出 `Config`，且两个字段标记 `.volatile()`。此前缺少 `Config` 使该行没有 schema；即使补上，未标 volatile 的字段也会被 settings 框架拒绝写入，详情页控件因此不可用。
  **Editable form**: the host exports `Config` with both fields marked `.volatile()`. Without `Config` the row had no schema, and without `volatile` the settings framework rejects every write, leaving the detail-page control disabled.
- **表单取值**：客户端改用页面宿主传入的 `form` prop，并回退到 `ctx.configForms.get('include:<行 id>')`；此前漏掉 `include:` 前缀，永远匹配不到条目。
  **Form lookup**: the client now uses the `form` prop the page owner supplies, falling back to `ctx.configForms.get('include:<row id>')`; the previous key omitted the `include:` prefix and never matched the entry.
- 客户端只注册 `plugins.row.config`：配置属于行，组合包级页面没有单一表单。
  The client registers only `plugins.row.config`: the configuration belongs to the row, and a bundle-wide page has no single form.
- `.gitignore` 原先混入 UTF-16 字节，导致 `.npmrc` 实际未被忽略；已重写为纯 UTF-8。
  `.gitignore` contained grafted UTF-16 bytes, so `.npmrc` was not actually ignored; rewritten as plain UTF-8.
- 移除失效的 `index.mjs` 改名步骤（tsdown 现已直接产出 `index.js`）。
  Removed a stale `index.mjs` rename step; tsdown now emits `index.js` directly.

### 说明 Notes

- 宽松模式写入 `minimumReleaseAge: 0` + `minimumReleaseAgeStrict: false`；默认模式写入 `1440` + `true`。
  Relaxed mode writes `minimumReleaseAge: 0` + `minimumReleaseAgeStrict: false`; default mode writes `1440` + `true`.
- 只改写上述两个 key，`pnpm-workspace.yaml` 的其他内容（如 `minimumReleaseAgeExclude`）原样保留。
  Only those two keys are rewritten; other content in `pnpm-workspace.yaml` (such as `minimumReleaseAgeExclude`) is preserved verbatim.
- 放宽策略存在供应链风险：刚发布的包可能尚未完成安全审查，用完请切回默认。
  Relaxing the policy carries supply-chain risk: freshly published packages may not have completed security review, so switch back to default when done.

## [1.0.0] - 2026-10-02

首个发布版本：仅提供 `/supply-chain` 命令，尚无客户端详情页。
Initial release: the `/supply-chain` command only, with no client detail page.

[2.0.0]: https://github.com/Dingpenghui-good/dsh-supply-chain-switch/releases/tag/v2.0.0
[1.1.2]: https://github.com/Dingpenghui-good/dsh-supply-chain-switch/releases/tag/v1.1.2
[1.1.1]: https://github.com/Dingpenghui-good/dsh-supply-chain-switch/releases/tag/v1.1.1
[1.1.0]: https://github.com/Dingpenghui-good/dsh-supply-chain-switch/releases/tag/v1.1.0
[1.0.0]: https://github.com/Dingpenghui-good/dsh-supply-chain-switch/releases/tag/v1.0.0
