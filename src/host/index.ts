import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertSafeJsonKey,
  parseRichSpec,
  validateRichSpec,
  type RichSpec,
} from "../core/schema";

export const name = "dsh-rich-ui-next";
export const inject = ["systemPrompt", "tools"];

export type PromptMode = "default" | "always" | "on-demand" | "off";

export interface PluginConfig {
  promptMode?: PromptMode;
  validateTool?: boolean;
}

type Disposable = (() => void) | { dispose?: () => void } | undefined | void;

function releaseDisposable(handle: Disposable): void {
  try {
    if (typeof handle === "function") handle();
    else if (handle && typeof handle.dispose === "function") handle.dispose();
  } catch {
    /* Best-effort teardown on host unload. */
  }
}

interface SchemasteryLoader {
  (id: string): unknown;
  resolve(id: string, options?: { paths?: string[] }): string;
}

function markVolatile<T>(schema: T): T {
  const candidate = schema as { volatile?: () => T } | null | undefined;
  if (candidate && typeof candidate.volatile === "function") {
    return candidate.volatile();
  }
  return schema;
}

function buildSchemaFromFactory(factory: unknown): unknown {
  const z = factory as {
    object: (shape: Record<string, unknown>) => unknown;
    union: (items: unknown[]) => {
      default: (v: unknown) => {
        description: (d: string) => unknown;
        volatile?: () => unknown;
      };
    };
    const: (v: unknown) => { description: (d: string) => unknown };
    boolean: () => {
      default: (v: boolean) => {
        description: (d: string) => unknown;
        volatile?: () => unknown;
      };
    };
  };
  if (typeof z?.object !== "function") return undefined;
  return z.object({
    promptMode: markVolatile(
      z
        .union([
          z
            .const("default")
            .description("ChatGPT 结构化排版 + 富交互增强（推荐）"),
          z
            .const("always")
            .description(
              "全量 Rich UI 模式（除极简确认外均用 Rich UI 卡片呈现）",
            ),
          z
            .const("on-demand")
            .description(
              "轻量按需模式（保持清晰 Markdown，仅明确要求时触发 Rich UI）",
            ),
          z
            .const("off")
            .description("关闭提示词注入（仅保留客户端渲染器，零额外 Token）"),
        ])
        .default("default")
        .description(
          "系统提示词注入策略；DSH 0.3+ 支持即时热生效（旧版宿主修改后需重启）。",
        ),
    ),
    validateTool: markVolatile(
      z
        .boolean()
        .default(true)
        .description(
          "注册 rich_ui_validate 预校验工具，帮助模型在输出前修正 Schema 错误。",
        ),
    ),
  });
}

function resolveSchemaAnchors(
  installDir: string | undefined,
): Array<{ paths: string[] } | undefined> {
  const seen = new Set<string>();
  const raw = [
    installDir,
    process.env.DSH_HOME,
    process.cwd(),
    dirname(process.execPath),
    process.argv[1] ? dirname(process.argv[1]) : undefined,
  ];
  const candidates: Array<{ paths: string[] } | undefined> = [];
  for (const dir of raw) {
    if (!dir || seen.has(dir)) continue;
    seen.add(dir);
    candidates.push({ paths: [dir] });
  }
  candidates.push(undefined);
  return candidates;
}

/**
 * Load `@deepseek-ai/schemastery` when running inside DSH 0.3 / 0.4 so
 * settings UI renders typed controls. Tries `DSH_INSTALL_DIR`, `DSH_HOME`,
 * `cwd`, the executable/entry directories, and default module resolution so a
 * partial/custom install dir never hides the schema. Gracefully returns
 * undefined in standalone tests.
 */
export function buildConfigSchema(options?: {
  installDir?: string;
  loader?: SchemasteryLoader;
}): unknown {
  try {
    const req: SchemasteryLoader =
      options?.loader ?? createRequire(import.meta.url);
    const installDir = options?.installDir ?? process.env.DSH_INSTALL_DIR;
    const candidates = resolveSchemaAnchors(installDir);
    let resolved: string | undefined;
    for (const candidate of candidates) {
      try {
        resolved = req.resolve("@deepseek-ai/schemastery", candidate);
        break;
      } catch {
        /* Try the next resolution candidate. */
      }
    }
    if (!resolved) return undefined;
    const mod = req(resolved) as { default?: unknown };
    return buildSchemaFromFactory(mod.default ?? mod);
  } catch {
    return undefined;
  }
}

async function loadConfigSchemaAsync(): Promise<unknown> {
  try {
    const specifier = "@deepseek-ai/schemastery";
    const mod = (await import(specifier)) as { default?: unknown };
    return buildSchemaFromFactory(mod.default ?? mod);
  } catch {
    return undefined;
  }
}

export const Config = buildConfigSchema() ?? (await loadConfigSchemaAsync());

interface HostContext {
  systemPrompt: {
    getSectionOrder?(name: string): number | undefined;
    section(section: {
      name: string;
      order: number;
      text: string | ((context?: { scope?: unknown }) => string);
      interpolate?: boolean;
    }): Disposable;
  };
  tools?: {
    register(definition: ValidateTool): Disposable;
    /** DSH 0.3 scoped lookup: undefined when the session's tool root excludes the tool (e.g. Chat mode). */
    get?(name: string, scope?: unknown): unknown;
  };
  on?(
    event: "loader/volatile-update",
    listener: (paths?: readonly string[]) => void,
  ): Disposable;
}

/**
 * Structural shape of one DSH 0.3 tool definition. The host package deliberately
 * does not import `@deepseek-ai/dsh-tools`: a plugin keeps zero runtime
 * dependencies, and the registry accepts standard JSON Schema + presentation fields.
 */
export interface ValidateTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  timeoutMs?: number;
  isConcurrencySafe?: () => boolean;
  presentCall?: (args: unknown) => string;
  presentResult?: (args: unknown, value: unknown) => string;
  output: {
    schema: Record<string, unknown>;
    render: (
      args: unknown,
      value: unknown,
    ) => Array<{ type: "text"; text: string }>;
  };
  execute(
    args: unknown,
    exec: { signal?: AbortSignal },
  ): Promise<Record<string, unknown>>;
}

const MAX_DOCUMENT = 256_000;

/** Compact in-memory schema cheat-sheets so models never need to read outside the workspace. */
export const SCHEMA_HELP: Readonly<Record<string, string>> = Object.freeze({
  chart:
    'chart: {type:"chart", kind:"bar"|"horizontal-bar"|"line"|"area"|"donut"|"scatter", unit?, xUnit?, caption?, zeroBaseline?(line/area), data?:[{label,value}], categories?:string[], series?:[{label,values:Expr[]}], points?:[{x,y,label?}]}. Use horizontal-bar for long category labels; use data OR categories+series.',
  table:
    'table: {type:"table", columns:[{key,label,align?:"left"|"right"|"center",format?:"text"|"number"|"status"|"progress",tones?:Record<string,Tone>,max?,tone?}], rows:[Record<colKey,Expr>], sortable?, filterable?, filterPlaceholder?, caption?, empty?}.',
  stat: 'stat: {type:"stat", label, value:Expr, delta?:Expr, deltaLabel?, hint?, tone?:"success"|"warning"|"danger"|"accent", icon?}. progress: {type:"progress", value:Expr, max?, label?, tone?, showValue?}. status: {type:"status", label, tone?}.',
  controls:
    'Controls declare stateKey + initialState match: input(inputType?:"text"|"number"|"date"), select/radio/segmented(options:[{label,value}]), slider(min,max,step?), switch, checkbox(label), tabs(tabs:[{id,label,icon?,children}]). button action: set|toggle|reset|open-entity|close-entity|copy|open-url|send-message.',
  entities:
    'entities[]: {id, kind, title, subtitle?, description?, image?, images?:(url|{src,alt,caption})[], facts?:[{label,value}], cast?:[{name,role?,image?}], sources?:[{title,url}], related?:id[], badge?:{label,tone?}, thumbShape?:"poster"|"square"|"landscape", galleryLayout?:"paired"|"single"}. Display with entity-list(entityIds,layout?:"compact"|"feature",searchable?,searchPlaceholder?) or entity-ref(entityId).',
  expr: 'Expr: scalar | {state:"key"} | {op, args:Expr[]}. Ops: add, sub, mul, div, mod, pow(<=1000), min, max, clamp(v,lo,hi), abs, round(x,d?), fixed(x,d?), floor, ceil, eq, ne, gt, gte, lt, lte(supports YYYY-MM-DD), and, or, not, if(cond,then,else), coalesce(...), concat(...), format(tpl,...).',
  layout:
    'Layout: stack/row/grid/card({children,gap?,columns?(grid/row 1..12),title?}), carousel({children}), checklist({title?,items:[{text:Expr,status?:"done"|"warning"|"error"|"info"|"pending",detail?:Expr,icon?}]}), accordion({items:[{id,title,subtitle?,defaultOpen?,children}],multiple?}), timeline({items:[{id,time,title,detail?,tone?,icon?}],caption?}), conditional({when:Expr,children,elseChildren?}), popover({label,children}), tooltip({label,text}), diagram({steps:[{id,label,detail?,tone?,connector?,depth?:0|1|2}],direction?,caption?}), layers({layers:[{title,detail?,icon?,tone?,items?|layers?}],caption?}), callout({content,title?,tone?:"info"|"success"|"warning"|"error"|"danger"}), divider({label?}), meta({items:[{text,icon?}]}).',
  media:
    'Media (http/https only): image({src,alt,caption?}), image-group({alt, src?:url[] | items?:[{src,alt,caption?}], label?, presentation?:"button"|"gallery"}), video({src,poster?,title?,caption?}), audio({src,title?,caption?}), code({code,language?,title?,lineNumbers?}).',
});

function formatJsonError(document: string, error: unknown): string {
  const trimmed = document.trimStart();
  if (trimmed.startsWith("```")) {
    return "Remove markdown fence markers (```rich-ui ... ```) and pass only the raw JSON object string.";
  }
  const msg = error instanceof Error ? error.message : String(error);
  const posMatch = /position\s+(\d+)/i.exec(msg);
  if (posMatch) {
    const pos = Number(posMatch[1]);
    if (Number.isFinite(pos) && pos >= 0 && pos <= document.length) {
      const before = document.slice(0, pos);
      const line = before.split("\n").length;
      const col = pos - before.lastIndexOf("\n");
      const snippet = document
        .slice(Math.max(0, pos - 24), Math.min(document.length, pos + 24))
        .replace(/\s+/g, " ");
      return `${msg} (line ${line}, col ${col} near "${snippet}")`;
    }
  }
  return msg;
}

function parseJsonString(document: string): unknown {
  if (document.length > MAX_DOCUMENT)
    throw new Error(
      `Document is longer than ${MAX_DOCUMENT} characters; split the answer or shorten the text.`,
    );
  let value: unknown;
  try {
    value = JSON.parse(document, (key, item: unknown) => {
      assertSafeJsonKey(key);
      return item;
    });
  } catch (error) {
    throw new Error(formatJsonError(document, error));
  }
  if (typeof value === "string") {
    throw new Error(
      "Document was JSON-stringified twice; pass a raw JSON object string instead of a quoted JSON string.",
    );
  }
  return value;
}

/**
 * Real validation channel for the model. The browser sees only rendered DOM,
 * so it cannot call a tool or edit the conversation. This host-side tool closes
 * that gap the right way: the model validates the exact document before it
 * emits the fence, and a rejection returns up to 8 path-annotated errors in one
 * round-trip (or an inline schema cheat-sheet via `helpFor`).
 */
export function buildValidateTool(): ValidateTool {
  return {
    name: "rich_ui_validate",
    description:
      "Validate a complete rich-ui v1 JSON document before sending it as a ```rich-ui fence — the default format for product, film, anime, book or place collections, comparisons, dashboards and local calculators. Pass the exact JSON object as a string in document, without the fence markers. Returns {valid:true,title?,nodes,entities} or {valid:false,error,errors?}. Fix all reported fields and validate again. You may also pass helpFor (chart|table|stat|controls|entities|expr|layout|media) to inspect node fields without reading disk files. This is a tool call, not a chat message.",
    timeoutMs: 5000,
    isConcurrencySafe: () => true,
    presentCall: (args) => {
      if (typeof args === "object" && args !== null) {
        const helpFor = (args as { helpFor?: unknown }).helpFor;
        if (typeof helpFor === "string" && helpFor)
          return `rich-ui schema help: ${helpFor}`;
        const doc = (args as { document?: unknown }).document;
        if (typeof doc === "string" && doc)
          return `Validate rich-ui (${doc.length} chars)`;
      }
      return "Validate rich-ui document";
    },
    presentResult: (_args, value) => {
      if (typeof value !== "object" || value === null) return "Validated";
      const res = value as {
        valid?: boolean;
        nodes?: number;
        entities?: number;
        error?: string;
        errors?: string[];
        help?: string;
      };
      if (res.help) return "Returned rich-ui schema reference";
      if (res.valid) {
        return `Valid rich-ui (${res.nodes ?? 0} nodes, ${res.entities ?? 0} entities)`;
      }
      const count = res.errors?.length ?? 1;
      return count > 1
        ? `Invalid rich-ui (${count} errors): ${res.errors?.[0] ?? res.error ?? "schema error"}`
        : `Invalid rich-ui: ${res.error ?? "schema error"}`;
    },
    parameters: {
      type: "object",
      properties: {
        document: {
          type: "string",
          description:
            "Complete rich-ui JSON document, version 1, as a string. Maximum 256000 characters.",
        },
        helpFor: {
          type: "string",
          enum: Object.keys(SCHEMA_HELP),
          description:
            "Topic name to retrieve concise schema fields in memory. Ignored when document is also supplied; takes precedence only when document is omitted.",
        },
      },
    },
    output: {
      schema: {
        type: "object",
        properties: {
          valid: { type: "boolean" },
          error: { type: "string" },
          errors: { type: "array", items: { type: "string" } },
          help: { type: "string" },
          title: { type: "string" },
          nodes: { type: "integer" },
          entities: { type: "integer" },
        },
        required: ["valid"],
      },
      render: (_args, value) => [{ type: "text", text: JSON.stringify(value) }],
    },
    async execute(args, exec) {
      exec.signal?.throwIfAborted();
      if (typeof args !== "object" || args === null)
        throw new Error("document must be a string");
      const { document, helpFor } = args as {
        document?: unknown;
        helpFor?: unknown;
      };
      if (typeof helpFor === "string" && document === undefined) {
        const topic = helpFor.trim().toLowerCase();
        const help = Object.hasOwn(SCHEMA_HELP, topic)
          ? SCHEMA_HELP[topic]
          : undefined;
        if (help === undefined) {
          const message = `Unknown topic "${helpFor}". Available topics: ${Object.keys(SCHEMA_HELP).join(", ")}`;
          return { valid: false, error: message, errors: [message], help: "" };
        }
        return { valid: true, help };
      }
      if (typeof document !== "string")
        throw new Error("document must be a string");
      let value: unknown;
      try {
        value = parseJsonString(document);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message.slice(0, 1000)
            : String(error).slice(0, 1000);
        return { valid: false, error: message, errors: [message] };
      }
      const outcome = validateRichSpec(value, 8);
      if (outcome.valid) {
        const spec = outcome.spec;
        return {
          valid: true,
          ...(spec.title === undefined ? {} : { title: spec.title }),
          nodes: countNodes(spec),
          entities: spec.entities?.length ?? 0,
        };
      }
      const combined = outcome.errors.join("; ").slice(0, 1000);
      return {
        valid: false,
        error: combined,
        errors: outcome.errors.map((e) => e.slice(0, 300)),
      };
    },
  };
}

function countNodes(spec: RichSpec): number {
  let count = 0;
  const visit = (nodes: RichSpec["nodes"]) => {
    for (const node of nodes) {
      count += 1;
      if (node.type === "conditional") {
        visit(node.children);
        if (node.elseChildren) visit(node.elseChildren);
      } else if ("children" in node) {
        visit(node.children as RichSpec["nodes"]);
      }
      if (node.type === "tabs")
        for (const tab of node.tabs) visit(tab.children);
      if (node.type === "accordion")
        for (const item of node.items) visit(item.children);
    }
  };
  visit(spec.nodes);
  return count;
}

const SKILL_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  // Source src/host and emitted lib/host share the same two-level package root.
  "../../prompt-rich-ui",
);
const PROMPT_PATH = resolve(SKILL_DIR, "prompt.md");

/**
 * The contract is part of the system prompt, not a lazily loaded skill: rich-ui
 * is a frequent output shape, and a skill lookup per answer costs more than the
 * text. Models can also call `rich_ui_validate({ helpFor })` in memory instead
 * of reading out-of-workspace files.
 */
export function buildSection(
  hasTool = true,
  mode: Exclude<PromptMode, "off"> = "default",
): string {
  const body = readFileSync(PROMPT_PATH, "utf8").trim();
  const lead =
    mode === "always"
      ? "Use a fenced rich-ui block by default for every substantive reply (troubleshooting, upgrades, checklists, comparisons, dashboards, collections). Organize with `callout`, `stat`/`meta`, `divider`, `table`, and `checklist`. Only 1-line acknowledgements stay prose. This language is NOT dsh-ui."
      : mode === "on-demand"
        ? "Structure replies cleanly in scannable Markdown (conclusion first, headings/`---`, tables, `✅`/`⚠️`/`❌` checklists, short paragraphs — never prose walls). Use a fenced rich-ui block when asked for visual layouts, dashboards, charts, calculators, comparisons, or collections. This language is NOT dsh-ui."
        : "Structure every substantive reply like ChatGPT: 1-sentence conclusion first, headings/`---` dividers, tables for upgrades/benchmarks, `✅`/`⚠️`/`❌` checklists, separate deliverables, and 2–3 line paragraphs (no prose walls). Emit a fenced rich-ui block for charts, KPIs, calculators, collections, diagrams/layers/timelines, exportable tables, or `checklist`/`callout` reports. This language is NOT dsh-ui.";
  const refs = hasTool
    ? `Need fields? Call \`rich_ui_validate({helpFor:"chart"|"table"|"stat"|"controls"|"entities"|"expr"|"layout"|"media"})\` (disk refs: ${SKILL_DIR}/references/schema.md, ${SKILL_DIR}/references/examples.md).`
    : `Reference files (only if needed): ${SKILL_DIR}/references/schema.md and ${SKILL_DIR}/references/examples.md.`;
  const toolLine = hasTool
    ? "The host registers the `rich_ui_validate` tool in this session. Call it once with the exact document before emitting each rich-ui block, fix any reported error, and send the validated document. The tool returns schema errors as a tool result; no user-visible repair message exists. Stop after two failed validations: drop optional nodes, keep the core list, retry once, then answer in prose."
    : "No `rich_ui_validate` tool is registered in this session. Do not call it; check the document against the reference files and send only a complete valid block.";
  return [lead, body, refs, toolLine].join("\n\n");
}

function readOption<T>(
  config: PluginConfig | undefined,
  key: keyof PluginConfig,
  fallback: T,
): T {
  const raw = config?.[key] as unknown;
  const val =
    typeof raw === "object" &&
    raw !== null &&
    "get" in raw &&
    typeof (raw as { get?: unknown }).get === "function"
      ? (raw as { get: () => unknown }).get()
      : raw;
  return (val === undefined ? fallback : val) as T;
}

const DEFAULT_SECTION_ORDER = 9900;

/**
 * Resolve prompt section placement across DSH versions:
 * - DSH 0.2.2 / 0.3.x exposes `STRUCTURED_OUTPUT` (9900).
 * - DSH 0.4.0+ removed `STRUCTURED_OUTPUT`; place reusable rich-ui
 *   instructions right after `DELIVERABLE_FILE_REFERENCES` (9000) and
 *   before process-specific `HARNESS_SOURCE` (10000).
 * - Hosts/stubs without `getSectionOrder` fall back to 9900.
 */
export function resolveSectionOrder(
  systemPrompt: HostContext["systemPrompt"],
): number {
  if (typeof systemPrompt.getSectionOrder === "function") {
    const structured = systemPrompt.getSectionOrder("STRUCTURED_OUTPUT");
    if (Number.isFinite(structured)) return structured as number;
    const deliverables = systemPrompt.getSectionOrder(
      "DELIVERABLE_FILE_REFERENCES",
    );
    if (Number.isFinite(deliverables)) return (deliverables as number) + 500;
  }
  return DEFAULT_SECTION_ORDER;
}

export function apply(
  ctx: HostContext,
  config?: PluginConfig,
): (() => void) | undefined {
  // Register first: the prompt must not promise a tool that this host refused.
  let tool: ValidateTool | undefined;
  let disposeTool: Disposable;
  let hasTool = false;
  let disposePrompt: Disposable;

  const syncTool = () => {
    const enableTool = readOption<boolean>(config, "validateTool", true);
    if (enableTool) {
      if (hasTool || !ctx.tools?.register) return;
      try {
        tool = buildValidateTool();
        disposeTool = ctx.tools.register(tool);
        hasTool = true;
      } catch (error) {
        tool = undefined;
        disposeTool = undefined;
        hasTool = false;
        console.warn("[rich-ui] validation tool unavailable", error);
      }
      return;
    }
    if (disposeTool || hasTool) {
      releaseDisposable(disposeTool);
      disposeTool = undefined;
      tool = undefined;
      hasTool = false;
    }
  };

  // A registered tool is not necessarily callable: DSH 0.3 tool roots (such as
  // the Chat preset, which allows only web tools) filter registrations per
  // session. The prompt text is resolved per assembly so it never tells the
  // model to call a tool that the session's tool root hides.
  const toolAvailable = (assembly?: { scope?: unknown }): boolean => {
    if (!hasTool || !tool) return false;
    const lookup = ctx.tools?.get;
    if (typeof lookup !== "function") return true;
    try {
      return lookup.call(ctx.tools, tool.name, assembly?.scope) !== undefined;
    } catch {
      // No root selected yet (registry-only presentation): keep the legacy text.
      return true;
    }
  };

  const syncPrompt = (rethrowOnError: boolean) => {
    const promptMode = readOption<PromptMode>(config, "promptMode", "default");
    if (promptMode === "off") {
      if (disposePrompt) {
        releaseDisposable(disposePrompt);
        disposePrompt = undefined;
      }
      return;
    }
    if (disposePrompt) return;
    try {
      disposePrompt = ctx.systemPrompt.section({
        name: "rich-ui:fence",
        order: resolveSectionOrder(ctx.systemPrompt),
        text: (assembly) => {
          const liveMode = readOption<PromptMode>(
            config,
            "promptMode",
            "default",
          );
          return liveMode === "off"
            ? ""
            : buildSection(toolAvailable(assembly), liveMode);
        },
        interpolate: false,
      });
    } catch (error) {
      if (rethrowOnError) {
        releaseDisposable(disposeTool);
        disposeTool = undefined;
        throw error;
      }
      console.warn("[rich-ui] systemPrompt update failed", error);
    }
  };

  syncTool();
  syncPrompt(true);

  let disposeVolatile: Disposable;
  if (typeof ctx.on === "function") {
    try {
      disposeVolatile = ctx.on("loader/volatile-update", () => {
        syncTool();
        syncPrompt(false);
      });
    } catch (error) {
      console.warn("[rich-ui] volatile config listener unavailable", error);
    }
  }

  if (!disposePrompt && !disposeTool && !disposeVolatile) return undefined;
  return () => {
    releaseDisposable(disposeVolatile);
    releaseDisposable(disposePrompt);
    releaseDisposable(disposeTool);
  };
}

export { parseRichSpec };
