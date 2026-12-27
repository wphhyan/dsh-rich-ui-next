[中文](README.md) | English

# dsh-rich-ui-next

[![npm](https://img.shields.io/npm/v/dsh-rich-ui-next?label=npm&color=cb3837)](https://www.npmjs.com/package/dsh-rich-ui-next)
[![CI](https://github.com/wphhyan/dsh-rich-ui-next/actions/workflows/ci.yml/badge.svg)](https://github.com/wphhyan/dsh-rich-ui-next/actions/workflows/ci.yml)
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](https://github.com/the-shop/mitnc/blob/main/LICENSE)

ChatGPT-style rich interactive answers inside **DeepSeek Harness (DSH)**: entity panels, KPI cards, charts, tables, layers, and local controls.

This project is an actively maintained fork of [kyoukisu/dsh-rich-ui](https://github.com/kyoukisu/dsh-rich-ui) (`v0.6.2`, MIT License), updated to support **DeepSeek Harness `0.3.x` / `0.4.x`** and future improvements.

---

## Highlights

- **DSH 0.2.2-rc.1 ~ 0.4.x Compatible (verified on 0.3.0-rc.5 and 0.4.0-rc.1)**: Supports DeepSeek Harness `>=0.2.2-rc.1 <0.5.0` (targeting `0.3.x` / `0.4.x`) with zero runtime npm dependencies, plugin icon, localized metadata, and a dedicated configuration page under **Plugins** in the sidebar (`promptMode`: default / on-demand / off, `validateTool` toggle). On DSH `0.3.0-rc.5+` and `0.4.x`, `rich-ui` fences render natively through the `conversation.chat.markdown.fence` slot and entity tabs target the owning session with `sidebarRight.openTabIn`, while keeping the DOM fallback for older hosts and unlabelled fences.
- **DSH 0.3.x Chat Mode Compatible (tool isolation verified on 0.3.0-rc.4 / 0.3.0-rc.5)**: The prompt resolves against the session's actual tool root, so restricted modes such as Chat (which only expose web tools) never tell the model to call the hidden `rich_ui_validate` tool. Because pre-emit validation is unavailable in that mode, an occasional invalid JSON block falls back to a diagnostic card while keeping the raw JSON visible.
- **Fast Core & Streaming**: Fast-path `evaluate()` for scalars and trusted parsed specs, `WeakMap`-cached state persistence, single-pass optimistic streaming preview, and strict Lazy-CJS / HMR style isolation.
- **Multi-Error Validation & In-Memory Help**: `rich_ui_validate` collects up to 8 path-annotated errors per pass and supports `helpFor` lookups without reading files outside the workspace.
- **Rich Interactive Blocks**: Searchable entity lists & right-sidebar tabs, KPI metrics, interactive charts (bar, horizontal-bar, line, area, donut and scatter, supporting `zeroBaseline`, series toggles and one-click SVG copy), sortable/filterable/collapsible tables with Markdown & CSV copy, `accordion` & `timeline` blocks, multi-language highlighted code blocks with word-wrap toggle, click-to-zoom image lightboxes, and local calculators (`if`, `coalesce`, `clamp`, `fixed`, date comparisons).
- **Bilingual & Dark-Mode Ready**: Automatic Chinese / English UI localization and full DSH light/dark theme integration.
- **Safe by Design**: Strict JSON only — no `eval`, no prototype pollution, and credential state-key guards.

---

## Installation

### Desktop App (Recommended)

Starting with DSH 0.3, the `desktop` profile is managed exclusively by the Electron app:

1. Open **Plugins** in the sidebar
2. Click **+ Add plugin** and enter `dsh-rich-ui-next` (recommended so DSH can detect updates and upgrade in place; `github:wphhyan/dsh-rich-ui-next` also works, though Git sources cannot use the in-app version list updater)
3. Restart DeepSeek Harness if the plugin does not activate immediately

### Web / CLI Profile

```bash
dsh plugin --profile web add dsh-rich-ui-next
```

Or from GitHub:

```bash
dsh plugin --profile web add github:wphhyan/dsh-rich-ui-next
```

> `dsh plugin add` only runs `pnpm add`. After installing, enable the plugin in **Plugins → Installed** in the Web UI (or add it to `dsh.profile.bundles`).

---

## Configuration

Open the plugin configuration page in DeepSeek Harness:

**Sidebar → Plugins → Installed → Rich UI Next → Included components → Configure**

- **`promptMode`**:
  - `default`: smart auto-enable (recommended)
  - `on-demand`: only inject when asked for cards, charts, or comparisons (saves tokens)
  - `off`: disable prompt injection while keeping the client renderer active
- **`validateTool`**: register `rich_ui_validate` so the model can check and fix schema errors before replying.

If hot reload (HMR) is disabled, restart DeepSeek Harness after saving for changes to take effect.

---

## Development

Requires Node.js `>=22.19.0` (for local development and builds only; DSH 0.3 Desktop bundles its own runtime):

```bash
git clone https://github.com/wphhyan/dsh-rich-ui-next.git
cd dsh-rich-ui-next
npm ci

# Local component playground
npm run dev

# Type-check + playground build
npm run build

# Build host & client plugin bundles
npm run build:plugin

# Run unit tests
npm test
```

## Documentation

- [Development Guide](docs/DEVELOPMENT.md) (Chinese): directory map, data flow, how-to-change recipes, test map and release process
- [DSH Integration Contract](docs/DSH-INTEGRATION.md): host/client interfaces, Chat-mode adaptation and plugin config page slot
- [Quality Baseline](docs/QUALITY.md) · [Roadmap](docs/ROADMAP.md) · [Parity Notes](docs/PARITY.md) · [Known Compromises](docs/COMPROMISES.md)
- [Contributing](CONTRIBUTING.md): contribution checklist and repository constraints

---

## Credits & License

- Upstream project: [kyoukisu/dsh-rich-ui](https://github.com/kyoukisu/dsh-rich-ui) (MIT License)
- Licensed under the [MITNC-1.0](LICENSE) (MIT + No Claude).
