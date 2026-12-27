# Performance & bundle metrics · v1.3.0

## Current production bundle footprint (v1.3.0)

Measured directly from `npm run build:plugin` (`vite build --config vite.plugin.config.ts`) and guarded in `src/host/bundle.test.ts`:

| Artifact | Raw size | Gzip size | Guard ceiling (gzip) | Notes |
| --- | --- | --- | --- | --- |
| `lib/host/client.js` | 241.63 kB (241,626 B) | 70.64 kB (70,643 B) | ≤ 80,000 B | Lazy-CJS bundle incl. byte-identical inlined CSS (64,336 B / gzip 11,505 B) & 149 Lucide icons (`0.475.0`) |
| `lib/host/index.js` | 64.77 kB (64,768 B) | 16.99 kB (16,992 B) | ≤ 25,000 B | Unminified host ESM bundle (`promptMode`/`validateTool` volatile config) |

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
