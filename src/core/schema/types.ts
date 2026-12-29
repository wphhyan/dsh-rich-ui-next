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
export type ChecklistStatus = "done" | "warning" | "error" | "info" | "pending";
export interface ChecklistItem {
  text: Expr;
  status?: ChecklistStatus;
  detail?: Expr;
  icon?: string;
}
export interface ChecklistNode extends NodeBase {
  type: "checklist";
  title?: string;
  items: ChecklistItem[];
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
  | ChecklistNode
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
export type ValidationOutcome =
  { valid: true; spec: RichSpec } | { valid: false; errors: string[] };
