# Performance & bundle metrics · v1.4.0

## Current production bundle footprint (v1.4.0)

Measured directly from `npm run build:plugin && npm run bench` and guarded in `src/host/bundle.test.ts`:

| Artifact | Raw size | Gzip size | Guard ceiling (gzip) | Notes |
| --- | --- | --- | --- | --- |
| `lib/host/client.js` | 248.73 kB (248,734 B) | 72.87 kB (72,868 B) | ≤ 80,000 B | Lazy-CJS bundle incl. themed SVG/2x PNG chart export & 149 Lucide icons (`0.475.0`) |
| `lib/host/index.js` | 64.68 kB (64,684 B) | 16.99 kB (16,990 B) | ≤ 25,000 B | Unminified host ESM bundle (`promptMode`/`validateTool` volatile config) |

## Near-budget parse & validation benchmark (v1.4.0)

Reproduce via `npm run build:plugin && npm run bench` (`scripts/bench.mjs`).
Fixture: **90,249 bytes** (500×6 formula table, 6×40 multi-series line chart, 200-point scatter chart, 30 entities, interactive slider).

| Operation | Median | p95 | Runs |
| --- | --- | --- | --- |
| `JSON.parse + parseRichSpec` (valid) | 3.53 ms | 4.39 ms | 30 |
| `parseRichSpec` (reject invalid) | 2.01 ms | 2.18 ms | 30 |

## Streaming & lifecycle optimizations (v1.2.1)

- Both the DOM fallback observer (`src/host/client.tsx`) and the native `conversation.chat.markdown.fence` slot (`src/host/fence-slot.tsx`) share `streamingSignature(spec)` from `src/host/fence-shared.ts` to skip redundant `<RichResponse>` re-renders while tokens arrive inside an unclosed node.
- `<style data-plugin="dsh-rich-ui-next">` is mounted in `apply()` with document ref-counting and removed on final `dispose()`, avoiding stale styles on disable and restoring cleanly on re-enable.

## Historical interaction baseline (upstream 0.5.6)

Measured in Chromium in the pinned Playwright container, 1440 × 1000, production-shaped build served by Vite, real demo documents (retained as baseline; near-budget re-measurement is scheduled for Phase 3 / `v1.4.0`).

| Interaction | Updates | Total JS time | Long tasks (>50 ms) |
| --- | --- | --- | --- |
| Filter a task table, one input event per character | 60 | 37 ms (~0.6 ms each) | none |
| Drag one slider across its range | 100 | 30 ms (~0.3 ms each) | none |

Method: dispatch `input` events with a native value setter inside one page task,
then wait 400 ms and read `PerformanceObserver` `longtask` entries. This isolates
React state propagation and dependent block recomputation; it does not model
paint or network.

## Next measurement targets (v1.4.0)

- a near-budget document (large table and multi-series chart) rather than the demo;
- a real pointer drag rather than synthetic `input` events;
- a low-end mobile profile via CDP throttling.
