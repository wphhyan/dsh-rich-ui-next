# Changelog

本项目的所有重要变更均记录在此文件中。每次发版时，`.github/workflows/publish.yml` 会自动提取对应版本小节作为 GitHub Release 正文。

## [1.5.4] - 2026-12-30

修复 `v1.5.3` 在 DeepSeek Harness `0.4.0-rc.2` 中访问 `remote.settings` 时触发 `cannot get property "remote:settings" without inject` 导致插件同步失败的问题。

### 修复
- **保护 `remote.settings` 属性读取**（`src/host/settings-page.tsx`、`src/host/client.tsx`）：在 `createRemoteSettingsForm()` 中新增 `readSettings()` 包裹 `connect()` / `ensure()` / `refresh()` 中的 `remote?.settings` 访问，同时为 `syncRemote()` 与 `seatRemote` / `seatRemoteSettings` 回调补齐 `try/catch`，确保未注入 `remote:settings` 时绝不抛错中断插件挂载。
- **强化严格 Cordis Proxy 回归测试**（`tests/ui/upgrades.test.tsx`）：模拟 `remote.settings` 在未注入 `remote:settings` 时抛出 `cannot get property "remote:settings" without inject`。

### 验证
- 单元测试、`format:check`、`build`、`build:plugin`、`npm audit --audit-level=high` 全部通过，并通过本机 DeepSeek Harness `0.4.0-rc.2` 实机界面复核。

## [1.5.3] - 2026-12-30

修复 `v1.5.2` 在 DeepSeek Harness `0.4.0-rc.2` 的 Cordis 4.3.0 严格上下文代理上直接读取未注入属性触发 `AccessError` 导致插件加载中止、`部分插件未同步` 及「富交互视图」设置项消失的回归问题。

### 修复
- **安全读取 Cordis 服务引用**（`src/host/client.tsx`）：新增 `safeGetService()`，优先通过 `target.get(name)` 并在 `try/catch` 中读取服务，彻底移除对 `ctx.configForms` 与 `ctx.remote` 的裸属性访问，避免触发 `cannot get property "<name>" without inject`。
- **补齐 `remote:settings` 注入监听**（`src/host/client.tsx`）：同时订阅 `["remote"]` 与 `["remote", "remote:settings"]`，确保网关挂载设置通道后自动触发 `remote.settings.describe()` 并刷新设置表单。
- **新增严格 Cordis Context Proxy 回归测试**（`tests/ui/upgrades.test.tsx`）：模拟未注入属性即抛 `AccessError` 的 Cordis 代理环境，断言 `apply()` 不抛错、完整注册 4 个设置插槽，并能经 `remote.settings` 正确渲染提示词模式下拉框与预校验开关。

### 注意事项
- 升级后需完全退出（`⌘Q`）并重启 DeepSeek Harness，确认「部分插件未同步」提示消失且「设置 → 富交互视图」正常显示配置项。

### 验证
- 单元测试、`format:check`、`build`、`build:plugin`、`npm audit --audit-level=high` 与 `scripts/extract-release-notes.mjs` 全部通过。

## [1.5.2] - 2026-12-30

修复 DeepSeek Harness `0.4.0-rc.2` 设置弹窗中「富交互视图」显示“当前宿主或运行时未开放该插件的配置项。”的问题与卡片右侧溢出，并打通 `CHANGELOG.md` 到 GitHub Release 正文的自动化发布流水线。

### 修复与增强
- **双通道设置读写桥接**（`src/host/settings-page.tsx`、`src/host/client.tsx`、`src/host/fence-shared.ts`）：新增 `createRemoteSettingsForm()`、`createCompositeConfigForm()` 与 `unwrapRemote()`，在宿主 `configForms` 未注入或处于不可用状态时自动回退至 DSH `remote.settings` RPC（`describe` / `mutate` / `update`），并订阅 `settings/document-updated` 实时刷新；同时在不可用状态中显示诊断原因提示与「刷新重试」按钮。
- **加固宿主 `Config` Schema 解析**（`src/host/index.ts`、`vite.plugin.config.ts`）：扩展 `buildConfigSchema()` 的模块搜索锚点（`DSH_INSTALL_DIR`、`DSH_HOME`、`cwd`、可执行文件/入口目录与默认解析），并补充 ESM 异步回退 `loadConfigSchemaAsync()`（构建目标设为 `es2022`），避免因宿主未设置 `DSH_INSTALL_DIR` 而丢失 `Config`。
- **修复设置卡片横向溢出**（`src/ui/styles/enhancements.css`）：为 `.ru-settings` 及其子元素补充 `box-sizing: border-box` 与 `max-width: min(560px, 100%)`，消除设置弹窗右侧边框裁切。
- **完善中英文状态提示文案**（`src/ui/i18n.ts`）：新增 `settingsRefresh`、`settingsUnavailableNoNamespace`、`settingsUnavailableNoChannel`。

### 工程与发布
- **自动化 GitHub Release 更新日志**（`CHANGELOG.md`、`scripts/extract-release-notes.mjs`、`.github/workflows/publish.yml`）：发布工作流改为从 `CHANGELOG.md` 自动提取对应版本小节并生成 `Full Changelog` 对比链接，标题统一为纯版本号 `vX.Y.Z`；若未命中对应小节则回退 `--generate-notes`。

### 注意事项
- 升级后需完全退出（`⌘Q`）并重启 DeepSeek Harness，即可在「设置 → 富交互视图」中看到并修改「提示词注入模式」与「启用预校验工具」。

### 验证
- 单元测试、`format:check`、`build`、`build:plugin`、`npm audit --audit-level=high` 与 `scripts/extract-release-notes.mjs` 提取校验全部通过。

## [1.5.1] - 2026-12-30

修复在 DeepSeek Harness `0.4.0-rc.2` 桌面端设置弹窗中看不到「富交互视图」配置入口的问题，并在设置侧边栏与插件市场完整接入最新插槽。

### 修复与新增
- **注册独立设置侧栏入口**（`src/host/client.tsx`、`src/host/settings-page.tsx`、`src/ui/i18n.ts`、`src/ui/styles/enhancements.css`）：新增 `settings.section`（`id: "rich-ui-next"`、`order: 54`、标题「富交互视图」/ `Rich UI`）与 `settings.section.icon`（`RichUiSectionIcon`），安装启用后直接出现在 DSH `0.4.0-rc.2` 设置弹窗左侧导航栏中，并补充页面标题区样式（`.ru-settings-header` / `.ru-settings-title`）。
- **补齐插件市场配置插槽**（`src/host/client.tsx`）：注册 `plugins.bundle.config`（`key: "dsh-rich-ui-next"`），同时保留原有 `plugins.row.config` 向下兼容 DSH `0.3.x`。
- **响应式配置表单订阅**（`src/host/client.tsx`、`src/host/settings-page.tsx`）：订阅宿主 `configForms` 变更状态，确保设置页打开及配置热更新时实时同步表单值。

### 注意事项
- 升级后需完全退出并重启 DSH 桌面端，即可在「设置 → 富交互视图」中直接切换提示词模式（如 `always` / `default`）与校验工具开关。

### 验证
- 17 个测试文件 / 290 项单元测试全部通过（0 个 `act()` 告警，含新增设置侧栏与 `configForms` 订阅测试），Linux Playwright E2E 通过，`npm audit` 0 漏洞。
- 产物体积：`client.js` 253.27 kB（gzip 74.01 kB）、`index.js` 66.62 kB（gzip 17.53 kB）。

## [1.5.0] - 2026-12-30

全面升级对话输出排版体验：引入 ChatGPT 风格清晰结构化回复规范、全新一等组件 `checklist` 与全程富交互 `always` 提示词模式。

### 新增
- **一等组件 `checklist`**（`src/core/schema/types.ts`、`src/core/schema/nodes.ts`、`src/ui/blocks/Checklist.tsx`、`src/ui/RichResponse.tsx`、`src/ui/styles/enhancements.css`）：支持 1–30 条检查项、5 种状态（`done` / `warning` / `error` / `info` / `pending`）、表达式求值、行内 Markdown / 实体胶囊与自定义 Lucide 图标，同步补充 Schema 文档、帮助文案、升级验收报告示例及 `tests/ui/checklist.test.tsx`。
- **新增 `always` 提示词模式**（`src/host/index.ts`、`src/host/settings-page.tsx`、`src/ui/i18n.ts`、`locale/zh.json`、`locale/en.json`）：支持在设置页中免重启热切换，让每次实质性回复都优先以结构化 `rich-ui` 卡片块呈现。

### 变更与优化
- **默认模式（`default`）升级为 ChatGPT 风格清晰结构化输出**（`prompt-rich-ui/prompt.md`）：要求所有实质性回复遵循“首句给结论 → 清晰分节标题与 `---` 分隔线 → 表格 / `✅ ⚠️ ❌` 清单 → 独立交付物区块 → 2–3 行短段落、杜绝密密麻麻文字墙”，并在图表、指标卡、计算器、实体、关系图、表格与状态报告场景自动升级为 Rich UI 视图。
- **优化带标题分隔线（`divider`）视觉层次**（`src/ui/styles/controls.css`）：强化分节标题区分度，使多模块回复层次更清晰。

### 注意事项
- 升级后建议重启 DSH 桌面端以加载最新插件代码与本地化配置。

### 验证
- 17 个测试文件 / 289 项单元测试全部通过（0 个 `act()` 告警，全部提示词模式词数均低于 1,250 词上限），Linux Playwright E2E 通过，`npm audit` 0 漏洞。
- 产物体积：`client.js` 251.73 kB（gzip 73.45 kB）、`index.js` 66.62 kB（gzip 17.53 kB）。

## [1.4.0] - 2026-12-28

新增零依赖主题化 SVG 与 2x 高清 PNG 图表导出能力，优化多系列图例交互体验，并补齐近预算规模的可复现性能基准测试。

### 新增
- **主题化独立 SVG 与 2x PNG 导出**（`src/ui/blocks/chart/exportChart.ts`、`src/ui/blocks/Chart.tsx`、`src/ui/blocks/chart/ScatterChart.tsx`）：
  - 导出时实时解析当前浅色/深色 `--ru-*` 主题令牌为具体色值，内嵌字体栈与图表样式、可选圆角背景与唯一 `xmlns`，确保脱离页面后仍可独立打开显示。
  - 新增 2x Retina 高清 PNG 下载按钮（基于 Canvas 渲染并自动回收 ObjectURL）；`ScatterChart` 与其他图表实现 `SVG` 复制 + `PNG` 下载完整对齐。
- **近预算规模性能基准脚本**（`scripts/bench.mjs`、`package.json`）：新增 `npm run bench`，覆盖 90,249 B 复合规格（500×6 公式表格、6×40 折线图、200 点散点图、30 个实体卡片），实测 `JSON.parse + parseRichSpec` 中位耗时 3.57 ms / p95 5.49 ms。
- **图表导出单元测试**（`tests/ui/chart-export.test.tsx`）：新增 6 项测试覆盖主题解析、单 `xmlns` 校验、PNG 导出与图例交互边界。

### 优化
- **图例交互打磨**（`src/ui/blocks/Chart.tsx`、`src/ui/i18n.ts`、`src/ui/styles/enhancements.css`）：系列数变化时自动裁剪失效隐藏索引；最后一个可见系列锁定不可再隐藏并带 `aria-disabled="true"` 与本地化提示；`Donut` 图例悬浮与提示框高亮双向联动。

### 验证
- 16 个测试文件 / 285 项单元测试全部通过，Linux Playwright E2E 与视觉快照通过，`npm audit` 0 漏洞。
- 产物体积：`client.js` 248.68 kB（gzip 72.86 kB）、`index.js` 64.68 kB（gzip 16.99 kB）。

## [1.3.0] - 2026-12-28

对齐 React 19 开发工具链，并将 Schema 校验引擎、图表渲染器与样式表拆分为高内聚模块化结构，为后续功能迭代奠定架构基础。

### 变更与重构
- **对齐 React 19 与 `lucide-react` 工具链**（`package.json`、`vite.plugin.config.ts`）：将 `devDependencies` 升级至 `react ^19.3.1`、`react-dom ^19.3.1`、`@types/react ^19.3.4`、`@types/react-dom ^19.3.0` 与 `lucide-react ^0.475.0`（保持 `peerDependencies: ">=18.0.0"` 向下兼容）；更新 `lucideSubpathImports` 改写为官方 `lucide-react/icons/<kebab>` 子路径导出。
- **模块化拆分 Schema 引擎**（`src/core/schema/`）：将原 2,103 行 `src/core/schema.ts` 拆分为 8 个无环子模块（`types.ts`、`primitives.ts`、`domains.ts`、`expr.ts`、`entities.ts`、`data-nodes.ts`、`nodes.ts`、`parse.ts`），并在 `src/core/schema.ts` 保留完整桶导出。
- **模块化拆分图表组件**（`src/ui/blocks/chart/`）：将原 1,068 行 `src/ui/blocks/Chart.tsx` 拆分为 5 个独立子模块（`shared.ts`、`DonutChart.tsx`、`ScatterChart.tsx`、`HorizontalBarChart.tsx`、`CartesianChart.tsx`）。
- **模块化拆分样式表**（`src/ui/styles/`）：将原 3,576 行 `src/ui/rich-ui.css` 按加载顺序拆分为 6 个局部样式文件（`tokens.css`、`controls.css`、`blocks.css`、`entities.css`、`responsive.css`、`enhancements.css`），打包产物与拆分前字节完全一致（64,336 B / gzip 11,505 B），并在 `src/host/bundle.test.ts` 中断言零未解析 `@import`。

### 修复
- 修复 `src/ui/primitives/index.tsx`、`src/ui/EntityPanel.tsx`、`src/ui/RichResponse.tsx`、`src/ui/useCopyFeedback.ts` 中 4 处 React 19 严格 `RefObject` 类型错误。

### 验证
- React 19.3.1 下 15 个测试文件 / 279 项单元测试全部通过（0 个 `act()` 告警），Linux Playwright 视觉快照零像素漂移，`npm audit` 0 漏洞。
- 产物体积：`client.js` 241.63 kB（gzip 70.64 kB）、`index.js` 64.68 kB（gzip 16.99 kB）。

## [1.2.1] - 2026-12-28

围绕原生 Markdown 围栏渲染性能、DSH `volatile` 配置热更新、样式生命周期管理与 CI/发布安全防线完成一轮底层加固。

### 新增与优化
- **原生围栏流式节流与锚点隔离**（`src/host/fence-slot.tsx`、`src/host/fence-shared.ts`）：抽取 `fence-shared.ts` 消除 `client.tsx` 与 `fence-slot.tsx` 间的循环依赖；为 `conversation.chat.markdown.fence` 插槽新增 `streamingSignature` 节流与基于消息锚点（`data-chat-anchor-key` / `node-key` / `flow-key` + 序号）的状态隔离键，避免流式输出抖动与多消息状态串扰。
- **DSH `volatile` 配置热更新**（`src/host/index.ts`、`src/ui/i18n.ts`）：通过 `markVolatile` 与 `loader/volatile-update` 监听实现 `promptMode` 与 `validateTool` 配置改动即时生效，同步更新设置页保存提示文案。
- **样式生命周期可控管理**（`src/host/styles.ts`、`vite.plugin.config.ts`）：改为在插件 `apply()` / `dispose()` 中以引用计数管理 `<style data-plugin="dsh-rich-ui-next">`，消除模块加载阶段的 DOM 副作用。
- **提示词与工程防线增强**（`prompt-rich-ui/prompt.md`、`src/host/bundle.test.ts`、`.github/workflows/publish.yml`）：补充 `callout`、`divider`、`popover`、`tooltip` 提示词指引；新增产物体积预算守卫（`client.js ≤ 80 kB`、`index.js ≤ 25 kB` gzip）；在发布工作流中加入 `package-lock.json` 同步检查、`npm audit --audit-level=high` 与自动创建 GitHub Release；同步刷新 `docs/PERFORMANCE.md`、`docs/QUALITY.md`、`docs/ROADMAP.md`。

### 修复
- 修复 `src/host/settings-page.test.tsx` 与 `tests/ui/RichResponse.test.tsx` 中 2 处 React `act(...)` 测试告警。

### 验证
- 15 个测试文件 / 279 项单元测试全部通过（0 个 `act()` 告警），`npm audit` 0 漏洞。
- 产物体积：`client.js` 239.75 kB（gzip 69.46 kB）、`index.js` 67.21 kB（gzip 17.03 kB）；`npm pack` 共 13 个文件（109.1 kB / 解压 367.2 kB）。

## [1.2.0] - 2026-12-28

适配 **DeepSeek Harness `0.4.0-rc.1` / `0.4.x`**（`cordis 4.3.0`、`schemastery 3.21.0`、`react ^19.3.1`），同时保持对 DSH `0.2.2-rc.1` 与 `0.3.x` 的完整兼容。

### 新增与变更
- **放宽 `engines.dsh` 兼容范围**（`package.json`）：由 `>=0.2.2-rc.1 <0.4.0` 调整为 `>=0.2.2-rc.1 <0.5.0`，同步更新包描述及 `locale/zh.json`、`locale/en.json` 市场介绍。
- **适配 `dsh-system-prompt` 移除 `STRUCTURED_OUTPUT`**（`src/host/index.ts`）：新增并导出 `resolveSectionOrder()`：
  - DSH `0.2.2` / `0.3.x`：沿用 `STRUCTURED_OUTPUT`（`9900`）；
  - DSH `0.4.0+`：自动回退至 `DELIVERABLE_FILE_REFERENCES + 500`（`9500`，位于可复用指令之后、`HARNESS_SOURCE` `10000` 之前）；
  - 无 `getSectionOrder` 或上述键均缺失时：回退 `9900`。
- **文档同步**：更新 `README.md`、`README.en.md`、`docs/DSH-INTEGRATION.md` 与 `docs/DEVELOPMENT.md` 至 DSH `0.3.0-rc.5` & `0.4.0-rc.1` / `0.4.x`。

### 兼容核对
- 未使用点号关联服务键（`remote.*` / `connection.authentication` / `uiSession.*`）、`ctx.timer` 或已移除的正文宽度变量（`--dsh-chat-content-width` / `--dsh-composer-card-max-width`，`.rich-ui` 已使用 `width: 100%`）。
- `conversation.chat.markdown.fence`、`plugins.row.config`、`sidebarRight.openTabIn`、`dsh-tools`、`dsh-client-modules`、`data-ds-dark-theme` 与 `schemastery 3.21.0` 契约均保持兼容。

### 验证
- `npm run format:check`、`npm run build`、`npm run build:plugin`、`npm test`（15 个测试文件 / 272 项用例，含新增 `resolveSectionOrder` 4 项用例）、`npm pack --dry-run`（13 文件，107.8 kB / 解压 364.4 kB）全部通过。
- `engines.dsh` semver 校验（`includePrerelease: true`）：`0.2.2-rc.1`、`0.3.0-rc.5`、`0.4.0-rc.1`、`0.4.0`、`0.4.9` 通过，`0.5.0` 拒绝。
- 本机 DSH `0.3.0-rc.5` Electron 运行时实测 + DSH `0.4.0-rc.1` `systemPrompt` 模拟挂载（`fiber.state = 2`、`order === 9500`）全部通过。
