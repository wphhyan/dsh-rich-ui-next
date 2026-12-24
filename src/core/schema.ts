/** Safe JSON-only contract. No HTML, scripts, arbitrary styles or property paths. */
export type Scalar = string | number | boolean | null;
/** Semantic colour only. Arbitrary colours would break one of the two themes. */
export type Tone =
  "default" | "muted" | "success" | "warning" | "danger" | "info" | "accent";
export type ExprOp =
  | "add"
  | "sub"
  | "mul"
  | "div"
  | "mod"
  | "pow"
  | "min"
  | "max"
  | "abs"
  | "round"
  | "floor"
  | "ceil"
  | "eq"
  | "ne"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "and"
  | "or"
  | "not"
  | "concat"
  | "format"
  | "if"
  | "coalesce"
  | "clamp"
  | "fixed";
export type Expr = Scalar | { state: string } | { op: ExprOp; args: Expr[] };
export type RichAction =
  | { type: "set"; key: string; value: Expr }
  | { type: "toggle"; key: string }
  | { type: "reset" }
  | { type: "open-entity"; entityId: string }
  | { type: "close-entity" }
  | { type: "copy"; text: Expr }
  | { type: "open-url"; url: string }
  | { type: "send-message"; text: Expr };
export interface EntityBadge {
  label: string;
  tone?: "success" | "info" | "warning" | "danger" | "accent";
}
/** One image with its own accessible text and an optional viewer caption. */
export interface GalleryImage {
  src: string;
  alt: string;
  caption?: string;
}
export interface Entity {
  id: string;
  kind: string;
  title: string;
  subtitle?: string;
  description?: string;
  image?: string;
  /** Strings stay valid; objects add a caption for the detail gallery. */
  images?: (string | GalleryImage)[];
  facts?: { label: string; value: Scalar }[];
  /** Key people or characters, shown as a compact photo row in the detail panel. */
  cast?: { name: string; role?: string; image?: string }[];
  sources?: { title: string; url: string }[];
  related?: string[];
  /** Short highlight under the row, e.g. "Cheapest". */
  badge?: EntityBadge;
  /** Gallery mode; `single` shows one captioned image at a time. */
  galleryLayout?: "paired" | "single";
  /** Row thumbnail shape; posters are 2:3, square suits product photos and
   * landscape suits application screenshots. */
  thumbShape?: "poster" | "square" | "landscape";
}
export interface NodeBase {
  id?: string;
}
export interface TextNode extends NodeBase {
  type: "text";
  content: Expr;
  variant?: "body" | "title" | "subtitle" | "caption";
}
export interface ContainerNode extends NodeBase {
  type: "stack" | "row" | "grid" | "card";
  children: RichNode[];
  gap?: number;
  columns?: number;
  title?: string;
}
export interface IconNode extends NodeBase {
  type: "icon";
  name: string;
  size?: number;
  tone?: Tone;
}
/** KPI card: one number the reader should remember, with optional change. */
export interface StatNode extends NodeBase {
  type: "stat";
  label: string;
  value: Expr;
  /** Number is read as a percentage change; a string is shown verbatim. */
  delta?: Expr;
  deltaLabel?: string;
  hint?: string;
  tone?: "success" | "warning" | "danger" | "accent";
  icon?: string;
}
export interface ProgressNode extends NodeBase {
  type: "progress";
  value: Expr;
  max?: number;
  label?: string;
  tone?: "success" | "warning" | "danger" | "info" | "accent";
  showValue?: boolean;
}
/** Compact state pill, e.g. "Done" or "In progress". */
export interface StatusNode extends NodeBase {
  type: "status";
  label: string;
  tone?: Exclude<Tone, "default">;
}
export interface VideoNode extends NodeBase {
  type: "video";
  src: string;
  poster?: string;
  title?: string;
  caption?: string;
}
export interface AudioNode extends NodeBase {
  type: "audio";
  src: string;
  title?: string;
  caption?: string;
}
export interface DiagramStep {
  id: string;
  label: string;
  detail?: string;
  tone?: Exclude<Tone, "default">;
  /** Caption of the arrow that leads into this step. */
  connector?: string;
  /** 0 is the main line; 1–2 render as a branch. */
  depth?: 0 | 1 | 2;
}
/** Ordered flow: process, pipeline or architecture. Not a free-form graph editor. */
export interface DiagramNode extends NodeBase {
  type: "diagram";
  steps: DiagramStep[];
  direction?: "horizontal" | "vertical";
  caption?: string;
}
export interface LayerItem {
  label: string;
  detail?: string;
  icon?: string;
  tone?: Exclude<Tone, "default">;
}
/** One box in a stacked architecture. Set items or nested layers, not both. */
export interface Layer {
  title: string;
  detail?: string;
  icon?: string;
  tone?: Exclude<Tone, "default">;
  items?: LayerItem[];
  layers?: Layer[];
}
/** Stacked architecture: nested boxes from top to bottom, with inline members. */
export interface LayersNode extends NodeBase {
  type: "layers";
  layers: Layer[];
  caption?: string;
}
export interface MetaItem {
  text: string;
  icon?: string;
}
/** Compact inline summary strip: "4 models · From $15 · Delivery Nov 7–18". */
export interface MetaNode extends NodeBase {
  type: "meta";
  items: MetaItem[];
}
export interface EntityListNode extends NodeBase {
  type: "entity-list";
  /** Ordered references to declared entities; rendered as full-width rows. */
  entityIds: string[];
  /** `feature` trades density for a wide preview and the full description. */
  layout?: "compact" | "feature";
  /** Client-side search box across entity title, subtitle, description, kind and badge. */
  searchable?: boolean;
  searchPlaceholder?: string;
}
export interface AccordionItem {
  id: string;
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: RichNode[];
}
export interface AccordionNode extends NodeBase {
  type: "accordion";
  items: AccordionItem[];
  /** Allow multiple sections open simultaneously; defaults to true. */
  multiple?: boolean;
}
export interface TimelineItem {
  id: string;
  time: string;
  title: string;
  detail?: string;
  tone?: Exclude<Tone, "default">;
  icon?: string;
}
export interface TimelineNode extends NodeBase {
  type: "timeline";
  items: TimelineItem[];
  caption?: string;
}
export interface ImageNode extends NodeBase {
  type: "image";
  src: string;
  alt: string;
  caption?: string;
}
export interface PopoverNode extends NodeBase {
  type: "popover";
  label: string;
  children: RichNode[];
}
export interface TooltipNode extends NodeBase {
  type: "tooltip";
  label: string;
  text: string;
}
export interface ImageGroupNode extends NodeBase {
  type: "image-group";
  /** Legacy form: a set of URLs without captions. Mutually exclusive with items. */
  src?: string[];
  /** Captioned form. Mutually exclusive with src. */
  items?: GalleryImage[];
  /** Accessible name for the group and the lightbox heading. */
  alt: string;
  label?: string;
  /** `button` opens the shared lightbox; `gallery` renders inline with captions. */
  presentation?: "button" | "gallery";
}
export interface CarouselNode extends NodeBase {
  type: "carousel";
  children: RichNode[];
}
export interface EntityRefNode extends NodeBase {
  type: "entity-ref";
  entityId: string;
}
export interface ButtonNode extends NodeBase {
  type: "button";
  label: string;
  action: RichAction;
  variant?: "primary" | "secondary" | "ghost";
  disabled?: Expr;
}
export interface InputNode extends NodeBase {
  type: "input";
  stateKey: string;
  label?: string;
  placeholder?: string;
  inputType?: "text" | "number" | "date";
}
export interface SelectNode extends NodeBase {
  type: "select";
  stateKey: string;
  label?: string;
  options: { label: string; value: Scalar }[];
}
export interface CheckboxNode extends NodeBase {
  type: "checkbox";
  stateKey: string;
  label: string;
}
interface ChoiceBase extends NodeBase {
  stateKey: string;
  label?: string;
  options: { label: string; value: Scalar }[];
}
export type RadioNode = ChoiceBase &
  (
    | {
        type: "radio";
        /** `column` renders one option per row, like a navigable list. */
        layout?: "row" | "column";
      }
    | { type: "segmented"; layout?: never }
  );
export interface SliderNode extends NodeBase {
  type: "slider";
  stateKey: string;
  label?: string;
  min: number;
  max: number;
  step?: number;
}
export interface SwitchNode extends NodeBase {
  type: "switch";
  stateKey: string;
  label?: string;
}
export interface ComputedNode extends NodeBase {
  type: "computed";
  expr: Expr;
  label?: string;
}
export interface ConditionalNode extends NodeBase {
  type: "conditional";
  when: Expr;
  children: RichNode[];
  elseChildren?: RichNode[];
}
export interface TabsNode extends NodeBase {
  type: "tabs";
  stateKey: string;
  tabs: { id: string; label: string; icon?: string; children: RichNode[] }[];
}
/** Control constraints shared by every control that writes one state key. */
export type StateDomain =
  | { kind: "boolean" }
  | { kind: "number"; min?: number; max?: number; step?: number }
  | { kind: "option"; values: Scalar[] }
  | { kind: "string"; ids?: string[] }
  | { kind: "date" };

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

function scalarKey(value: Scalar): string {
  return `${typeof value}:${JSON.stringify(value)}`;
}

function optionSet(values: Scalar[]): string[] {
  return [...new Set(values.map(scalarKey))].sort();
}

export function sameStateDomain(
  left: StateDomain,
  right: StateDomain,
): boolean {
  if (left.kind !== right.kind) return false;
  switch (left.kind) {
    case "boolean":
      return true;
    case "date":
      return true;
    case "number": {
      const other = right as typeof left;
      return (
        left.min === other.min &&
        left.max === other.max &&
        left.step === other.step
      );
    }
    case "option": {
      const a = optionSet(left.values);
      const b = optionSet((right as typeof left).values);
      return a.length === b.length && a.every((value, i) => value === b[i]);
    }
    case "string": {
      const other = right as typeof left;
      const a = left.ids ? [...left.ids].sort() : undefined;
      const b = other.ids ? [...other.ids].sort() : undefined;
      if (!a || !b) return a === b;
      return a.length === b.length && a.every((id, i) => id === b[i]);
    }
  }
}

/** Value-level guard for actions and for the document's own initial state. The
 * evaluator refuses unbounded scalars, so every control domain repeats those
 * bounds here; otherwise a value the controls accept would break a neighbour. */
export function stateValueFits(domain: StateDomain, value: Scalar): boolean {
  switch (domain.kind) {
    case "boolean":
      return typeof value === "boolean";
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value)) return false;
      if (Math.abs(value) > 1e12) return false;
      if (domain.min !== undefined && value < domain.min) return false;
      if (domain.max !== undefined && value > domain.max) return false;
      if (domain.step) {
        const steps = (value - (domain.min ?? 0)) / domain.step;
        // Float rounding tolerance only (never grows to a fraction of a step).
        const tol = Math.min(
          1e-5,
          Math.max(1e-7, Math.abs(steps) * Number.EPSILON * 4),
        );
        if (
          !Number.isFinite(steps) ||
          Math.abs(steps - Math.round(steps)) > tol
        )
          return false;
      }
      return true;
    }
    case "option":
      return domain.values.some((option) => option === value);
    case "string":
      if (typeof value !== "string" || value.length > LIMITS.string)
        return false;
      return !domain.ids || domain.ids.includes(value);
    case "date":
      // An empty value is the cleared state of a native date field.
      return (
        typeof value === "string" && (value === "" || isCalendarDate(value))
      );
  }
}

function domainOfControl(control: {
  kind: "boolean" | "option" | "number" | "string";
  values?: Scalar[];
  min?: number;
  max?: number;
  step?: number;
  inputType?: "text" | "number" | "date";
  ids?: string[];
}): StateDomain {
  switch (control.kind) {
    case "boolean":
      return { kind: "boolean" };
    case "option":
      return { kind: "option", values: control.values ?? [] };
    case "number":
      return {
        kind: "number",
        min: control.min,
        max: control.max,
        step: control.step,
      };
    case "string":
      return control.inputType === "date"
        ? { kind: "date" }
        : { kind: "string", ids: control.ids };
  }
}

/** Constraints for every state key that has a control, in document order. */
export function collectStateDomains(spec: RichSpec): Map<string, StateDomain> {
  const domains = new Map<string, StateDomain>();
  const add = (key: string, domain: StateDomain) => {
    const previous = domains.get(key);
    if (!previous) domains.set(key, domain);
    else if (!sameStateDomain(previous, domain))
      throw new Error(`State key "${key}" has conflicting control constraints`);
  };
  const walk = (nodes: RichNode[]) => {
    for (const node of nodes) {
      switch (node.type) {
        case "input":
          add(
            node.stateKey,
            domainOfControl({
              kind: node.inputType === "number" ? "number" : "string",
              inputType: node.inputType ?? "text",
            }),
          );
          break;
        case "checkbox":
        case "switch":
          add(node.stateKey, { kind: "boolean" });
          break;
        case "radio":
        case "segmented":
        case "select":
          add(node.stateKey, {
            kind: "option",
            values: node.options.map((option) => option.value),
          });
          break;
        case "slider":
          add(node.stateKey, {
            kind: "number",
            min: node.min,
            max: node.max,
            step: node.step ?? 1,
          });
          break;
        case "tabs":
          add(node.stateKey, {
            kind: "string",
            ids: node.tabs.map((tab) => tab.id),
          });
          for (const tab of node.tabs) walk(tab.children);
          break;
        case "accordion":
          for (const item of node.items) walk(item.children);
          break;
        case "conditional":
          walk(node.children);
          if (node.elseChildren) walk(node.elseChildren);
          break;
      }
      if ("children" in node && node.type !== "conditional")
        walk(node.children);
    }
  };
  walk(spec.nodes);
  return domains;
}

export type TableFormat = "text" | "number" | "status" | "progress";
export interface TableColumn {
  key: string;
  label: string;
  align?: "left" | "right" | "center";
  /** `status` renders a tone pill; `number` groups digits and aligns right. */
  format?: TableFormat;
  /** For `status`: maps a cell's display string to a semantic tone. */
  tones?: Record<string, Exclude<Tone, "default">>;
  /** For `progress`: value that fills the bar; defaults to 100. */
  max?: number;
  /** For `progress`: bar colour. */
  tone?: "accent" | "success" | "warning" | "danger" | "info";
}
export interface TableNode extends NodeBase {
  type: "table";
  columns: TableColumn[];
  rows: Record<string, Expr>[];
  /** Client-side sorting by column; no model call. */
  sortable?: boolean;
  /** Client-side substring filter across visible cells. */
  filterable?: boolean;
  filterPlaceholder?: string;
  caption?: string;
  empty?: string;
}
export interface ChartSeries {
  label: string;
  values: Expr[];
}
export interface ScatterPoint {
  x: number;
  y: number;
  label?: string;
}
export interface ChartNode extends NodeBase {
  type: "chart";
  kind: "bar" | "horizontal-bar" | "line" | "area" | "donut" | "scatter";
  /** Scatter mode: raw numeric points instead of categories. */
  points?: ScatterPoint[];
  /** X-axis label for scatter, e.g. "price". */
  xUnit?: string;
  /** Single-series data, or the slice labels for a donut. */
  data?: { label: string; value: Expr }[];
  /** Multi-series mode: one shared category axis plus aligned value arrays. */
  categories?: string[];
  series?: ChartSeries[];
  /** Shown on the value axis and in tooltips, e.g. "$" or "$k". */
  unit?: string;
  caption?: string;
  /** For line/area charts: set false to fit tight non-zero ranges instead of anchoring at 0. */
  zeroBaseline?: boolean;
}
export interface CalloutNode extends NodeBase {
  type: "callout";
  content: Expr;
  tone?: "info" | "success" | "warning" | "error" | "danger";
  /** Optional one-line heading, rendered bold above the content. */
  title?: string;
}
export interface DividerNode extends NodeBase {
  type: "divider";
  label?: string;
}
export interface CodeNode extends NodeBase {
  type: "code";
  code: string;
  language?: string;
  title?: string;
  lineNumbers?: boolean;
}
export type RichNode =
  | CheckboxNode
  | RadioNode
  | PopoverNode
  | TooltipNode
  | ImageGroupNode
  | TextNode
  | ContainerNode
  | IconNode
  | StatNode
  | ProgressNode
  | StatusNode
  | DiagramNode
  | AccordionNode
  | TimelineNode
  | VideoNode
  | AudioNode
  | LayersNode
  | EntityListNode
  | MetaNode
  | ImageNode
  | CarouselNode
  | EntityRefNode
  | ButtonNode
  | InputNode
  | SelectNode
  | SliderNode
  | SwitchNode
  | ComputedNode
  | ConditionalNode
  | TabsNode
  | TableNode
  | ChartNode
  | CalloutNode
  | DividerNode
  | CodeNode;
export interface RichSpec {
  version: 1;
  title?: string;
  nodes: RichNode[];
  entities?: Entity[];
  initialState?: Record<string, Scalar>;
}
export const LIMITS = Object.freeze({
  depth: 48,
  values: 20000,
  nodes: 1000,
  expressionDepth: 24,
  expressionNodes: 256,
  string: 16384,
  array: 1000,
  stateKeys: 128,
  evaluationSteps: 2048,
});
export class RichValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RichValidationError";
  }
}
const fail = (message: string): never => {
  throw new RichValidationError(message);
};
const forbidden = new Set(["__proto__", "prototype", "constructor"]);
/** JSON reviver guard shared by every external document parser. */
export function assertSafeJsonKey(key: string): void {
  if (forbidden.has(key)) throw new Error("Unsafe JSON key");
}
/** Every tone the icon node accepts; kept as one list so enums cannot drift. */
const TONES = [
  "default",
  "muted",
  "success",
  "warning",
  "danger",
  "info",
  "accent",
] as const;
const BRIGHT_TONES = [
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
function jsonClone(input: unknown): unknown {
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
type Obj = Record<string, unknown>;
function obj(v: unknown, path = "$"): Obj {
  if (!v || typeof v !== "object" || Array.isArray(v))
    fail(`${path}: Expected object`);
  return v as Obj;
}
function fields(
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
function str(v: unknown, path = "$"): asserts v is string {
  if (typeof v !== "string") fail(`${path}: Expected string`);
}
function num(
  v: unknown,
  min = -1e12,
  max = 1e12,
  path = "$",
): asserts v is number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max)
    fail(`${path}: Number out of bounds (${min}..${max})`);
}
function scalar(v: unknown, path = "$"): void {
  if (v !== null && !["string", "number", "boolean"].includes(typeof v))
    fail(`${path}: Expected scalar`);
  if (typeof v === "number") num(v, -1e12, 1e12, path);
}
function arr(
  v: unknown,
  fn: (item: unknown, index: number) => void,
  path = "$",
): void {
  if (!Array.isArray(v)) fail(`${path}: Expected array`);
  (v as unknown[]).forEach(fn);
}
function choice(v: unknown, options: readonly string[], path = "$"): void {
  if (typeof v !== "string" || !options.includes(v))
    fail(
      `${path}: Invalid enum value ${JSON.stringify(v)} (expected: ${options.join(", ")})`,
    );
}
function key(v: unknown, path = "$"): void {
  str(v, path);
  assertSafeKey(v, path);
}
function ident(v: unknown, path = "$"): void {
  str(v, path);
  assertSafeIdentifier(v, path);
}
function iconName(v: unknown, path = "$", label = "icon"): void {
  str(v, path);
  if (!ICON_NAME_RE.test(v) || forbidden.has(v))
    fail(`${path}: Invalid ${label}`);
}
function url(v: unknown, path = "$"): void {
  str(v, path);
  assertSafeUrl(v, path);
}
/** An entity image is either a bare URL or a captioned object. */
function galleryImage(v: unknown, path = "$"): void {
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
function captionedImage(v: unknown, path = "$"): void {
  const item = obj(v, path);
  fields(item, ["src", "alt"], ["caption"], path);
  url(item.src, `${path}.src`);
  str(item.alt, `${path}.alt`);
  if (item.caption !== undefined) str(item.caption, `${path}.caption`);
}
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
function validateClonedExpr(input: unknown, basePath = "$"): void {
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
function action(v: unknown, path = "$"): void {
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
const NODE_TYPE_HINTS: Record<string, string> = {
  heading: 'use type "text" with variant "title" or "subtitle"',
  paragraph: 'use type "text"',
  list: 'use type "entity-list" or "stack"',
  metric: 'use type "stat"',
  kpi: 'use type "stat"',
  badge: 'use type "status"',
  alert: 'use type "callout"',
  codeblock: 'use type "code"',
  gallery: 'use type "image-group"',
};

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
  const controls: Array<{
    key: string;
    kind: "boolean" | "option" | "number" | "string";
    values?: Scalar[];
    min?: number;
    max?: number;
    step?: number;
    inputType?: "text" | "number" | "date";
    ids?: string[];
  }> = [];
  let nodeCount = 0;
  if (root.entities !== undefined)
    arr(
      root.entities,
      (v, i) => {
        const ep = `$.entities[${i}]`;
        const e = obj(v, ep);
        fields(
          e,
          ["id", "kind", "title"],
          [
            "subtitle",
            "description",
            "image",
            "images",
            "facts",
            "cast",
            "sources",
            "related",
            "badge",
            "thumbShape",
            "galleryLayout",
          ],
          ep,
        );
        ident(e.id, `${ep}.id`);
        str(e.kind, `${ep}.kind`);
        str(e.title, `${ep}.title`);
        if (entityIds.has(e.id as string))
          fail(`${ep}.id: Duplicate entity id "${e.id as string}"`);
        entityIds.add(e.id as string);
        for (const k of ["subtitle", "description"])
          if (e[k] !== undefined) str(e[k], `${ep}.${k}`);
        if (e.image !== undefined) url(e.image, `${ep}.image`);
        if (e.images !== undefined)
          arr(
            e.images,
            (img, idx) => galleryImage(img, `${ep}.images[${idx}]`),
            `${ep}.images`,
          );
        if (e.facts !== undefined)
          arr(
            e.facts,
            (f, idx) => {
              const fp = `${ep}.facts[${idx}]`;
              const x = obj(f, fp);
              fields(x, ["label", "value"], [], fp);
              str(x.label, `${fp}.label`);
              scalar(x.value, `${fp}.value`);
            },
            `${ep}.facts`,
          );
        if (e.cast !== undefined)
          arr(
            e.cast,
            (member, idx) => {
              const cp = `${ep}.cast[${idx}]`;
              const x = obj(member, cp);
              fields(x, ["name"], ["role", "image"], cp);
              str(x.name, `${cp}.name`);
              if (x.role !== undefined) str(x.role, `${cp}.role`);
              if (x.image !== undefined) url(x.image, `${cp}.image`);
            },
            `${ep}.cast`,
          );
        if (e.sources !== undefined)
          arr(
            e.sources,
            (f, idx) => {
              const sp = `${ep}.sources[${idx}]`;
              const x = obj(f, sp);
              fields(x, ["title", "url"], [], sp);
              str(x.title, `${sp}.title`);
              url(x.url, `${sp}.url`);
            },
            `${ep}.sources`,
          );
        if (e.badge !== undefined) {
          const bp = `${ep}.badge`;
          const badge = obj(e.badge, bp);
          fields(badge, ["label"], ["tone"], bp);
          str(badge.label, `${bp}.label`);
          if (badge.tone !== undefined)
            choice(
              badge.tone,
              ["success", "info", "warning", "danger", "accent"],
              `${bp}.tone`,
            );
        }
        if (e.thumbShape !== undefined)
          choice(
            e.thumbShape,
            ["poster", "square", "landscape"],
            `${ep}.thumbShape`,
          );
        if (e.galleryLayout !== undefined)
          choice(e.galleryLayout, ["paired", "single"], `${ep}.galleryLayout`);
        if (e.related !== undefined)
          arr(
            e.related,
            (r, idx) => {
              ident(r, `${ep}.related[${idx}]`);
              refs.push({ id: r as string, path: `${ep}.related[${idx}]` });
            },
            `${ep}.related`,
          );
      },
      "$.entities",
    );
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
  function node(value: unknown, path: string): void {
    if (++nodeCount > LIMITS.nodes) fail(`${path}: Node budget exceeded`);
    const o = obj(value, path);
    const optional = ["id"];
    const check = (required: string[], extra: string[] = []) =>
      fields(o, ["type", ...required], [...optional, ...extra], path);
    if (o.id !== undefined) {
      ident(o.id, `${path}.id`);
      if (nodeIds.has(o.id as string))
        fail(`${path}.id: Duplicate node id "${o.id as string}"`);
      nodeIds.add(o.id as string);
    }
    switch (o.type) {
      case "text":
        check(["content"], ["variant"]);
        validateClonedExpr(o.content, `${path}.content`);
        if (o.variant !== undefined)
          choice(
            o.variant,
            ["body", "title", "subtitle", "caption"],
            `${path}.variant`,
          );
        break;
      case "stack":
      case "row":
      case "grid":
      case "card":
        check(["children"], ["gap", "columns", "title"]);
        arr(
          o.children,
          (child, i) => node(child, `${path}.children[${i}]`),
          `${path}.children`,
        );
        if (o.gap !== undefined) num(o.gap, 0, 128, `${path}.gap`);
        if (o.columns !== undefined) {
          if (o.type !== "grid" && o.type !== "row")
            fail(`${path}.columns: columns is only valid on grid and row`);
          num(o.columns, 1, 12, `${path}.columns`);
          if (!Number.isInteger(o.columns))
            fail(`${path}.columns: Columns must be integer`);
        }
        if (o.title !== undefined) str(o.title, `${path}.title`);
        break;
      case "popover":
        check(["label", "children"]);
        str(o.label, `${path}.label`);
        arr(
          o.children,
          (child, i) => node(child, `${path}.children[${i}]`),
          `${path}.children`,
        );
        break;
      case "tooltip":
        check(["label", "text"]);
        str(o.label, `${path}.label`);
        str(o.text, `${path}.text`);
        break;
      case "video": {
        check(["src"], ["poster", "title", "caption"]);
        url(o.src, `${path}.src`);
        if (o.poster !== undefined) url(o.poster, `${path}.poster`);
        if (o.title !== undefined) str(o.title, `${path}.title`);
        if (o.caption !== undefined) str(o.caption, `${path}.caption`);
        break;
      }
      case "audio": {
        check(["src"], ["title", "caption"]);
        url(o.src, `${path}.src`);
        if (o.title !== undefined) str(o.title, `${path}.title`);
        if (o.caption !== undefined) str(o.caption, `${path}.caption`);
        break;
      }
      case "image-group": {
        check(["alt"], ["src", "items", "label", "presentation"]);
        str(o.alt, `${path}.alt`);
        const hasSrc = o.src !== undefined;
        const hasItems = o.items !== undefined;
        if (hasSrc === hasItems)
          fail(`${path}: Image group needs exactly one of src or items`);
        if (hasSrc) {
          if (!Array.isArray(o.src) || o.src.length === 0)
            fail(`${path}.src: Image group cannot be empty`);
          arr(o.src, (u, i) => url(u, `${path}.src[${i}]`), `${path}.src`);
        } else {
          if (!Array.isArray(o.items) || o.items.length === 0)
            fail(`${path}.items: Image group cannot be empty`);
          arr(
            o.items,
            (item, i) => captionedImage(item, `${path}.items[${i}]`),
            `${path}.items`,
          );
        }
        if (o.label !== undefined) str(o.label, `${path}.label`);
        if (o.presentation !== undefined)
          choice(o.presentation, ["button", "gallery"], `${path}.presentation`);
        break;
      }
      case "carousel":
        check(["children"]);
        arr(
          o.children,
          (child, i) => node(child, `${path}.children[${i}]`),
          `${path}.children`,
        );
        break;
      case "icon":
        check(["name"], ["size", "tone"]);
        iconName(o.name, `${path}.name`, "icon");
        if (o.size !== undefined) num(o.size, 8, 128, `${path}.size`);
        if (o.tone !== undefined) choice(o.tone, TONES, `${path}.tone`);
        break;
      case "stat":
        check(
          ["label", "value"],
          ["delta", "deltaLabel", "hint", "tone", "icon"],
        );
        str(o.label, `${path}.label`);
        validateClonedExpr(o.value, `${path}.value`);
        if (o.delta !== undefined) validateClonedExpr(o.delta, `${path}.delta`);
        for (const k of ["deltaLabel", "hint"])
          if (o[k] !== undefined) str(o[k], `${path}.${k}`);
        if (o.tone !== undefined)
          choice(
            o.tone,
            ["success", "warning", "danger", "accent"],
            `${path}.tone`,
          );
        if (o.icon !== undefined) iconName(o.icon, `${path}.icon`, "stat icon");
        break;
      case "progress":
        check(["value"], ["max", "label", "tone", "showValue"]);
        validateClonedExpr(o.value, `${path}.value`);
        if (o.max !== undefined)
          num(o.max, Number.MIN_VALUE, 1e12, `${path}.max`);
        if (o.label !== undefined) str(o.label, `${path}.label`);
        if (o.tone !== undefined)
          choice(
            o.tone,
            ["success", "warning", "danger", "info", "accent"],
            `${path}.tone`,
          );
        if (o.showValue !== undefined && typeof o.showValue !== "boolean")
          fail(`${path}.showValue: Expected boolean`);
        break;
      case "status":
        check(["label"], ["tone"]);
        str(o.label, `${path}.label`);
        if (o.tone !== undefined) choice(o.tone, BRIGHT_TONES, `${path}.tone`);
        break;
      case "diagram": {
        check(["steps"], ["direction", "caption"]);
        if (o.direction !== undefined)
          choice(o.direction, ["horizontal", "vertical"], `${path}.direction`);
        if (o.caption !== undefined) str(o.caption, `${path}.caption`);
        if (!Array.isArray(o.steps) || o.steps.length === 0)
          fail(`${path}.steps: Diagram needs steps`);
        if ((o.steps as unknown[]).length > 12)
          fail(`${path}.steps: Too many diagram steps (max 12)`);
        const ids = new Set<string>();
        arr(
          o.steps,
          (value, i) => {
            const sp = `${path}.steps[${i}]`;
            const step = obj(value, sp);
            fields(
              step,
              ["id", "label"],
              ["detail", "tone", "connector", "depth"],
              sp,
            );
            ident(step.id, `${sp}.id`);
            str(step.label, `${sp}.label`);
            if (ids.has(step.id as string))
              fail(`${sp}.id: Duplicate diagram step "${step.id as string}"`);
            ids.add(step.id as string);
            if (step.detail !== undefined) str(step.detail, `${sp}.detail`);
            if (step.tone !== undefined)
              choice(step.tone, BRIGHT_TONES, `${sp}.tone`);
            if (step.connector !== undefined)
              str(step.connector, `${sp}.connector`);
            if (step.depth !== undefined) {
              num(step.depth, 0, 2, `${sp}.depth`);
              if (!Number.isInteger(step.depth))
                fail(`${sp}.depth: Depth must be integer`);
            }
          },
          `${path}.steps`,
        );
        break;
      }
      case "layers": {
        check(["layers"], ["caption"]);
        if (o.caption !== undefined) str(o.caption, `${path}.caption`);
        const walk = (value: unknown, depth: number, lp: string) => {
          if (!Array.isArray(value) || value.length === 0)
            fail(`${lp}: Layers need entries`);
          const entries = value as unknown[];
          if (entries.length > 6) fail(`${lp}: Too many layers (max 6)`);
          arr(
            entries,
            (entry, i) => {
              const ep = `${lp}[${i}]`;
              const layer = obj(entry, ep);
              fields(
                layer,
                ["title"],
                ["detail", "icon", "tone", "items", "layers"],
                ep,
              );
              str(layer.title, `${ep}.title`);
              if (layer.detail !== undefined) str(layer.detail, `${ep}.detail`);
              if (layer.icon !== undefined)
                iconName(layer.icon, `${ep}.icon`, "layer icon");
              if (layer.tone !== undefined)
                choice(layer.tone, BRIGHT_TONES, `${ep}.tone`);
              if (layer.items !== undefined) {
                if (!Array.isArray(layer.items) || layer.items.length === 0)
                  fail(`${ep}.items: Layer items cannot be empty`);
                const members = layer.items as unknown[];
                if (members.length > 6)
                  fail(`${ep}.items: Too many layer items (max 6)`);
                arr(
                  members,
                  (member, j) => {
                    const mp = `${ep}.items[${j}]`;
                    const item = obj(member, mp);
                    fields(item, ["label"], ["detail", "icon", "tone"], mp);
                    str(item.label, `${mp}.label`);
                    if (item.detail !== undefined)
                      str(item.detail, `${mp}.detail`);
                    if (item.icon !== undefined)
                      iconName(item.icon, `${mp}.icon`, "layer item icon");
                    if (item.tone !== undefined)
                      choice(item.tone, BRIGHT_TONES, `${mp}.tone`);
                  },
                  `${ep}.items`,
                );
              }
              if (layer.layers !== undefined) {
                if (depth >= 2) fail(`${ep}.layers: Layers nest too deep`);
                walk(layer.layers, depth + 1, `${ep}.layers`);
              }
              if (layer.items !== undefined && layer.layers !== undefined)
                fail(
                  `${ep}: A layer cannot hold items and nested layers together`,
                );
            },
            lp,
          );
        };
        walk(o.layers, 0, `${path}.layers`);
        break;
      }
      case "meta": {
        check(["items"]);
        if (!Array.isArray(o.items) || o.items.length === 0)
          fail(`${path}.items: Meta strip cannot be empty`);
        arr(
          o.items,
          (value, i) => {
            const mp = `${path}.items[${i}]`;
            const item = obj(value, mp);
            fields(item, ["text"], ["icon"], mp);
            str(item.text, `${mp}.text`);
            if (item.icon !== undefined)
              iconName(item.icon, `${mp}.icon`, "meta icon");
          },
          `${path}.items`,
        );
        break;
      }
      case "entity-list": {
        check(["entityIds"], ["layout", "searchable", "searchPlaceholder"]);
        if (!Array.isArray(o.entityIds) || o.entityIds.length === 0)
          fail(`${path}.entityIds: Entity list cannot be empty`);
        arr(
          o.entityIds,
          (value, i) => {
            ident(value, `${path}.entityIds[${i}]`);
            refs.push({
              id: value as string,
              path: `${path}.entityIds[${i}]`,
            });
          },
          `${path}.entityIds`,
        );
        if (o.layout !== undefined)
          choice(o.layout, ["compact", "feature"], `${path}.layout`);
        if (o.searchable !== undefined && typeof o.searchable !== "boolean")
          fail(`${path}.searchable: Expected boolean`);
        if (o.searchPlaceholder !== undefined) {
          str(o.searchPlaceholder, `${path}.searchPlaceholder`);
          if (o.searchable !== true)
            fail(
              `${path}.searchPlaceholder: searchPlaceholder needs searchable`,
            );
        }
        break;
      }
      case "accordion": {
        check(["items"], ["multiple"]);
        if (o.multiple !== undefined && typeof o.multiple !== "boolean")
          fail(`${path}.multiple: Expected boolean`);
        if (!Array.isArray(o.items) || o.items.length === 0)
          fail(`${path}.items: Accordion needs items`);
        if ((o.items as unknown[]).length > 20)
          fail(`${path}.items: Too many accordion items (max 20)`);
        const ids = new Set<string>();
        arr(
          o.items,
          (entry, i) => {
            const ap = `${path}.items[${i}]`;
            const item = obj(entry, ap);
            fields(
              item,
              ["id", "title", "children"],
              ["subtitle", "defaultOpen"],
              ap,
            );
            ident(item.id, `${ap}.id`);
            if (ids.has(item.id as string))
              fail(
                `${ap}.id: Duplicate accordion item id "${item.id as string}"`,
              );
            ids.add(item.id as string);
            str(item.title, `${ap}.title`);
            if (item.subtitle !== undefined)
              str(item.subtitle, `${ap}.subtitle`);
            if (
              item.defaultOpen !== undefined &&
              typeof item.defaultOpen !== "boolean"
            )
              fail(`${ap}.defaultOpen: Expected boolean`);
            arr(
              item.children,
              (child, j) => node(child, `${ap}.children[${j}]`),
              `${ap}.children`,
            );
          },
          `${path}.items`,
        );
        break;
      }
      case "timeline": {
        check(["items"], ["caption"]);
        if (o.caption !== undefined) str(o.caption, `${path}.caption`);
        if (!Array.isArray(o.items) || o.items.length === 0)
          fail(`${path}.items: Timeline needs items`);
        if ((o.items as unknown[]).length > 24)
          fail(`${path}.items: Too many timeline items (max 24)`);
        const ids = new Set<string>();
        arr(
          o.items,
          (entry, i) => {
            const tp = `${path}.items[${i}]`;
            const item = obj(entry, tp);
            fields(
              item,
              ["id", "time", "title"],
              ["detail", "tone", "icon"],
              tp,
            );
            ident(item.id, `${tp}.id`);
            if (ids.has(item.id as string))
              fail(
                `${tp}.id: Duplicate timeline item id "${item.id as string}"`,
              );
            ids.add(item.id as string);
            str(item.time, `${tp}.time`);
            str(item.title, `${tp}.title`);
            if (item.detail !== undefined) str(item.detail, `${tp}.detail`);
            if (item.tone !== undefined)
              choice(item.tone, BRIGHT_TONES, `${tp}.tone`);
            if (item.icon !== undefined)
              iconName(item.icon, `${tp}.icon`, "timeline icon");
          },
          `${path}.items`,
        );
        break;
      }
      case "image":
        check(["src", "alt"], ["caption"]);
        url(o.src, `${path}.src`);
        str(o.alt, `${path}.alt`);
        if (o.caption !== undefined) str(o.caption, `${path}.caption`);
        break;
      case "entity-ref":
        check(["entityId"]);
        ident(o.entityId, `${path}.entityId`);
        refs.push({ id: o.entityId as string, path: `${path}.entityId` });
        break;
      case "button":
        check(["label", "action"], ["variant", "disabled"]);
        str(o.label, `${path}.label`);
        action(o.action, `${path}.action`);
        if ((o.action as Obj).type === "open-entity")
          refs.push({
            id: (o.action as Obj).entityId as string,
            path: `${path}.action.entityId`,
          });
        if (o.variant !== undefined)
          choice(
            o.variant,
            ["primary", "secondary", "ghost"],
            `${path}.variant`,
          );
        if (o.disabled !== undefined)
          validateClonedExpr(o.disabled, `${path}.disabled`);
        break;
      case "input": {
        check(["stateKey"], ["label", "placeholder", "inputType"]);
        if (o.inputType !== undefined)
          choice(o.inputType, ["text", "number", "date"], `${path}.inputType`);
        const kind = o.inputType === "number" ? "number" : "string";
        stateKey(o.stateKey, kind, `${path}.stateKey`);
        controls.push({
          key: o.stateKey as string,
          kind,
          inputType: (o.inputType as "text" | "number" | "date") ?? "text",
        });
        if (o.label !== undefined) str(o.label, `${path}.label`);
        if (o.placeholder !== undefined)
          str(o.placeholder, `${path}.placeholder`);
        break;
      }
      case "checkbox":
        check(["stateKey", "label"]);
        stateKey(o.stateKey, "boolean", `${path}.stateKey`);
        controls.push({ key: o.stateKey as string, kind: "boolean" });
        str(o.label, `${path}.label`);
        break;
      case "radio":
      case "segmented":
      case "select": {
        check(["stateKey", "options"], ["label", "layout"]);
        stateKey(o.stateKey, "option", `${path}.stateKey`);
        if (o.label !== undefined) str(o.label, `${path}.label`);
        if (o.layout !== undefined) {
          if (o.type !== "radio")
            fail(`${path}.layout: layout is only valid on radio`);
          choice(o.layout, ["row", "column"], `${path}.layout`);
        }
        if (!Array.isArray(o.options) || o.options.length === 0)
          fail(`${path}.options: Options cannot be empty`);
        const seenValues = new Set<string>();
        arr(
          o.options,
          (x, i) => {
            const op = `${path}.options[${i}]`;
            const p = obj(x, op);
            fields(p, ["label", "value"], [], op);
            str(p.label, `${op}.label`);
            scalar(p.value, `${op}.value`);
            if (p.value === null)
              fail(`${op}.value: Option value cannot be null`);
            const keySig = scalarKey(p.value as Scalar);
            if (seenValues.has(keySig))
              fail(`${op}.value: Duplicate option value`);
            seenValues.add(keySig);
          },
          `${path}.options`,
        );
        controls.push({
          key: o.stateKey as string,
          kind: "option",
          values: (o.options as Array<{ value: Scalar }>).map((x) => x.value),
        });
        break;
      }
      case "slider":
        check(["stateKey", "min", "max"], ["label", "step"]);
        stateKey(o.stateKey, "number", `${path}.stateKey`);
        num(o.min, -1e12, 1e12, `${path}.min`);
        num(o.max, -1e12, 1e12, `${path}.max`);
        if ((o.min as number) >= (o.max as number))
          fail(`${path}: Invalid slider range (min must be < max)`);
        if (o.step !== undefined)
          num(
            o.step,
            1e-9,
            (o.max as number) - (o.min as number),
            `${path}.step`,
          );
        controls.push({
          key: o.stateKey as string,
          kind: "number",
          min: o.min as number,
          max: o.max as number,
          step: (o.step as number | undefined) ?? 1,
        });
        if (o.label !== undefined) str(o.label, `${path}.label`);
        break;
      case "switch":
        check(["stateKey"], ["label"]);
        stateKey(o.stateKey, "boolean", `${path}.stateKey`);
        controls.push({ key: o.stateKey as string, kind: "boolean" });
        if (o.label !== undefined) str(o.label, `${path}.label`);
        break;
      case "computed":
        check(["expr"], ["label"]);
        validateClonedExpr(o.expr, `${path}.expr`);
        if (o.label !== undefined) str(o.label, `${path}.label`);
        break;
      case "conditional":
        check(["when", "children"], ["elseChildren"]);
        validateClonedExpr(o.when, `${path}.when`);
        arr(
          o.children,
          (child, i) => node(child, `${path}.children[${i}]`),
          `${path}.children`,
        );
        if (o.elseChildren !== undefined)
          arr(
            o.elseChildren,
            (child, i) => node(child, `${path}.elseChildren[${i}]`),
            `${path}.elseChildren`,
          );
        break;
      case "tabs": {
        check(["stateKey", "tabs"]);
        stateKey(o.stateKey, "string", `${path}.stateKey`);
        if (!Array.isArray(o.tabs) || o.tabs.length === 0)
          fail(`${path}.tabs: Tabs cannot be empty`);
        const ids = new Set<string>();
        arr(
          o.tabs,
          (t, i) => {
            const tp = `${path}.tabs[${i}]`;
            const p = obj(t, tp);
            fields(p, ["id", "label", "children"], ["icon"], tp);
            ident(p.id, `${tp}.id`);
            str(p.label, `${tp}.label`);
            if (p.icon !== undefined)
              iconName(p.icon, `${tp}.icon`, "tab icon");
            if (ids.has(p.id as string))
              fail(`${tp}.id: Duplicate tab id "${p.id as string}"`);
            ids.add(p.id as string);
            arr(
              p.children,
              (child, j) => node(child, `${tp}.children[${j}]`),
              `${tp}.children`,
            );
          },
          `${path}.tabs`,
        );
        controls.push({
          key: o.stateKey as string,
          kind: "string",
          ids: [...ids],
        });
        break;
      }
      case "table": {
        check(
          ["columns", "rows"],
          ["sortable", "filterable", "filterPlaceholder", "caption", "empty"],
        );
        const keys = new Set<string>();
        arr(
          o.columns,
          (c, i) => {
            const cp = `${path}.columns[${i}]`;
            const p = obj(c, cp);
            fields(
              p,
              ["key", "label"],
              ["align", "format", "tones", "max", "tone"],
              cp,
            );
            ident(p.key, `${cp}.key`);
            str(p.label, `${cp}.label`);
            if (p.align !== undefined)
              choice(p.align, ["left", "right", "center"], `${cp}.align`);
            if (p.format !== undefined)
              choice(
                p.format,
                ["text", "number", "status", "progress"],
                `${cp}.format`,
              );
            if (p.max !== undefined) {
              num(p.max, Number.MIN_VALUE, 1e12, `${cp}.max`);
              if (p.format !== "progress")
                fail(`${cp}.max: max requires format: progress`);
            }
            if (p.tone !== undefined) {
              choice(
                p.tone,
                ["accent", "success", "warning", "danger", "info"],
                `${cp}.tone`,
              );
              if (p.format !== "progress")
                fail(`${cp}.tone: tone requires format: progress`);
            }
            if (p.tones !== undefined) {
              if (p.format !== "status")
                fail(`${cp}.tones: tones require format: status`);
              const tones = obj(p.tones, `${cp}.tones`);
              const entries = Object.entries(tones);
              if (entries.length === 0 || entries.length > 32)
                fail(`${cp}.tones: Invalid tone map size`);
              for (const [label, tone] of entries) {
                if (label.length === 0 || label.length > 64)
                  fail(`${cp}.tones: Invalid tone label`);
                choice(
                  tone,
                  BRIGHT_TONES,
                  `${cp}.tones[${JSON.stringify(label)}]`,
                );
              }
            }
            if (keys.has(p.key as string))
              fail(`${cp}.key: Duplicate column "${p.key as string}"`);
            keys.add(p.key as string);
          },
          `${path}.columns`,
        );
        arr(
          o.rows,
          (r, i) => {
            const rp = `${path}.rows[${i}]`;
            for (const [k, v] of Object.entries(obj(r, rp))) {
              if (!keys.has(k))
                fail(
                  `${rp}.${k}: Unknown table column (declared: ${[...keys].join(", ")})`,
                );
              validateClonedExpr(v, `${rp}.${k}`);
            }
          },
          `${path}.rows`,
        );
        for (const k of ["sortable", "filterable"])
          if (o[k] !== undefined && typeof o[k] !== "boolean")
            fail(`${path}.${k}: Expected boolean`);
        if (o.filterPlaceholder !== undefined) {
          str(o.filterPlaceholder, `${path}.filterPlaceholder`);
          if (o.filterable !== true)
            fail(
              `${path}.filterPlaceholder: filterPlaceholder needs filterable`,
            );
        }
        if (o.caption !== undefined) str(o.caption, `${path}.caption`);
        if (o.empty !== undefined) str(o.empty, `${path}.empty`);
        break;
      }
      case "chart": {
        check(
          ["kind"],
          [
            "data",
            "categories",
            "series",
            "points",
            "unit",
            "xUnit",
            "caption",
            "zeroBaseline",
          ],
        );
        choice(
          o.kind,
          ["bar", "horizontal-bar", "line", "area", "donut", "scatter"],
          `${path}.kind`,
        );
        if (o.zeroBaseline !== undefined) {
          if (typeof o.zeroBaseline !== "boolean")
            fail(`${path}.zeroBaseline: Expected boolean`);
          if (o.kind !== "line" && o.kind !== "area")
            fail(
              `${path}.zeroBaseline: zeroBaseline requires kind: line or area`,
            );
        }
        if (o.kind === "scatter") {
          if (
            o.data !== undefined ||
            o.series !== undefined ||
            o.categories !== undefined
          )
            fail(`${path}: Scatter uses points only`);
          if (!Array.isArray(o.points) || o.points.length === 0)
            fail(`${path}.points: Scatter needs points`);
          if ((o.points as unknown[]).length > 200)
            fail(`${path}.points: Too many scatter points (max 200)`);
          arr(
            o.points,
            (point, i) => {
              const pp = `${path}.points[${i}]`;
              const p = obj(point, pp);
              fields(p, ["x", "y"], ["label"], pp);
              num(p.x, -1e12, 1e12, `${pp}.x`);
              num(p.y, -1e12, 1e12, `${pp}.y`);
              if (p.label !== undefined) str(p.label, `${pp}.label`);
            },
            `${path}.points`,
          );
          if (o.xUnit !== undefined) str(o.xUnit, `${path}.xUnit`);
          if (o.unit !== undefined) str(o.unit, `${path}.unit`);
          if (o.caption !== undefined) str(o.caption, `${path}.caption`);
          break;
        }
        if (o.points !== undefined)
          fail(`${path}.points: points require kind: scatter`);
        if (o.xUnit !== undefined)
          fail(`${path}.xUnit: xUnit requires kind: scatter`);
        if (o.data !== undefined && o.series !== undefined)
          fail(`${path}: Chart uses data or series, not both`);
        if (o.data === undefined && o.series === undefined)
          fail(`${path}: Chart needs data or series`);
        if (o.categories !== undefined && o.series === undefined)
          fail(`${path}.categories: categories require series`);
        if (o.data !== undefined) {
          if (!Array.isArray(o.data) || o.data.length === 0)
            fail(`${path}.data: Chart data cannot be empty`);
          arr(
            o.data,
            (d, i) => {
              const dp = `${path}.data[${i}]`;
              const p = obj(d, dp);
              fields(p, ["label", "value"], [], dp);
              str(p.label, `${dp}.label`);
              validateClonedExpr(p.value, `${dp}.value`);
            },
            `${path}.data`,
          );
        }
        if (o.series !== undefined) {
          if (o.kind === "donut") fail(`${path}.series: Donut uses data only`);
          if (!Array.isArray(o.categories) || o.categories.length === 0)
            fail(`${path}.categories: Series needs categories`);
          arr(
            o.categories,
            (c, i) => str(c, `${path}.categories[${i}]`),
            `${path}.categories`,
          );
          const length = (o.categories as unknown[]).length;
          if (!Array.isArray(o.series) || o.series.length === 0)
            fail(`${path}.series: Series cannot be empty`);
          if ((o.series as unknown[]).length > 6)
            fail(`${path}.series: Too many chart series (max 6)`);
          arr(
            o.series,
            (s, i) => {
              const sp = `${path}.series[${i}]`;
              const p = obj(s, sp);
              fields(p, ["label", "values"], [], sp);
              str(p.label, `${sp}.label`);
              if (!Array.isArray(p.values) || p.values.length !== length)
                fail(
                  `${sp}.values: Series length must match categories (${length})`,
                );
              (p.values as unknown[]).forEach((v, j) =>
                validateClonedExpr(v, `${sp}.values[${j}]`),
              );
            },
            `${path}.series`,
          );
        }
        if (o.unit !== undefined) str(o.unit, `${path}.unit`);
        if (o.caption !== undefined) str(o.caption, `${path}.caption`);
        break;
      }
      case "callout":
        check(["content"], ["tone", "title"]);
        if (o.title !== undefined) str(o.title, `${path}.title`);
        validateClonedExpr(o.content, `${path}.content`);
        if (o.tone !== undefined) {
          choice(
            o.tone,
            ["info", "success", "warning", "error", "danger"],
            `${path}.tone`,
          );
          if (o.tone === "danger") o.tone = "error";
        }
        break;
      case "divider":
        check([], ["label"]);
        if (o.label !== undefined) str(o.label, `${path}.label`);
        break;
      case "code":
        check(["code"], ["language", "title", "lineNumbers"]);
        str(o.code, `${path}.code`);
        if (o.language !== undefined) str(o.language, `${path}.language`);
        if (o.title !== undefined) str(o.title, `${path}.title`);
        if (o.lineNumbers !== undefined && typeof o.lineNumbers !== "boolean")
          fail(`${path}.lineNumbers: Expected boolean`);
        break;
      default: {
        const hint =
          typeof o.type === "string" ? NODE_TYPE_HINTS[o.type] : undefined;
        fail(
          `${path}.type: Unknown node type ${JSON.stringify(o.type)}${hint ? ` (${hint})` : ""}`,
        );
      }
    }
  }
  arr(root.nodes, (n, i) => node(n, `$.nodes[${i}]`), "$.nodes");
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

export type ValidationOutcome =
  { valid: true; spec: RichSpec } | { valid: false; errors: string[] };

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
      for (const [key, desc] of Object.entries(
        Object.getOwnPropertyDescriptors(entity),
      )) {
        if (key !== "related" && "value" in desc) copy[key] = desc.value;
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
