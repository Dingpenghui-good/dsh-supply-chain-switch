# v2.0.0 — 适配 DSH 0.4.0-rc.1（React 19 / Client meta 样式 / Cordis 4.3）

> `@dingpenghui/dsh-supply-chain-switch@2.0.0`

## ⚠️ 破坏性变更

- **仅支持 DSH 0.4.0-rc.1 及 0.4 版本线**：`engines.dsh` 从 `>=0.2.0-rc.1 <0.3.0-0` 改为 `^0.4.0-rc.1`。
- **DSH 0.2.x / 0.3.x 不再受支持**：请继续使用已发布的 `1.1.2`（npm `latest` 在发布 2.0.0 前仍为 1.1.2）。
- Node.js 要求与 DSH 0.4.0-rc.1 对齐：`^24.22.3 || >=26.13.1`。
- 运行时依赖升级：Cordis `~4.3.0`、Schemastery `~3.21.0`。

按 SemVer，停止支持旧 DSH 版本线属于破坏性变更，因此从 1.1.2 直接升到 **2.0.0**（1.1.2 已发布在 npm，未复用该版本号）。

## 兼容范围

| 项目 | 2.0.0 |
|---|---|
| 验证的 DSH | `0.4.0-rc.1`（Desktop 内置运行时） |
| `engines.dsh` | `^0.4.0-rc.1` |
| `engines.node` | `^24.22.3 \|\| >=26.13.1` |
| Cordis | `4.3.0`（peer `~4.3.0`） |
| Schemastery | `3.21.0`（peer `~3.21.0`） |
| 客户端 | React 19 类型；`ui-primitives/client`、`ui-slots/client` 子路径 |
| 上一个支持旧 DSH 的版本 | `1.1.2` |

## 修复与适配

### 客户端（Client）

- **样式迁移到注册 `meta`**：`lib/client.js` 现在以
  `{ id, factory, meta: () => ({ stylesheets: { "src/client/PluginDetailPage.module.css": { text: ... } } }) }`
  注册。DSH renderer 在模块物化时安装样式，在禁用/替换/卸载时移除；不再由 factory 注入
  `<style data-plugin-css>`，并去掉了旧的 DOM 样式注入代码。
- **React 19**：客户端按 React 19 类型编译（`@types/react ~19.3`、`@types/react-dom ~19.3`）。
- **推荐导入路径**：`Switch` 与 slots 类型分别改用
  `@deepseek-ai/dsh-client-ui-primitives/client` 与 `@deepseek-ai/dsh-client-ui-slots/client`；
  客户端本地类型声明同步迁移到 `/client`。
- **移除无效的 `dsh-client-store` 注入**：0.4.0-rc.1 的 client 包行里没有
  `@deepseek-ai/dsh-client-store`，本插件也未使用它，已从 `dsh.client.inject` 与
  `devDependencies` 移除。
- **详情页表单来源**：`plugins.row.config` 的 owner props（`PluginConfigViewProps`）直接提供
  `form`（`state` + `mutate`）。移除了错误的 `ctx.configForms.get('include:<row id>')`
  回退——`ConfigForm` 没有 `state` 属性，且 settings namespace 是行 id，不是带 `include:`
  前缀的 profile 条目 id。

### 宿主（Host）

- **settings / commands 按需解析**：通过 `ctx.get()` 动态获取，`settings` 晚于插件挂载时仍能
  感知；去掉未使用的 `fs` 硬注入。
- **profile 目录定位兼容 pnpm 布局**：优先使用 `DSH_PROFILE_DIR`，否则从模块真实路径向上查找
  最近的 `pnpm-workspace.yaml`，兼容 pnpm 虚拟 store 与 `link:` 安装（不再写死向上四级）。
- 保留 `/supply-chain on|off|status` 命令、settings 行 config 作为单一事实来源、
  3s 轮询同步到 `pnpm-workspace.yaml`、状态文件（`.dsh-supply-chain-switch.json`），以及
  对其他 yaml key（如 `minimumReleaseAgeExclude`）的原样保留。

### `defuser-preset/`

- 移除 0.4.0-rc.1 已删除的 `@deepseek-ai/dsh-workflow-ptc`、`@deepseek-ai/dsh-tool-workflow`、
  `@deepseek-ai/dsh-tool-subagent-control/list-agents` 行，以及 `workflowEngine` 隔离；
  同步清理 persona/注释中关于 workflow 工具的表述。
- `modelSelectionSettings: true` 改为 `modelSelection: true`，并补上 `modelDiscovery: true`
  以保留子 agent 模型发现能力。

## 验证

在 `supply-chain-switch` 仓库执行并通过：

| 命令 | 结果 |
|---|---|
| `pnpm run typecheck` | 通过（TypeScript 5.9.3，React 19 / DSH 0.4.0-rc.1 类型） |
| `pnpm run build` | 通过（Host `lib/index.js` + Client `lib/client.js`） |
| `pnpm test`（`node engines-check.mjs && node test/host-integration.mjs`） | 通过 |
| `pnpm pack` | 通过；tarball 含 `lib/client.js`、`engines-check.mjs`、`test/` 等 |

其中：

- `engines-check.mjs` 按 DSH 安装门禁的语义校验 `^0.4.0-rc.1`：放行 `0.4.0-rc.1` /
  `0.4.0` / `0.4.0-rc.2` / `0.4.1` / `0.4.99`，拒绝 `0.2.x` / `0.3.x` / `0.4.0-alpha.3` /
  `0.4.0-rc.0` / `0.5.x`；同时校验 Node 范围、依赖版本、`1.0.0`–`1.1.2` 已发布版本去重、
  `dsh.client` 行、客户端 `meta` 产物（且无 `data-plugin-css`）与 `defuser-preset/` 的
  已移除引用。
- `test/host-integration.mjs` 使用系统临时目录里的隔离 profile（`DSH_PROFILE_DIR`），加载编译后的
  `lib/index.js`，覆盖：`Config` 两个 volatile 字段与默认值、`/supply-chain status|on|off`、
  `settings.update` 写回、3s 轮询感知外部 settings 变化、无 `settings` 时直写 yaml 且不被轮询拉回、
  yaml 其他 key 保留。
- 真实运行时（Desktop 内置 `0.4.0-rc.1` 的 Electron-as-node）在隔离 `DSH_HOME` 的临时 `web`
  profile 中以打包后的 tarball 安装并启动：`/` 页的 `__DSH_BOOT__` 列出本插件 client 条目，
  `GET /plugins/...` 返回新的 `meta` 样式注册 bundle；Host 启动同步与轮询均把
  `pnpm-workspace.yaml` 从宽松改回默认 `1440/true`。未改动用户的 desktop profile。

## 未实机验证

- 未在浏览器中实际点击「插件」页开关/保存并目视检查浅色/深色主题；仅验证了客户端产物被 Host
  提供、启动图包含该条目、样式以 `meta` 形式声明。请在发布前于实际 DSH GUI 做一次目视确认。

## 升级方式

- DSH 0.4.x：在插件页更新/安装 `@dingpenghui/dsh-supply-chain-switch@2.0.0`，或安装本仓库的本地目录。
- DSH 0.2.x / 0.3.x：不要升级到 2.0.0，继续使用 `1.1.2`。
