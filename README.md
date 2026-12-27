中文 | [English](README.en.md)

# dsh-rich-ui-next

[![npm](https://img.shields.io/npm/v/dsh-rich-ui-next?label=npm&color=cb3837)](https://www.npmjs.com/package/dsh-rich-ui-next)
[![CI](https://github.com/wphhyan/dsh-rich-ui-next/actions/workflows/ci.yml/badge.svg)](https://github.com/wphhyan/dsh-rich-ui-next/actions/workflows/ci.yml)
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](https://github.com/the-shop/mitnc/blob/main/LICENSE)

为 **DeepSeek Harness (DSH)** 提供富文本交互回答体验的插件：在对话中直接渲染实体详情面板、KPI 指标卡、图表、表格、多标签/层级视图以及本地交互控件。

本项目基于 [kyoukisu/dsh-rich-ui](https://github.com/kyoukisu/dsh-rich-ui)（`v0.6.2`，MIT 协议）创建并持续维护，重点适配 **DeepSeek Harness `0.3.x` / `0.4.x`** 及后续版本，并持续进行体验与功能优化。

---

## 核心特性

- **兼容 DSH 0.2.2-rc.1 ~ 0.4.x（已验证 0.3.0-rc.5 与 0.4.0-rc.1）**：支持 DeepSeek Harness `>=0.2.2-rc.1 <0.5.0`（重点适配 `0.3.x` / `0.4.x`），零运行时 npm 依赖，自带插件图标、中文市场介绍与侧边栏「插件」详情配置页（支持 `promptMode` 默认/按需/关闭提示词模式与 `validateTool` 开关）。在 DSH `0.3.0-rc.5+` 与 `0.4.x` 中优先通过原生 `conversation.chat.markdown.fence` slot 渲染 `rich-ui` 代码块，并使用会话级 `sidebarRight.openTabIn`，同时保留 DOM 扫描兜底以兼容更早版本与无语言标签围栏。
- **DSH 0.3.x Chat 模式兼容（0.3.0-rc.4 / 0.3.0-rc.5 工具隔离已验证）**：提示词按会话实际可用的工具根解析；在 Chat 模式等只开放部分工具的场景下，不会要求模型调用被隐藏的 `rich_ui_validate`。由于该模式下宿主屏蔽了预校验工具，若模型偶发输出不合法 JSON，页面会展示诊断卡并保留原始 JSON，不影响其余正文。
- **高性能内核与流式预览**：`evaluate()` 标量与可信表达式零重解析快路径、持久化 `WeakMap` 缓存、流式单次乐观校验与按前缀签名防闪烁渲染。
- **多错误 Schema 校验与免读盘帮助**：`rich_ui_validate` 单次最多汇总 8 条带 `$.nodes[i].field` 路径的诊断错误，支持 `helpFor` 内存查表，避免触发工作区外读盘审批。
- **丰富的组件与交互体验**：实体卡片（支持本地搜索）与右侧栏详情页（Entity Tab）、KPI 指标板、交互图表（柱状 / 水平条形图 / 折线 / 面积 / 环形 / 散点，支持 `zeroBaseline`、多系列图例开关与一键复制 SVG）、可排序/筛选/折叠/一键复制 Markdown & CSV 的表格、`accordion` 折叠面板、`timeline` 时间轴、多语言语法高亮与自动换行代码块、可点击放大灯箱的图片画廊与本地计算器（支持 `if`/`coalesce`/`clamp`/`fixed` 与日期比较）。
- **中英双语 & 暗黑主题**：全量界面文案自动适配简体中文 / English，深度桥接 DSH 亮/暗主题。
- **安全可控**：纯 JSON 声明式渲染，拒绝 `eval`、原型污染键与凭证钓鱼状态键。

---

## 安装方式

### 1. DeepSeek Harness 桌面端（推荐）

DSH 0.3 起，`desktop` profile 由桌面应用独占管理，请直接在客户端中安装：

1. 打开左侧栏 **插件**
2. 点击 **+ 添加插件**，输入包名：`dsh-rich-ui-next`（推荐用 npm 包名安装，后续可在插件页直接检测并一键更新；也支持 GitHub 地址 `github:wphhyan/dsh-rich-ui-next`，但 Git 来源不支持插件页版本列表更新）
3. 安装完成后重启 DeepSeek Harness 客户端使其生效

### 2. Web / CLI 模式

在终端中运行：

```bash
dsh plugin --profile web add dsh-rich-ui-next
```

或从 GitHub 安装：

```bash
dsh plugin --profile web add github:wphhyan/dsh-rich-ui-next
```

> `dsh plugin add` 仅执行 `pnpm add`，安装后需在 Web 端 **插件 → 已安装** 中手动启用（或将其加入 `dsh.profile.bundles`）。

---

## 配置说明

在 DeepSeek Harness 中打开配置页的路径为：

**左侧栏「插件」→「已安装」→「富交互视图 (Rich UI Next)」→「包含的组件」→ 点击「配置」**

- **`promptMode`（提示词注入模式）**：
  - `default`：默认智能启用（推荐）
  - `on-demand`：按需触发，仅在要求卡片/图表/对比时启用，更省 Token
  - `off`：关闭提示词注入，仅保留客户端渲染器
- **`validateTool`（预校验工具开关）**：控制是否注册 `rich_ui_validate`，帮助模型在输出前校验并修正 Schema 错误。

未开启热重载（HMR）时，保存配置后需重启 DeepSeek Harness 使其生效。

---

## 文档导航

- **[开发指南](docs/DEVELOPMENT.md)**：改项目先看这个。包含目录地图、一次回答的数据流、常见改动该动哪里（节点 / 表达式 / 动作 / 设置 / 样式 / 文案 / DSH 适配）、测试地图、发布与桌面端升级流程。
- **[DSH 集成契约](docs/DSH-INTEGRATION.md)**：宿主插件与客户端插件对 DSH `0.3.0-rc.5` / `0.4.0-rc.1` 的接口约定、系统提示段顺序回退、原生 `conversation.chat.markdown.fence` slot 与 DOM 兜底互斥机制、Chat 模式工具可用性判断、插件配置页 slot、Lazy-CJS 产物协议与安全上限。
- **[贡献指南](CONTRIBUTING.md)**：文档与发版语言规范、本地验证清单、约束红线。
- **[质量契约](docs/QUALITY.md)**：验收场景、门禁与当前未完成项；**[性能记录](docs/PERFORMANCE.md)**：0.5.6 历史实测（之后未重测）。
- **[对齐记录](docs/PARITY.md)**、**[路线图](docs/ROADMAP.md)**、**[取舍记录](docs/COMPROMISES.md)**：参考产品对齐矩阵与已知取舍（部分为历史记录，最新核对见各文档头部）。
- 设计笔记（多为历史英文/俄文记录）：[CODEX-NOTES](docs/CODEX-NOTES.md)、[REFERENCE-OBSERVATIONS](docs/REFERENCE-OBSERVATIONS.md)、[MEDIA-LAYOUT-PLAN](docs/MEDIA-LAYOUT-PLAN.md)、[PARITY-MEASUREMENTS](docs/PARITY-MEASUREMENTS.md)、[VISUAL-PARITY-PROCESS](docs/VISUAL-PARITY-PROCESS.md)。

---

## 本地开发与验证

需要 Node.js `>=22.19.0`（仅本地开发构建需要；DSH 0.3 桌面端自带运行时）：

```bash
git clone https://github.com/wphhyan/dsh-rich-ui-next.git
cd dsh-rich-ui-next
npm ci

# 启动本地组件预览页
npm run dev

# 类型检查 + 预览页构建
npm run build

# 构建 DSH 宿主与客户端插件产物（lib/host/）
npm run build:plugin

# 运行单元测试
npm test
```

完整命令说明、改动手册与验证步骤见 [开发指南](docs/DEVELOPMENT.md)。

---

## 致谢与协议

- 原项目：[kyoukisu/dsh-rich-ui](https://github.com/kyoukisu/dsh-rich-ui)（MIT License）
- 本项目采用 [MITNC-1.0](LICENSE)（MIT + No Claude）许可发布。
