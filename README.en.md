[中文](README.md) | English

# dsh-rich-ui-next

[![npm](https://img.shields.io/npm/v/dsh-rich-ui-next?label=npm&color=cb3837)](https://www.npmjs.com/package/dsh-rich-ui-next)
[![license](https://img.shields.io/github/license/wphhyan/dsh-rich-ui-next)](LICENSE)

ChatGPT-style rich interactive answers inside **DeepSeek Harness (DSH)**: entity panels, KPI cards, charts, tables, layers, and local controls.

This project is an actively maintained fork of [kyoukisu/dsh-rich-ui](https://github.com/kyoukisu/dsh-rich-ui) (`v0.6.2`, MIT License), updated to support **DeepSeek Harness `0.3.x`** and future improvements.

---

## Highlights

- **DSH 0.3+ Ready**: Compatible with DeepSeek Harness `>=0.2.2-rc.1 <0.4.0` (verified against `0.3.0-rc.1`).
- **Rich UI Components**: Entity cards & native right-sidebar Entity Tab, KPI metrics, charts, sortable/filterable tables, code blocks, galleries, tabs/layers, and local interactive controls.
- **Streaming Progressive Rendering**: Incrementally parses closed JSON nodes during streaming without flicker.
- **Host-side Schema Validation**: Registers the `rich_ui_validate` tool and system prompt contract so models validate `rich-ui` JSON before emitting fences.
- **Safe by Design**: Strict JSON only — no `eval`, no executable payloads, and prototype-pollution guards.

---

## Installation

### Desktop App (Recommended)

Starting with DSH 0.3, the `desktop` profile is managed exclusively by the Electron app:

1. Open **Settings → Plugins**
2. Add plugin `dsh-rich-ui-next` (or `github:wphhyan/dsh-rich-ui-next`)
3. Restart DeepSeek Harness if the plugin does not activate immediately

### Web / CLI Profile

```bash
dsh plugin --profile web add dsh-rich-ui-next
```

Or from GitHub:

```bash
dsh plugin --profile web add github:wphhyan/dsh-rich-ui-next
```

---

## Development

Requires Node.js `>=22.19.0`:

```bash
git clone https://github.com/wphhyan/dsh-rich-ui-next.git
cd dsh-rich-ui-next
npm install

# Local component playground
npm run dev

# Build host & client plugin bundles
npm run build:plugin

# Run unit tests
npm test
```

---

## Credits & License

- Upstream project: [kyoukisu/dsh-rich-ui](https://github.com/kyoukisu/dsh-rich-ui) (MIT License)
- Licensed under the [MIT License](LICENSE).
