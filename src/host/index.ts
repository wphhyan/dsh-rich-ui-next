import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseRichSpec, type RichSpec } from "../core/schema";

export const name = "dsh-rich-ui-next";
export const inject = ["systemPrompt", "tools"];

type Disposable = (() => void) | { dispose?: () => void } | undefined | void;

function releaseDisposable(handle: Disposable): void {
  try {
    if (typeof handle === "function") handle();
    else if (handle && typeof handle.dispose === "function") handle.dispose();
  } catch {
    /* Best-effort teardown on host unload. */
  }
}

interface HostContext {
  systemPrompt: {
    getSectionOrder?(name: string): number;
    section(section: {
      name: string;
      order: number;
      text: string;
      interpolate?: boolean;
    }): Disposable;
  };
  tools?: {
    register(definition: ValidateTool): Disposable;
  };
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

function parseDocument(document: string): RichSpec {
  if (document.length > MAX_DOCUMENT)
    throw new Error(
      `Document is longer than ${MAX_DOCUMENT} characters; split the answer or shorten the text.`,
    );
  let value: unknown;
  try {
    value = JSON.parse(document, (key, item: unknown) => {
      if (key === "__proto__" || key === "constructor" || key === "prototype")
        throw new Error("Unsafe JSON key");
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
  return parseRichSpec(value);
}

/**
 * Real validation channel for the model. The browser sees only rendered DOM,
 * so it cannot call a tool or edit the conversation. This host-side tool closes
 * that gap the right way: the model validates the exact document before it
 * emits the fence, and a rejection is a tool result rather than a visible user
 * message.
 */
export function buildValidateTool(): ValidateTool {
  return {
    name: "rich_ui_validate",
    description:
      "Validate a complete rich-ui v1 JSON document before sending it as a ```rich-ui fence — the default format for product, film, anime, book or place collections, comparisons, dashboards and local calculators. Pass the exact JSON object as a string in document, without the fence markers. Returns {valid:true,title?,nodes,entities} or {valid:false,error}. Fix the reported field and validate again. Call it only immediately before sending a block, not to decide whether rich-ui fits. This is a tool call, not a chat message: it does not ask the user, does not edit the answer, and leaves no repair prompt in the conversation.",
    timeoutMs: 5000,
    isConcurrencySafe: () => true,
    presentCall: (args) => {
      const doc =
        typeof args === "object" &&
        args !== null &&
        typeof (args as { document?: unknown }).document === "string"
          ? (args as { document: string }).document
          : "";
      return doc
        ? `Validate rich-ui (${doc.length} chars)`
        : "Validate rich-ui document";
    },
    presentResult: (_args, value) => {
      if (typeof value !== "object" || value === null) return "Validated";
      const res = value as {
        valid?: boolean;
        nodes?: number;
        entities?: number;
        error?: string;
      };
      if (res.valid) {
        return `Valid rich-ui (${res.nodes ?? 0} nodes, ${res.entities ?? 0} entities)`;
      }
      return `Invalid rich-ui: ${res.error ?? "schema error"}`;
    },
    parameters: {
      type: "object",
      properties: {
        document: {
          type: "string",
          description:
            "Complete rich-ui JSON document, version 1, as a string. Maximum 256000 characters.",
        },
      },
      required: ["document"],
    },
    output: {
      schema: {
        type: "object",
        properties: {
          valid: { type: "boolean" },
          error: { type: "string" },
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
      if (
        typeof args !== "object" ||
        args === null ||
        typeof (args as { document?: unknown }).document !== "string"
      )
        throw new Error("document must be a string");
      const document = (args as { document: string }).document;
      try {
        const spec = parseDocument(document);
        return {
          valid: true,
          ...(spec.title === undefined ? {} : { title: spec.title }),
          nodes: countNodes(spec),
          entities: spec.entities?.length ?? 0,
        };
      } catch (error) {
        return {
          valid: false,
          error:
            error instanceof Error
              ? error.message.slice(0, 1000)
              : String(error).slice(0, 1000),
        };
      }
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
 * text. Reference files stay on disk and are opened only when a block was
 * rejected or an unfamiliar node is needed; their absolute paths are part of
 * the prompt so the model never has to guess where they are.
 */
export function buildSection(hasTool = true): string {
  const body = readFileSync(PROMPT_PATH, "utf8").trim();
  return [
    "Use a fenced rich-ui block for collections and comparisons by default: product, film, anime, book or place lists, dashboards, quotes and calculators. Keep single facts and short explanations as prose. This language is NOT dsh-ui.",
    body,
    `Reference files, opened only if a block was rejected or you need an unfamiliar node: ${SKILL_DIR}/references/schema.md and ${SKILL_DIR}/references/examples.md. Do not read them pre-emptively.`,
    hasTool
      ? "The host registers the `rich_ui_validate` tool. Call it once with the exact document before emitting each rich-ui block, fix any reported error, and send the validated document. The tool returns a schema error as a tool result; no user-visible repair message exists."
      : "No `rich_ui_validate` tool is registered on this host. Do not call it; check the document against the reference files and send only a complete valid block.",
  ].join("\n\n");
}

export function apply(ctx: HostContext): (() => void) | undefined {
  // Register first: the prompt must not promise a tool that this host refused.
  let disposeTool: Disposable;
  let hasTool = false;
  if (ctx.tools?.register) {
    try {
      disposeTool = ctx.tools.register(buildValidateTool());
      hasTool = true;
    } catch (error) {
      console.warn("[rich-ui] validation tool unavailable", error);
    }
  }
  let disposePrompt: Disposable;
  try {
    const order =
      typeof ctx.systemPrompt.getSectionOrder === "function"
        ? ctx.systemPrompt.getSectionOrder("STRUCTURED_OUTPUT")
        : 9900;
    disposePrompt = ctx.systemPrompt.section({
      name: "rich-ui:fence",
      order: Number.isFinite(order) ? order : 9900,
      text: buildSection(hasTool),
      interpolate: false,
    });
  } catch (error) {
    releaseDisposable(disposeTool);
    throw error;
  }
  if (!disposePrompt && !disposeTool) return undefined;
  return () => {
    releaseDisposable(disposePrompt);
    releaseDisposable(disposeTool);
  };
}
