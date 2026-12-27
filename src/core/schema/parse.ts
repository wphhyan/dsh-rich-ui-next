import { domainOfControl, sameStateDomain, stateValueFits } from "./domains";
import { validateEntities } from "./entities";
import {
  createNodeCountGuard,
  validateNode,
  type ControlRecord,
} from "./nodes";
import {
  arr,
  assertSafeKey,
  fail,
  fields,
  jsonClone,
  key,
  obj,
  scalar,
  str,
} from "./primitives";
import {
  LIMITS,
  type RichSpec,
  type Scalar,
  type StateDomain,
  type ValidationOutcome,
} from "./types";

/** Parse untrusted input; never silently accepts unknown fields. Does not execute actions. */
export function parseRichSpec(input: unknown): RichSpec {
  const root = obj(jsonClone(input), "$");
  fields(
    root,
    ["version", "nodes"],
    ["title", "entities", "initialState"],
    "$",
  );
  if (root.version !== 1)
    fail("$.version: Unsupported spec version (expected 1)");
  if (root.title !== undefined) str(root.title, "$.title");
  const entityIds = new Set<string>();
  const refs: Array<{ id: string; path: string }> = [];
  const nodeIds = new Set<string>();
  const stateKeys = new Map<string, string>();
  const controls: ControlRecord[] = [];

  if (root.entities !== undefined)
    validateEntities(root.entities, entityIds, refs);

  if (root.initialState !== undefined) {
    const state = obj(root.initialState, "$.initialState");
    if (Object.keys(state).length > LIMITS.stateKeys)
      fail("$.initialState: Too many state keys");
    for (const [k, v] of Object.entries(state)) {
      assertSafeKey(k, `$.initialState.${k}`);
      scalar(v, `$.initialState.${k}`);
      stateKeys.set(k, "initial");
    }
  }

  /** State keys are budgeted across the whole document, not just the root
   * object. Two controls may share a key only when they expect the same type:
   * a switch and a slider writing to one key would silently corrupt it. */
  function stateKey(
    v: unknown,
    kind: "boolean" | "option" | "number" | "string",
    path: string,
  ): void {
    key(v, path);
    const name = v as string;
    const previous = stateKeys.get(name);
    if (previous && previous !== kind && previous !== "initial")
      fail(`${path}: State key "${name}" has conflicting control types`);
    if (!previous && stateKeys.size >= LIMITS.stateKeys)
      fail(`${path}: Too many state keys`);
    stateKeys.set(name, kind);
  }

  const nodeCtx = {
    nodeIds,
    refs,
    controls,
    stateKey,
    incrementNodeCount: createNodeCountGuard(),
  };
  arr(
    root.nodes,
    (n, i) => validateNode(n, `$.nodes[${i}]`, nodeCtx),
    "$.nodes",
  );

  // Controls may share a state key only when every one of them accepts the same
  // values. A switch/slider pair is rejected by stateKey(); this second pass
  // catches compatible kinds with incompatible ranges or option domains, which
  // otherwise leave a control showing a clamped value the calculation never saw.
  const sharedDomains = new Map<string, StateDomain>();
  for (const control of controls) {
    const domain = domainOfControl(control);
    const previous = sharedDomains.get(control.key);
    if (!previous) sharedDomains.set(control.key, domain);
    else if (!sameStateDomain(previous, domain))
      fail(`State key "${control.key}" has conflicting control constraints`);
  }
  if (root.initialState !== undefined) {
    const state = root.initialState as Record<string, Scalar>;
    for (const control of controls) {
      if (!Object.hasOwn(state, control.key)) continue;
      if (!stateValueFits(domainOfControl(control), state[control.key]!))
        fail(
          `$.initialState.${control.key}: Invalid initial value for "${control.key}"`,
        );
    }
  }
  for (const ref of refs)
    if (!entityIds.has(ref.id)) fail(`${ref.path}: Unknown entity: ${ref.id}`);
  return root as unknown as RichSpec;
}

/**
 * Multi-error validation wrapper for `rich_ui_validate`.
 * Happy path runs `parseRichSpec` once with zero extra overhead. On failure,
 * it probes entities and top-level nodes independently so an LLM can fix up to
 * `maxErrors` mistakes in a single validation round-trip.
 */
export function validateRichSpec(
  input: unknown,
  maxErrors = 8,
): ValidationOutcome {
  try {
    return { valid: true, spec: parseRichSpec(input) };
  } catch (firstError) {
    const firstMsg =
      firstError instanceof Error ? firstError.message : String(firstError);
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return { valid: false, errors: [firstMsg] };
    }
    const raw = input as Record<string, unknown>;
    if (raw.version !== 1 || !Array.isArray(raw.nodes)) {
      return { valid: false, errors: [firstMsg] };
    }
    const errors: string[] = [];
    const seen = new Set<string>();
    const push = (msg: string) => {
      if (errors.length < maxErrors && !seen.has(msg)) {
        seen.add(msg);
        errors.push(msg);
      }
    };

    // Probe each entity independently to collect per-entity schema errors.
    // Omit `related` during isolated probes: cross-entity targets are only
    // validated against the full entity set during node probes below.
    const withoutRelated = (entity: unknown): unknown => {
      if (!entity || typeof entity !== "object" || Array.isArray(entity))
        return entity;
      const copy: Record<string, unknown> = Object.create(null);
      for (const [k, desc] of Object.entries(
        Object.getOwnPropertyDescriptors(entity),
      )) {
        if (k !== "related" && "value" in desc) copy[k] = desc.value;
      }
      return copy;
    };
    const validEntities: unknown[] = [];
    let entityErrors = 0;
    if (Array.isArray(raw.entities)) {
      raw.entities.forEach((entity, idx) => {
        if (errors.length >= maxErrors) return;
        try {
          parseRichSpec({
            version: 1,
            entities: [withoutRelated(entity)],
            nodes: [],
          });
          validEntities.push(entity);
        } catch (err) {
          entityErrors++;
          const msg = err instanceof Error ? err.message : String(err);
          push(msg.replace("$.entities[0]", `$.entities[${idx}]`));
        }
      });
      // Validate cross-entity `related` targets once against all declared ids,
      // without duplicating them into every per-node probe's error budget.
      if (
        entityErrors === 0 &&
        raw.entities.length > 0 &&
        errors.length < maxErrors
      ) {
        try {
          parseRichSpec({ version: 1, entities: raw.entities, nodes: [] });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          push(msg);
        }
      }
    }

    // Probe each top-level node independently against valid entities.
    const baseProbe: Record<string, unknown> = {
      version: 1,
      entities: validEntities.map(withoutRelated),
    };
    if (raw.initialState !== undefined)
      baseProbe.initialState = raw.initialState;
    raw.nodes.forEach((nodeItem, idx) => {
      if (errors.length >= maxErrors) return;
      try {
        parseRichSpec({ ...baseProbe, nodes: [nodeItem] });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        push(msg.replace("$.nodes[0]", `$.nodes[${idx}]`));
      }
    });

    if (errors.length === 0) push(firstMsg);
    return { valid: false, errors };
  }
}
