import { LIMITS, RichValidationError } from "./types";

export const fail = (message: string): never => {
  throw new RichValidationError(message);
};

export const forbidden = new Set(["__proto__", "prototype", "constructor"]);

/** JSON reviver guard shared by every external document parser. */
export function assertSafeJsonKey(key: string): void {
  if (forbidden.has(key)) throw new Error("Unsafe JSON key");
}

/** Every tone the icon node accepts; kept as one list so enums cannot drift. */
export const TONES = [
  "default",
  "muted",
  "success",
  "warning",
  "danger",
  "info",
  "accent",
] as const;

export const BRIGHT_TONES = [
  "muted",
  "success",
  "warning",
  "danger",
  "info",
  "accent",
] as const;

const sensitive =
  /(?:^|[_-])(?:passw(?:or)?d|secret|token|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key|recovery[_-]?code|credit[_-]?card|cvv|ssn)(?:$|[_-])/i;
const SAFE_IDENT_RE = /^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/;
const ICON_NAME_RE = /^[a-zA-Z][a-zA-Z0-9-]{0,63}$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Exact `YYYY-MM-DD` calendar date, as a native date input produces. */
export function isCalendarDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  // Date.UTC treats 0–99 as 1900+, so set the year explicitly.
  const date = new Date(Date.UTC(2000, month - 1, day));
  date.setUTCFullYear(year);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function assertSafeIdentifier(key: string, path?: string): void {
  if (!SAFE_IDENT_RE.test(key) || forbidden.has(key))
    fail(path ? `${path}: Unsafe key: ${key}` : `Unsafe key: ${key}`);
}

export function assertSafeKey(key: string, path?: string): void {
  if (!SAFE_IDENT_RE.test(key) || forbidden.has(key) || sensitive.test(key))
    fail(path ? `${path}: Unsafe key: ${key}` : `Unsafe key: ${key}`);
}

export function parseSafeHttpUrl(value: string): string | null {
  if (value.length > 2048 || /[\u0000-\u0020\u007f]/.test(value)) return null;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (
    !["https:", "http:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password
  )
    return null;
  return parsed.href;
}

export function assertSafeUrl(value: string, path?: string): void {
  const prefix = path ? `${path}: ` : "";
  if (value.length > 2048 || /[\u0000-\u0020\u007f]/.test(value))
    fail(`${prefix}Invalid URL`);
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return fail(`${prefix}Invalid URL`);
  }
  if (
    !["https:", "http:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password
  )
    fail(`${prefix}URL protocol or credentials forbidden`);
}

/** Clone before validation: reject accessors, exotic prototypes, cycles and pollution keys. */
export function jsonClone(input: unknown): unknown {
  let count = 0;
  let characters = 0;
  const seen = new WeakSet<object>();
  function visit(value: unknown, depth: number, path: string): unknown {
    if (++count > LIMITS.values || depth > LIMITS.depth)
      fail(`${path}: Document budget exceeded`);
    if (value === null || typeof value === "boolean") return value;
    if (typeof value === "number") {
      if (!Number.isFinite(value)) fail(`${path}: Non-finite number`);
      return value;
    }
    if (typeof value === "string") {
      characters += value.length;
      if (value.length > LIMITS.string || characters > 1_000_000)
        fail(`${path}: String budget exceeded`);
      return value;
    }
    if (typeof value !== "object")
      return fail(`${path}: Only JSON values allowed`);
    if (seen.has(value)) fail(`${path}: Cycles or shared objects forbidden`);
    seen.add(value);
    if (Array.isArray(value)) {
      if (
        Object.getPrototypeOf(value) !== Array.prototype ||
        Object.getOwnPropertySymbols(value).length
      )
        fail(`${path}: Invalid array prototype or symbols`);
      if (value.length > LIMITS.array) fail(`${path}: Array too long`);
      const descriptors = Object.getOwnPropertyDescriptors(value);
      if (Object.keys(descriptors).length !== value.length + 1)
        fail(`${path}: Invalid array properties`);
      return Array.from({ length: value.length }, (_, i) => {
        const d = descriptors[String(i)];
        if (!d || !("value" in d))
          return fail(`${path}[${i}]: Sparse arrays or accessors forbidden`);
        return visit(d.value, depth + 1, `${path}[${i}]`);
      });
    }
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null)
      fail(`${path}: Non-plain object`);
    if (Object.getOwnPropertySymbols(value).length)
      fail(`${path}: Symbols forbidden`);
    const out: Record<string, unknown> = Object.create(null);
    for (const [k, d] of Object.entries(
      Object.getOwnPropertyDescriptors(value),
    )) {
      if (forbidden.has(k)) fail(`${path}.${k}: Forbidden object key`);
      characters += k.length;
      if (k.length > LIMITS.string || characters > 1_000_000)
        fail(`${path}.${k}: String budget exceeded`);
      if (!("value" in d) || !d.enumerable)
        fail(`${path}.${k}: Accessors or hidden fields forbidden`);
      out[k] = visit(d.value, depth + 1, `${path}.${k}`);
    }
    return out;
  }
  return visit(input, 0, "$");
}

export type Obj = Record<string, unknown>;

export function obj(v: unknown, path = "$"): Obj {
  if (!v || typeof v !== "object" || Array.isArray(v))
    fail(`${path}: Expected object`);
  return v as Obj;
}

export function fields(
  v: Obj,
  required: string[],
  optional: string[] = [],
  path = "$",
): void {
  for (const k of required)
    if (!Object.hasOwn(v, k)) fail(`${path}: Missing ${k}`);
  const allowed = new Set([...required, ...optional]);
  for (const k of Object.keys(v))
    if (!allowed.has(k))
      fail(
        `${path}: Unknown field: ${k} (allowed: ${[...allowed].join(", ")})`,
      );
}

export function str(v: unknown, path = "$"): asserts v is string {
  if (typeof v !== "string") fail(`${path}: Expected string`);
}

export function num(
  v: unknown,
  min = -1e12,
  max = 1e12,
  path = "$",
): asserts v is number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max)
    fail(`${path}: Number out of bounds (${min}..${max})`);
}

export function scalar(v: unknown, path = "$"): void {
  if (v !== null && !["string", "number", "boolean"].includes(typeof v))
    fail(`${path}: Expected scalar`);
  if (typeof v === "number") num(v, -1e12, 1e12, path);
}

export function arr(
  v: unknown,
  fn: (item: unknown, index: number) => void,
  path = "$",
): void {
  if (!Array.isArray(v)) fail(`${path}: Expected array`);
  (v as unknown[]).forEach(fn);
}

export function choice(
  v: unknown,
  options: readonly string[],
  path = "$",
): void {
  if (typeof v !== "string" || !options.includes(v))
    fail(
      `${path}: Invalid enum value ${JSON.stringify(v)} (expected: ${options.join(", ")})`,
    );
}

export function key(v: unknown, path = "$"): void {
  str(v, path);
  assertSafeKey(v, path);
}

export function ident(v: unknown, path = "$"): void {
  str(v, path);
  assertSafeIdentifier(v, path);
}

export function iconName(v: unknown, path = "$", label = "icon"): void {
  str(v, path);
  if (!ICON_NAME_RE.test(v) || forbidden.has(v))
    fail(`${path}: Invalid ${label}`);
}

export function url(v: unknown, path = "$"): void {
  str(v, path);
  assertSafeUrl(v, path);
}

/** An entity image is either a bare URL or a captioned object. */
export function galleryImage(v: unknown, path = "$"): void {
  if (typeof v === "string") {
    url(v, path);
    return;
  }
  const item = obj(v, path);
  fields(item, ["src", "alt"], ["caption"], path);
  url(item.src, `${path}.src`);
  str(item.alt, `${path}.alt`);
  if (item.caption !== undefined) str(item.caption, `${path}.caption`);
}

/** The captioned form used by image-group items; alt is required here. */
export function captionedImage(v: unknown, path = "$"): void {
  const item = obj(v, path);
  fields(item, ["src", "alt"], ["caption"], path);
  url(item.src, `${path}.src`);
  str(item.alt, `${path}.alt`);
  if (item.caption !== undefined) str(item.caption, `${path}.caption`);
}
