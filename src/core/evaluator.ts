import {
  assertSafeKey,
  cloneAndValidateExpr,
  isCalendarDate,
  isTrustedExpr,
  LIMITS,
  parseRichSpec,
  RichValidationError,
  type Expr,
  type RichSpec,
  type Scalar,
} from "./schema";

export class EvaluationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EvaluationError";
  }
}
const fail = (message: string): never => {
  throw new EvaluationError(message);
};
function numeric(value: Scalar): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    Math.abs(value) > 1e12
  )
    return fail("Expected bounded finite number");
  return value === 0 ? 0 : value;
}
function bounded(value: Scalar): Scalar {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || Math.abs(value) > 1e12)
      return fail("Numeric result out of bounds");
    return value === 0 ? 0 : value;
  }
  if (typeof value === "string" && value.length > LIMITS.string)
    return fail("String result too long");
  return value;
}
function roundDecimal(value: number, digits: number): number {
  if (digits === 0) return Math.round(value);
  if (Number.isInteger(value) || Math.abs(value) >= 1e15) return value;
  const shifted = Number(`${value}e${digits}`);
  if (Number.isFinite(shifted)) {
    const out = Number(`${Math.round(shifted)}e-${digits}`);
    if (Number.isFinite(out)) return out === 0 ? 0 : out;
  }
  const factor = 10 ** digits;
  const out = Math.round(value * factor) / factor;
  return out === 0 ? 0 : out;
}
function compareOrdered(
  left: Scalar,
  right: Scalar,
  op: "gt" | "gte" | "lt" | "lte",
): boolean {
  if (
    typeof left === "string" &&
    typeof right === "string" &&
    isCalendarDate(left) &&
    isCalendarDate(right)
  ) {
    if (op === "gt") return left > right;
    if (op === "gte") return left >= right;
    if (op === "lt") return left < right;
    return left <= right;
  }
  const l = numeric(left);
  const r = numeric(right);
  if (op === "gt") return l > r;
  if (op === "gte") return l >= r;
  if (op === "lt") return l < r;
  return l <= r;
}

/** Pure bounded evaluator. State lookups are own data properties, never prototype/property paths.
 * Missing state is null; arithmetic is strictly numeric, equality is strict, booleans use JS truthiness.
 * format uses positional {0}, {1}, … placeholders; it never interprets property paths or code.
 */
export function evaluate(
  expr: Expr,
  state: Readonly<Record<string, Scalar>> = Object.create(null),
  parsed = false,
): Scalar {
  // Zero-allocation fast path for scalar literals.
  if (expr === null || typeof expr === "boolean") return expr;
  if (typeof expr === "number" || typeof expr === "string")
    return bounded(expr);

  // Trusted expressions (validated & frozen by parseRichSpec) skip re-cloning completely.
  let safe: Expr;
  if (parsed || isTrustedExpr(expr)) {
    safe = expr;
  } else {
    try {
      safe = cloneAndValidateExpr(expr);
    } catch (error) {
      throw new EvaluationError(
        error instanceof Error ? error.message : "Invalid expression",
      );
    }
  }

  let steps = 0;
  function run(value: Expr): Scalar {
    if (++steps > LIMITS.evaluationSteps)
      return fail("Evaluation budget exceeded");
    if (value === null || typeof value === "boolean") return value;
    if (typeof value !== "object") return bounded(value);
    if ("state" in value) {
      const d = Object.getOwnPropertyDescriptor(state, value.state);
      if (!d) return null;
      if (!("value" in d)) return fail("State accessors forbidden");
      const x: unknown = d.value;
      if (
        x !== null &&
        typeof x !== "number" &&
        typeof x !== "string" &&
        typeof x !== "boolean"
      )
        return fail("State must contain scalars");
      return bounded(x as Scalar);
    }
    const args = value.args;
    // Short-circuiting operations; all branches were validated structurally above.
    if (value.op === "and") {
      for (const a of args) if (!run(a)) return false;
      return true;
    }
    if (value.op === "or") {
      for (const a of args) if (run(a)) return true;
      return false;
    }
    if (value.op === "if") {
      return run(args[0]!) ? run(args[1]!) : run(args[2]!);
    }
    if (value.op === "coalesce") {
      for (const a of args) {
        const res = run(a);
        if (res !== null && res !== "") return res;
      }
      return null;
    }

    const a = args.map(run);
    const n = (i: number) => numeric(a[i]!);
    let out: Scalar;
    switch (value.op) {
      case "add":
        out = a.reduce<number>((s, x) => numeric(s + numeric(x)), 0);
        break;
      case "sub":
        out = n(0) - n(1);
        break;
      case "mul":
        out = a.reduce<number>((s, x) => numeric(s * numeric(x)), 1);
        break;
      case "div":
        if (n(1) === 0) return fail("Division by zero");
        out = n(0) / n(1);
        break;
      case "mod":
        if (n(1) === 0) return fail("Division by zero");
        out = n(0) % n(1);
        break;
      case "pow":
        if (Math.abs(n(1)) > 1000) return fail("Exponent out of bounds");
        out = Math.pow(n(0), n(1));
        break;
      case "min":
        out = Math.min(...a.map(numeric));
        break;
      case "max":
        out = Math.max(...a.map(numeric));
        break;
      case "clamp": {
        const val = n(0);
        const lo = n(1);
        const hi = n(2);
        if (lo > hi) return fail("Invalid clamp bounds");
        out = Math.min(hi, Math.max(lo, val));
        break;
      }
      case "abs":
        out = Math.abs(n(0));
        break;
      case "floor":
        out = Math.floor(n(0));
        break;
      case "ceil":
        out = Math.ceil(n(0));
        break;
      case "round": {
        const digits = a.length === 2 ? n(1) : 0;
        if (!Number.isInteger(digits) || digits < 0 || digits > 12)
          return fail("Invalid rounding precision");
        out = roundDecimal(n(0), digits);
        break;
      }
      case "fixed": {
        const digits = a.length === 2 ? n(1) : 2;
        if (!Number.isInteger(digits) || digits < 0 || digits > 12)
          return fail("Invalid fixed precision");
        out = roundDecimal(n(0), digits).toFixed(digits);
        break;
      }
      case "eq":
        out = a[0] === a[1];
        break;
      case "ne":
        out = a[0] !== a[1];
        break;
      case "gt":
      case "gte":
      case "lt":
      case "lte":
        out = compareOrdered(a[0]!, a[1]!, value.op);
        break;
      case "not":
        out = !a[0];
        break;
      case "concat": {
        let s = "";
        for (const x of a) {
          s += String(x ?? "");
          if (s.length > LIMITS.string) return fail("String result too long");
        }
        out = s;
        break;
      }
      case "format": {
        if (typeof a[0] !== "string")
          return fail("Format template must be string");
        let length = a[0].length;
        out = a[0].replace(/\{(\d{1,3})\}/g, (match, index: string) => {
          const position = Number(index) + 1;
          const replacement =
            position < a.length ? String(a[position] ?? "") : "";
          length += replacement.length - match.length;
          if (length > LIMITS.string) return fail("Format result too long");
          return replacement;
        });
        break;
      }
      default:
        return fail("Unsupported operation");
    }
    return bounded(out);
  }
  return run(safe);
}

/** Explicit initial state wins; infer deterministic defaults for uninitialized controls.
 * Returns a fresh null-prototype record. Conditional branches/tabs are initialized too.
 */
export function getInitialState(
  input: RichSpec,
  parsed = false,
): Record<string, Scalar> {
  const spec = parsed ? input : parseRichSpec(input);
  const state: Record<string, Scalar> = Object.create(null);
  for (const [key, value] of Object.entries(spec.initialState ?? {}))
    state[key] = value;
  const set = (key: string, value: Scalar) => {
    assertSafeKey(key);
    if (!Object.hasOwn(state, key)) {
      if (Object.keys(state).length >= LIMITS.stateKeys)
        throw new RichValidationError("Too many state keys");
      state[key] = value;
    }
  };
  function walk(nodes: RichSpec["nodes"]): void {
    for (const node of nodes) {
      switch (node.type) {
        case "input":
          set(node.stateKey, node.inputType === "number" ? 0 : "");
          break;
        case "select":
          set(node.stateKey, node.options[0]?.value ?? null);
          break;
        case "checkbox":
          set(node.stateKey, false);
          break;
        case "radio":
        case "segmented":
          set(node.stateKey, node.options[0]?.value ?? null);
          break;
        case "slider":
          set(node.stateKey, node.min);
          break;
        case "switch":
          set(node.stateKey, false);
          break;
        case "tabs":
          set(node.stateKey, node.tabs[0]?.id ?? null);
          for (const tab of node.tabs) walk(tab.children);
          break;
        case "accordion":
          for (const item of node.items) walk(item.children);
          break;
      }
      if ("children" in node) walk(node.children);
      if (node.type === "conditional" && node.elseChildren)
        walk(node.elseChildren);
    }
  }
  walk(spec.nodes);
  return state;
}
