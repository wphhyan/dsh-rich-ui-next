# DSH 集成契约（dsh-rich-ui-next）

本文记录插件与 DeepSeek Harness（DSH）之间的接口，对应当前验证目标
**DSH `0.3.0-rc.5` & `0.4.0-rc.1` / `0.4.x`**（`0.3.0-rc.5` 桌面端实测；`0.4.0-rc.1` 源码契约核对：`cordis 4.3.0`、`schemastery 3.21.0`、`react ^19.3.1`；CLI/Web 同样适用）。
改适配前先读本文与 [DEVELOPMENT.md](./DEVELOPMENT.md)。

## 定位

这是一个 out-of-tree Cordis bundle，不修改 Harness 源码：一个包同时导出
Node 宿主插件和浏览器客户端插件，通过 `cordis.patch.yml` 挂到自己的 id
`rich-ui-next` 下，避免与旧版 `@kyoukisu/dsh-rich-ui` 冲突。

## package.json 契约

```json
{
  "name": "dsh-rich-ui-next",
  "type": "module",
  "main": "lib/host/index.js",
  "exports": {
    ".": "./lib/host/index.js",
    "./client": "./lib/host/client.js",
    "./locale/*.json": "./locale/*.json",
    "./icon": "./icon.svg",
    "./package.json": "./package.json"
  },
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": { "platform": "web" }
  },
  "engines": { "dsh": ">=0.2.2-rc.1 <0.5.0", "node": ">=22.19.0" }
}
```

- `./client` 是客户端入口；宿主按 `dsh.client.platform` 选 `web`。
- `dsh.client` 里不写 `inject`（那是宿主侧收集依赖，不是浏览器注入）。
- `files` 必须包含 `lib/host/index.js`、`lib/host/client.js`、
  `cordis.patch.yml`、`icon.svg`、`locale/*.json`、`prompt-rich-ui`、
  README 与 LICENSE；`prompt-rich-ui` 不能漏（运行时要读 `prompt.md`，
  并引用 `references/*.md`）。

## 宿主插件（src/host/index.ts → lib/host/index.js）

导出：`name = "dsh-rich-ui-next"`、`inject = ["systemPrompt", "tools"]`、
`Config`（可能为 `undefined`）、`apply(ctx, config)`。

### 系统提示段

- 名称 `rich-ui:fence`，order 由 `resolveSectionOrder(ctx.systemPrompt)` 解析：
  - DSH `0.2.2` / `0.3.x`：取 `getSectionOrder("STRUCTURED_OUTPUT")`（`9900`）。
  - DSH `0.4.0+`（已移除 `STRUCTURED_OUTPUT`）：取 `getSectionOrder("DELIVERABLE_FILE_REFERENCES") + 500`（`9500`，位于可复用指令之后、`HARNESS_SOURCE` `10000` 之前）。
  - 宿主/测试替身无 `getSectionOrder` 或未定义上述键时回退 `9900`。
  - `interpolate: false`。
- `text` 是 **assembly provider**：`(assembly) => buildSection(hasTool,
  mode)`。每次组装时现算，而不是注册时写死。
- 正文来自 `prompt-rich-ui/prompt.md`，再加 `lead`（由 `promptMode` 决定）、
  参考文件路径与“是否可用校验工具”的说明行。

### 工具可用性（0.3.0-rc.3 的关键点）

DSH 0.3.0-rc.3 的 Chat 预设配置为
`tool-registry-native.allow = [web_search, web_fetch]`，所以在 Chat 会话里
`rich_ui_validate` 虽然全局注册了，却不会被该会话的工具根解析到。

插件用 `ctx.tools.get("rich_ui_validate", assembly.scope)` 判断当前作用域
是否可用：

- 返回非 `undefined` → 提示词写入 “The host registers the
  `rich_ui_validate` tool in this session. Call it once with the exact
  document…” 以及 `helpFor` 指引。
- 返回 `undefined`（Chat 等受限模式）→ 写入 “No `rich_ui_validate` tool
  is registered in this session. Do not call it…” 且不出现任何
  `rich_ui_validate({helpFor:…})` 文本。
- `ctx.tools.get` 不存在或抛错（老宿主、未选工具根的注册表展示）→
  退回 `hasTool`（工具注册是否成功）。

因此 `prompt-rich-ui/prompt.md` **不要写死**工具名或调用步骤；那部分
文本只放在 `buildSection` 的可用性分支里。

### `rich_ui_validate` 工具

- 入参：`document`（完整 JSON 字符串，≤256000 字符）或 `helpFor`
  （`chart|table|stat|controls|entities|expr|layout|media`）。
- 输出：`{valid:true,title?,nodes,entities}` 或
  `{valid:false,error,errors?}`；`helpFor` 返回 `{valid:true,help}`。
- `timeoutMs: 5000`，`isConcurrencySafe: () => true`，支持
  `presentCall/presentResult`。
- 校验逻辑就是 `validateRichSpec`（与客户端渲染前同一套），不接触会话。
- `config.validateTool === false` 时不注册；`config.promptMode === "off"`
  时不注册提示段（客户端渲染仍工作）。

### 配置 Schema

`buildConfigSchema()` 用 `createRequire(import.meta.url)` 从
`DSH_INSTALL_DIR`（若设置）解析 `@deepseek-ai/schemastery`，返回
`z.object({ promptMode, validateTool })`；宿主未提供 schemastery 时返回
`undefined`（设置页就没有类型化控件）。`apply` 用 `readOption` 兼容
Cordis 配置对象（`.get()`）与普通值。

## 客户端插件（src/host/client.tsx → lib/host/client.js）

导出：`name`、`inject = ["sessions"]`、`apply(ctx)`（返回清理函数）。

### 客户端产物协议（Lazy-CJS）

`vite.plugin.config.ts` 把浏览器 bundle 包成：

```js
window.__ModuleLoader__.load({
  id: "dsh-rich-ui-next",
  factory: (require) => { /* "use strict"; var module/exports; … return module.exports */ },
});
```

约束：

- 顶层不泄漏任何全局变量；`factory` 内先注入
  `<style data-plugin="dsh-rich-ui-next">`（替换同 id 旧样式）。
- 外部依赖只有 `react`、`react/jsx-runtime`、`react-dom`、
  `react-dom/client`，由 DSH 模块表提供；其余（lucide 图标等）全部打进
  `client.js`。
- 产物不生成独立 CSS 文件（CSS 字符串内联在 JS 里）。
- `src/host/bundle.test.ts` 对这些点有自动门禁。

### 注入与可选服务

- `sessions` 在模块 `inject` 里声明，直接 `ctx.sessions…` 使用。
- 可选能力一律按需注入：
  - `ctx.inject(["sidebarRight"], cb)` → `injected.get("sidebarRight")`
    得到右侧栏控制器（优先调用会话级 `openTabIn(sessionId, kind, { params })`，失败或缺失时回退到 `openTab(kind, { params })`）。
  - `ctx.inject(["slots"], cb)` → `injected.get("slots")` 注册
    `conversation.chat.markdown.fence`（`key: "rich-ui"`、`id: "dsh-rich-ui-next/fence"`，原生围栏 HOC 层，见下节）、
    `sidebar.right.pane.tab` / `sidebar.right.pane.tab.title`
    （`slots.inject(name, fn)` + `slots.register({name,key,inject}, comp)`），
    以及 `plugins.row.config`（`key: "dsh-rich-ui-next#rich-ui-next"`，
    用于 DSH 0.3 插件详情页的 `promptMode` / `validateTool` 配置表单）。
  - `ctx.inject(["configForms"], cb)` → 可选读取 `configForms.get("rich-ui-next")`，
    作为宿主未直接传入 `props.form` 时的实时配置表单回退。
  - `ctx.inject(["sidebarRightTabs"], cb)` → 注册实体标签类型
    `{ id, kind, keepMounted, title }`。
- 缺任何一个都降级为页内抽屉/无右侧栏，不抛错。

### 原生围栏渲染槽（`conversation.chat.markdown.fence`，DSH 0.3.0-rc.5+）

DSH `0.3.0-rc.5` 在聊天视图中提供了 `conversation.chat.markdown.fence`（`kind: 'hoc'`、`scope: 'session'`，`entryKey: fence.lang`）：

- 注册入口：`src/host/fence-slot.tsx` 的 `installFenceSlot()`，选项为
  `{ name: "conversation.chat.markdown.fence", key: "rich-ui", id: "dsh-rich-ui-next/fence", inject: (sessionId) => ({ sessionId }) }`。
- **与 DOM 兜底互斥**：所有渲染分支（包括流式未完成时透传的 `children`、推理块回退与异常边界回退）都包裹在 `[data-rich-ui-fence-slot]` 内；`installDomRenderer` 的 `own` 选择器同时排除 `[data-rich-ui-root], [data-rich-ui-fence-slot]`，避免重复渲染或隐藏宿主围栏。
- **推理块排除**：位于 `[data-variant="think"]` 或 `[data-chat-group-part="reasoning"]` 内的围栏直接透传 `children`，不渲染交互卡片。
- **React 18 / 19 兼容**：流式预览态通过 ref 的 `setAttribute("inert", "")` / `removeAttribute("inert")` 切换 `inert`，避免 React 18（单测）与 React 19（宿主运行时）的 JSX prop 差异。
- **动作与持久化**：复用 `actionHandler(ctx, sessionId)` 与 `contentPersistenceKey(code, sessionId)`；实体详情打开优先调用 `sidebarRight.openTabIn(sessionId, ...)`。

### DOM 渲染（老宿主与无语言标签围栏兜底）

- 候选代码块：`.md-code-block, .code-block, .code-block-small`，以及
  `[data-code-block-content]` 的父元素。
- 只认 `[data-chat-flow-kind="assistant-step"]` 内的块，跳过
  `[data-rich-ui-root], [data-rich-ui-fence-slot]` 内部。
- 语言标签来自 `[data-code-block-banner]`（DSH 0.3 是
  `<div data-code-block-banner><div …>{lang}</div>…`），或没有 banner
  时取非 body 的直属子元素文本。
- 语言是单个 token 时只有 `rich-ui` 才认领（德语界面 `"Codeblock"` 与
  `"code"` 视为通用标题）；标签为空/非 token（如未识别
  语言显示的 “Code block”）时按荷载形状判断：`{` 开头、
  `version === 1` 且 `nodes` 为数组。
- 流式（`[data-streaming]` 祖先）时用 `src/host/partial.ts` 只渲染已闭合
  的完整节点；文档未完成前保留原生代码块。
- 失败处理：流式结束仍非法 → 渲染 `Diagnostic` 并把原代码块还原；
  重复失败且文本不变不重建（防闪烁循环）。
- 卸载/清理：MutationObserver 断开，unmount 所有根，恢复 `hidden`。

### 会话与动作

- 会话归属优先取代码块最近的 `data-conversation-session` 祖先属性（`fenceSessionId`），
  保证分屏/嵌入会话路由到自身；找不到时回退到主视图会话
  （`retainedBy.mainView > 0` 的 id）。
- `actionHandler(ctx, sessionId)` 在挂载时捕获会话 id，动作触发时
  `ctx.sessions.scope(sessionId)?.get("conversation")?.send(text)`；
  text 为 `[rich-ui-action] {json}`，超 32000 字符或解析失败则丢弃。
- 持久化只用 `sessionStorage`（标签页内有效），key 前缀
  `dsh-rich-ui:state:v1:`，包含 session + 块指纹；只持久化声明的
  `slider/switch/select/tabs`，输入类/未绑定状态不写。

## 安全与上限（摘要）

- 严格 JSON，无 `eval`/HTML/任意 CSS；`JSON.parse` reviver 拒绝
  `__proto__`、`constructor`、`prototype`。
- 文档 ≤256,000 字符；`LIMITS`：深度 48、值 20000、节点 1000、
  表达式深度 24 / 节点 256、字符串 16384、数组 1000、状态键 128、
  求值步数 2048。
- 表达式只有白名单运算符（`ExprOp`）；求值有步数与深度上限。
- 非法文档绝不“修复后渲染”：原样保留代码块并显示诊断。

## 版本兼容

- DSH 0.4.0-rc.1 / 0.4.x：已核对 `@deepseek-ai/dsh@0.4.0-rc.1` 变更与源码契约——放宽 `engines.dsh` 至 `>=0.2.2-rc.1 <0.5.0`；`dsh-system-prompt` 移除 `STRUCTURED_OUTPUT` 后通过 `resolveSectionOrder` 回退到 `DELIVERABLE_FILE_REFERENCES + 500`（`9500`）；未使用点号关联服务键（`remote.*` / `connection.authentication` / `uiSession.*`）、`ctx.timer` 或已移除的正文宽度变量（`--dsh-chat-content-width` / `--dsh-composer-card-max-width`，`.rich-ui` 已使用 `width: 100%`）；`conversation.chat.markdown.fence`、`plugins.row.config`、`sidebarRight.openTabIn`、`dsh-tools`、`dsh-client-modules` 与 `schemastery 3.21.0` 契约均保持兼容。
- DSH 0.3.x：`systemPrompt.section` 的 provider 形式可用；
  `tools.get(name, scope)` 按作用域过滤（已在 0.3.0-rc.3 / 0.3.0-rc.4 / 0.3.0-rc.5 实测）。
  老宿主没有 `tools.get` 或尚无工具根时回退为“工具可用”。
- DSH 0.3.0-rc.5：原生支持 `conversation.chat.markdown.fence` 围栏 HOC
  槽与 `sidebarRight.openTabIn`（均已在客户端按可选能力接入，兼容老版本
  与无语言标签代码块）。
- DSH 0.3.0-rc.3：Chat 预设只放行 `web_search`/`web_fetch`，按上文
  作用域判断处理（实测：标准模式 1 轮 4 步含校验调用；Chat 模式 1 轮
  1 步、轨迹无工具调用，rich-ui 仍渲染）。

## 构建命令

```bash
npx tsc --noEmit
npx vite build --config vite.plugin.config.ts --mode host-node  # lib/host/index.js
npx vite build --config vite.plugin.config.ts                   # lib/host/client.js
npx vitest run src/host/client.test.tsx
```

构建前置：Node 22.19+（或 24），devDependencies 里的 TypeScript、Vite、
React/ReactDOM、jsdom、Vitest、Playwright。运行时零 npm 依赖。
