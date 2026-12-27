import {
  fail,
  fields,
  ident,
  jsonClone,
  key,
  obj,
  scalar,
  url,
} from "./primitives";
import { LIMITS, type Expr, type ExprOp } from "./types";

export const OP_ARITY: Readonly<Record<ExprOp, readonly [number, number]>> =
  Object.freeze({
    add: [2, 32],
    sub: [2, 2],
    mul: [2, 32],
    div: [2, 2],
    mod: [2, 2],
    pow: [2, 2],
    min: [1, 32],
    max: [1, 32],
    abs: [1, 1],
    round: [1, 2],
    floor: [1, 1],
    ceil: [1, 1],
    eq: [2, 2],
    ne: [2, 2],
    gt: [2, 2],
    gte: [2, 2],
    lt: [2, 2],
    lte: [2, 2],
    and: [2, 32],
    or: [2, 32],
    not: [1, 1],
    concat: [1, 32],
    format: [1, 32],
    if: [3, 3],
    coalesce: [2, 32],
    clamp: [3, 3],
    fixed: [1, 2],
  });

/** Expressions validated and frozen by parseRichSpec / cloneAndValidateExpr. */
const TRUSTED_EXPRS = new WeakSet<object>();

export function isTrustedExpr(v: unknown): boolean {
  return typeof v === "object" && v !== null && TRUSTED_EXPRS.has(v);
}

function markExprTrusted(v: unknown): void {
  if (typeof v !== "object" || v === null || TRUSTED_EXPRS.has(v)) return;
  const o = v as Record<string, unknown>;
  if (Array.isArray(o.args)) {
    for (const arg of o.args) markExprTrusted(arg);
    Object.freeze(o.args);
  }
  Object.freeze(o);
  TRUSTED_EXPRS.add(o);
}

/** Validate an already-cloned expression tree without re-cloning. */
export function validateClonedExpr(input: unknown, basePath = "$"): void {
  let count = 0;
  function visit(v: unknown, depth: number, path: string): void {
    if (++count > LIMITS.expressionNodes || depth > LIMITS.expressionDepth)
      fail(`${path}: Expression budget exceeded`);
    if (v === null || typeof v !== "object") {
      scalar(v, path);
      if (typeof v === "string" && v.length > LIMITS.string)
        fail(`${path}: String too long`);
      return;
    }
    const o = obj(v, path);
    if (Object.hasOwn(o, "state")) {
      fields(o, ["state"], [], path);
      key(o.state, `${path}.state`);
      return;
    }
    fields(o, ["op", "args"], [], path);
    if (typeof o.op !== "string" || !Object.hasOwn(OP_ARITY, o.op))
      fail(`${path}.op: Unknown expression operation ${JSON.stringify(o.op)}`);
    const [min, max] = OP_ARITY[o.op as ExprOp];
    if (!Array.isArray(o.args) || o.args.length < min || o.args.length > max)
      fail(
        `${path}.args: Wrong operation arity for "${o.op}" (expected ${min}..${max}, got ${Array.isArray(o.args) ? o.args.length : typeof o.args})`,
      );
    (o.args as unknown[]).forEach((x, idx) =>
      visit(x, depth + 1, `${path}.args[${idx}]`),
    );
  }
  visit(input, 0, basePath);
  markExprTrusted(input);
}

/** Clone, validate, and freeze a standalone expression once. */
export function cloneAndValidateExpr(input: unknown): Expr {
  const cloned = jsonClone(input);
  validateClonedExpr(cloned, "$");
  return cloned as Expr;
}

/** Validate standalone expressions as well as expressions embedded in specs. */
export function validateExpr(input: unknown): asserts input is Expr {
  cloneAndValidateExpr(input);
}

export function action(v: unknown, path = "$"): void {
  const o = obj(v, path);
  switch (o.type) {
    case "set":
      fields(o, ["type", "key", "value"], [], path);
      key(o.key, `${path}.key`);
      validateClonedExpr(o.value, `${path}.value`);
      break;
    case "toggle":
      fields(o, ["type", "key"], [], path);
      key(o.key, `${path}.key`);
      break;
    case "reset":
    case "close-entity":
      fields(o, ["type"], [], path);
      break;
    case "open-entity":
      fields(o, ["type", "entityId"], [], path);
      ident(o.entityId, `${path}.entityId`);
      break;
    case "copy":
    case "send-message":
      fields(o, ["type", "text"], [], path);
      validateClonedExpr(o.text, `${path}.text`);
      break;
    case "open-url":
      fields(o, ["type", "url"], [], path);
      url(o.url, `${path}.url`);
      break;
    default:
      fail(`${path}.type: Unknown action ${JSON.stringify(o.type)}`);
  }
}
