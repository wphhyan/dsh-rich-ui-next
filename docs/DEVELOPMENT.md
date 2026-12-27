# 开发指南（dsh-rich-ui-next）

本文面向之后要继续改这个仓库的人：先给出目录地图与数据流，再说明常见改动
该动哪里、怎么验证、怎么发布。DSH 侧接口细节见
[DSH-INTEGRATION.md](./DSH-INTEGRATION.md)。

## 一分钟上手

需要 Node.js `>=22.19.0`。

```bash
npm ci                 # 安装依赖（会触发 prepare → build:plugin）
npm run dev            # 本地组件预览（http://127.0.0.1:4173）
npm run build          # 类型检查 + 预览页构建（dist/）
npm run build:plugin   # 构建 DSH 宿主产物与客户端产物（lib/host/）
npm run dev:plugin     # 监听源码并重建插件产物
npm test               # Vitest：tests/core + tests/ui + src/host
npm run format:check   # Prettier 检查（src/tests/scripts/配置）
npx playwright install chromium
                       # 本机跑 npm run test:e2e 前装一次浏览器
npm run check          # build + build:plugin + test + 浏览器端测试（Docker）
```

`lib/`、`dist/` 不入库，由上面的构建命令生成。

## 项目是什么

一个 **DeepSeek Harness (DSH) 插件**，包含四块：

1. **宿主插件**（Node）：往系统提示里注入 rich-ui 输出约定，注册
   `rich_ui_validate` 校验工具，提供设置页 Schema。
2. **客户端插件**（浏览器）：扫描聊天记录里的 `rich-ui` 代码块，用 React
   把它替换成真正的交互组件。
3. **React 组件库**：`rich-ui` JSON 语言里的所有节点、表达式求值、
   实体面板、图表、表格、持久化等。
4. **提示词与文档**：`prompt-rich-ui/` 下的输出约定与字段参考，模型就是
   照它输出 JSON 的。

本仓库是 [kyoukisu/dsh-rich-ui](https://github.com/kyoukisu/dsh-rich-ui)
（v0.6.2，MIT）的 fork。`package.json` 声明 `engines.dsh:
>=0.2.2-rc.1 <0.5.0`；当前验证目标与主要适配版本是 DSH `0.3.0-rc.5` 与 `0.4.0-rc.1`
（其他版本未逐一实测，升级 DSH 后按“改 DSH 适配”核对）。

## 目录地图

```
src/
  core/
    schema.ts          rich-ui 语言的唯一权威：类型、节点联合、校验（validateRichSpec）、LIMITS
    evaluator.ts       表达式求值：Expr = 标量 | {state} | {op,args}
  ui/
    RichResponse.tsx   根渲染器：state 管理、动作分发、按节点 type 分发到各组件
    blocks/            大块节点：Chart / Table / Metrics / Layers / Media / CodeBlock /
                       Accordion / Timeline / Field
    primitives/        基础组件（popover、tooltip、gallery 等）与 primitives.css
    EntityList / EntityPanel / EntityDetails   实体列表、详情抽屉/侧栏
    Carousel / Gallery / Picture / ZoomableImage
    i18n.ts            中英文文案与语言检测
    icons.ts           lucide 图标映射
    inline.tsx         行内富文本（只支持 `code` 和 **bold**）
    persistence.ts     控件状态的可选 sessionStorage 持久化（标签页内有效）
    Diagnostic.tsx     无效文档时显示的结构化错误
    rich-ui.css        主样式（亮/暗主题 token）
  host/
    index.ts           宿主插件：apply(ctx, config)、buildSection、buildValidateTool、Config
    client.tsx         客户端插件：apply(ctx)、DOM 扫描 installDomRenderer、动作/会话
    fence-slot.tsx     DSH 0.3.0-rc.5+ 原生围栏渲染槽（conversation.chat.markdown.fence）
    partial.ts         流式前缀解析（只渲染已闭合的完整节点，不修 JSON）
    entity-tab.tsx     右侧栏实体详情页（slots + sidebarRightTabs）
    settings-page.tsx  DSH 0.3 插件页配置表单（plugins.row.config + configForms）
  demo/                预览页的演示数据与展示（fixtures.ts 等）
  main.tsx             组件实验室入口（npm run dev）
index.html             预览页 HTML 入口
playwright.config.ts   E2E 配置（desktop 1440×1000 + iPhone 13 模拟）
vite.config.ts         预览页构建/开发服务器
prompt-rich-ui/
  prompt.md            产出 rich-ui 块的系统提示正文
  references/schema.md 全字段参考
  references/examples.md 示例
locale/{zh,en}.json    插件在市场/插件页的标题与描述
icon.svg               插件图标
cordis.patch.yml       插件挂载点（id: rich-ui-next）
vite.plugin.config.ts  DSH 插件两段构建：宿主 ESM + 客户端 Lazy-CJS
tests/                 core、ui、e2e 测试
scripts/
  showcase.mjs         用真实 demo 截审阅图到 .cache/showcase（需 dev 服务）
  parity.mjs           量测布局/样式到 .cache/parity/measurements.json
  host-smoke.mjs       对隔离 DSH 宿主（127.0.0.1:3189）做冒烟
  browser-check.sh     在 Docker Playwright 镜像里跑 e2e
.github/workflows/
  ci.yml               CI：build + build:plugin + test + npm pack --dry-run
  publish.yml          打 v* 标签后通过 npm OIDC Trusted Publishing 自动构建、测试并发布
docs/                  设计、兼容性、性能等记录（README 里有索引）
```

## 本地预览页（组件实验室）

`npm run dev` 打开 `http://127.0.0.1:4173`，地址栏支持
`?demo=<名称>&theme=light|dark`。当前场景见 `src/main.tsx` 的 `labels`：
`dashboard`、`apps`、`technical`、`films`、`listing`、`calculator`、
`configurator`、`pool`、`primitives`、`diagnostic`。

- 改现有场景：编辑 `src/demo/fixtures.ts`（或 `PrimitiveDemo.tsx` /
  `DiagnosticDemo.tsx`）。
- 新增场景：在 `fixtures.ts` 的 `demos` 里加文档（`DemoName` 会自动包含
  它），再在 `src/main.tsx` 的 `labels` 与渲染分支里接上；需要截图回归就在
  `tests/e2e/` 加用例。
- E2E 快照放在 `tests/e2e/scenarios.spec.ts-snapshots/`（带 `-linux`
  后缀）。更新快照建议用与 CI 一致的容器：先 `npm run dev`，再执行
  `bash scripts/browser-check.sh --update-snapshots`，检查 diff 后再提交。
- `scripts/showcase.mjs`、`scripts/parity.mjs` 也要求 `npm run dev` 已在
  4173 端口运行；产物只写 `.cache/`（不入库）。

## 一次回答是怎么变成 UI 的

### 宿主侧（src/host/index.ts）

- `export const inject = ["systemPrompt", "tools"]`
- `buildSection(hasTool, mode)` 以 `prompt-rich-ui/prompt.md` 为正文拼出
  system prompt 段（`name: "rich-ui:fence"`，order 由 `resolveSectionOrder` 解析：
  优先 `STRUCTURED_OUTPUT`；DSH 0.4+ 无该键时取 `DELIVERABLE_FILE_REFERENCES + 500`，
  缺省 9900）。
- `buildValidateTool()` 返回 `rich_ui_validate` 工具定义：入参
  `document`（完整 JSON 字符串）或 `helpFor`（内联 schema 帮助），
  内部调用 `validateRichSpec`，最多一次返回 8 条带 `$.nodes[i].field`
  路径的错误。
- `buildConfigSchema()` 尝试加载 `@deepseek-ai/schemastery`（从
  `DSH_INSTALL_DIR` 解析）生成设置页 Schema；独立运行/测试时返回
  `undefined`。
- `apply(ctx, config)`：先注册校验工具（失败则 `hasTool=false`），再注册
  prompt 段；返回清理函数。

### 工具可用性与 DSH 0.3.0-rc.3 的 Chat 模式

DSH 0.3.0-rc.3 起 Chat 预设的 `tool-registry-native` 只放行
`web_search` / `web_fetch`，第三方工具会被该预设的工具根过滤掉。但
插件是在根作用域注册 prompt 段的，所以文本必须在每次组装提示词时判断
“这个会话到底能不能调用 `rich_ui_validate`”：

- `systemPrompt.section` 的 `text` 是一个 **provider 函数**
  `(assembly) => string`，`assembly.scope` 是当前会话作用域。
- `toolAvailable(assembly)` 用 `ctx.tools.get("rich_ui_validate",
  assembly.scope)` 判断；投递不到（如 Chat 模式）则返回 `false`，提示词
  变成 “No `rich_ui_validate` tool is registered in this session. Do not
  call it…”，且不再出现 `rich_ui_validate({helpFor:…})` 之类的调用指引。
- `ctx.tools.get` 不存在（老宿主/测试替身）或调用抛错（还没选工具根）时
  退回 `hasTool`，保持旧行为。

沙箱验证记录：标准模式请求 1 轮 4 步（含校验工具调用）；Chat 模式
1 轮 1 步、轨迹里无任何工具调用，rich-ui 仍正常渲染。

### 客户端侧（src/host/client.tsx）

1. `apply(ctx)` 注册 DOM 扫描器（不动宿主组件），并可选地注入
   `sidebarRight`、`slots`（实体详情右侧栏）。
2. 扫描器在 `document.body`（可传 scope）内查找代码块候选：
   `.md-code-block`、`.code-block`、`.code-block-small`，以及
   `[data-code-block-content]` 的父节点。
3. 只处理位于 `[data-chat-flow-kind="assistant-step"]` 内、不是自己渲染
   结果（`[data-rich-ui-root]`）的代码块。
4. `isRichFence(source, body, raw, streaming)` 判定是否认领：
   - banner 语言标签是单个 token（`[a-z0-9+#._-]{1,24}`）时，只有
     `rich-ui` 才认领（普通 `json`/`text` 不抢）；
   - 没有可用标签时（例如 DSH 把未识别语言显示为 “Code block”），只有
     荷载是以 `{` 开头、`version===1` 且 `nodes` 为数组的文档才认领。
5. 解析：`parseFenceResult` 严格 `JSON.parse`（拒绝 `__proto__` 等键），
   上限 256,000 字符；流式中由 `src/host/partial.ts` 只渲染已闭合的前缀。
6. 成功：隐藏原代码块，在它后面挂一个 React 根渲染 `RichResponse`；
   失败（流式结束后仍非法）：渲染 `Diagnostic`，原代码块保留。
7. 清理：DOM 变化用 MutationObserver 重扫；卸载时 unmount、还原原块。

### 交互与动作

- 本地控件状态在 `RichResponse` 里维护；只有 `slider/switch/select/tabs`
  这类声明过的控件可选持久化（`persistence.ts`，key 带 session + 块身份）。
- 动作（`set / toggle / reset / open-entity / close-entity / copy /
  open-url / send-message`）由 `actionHandler(ctx, sessionId)` 处理；
  `send-message` 会序列化成 `[rich-ui-action] {json}` 走
  `ctx.sessions.scope(sessionId).get("conversation").send(text)`，
  会话 id 在挂载时捕获，不在点击时重新取。
- 实体详情默认在页内抽屉；宿主提供 `slots` + `sidebarRightTabs` 时改用
  右侧栏标签页（`entity-tab.tsx`）。

## 安全边界（改动时不要破坏）

- 只接受纯 JSON 声明式文档：没有 `eval`、没有任意 HTML/CSS、没有组件导入。
- `parseRichSpec`/`validateRichSpec` 是唯一权威校验；任何新节点/字段都要
  在 `src/core/schema.ts` 里加校验与上限，不要在前端“宽松解析”。
- 表达式求值必须带上限（`LIMITS` 里的深度、节点数、步数等）。
- 未知字段、重复 id、悬空引用、不支持的 `version` 一律整体拒绝。
- 通知/动作的 payload 不写日志；过大的动作直接丢弃。
- 客户端产物不许有顶层全局泄漏与加载期 DOM 副作用（`src/host/bundle.test.ts`
  门禁）；样式只能通过带 `data-plugin="dsh-rich-ui-next"` 的 `<style>` 注入。

## 常见改动手册

### 新增一个节点类型

以 `type: "foo"` 为例，按顺序改这些地方：

1. `src/core/schema.ts`：在 `RichNode` 联合里加接口（`type: "foo"`），
   并在 `validateRichSpec`（或它调用的 `validateNode`）里加完整校验、
   引用检查与上限。
2. `src/ui/RichResponse.tsx`：在节点分发 `switch` 里加 `case "foo"`，
   渲染新组件（大块放 `src/ui/blocks/Foo.tsx`，样式放对应 CSS）。
3. `src/ui/i18n.ts`：如有用户可见文案，加中英文词条。
4. 提示词与参考：`src/host/index.ts` 的 `SCHEMA_HELP`（加一行 compact
   语法说明）、`prompt-rich-ui/prompt.md`、
   `prompt-rich-ui/references/schema.md`（和示例 `examples.md`）。
5. 测试：`tests/core/schema.test.ts`（校验正/反例）、
   `tests/ui/RichResponse.test.tsx`（渲染与交互）、必要时
   `src/host/tool.test.ts` 的 `helpFor` 检查。
6. 预览页：`src/demo/fixtures.ts` 加一个演示样例，`npm run dev` 肉眼看。

### 新增表达式运算

1. `src/core/schema.ts` 的 `ExprOp` 联合与校验里的 op 白名单/参数个数。
2. `src/core/evaluator.ts` 的求值分支（注意类型转换、除零/NaN 与步数上限）。
3. `SCHEMA_HELP.expr`、`prompt-rich-ui/prompt.md` 的 Ops 列表、参考文档。
4. `tests/core/evaluator.test.ts`、`tests/core/schema.test.ts`。

### 新增动作（RichAction）

1. `src/core/schema.ts` 的 `RichAction` 与动作校验（key/url/表达式/上限）。
2. `src/ui/RichResponse.tsx` 里 `onAction` 的 `switch`。
3. 若需要发给宿主/模型，在 `src/host/client.tsx` 的 `actionHandler`
   加处理（保持 payload 不写日志、长度上限不变）。
4. 提示词里写清楚副作用与参数。
5. 测试：`tests/ui/RichResponse.test.tsx`、`tests/ui/upgrades.test.tsx`。

### 改提示词 / 提示词模式

- 正文只改 `prompt-rich-ui/prompt.md` 与 `references/*`；结构化的一句
  “要不要调用 `rich_ui_validate`”只在 `src/host/index.ts` 的
  `buildSection(hasTool, mode)` 里生成，避免在 `prompt.md` 里写死工具名。
- `tests/core/references.test.ts` 会解析 `examples.md` 里的每个 JSON
  代码块，并检查 `schema.md` 是否列出所有核心节点类型；改参考文档后
  必须跑 `npm test`。
- 三种 `promptMode`：`default`（默认智能启用）、`on-demand`（按需）、
  `off`（不注入提示词，仍保留客户端渲染器）。改 `lead` 文案时同步
  `tests/ui/upgrades.test.tsx` 与 `src/host/tool.test.ts`。
- 提示词有字数预算断言（1250 词以内），改完跑 `npm test` 看
  `src/host/tool.test.ts`。

### 新增/修改设置项

- `PluginConfig` 接口、`buildConfigSchema()` 里的 schemastery 定义、
  `apply()` 里的 `readOption(...)` 读取、`tests/ui/upgrades.test.tsx`
  与 `src/host/tool.test.ts` 的配置测试。
- `readOption` 兼容 Cordis 的配置对象（`.get()`）与普通值，别绕过它。

### 改样式/主题

- 主样式 `src/ui/rich-ui.css`，基础组件样式
  `src/ui/primitives/primitives.css`，配色走 CSS 变量（亮/暗主题由 DSH
  主题切换），不要写死颜色。
- 所有 CSS 会在构建时内联进 `lib/host/client.js`，由插件自己在加载时
  注入 `<style data-plugin="dsh-rich-ui-next">`；不生成独立 CSS 文件。

### 改文案

- 组件内文案：`src/ui/i18n.ts`（中英都要）。
- 插件在市场/插件页的标题、描述：`locale/zh.json`、`locale/en.json`。
- README 与 Release 说明统一用简体中文（`README.en.md` 仅供英文读者）。

### 改 DSH 适配（客户端）

- 客户端 `export const inject = ["sessions"]`；用到宿主服务必须先声明
  或通过 `ctx.inject([...], cb)` 按需注入，否则 DSH 0.3 的 Cordis 会因
  未声明访问而报错。
- 可选能力（`sidebarRight`、`slots`、`sidebarRightTabs`、`configForms`）一律用
  `ctx.inject` + `injected.get(name)` 读取，缺失时降级（页内抽屉/无右侧栏/DOM 兜底）。
- 在 DSH `0.3.0-rc.5+` 上优先通过 `conversation.chat.markdown.fence`（`key: "rich-ui"`）渲染围栏，所有分支包在 `[data-rich-ui-fence-slot]` 中与 DOM 兜底互斥；实体侧栏优先用 `sidebarRight.openTabIn(sessionId, ...)`。
- 构建产物必须保持 `window.__ModuleLoader__.load({ id, factory(require) {
  … return module.exports } })` 形状，外部模块只有
  `react`、`react/jsx-runtime`、`react-dom`、`react-dom/client`
  （由宿主提供）。
- 依赖宿主 DOM 的选择器：
  - 代码块：`.md-code-block` / `.code-block` / `.code-block-small` /
    `[data-code-block-content]` / `[data-code-block-banner]`
  - 消息行：`[data-chat-flow-kind="assistant-step"]`，锚点
    `[data-chat-anchor-key|node-key|flow-key]`
  - 流式中：`[data-streaming]`
  宿主改版后先用浏览器在真实会话里确认这些选择器还在，再改
  `src/host/client.tsx`。

## 测试地图

| 命令 | 覆盖 |
| --- | --- |
| `npm test` | `tests/core`（schema/evaluator/references）、`tests/ui`（渲染/实体栏/持久化/升级回归）、`src/host`（宿主工具、客户端、流式、bundle 门禁） |
| `npm run test:e2e` | Playwright 对 `npm run dev` 的预览页做桌面+移动端行为/截图测试（先 `npx playwright install chromium`） |
| `npm run test:browser` | 在 Docker 的 Playwright 镜像里跑 e2e（`scripts/browser-check.sh`） |
| `npm run check` | 上述全部 + 两段构建 |
| `npm run format:check` | Prettier 检查；自动修复用 `npm run format` |
| `scripts/host-smoke.mjs` | 对隔离的 DSH 宿主做冒烟（需已准备好的 `.cache/isolated-host` 证据） |
| `.github/workflows/ci.yml` | push/PR 时跑 `npm ci`、build、build:plugin、test、`npm pack --dry-run` |

几个容易误判的点：

- 测试输出里的 `Error: observer failed` 是 `src/host/client.test.tsx`
  故意构造的 `BrokenObserver` 用例，不是失败。
- `src/host/bundle.test.ts` 会检查客户端产物的 Lazy-CJS 包装、样式注入、
  无顶层泄漏，改 `vite.plugin.config.ts` 后一定要跑。

### 在真实 DSH 里手工验证

1. 构建：`npm run build:plugin`
2. 安装到桌面 profile（见下节“桌面端升级”）。
3. 重启 DeepSeek Harness，插件页确认版本号与“运行中”。
4. 标准模式发一条 rich-ui 请求（例如三种水果 KPI + 条形图）：应渲染
   KPI 卡 + 图表；“轨迹”里能看到 `rich_ui_validate` 调用。
5. Chat 模式发同一条请求：应仍能渲染，但“轨迹”只有 1 条助手消息、
   无任何工具调用（说明没有让模型调用被隐藏的校验工具）。

## 发布流程

仓库规则：**每次发版，GitHub（main + tag + Release）与 npm 必须同步**。

1. 改完代码，跑 `npm run build && npm run build:plugin && npm test`。
2. 升版本号：`package.json`，以及 `package-lock.json` 的顶层 `version`
   与 `packages[""].version`（两处都要改，保持一致），
   README 有特性变化时同步更新。
3. 提交并推送：`git add -A && git commit -m "x.y.z: …" && git push origin main`
4. 打 tag 并推送：`git tag -a vX.Y.Z -m "…" && git push origin vX.Y.Z`（会自动触发 `.github/workflows/publish.yml` 通过 npm OIDC Trusted Publishing 执行校验、构建、测试并发布到 npm）。
5. 创建 GitHub Release：`gh release create vX.Y.Z --title '…' --notes-file /tmp/notes.md`
6. 如需本地手动核对包内容：`npm pack --dry-run`，确认包含 `lib/host/*`、`prompt-rich-ui`、
   `locale`、`cordis.patch.yml`、README、LICENSE。
7. 若自动发布未启用或需要手动发布 npm：`npm publish`。有几件事要注意：
   - 可能需要浏览器二次验证（会打印 `https://www.npmjs.com/auth/cli/...`，
     在浏览器里批准；在 TTY 里按回车会自动打开）。
   - npm 12 有个坑：发布中途验证没走完，会留下 “Cannot publish over
     previously staged version X” 的占用版本号（`npm stage list` 看不到），
     只能升一个补丁号重发；而且被卡住的版本之后可能又出现在 registry，
     导致两个版本都在。遇到就如实记录，并给两个版本都补齐 GitHub tag/Release。
   - 发布后 `npm view 包名 versions` / `dist-tags` 确认可见（CDN 可能有几分钟延迟）。

### 桌面端升级（本机）

- `~/.dsh/profiles/desktop/package.json` 的 `dependencies` 写精确版本
  （格式如 `"dsh-rich-ui-next": "x.y.z"`，填当前要装的版本号），并在
  `dsh.profile.bundles` 里保留
  `dsh-rich-ui-next`。
- 在 `~/.dsh/profiles/desktop` 下用应用内置 pnpm 安装（系统 node 可以）：
  ```bash
  node '/Applications/DeepSeek Harness.app/Contents/Resources/runtime/primary-runtime/dependencies/pnpm/bin/pnpm.mjs' install
  ```
  pnpm 会自动把新版本写进 `pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude`。
- 重启 DeepSeek Harness，在「插件 → 已安装 → 富交互视图 (Rich UI Next)」
  确认版本号与“运行中（共 1 个 · 1 运行中）”，再按上一节发真实消息验证。

## 排错

- **插件页没有版本/设置项**：`Config` 没生成。检查宿主进程能否解析
  `@deepseek-ai/schemastery`（`DSH_INSTALL_DIR`），以及 `buildConfigSchema`
  的 try/catch 是否吞了错（可临时在 catch 里打印）。
- **插件不加载**：先在隔离的 Web 宿主里看 browser console 与
  `/plugins/??<id>/client.js&rev=…` 是否 404；确认 `package.json` 的
  `exports["./client"]`、`dsh.client.platform: "web"` 与 Lazy-CJS 包装都对。
- **fence 没渲染**：在真实会话里看该代码块是否有
  `[data-chat-flow-kind="assistant-step"]` 祖先、banner 标签是什么、
  内容是否能通过 `validateRichSpec`。把真实 DOM 片段贴进
  `src/host/client.test.tsx` 里做回归。
- **Chat 模式提示词又提到校验工具**：确认 `ctx.tools.get(name, scope)`
  在新宿主里仍然按作用域过滤（读 DSH 的 `tool-registry-native` 与
  `dsh-tools` 的 `get(name, scope)`）；不要在 `prompt.md` 里写死工具名。
- **样式不生效**：检查注入的 `<style data-plugin="dsh-rich-ui-next">`
  是否存在；旧样式由客户端加载时替换（同 `data-plugin` 查询后 remove）。
- **测试与构建不一致**：`npm run build` 是 `tsc --noEmit && vite build`；
  插件产物用 `build:plugin` 单独构建，别只跑前者就去装桌面端。

## 相关文档

- 本文与 [DSH-INTEGRATION.md](./DSH-INTEGRATION.md) 是当前维护入口，以下
  设计/对齐文档来自上游或早期版本（多为英文/俄文），部分数字和结论未随
  最新版本更新；与代码冲突时以源码和这两篇为准。
- [DSH-INTEGRATION.md](./DSH-INTEGRATION.md)：宿主/客户端接口契约、0.3.0-rc.3 改动
- [QUALITY.md](./QUALITY.md)、[PERFORMANCE.md](./PERFORMANCE.md)：质量与性能记录
- [ROADMAP.md](./ROADMAP.md)、[PARITY.md](./PARITY.md)：历史计划与对齐记录
- [COMPROMISES.md](./COMPROMISES.md)：已知取舍
- [CODEX-NOTES.md](./CODEX-NOTES.md)：提示词设计参考
