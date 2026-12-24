# 贡献指南

感谢你关注并参与 `dsh-rich-ui-next` 的开发与维护！

## 文档与发版语言规范

- 仓库首页自述（`README.md`）与 GitHub Release / 更新日志**统一使用简体中文**；英文版放在 `README.en.md` 并在顶部互链。
- 命令、文件路径、包名、API 名称与版本号保持原样，不翻译。

## 本地验证清单

提交 PR 或发版前，请确保以下命令全部通过：

```bash
npm run format:check
npm run build
npm run build:plugin
npm test
npm pack --dry-run
```

浏览器端到端测试（含视觉回归基线）在 Linux 环境下通过 `npm run test:e2e` 运行；CI 会自动执行并校验所有检查项。

目录结构、数据流、常见改动步骤和发布流程见 [开发指南](docs/DEVELOPMENT.md)。

## 约束红线

- 客户端与宿主包必须保持**零运行时 npm 依赖**（`lucide-react`、`react`、`react-dom` 仅放 `devDependencies` / 可选 `peerDependencies`）。
- 浏览器产物 `lib/host/client.js` 必须满足 DSH Lazy-CJS 协议：零顶层全局变量泄漏、零模块加载期 DOM 副作用、样式标签带 `data-plugin="dsh-rich-ui-next"`（由 `src/host/bundle.test.ts` 自动门禁）。
- Schema 与表达式求值严格保持纯 JSON 声明式边界，禁止 `eval`、任意 HTML/CSS 注入或原型污染键。
