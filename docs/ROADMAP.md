# Upgrade roadmap

Status updated for **v1.5.0**. Items marked `[x]` are shipped and verified; see `README.md` and `PARITY.md` for user-facing details.

## Phase 1 · v1.2.1 — Runtime hardening & release closure

- [x] Strict versioned component contract, safe evaluator, typed local actions.
- [x] Shared renderer and Vite HMR lab, zero runtime npm dependencies.
- [x] Native `conversation.chat.markdown.fence` HOC slot with DOM fallback for older hosts.
- [x] Decoupled `src/host/fence-shared.ts` (no circular import between `client.tsx` and `fence-slot.tsx`).
- [x] Streaming `streamingSignature` throttling in both DOM fallback and native fence slot.
- [x] Anchor-based persistence isolation for identical cards in the same session.
- [x] DSH `volatile` live-updating config (`promptMode`, `validateTool`) without restart on DSH 0.3+.
- [x] Scoped `<style data-plugin="dsh-rich-ui-next">` mount/dispose lifecycle in `apply()` / `dispose()`.
- [x] Zero `act(...)` warnings, gzip bundle size guards, lockfile/audit/GitHub Release gates in `publish.yml`.
- [x] Prompt coverage for `callout`, `divider`, `popover`, `tooltip`.

## Phase 2 · v1.3.0 — React 19 toolchain & modularization

- [x] Upgrade `devDependencies` to React 19 (`19.3.1`) / `@types/react@19` / `lucide-react@0.475.0` while keeping `peerDependencies: ">=18.0.0"`.
- [x] Split `src/core/schema.ts` into modular validators under `src/core/schema/`.
- [x] Split `src/ui/blocks/Chart.tsx` into modular renderers under `src/ui/blocks/chart/`.
- [x] Split `src/ui/rich-ui.css` under `src/ui/styles/` with byte-identical bundled CSS output (`64,336 B`, gzip `11,505 B`).

## Phase 3 · v1.4.0 — Chart UX & zero-dependency export

- [x] Interactive legend toggle for multi-series `line`, `area`, and `bar` charts with dynamic axis rescaling and last-visible-series lock (`aria-disabled`).
- [x] Donut legend hover sync highlighting the matching slice and tooltip.
- [x] One-click themed standalone SVG & 2x PNG export honoring light/dark theme tokens across all chart kinds including `scatter`.
- [x] Re-measured near-budget documents via `npm run bench` (`scripts/bench.mjs`) and updated `docs/PERFORMANCE.md`.

## Phase 4 · v1.5.0 — ChatGPT-style structured replies & `checklist` node

- [x] Default `promptMode` upgraded to ChatGPT-style clean Markdown structure (conclusion first, clear headings/`---` dividers, tables, `✅`/`⚠️`/`❌` checklists, separate deliverables) + Rich UI elevation.
- [x] New `always` `promptMode` option (live-switchable via DSH `volatile` config) for wrapping substantive replies in `rich-ui` blocks.
- [x] First-class `checklist` node (`done` / `warning` / `error` / `info` / `pending`, inline markdown/entity chips, expressions, custom Lucide icons, max 30 items) + upgraded labeled `divider` section headers.
- [x] New upgrade/verification/delivery report example in `prompt-rich-ui/references/examples.md`.

## Phase 5 · v1.6.0+ — Follow-up & exploration

- [ ] Live desktop acceptance on DSH `0.4.x` stable once available locally.
- [ ] Evaluate lightweight declarative JSON DAG flowcharts (no heavy third-party graph engine).
- [ ] Evaluate Vite 8 / TypeScript 7 migration.
- [ ] Sandboxed mini-app runtime, maps/provider integration, and writing artifacts remain long-term backlog items.
