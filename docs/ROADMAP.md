# Reference parity roadmap

This is the implementation backlog, not a completed-feature claim.

Historical backlog from the upstream 0.x line. Several items have since shipped; check README.md and PARITY.md for current status.

## Foundation (in progress)

- Strict versioned component contract, safe evaluator, typed local actions.
- Shared renderer and Vite HMR lab, no production DSH changes.
- Entity card -> panel -> gallery -> related item -> return/focus restoration.
- Local calculator and conditional configurator.
- Real host bundle build and isolated DSH instance.

## Durable interactive responses

- Session/block-keyed storage with content versioning and reset semantics.
- Rendering unaffected by unrelated React parent updates.
- Local validation and per-node recoverable errors.
- Streaming preview from completed subtrees, inert until the block settles (implemented).
- Model actions visible, explicit, owned by original session, never implicit input blur sends.

## Rich reference vocabulary

- Popover, tooltip, segmented controls, date input, checkbox/radio groups.
- Sortable tables, local filters and searchable entity lists (implemented).
- Image lightbox, accessible carousels, media playback.
- Sources/citations panel and document navigation with genuine provenance.
- Writing artifact with explicit edit/copy/export behaviour.
- Mermaid/ER graphs; scatter plots are implemented, a more capable chart engine remains open.
- Maps through explicitly configured provider and attribution.

## Mini-app runtime

- Dedicated sandboxed origin/iframe; no ambient DSH page access.
- Explicit allowlisted message bridge, size/time budgets, teardown.
- No default filesystem, shell, credentials or remote dynamic imports.

## Visual parity gates

- Capture the reference in functioning browser at known widths, both themes.
- Reference fixtures with same content and interaction state.
- Side-by-side and overlay review; document deviations by component.
- Browser image-diff tests are regression detection, not perceptual proof of fidelity.
- Test loading/error/empty states, text expansion and missing images.

## Delivery

- Review independent private repository before changing main DSH.
- Pin versioned plugin artifact only after isolated-host functional acceptance.
- Main service installation/activation is a separate explicit delivery stage; do not restart it during development.
