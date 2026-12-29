import { describe, expect, it, vi } from "vitest";
import {
  apply,
  buildConfigSchema,
  buildSection,
  buildValidateTool,
  resolveSectionOrder,
} from "./index";
import { parseRichSpec } from "../core/schema";

const valid = JSON.stringify({
  version: 1,
  title: "Check",
  entities: [{ id: "one", kind: "Film", title: "One" }],
  nodes: [
    { type: "text", content: "Hello" },
    { type: "entity-ref", entityId: "one" },
  ],
});

const run = async (document: unknown) =>
  buildValidateTool().execute({ document }, {});

describe("rich_ui_validate host tool", () => {
  it("accepts a complete document and reports its shape", async () => {
    await expect(run(valid)).resolves.toEqual({
      valid: true,
      title: "Check",
      nodes: 2,
      entities: 1,
    });
  });

  it("counts nodes inside tabs and alternate branches", async () => {
    const document = JSON.stringify({
      version: 1,
      nodes: [
        {
          type: "conditional",
          when: true,
          children: [{ type: "text", content: "yes" }],
          elseChildren: [{ type: "text", content: "no" }],
        },
        {
          type: "tabs",
          stateKey: "tab",
          tabs: [
            {
              id: "a",
              label: "A",
              children: [{ type: "text", content: "in tab" }],
            },
          ],
        },
      ],
    });
    await expect(run(document)).resolves.toEqual({
      valid: true,
      nodes: 5,
      entities: 0,
    });
  });

  it("returns the schema error instead of throwing, so the model can correct it", async () => {
    const result = await run('{"version":1,"nodes":[{"type":"text"}]}');
    expect(result.valid).toBe(false);
    expect(String(result.error)).toContain("content");
  });

  it("rejects malformed JSON, unsafe keys, non-strings and the size cap", async () => {
    expect((await run("{")).valid).toBe(false);
    expect((await run('{"__proto__":{"x":1}}')).valid).toBe(false);
    expect((await run('{"version":1,"nodes":[{"type":"nope"}]}')).valid).toBe(
      false,
    );
    await expect(run(12)).rejects.toThrow("document must be a string");
    const result = await run(" ".repeat(256_001));
    expect(result.valid).toBe(false);
    expect(String(result.error)).toContain("256000");
  });

  it("registers once with the tools service and releases it on dispose", () => {
    const release = vi.fn();
    const register = vi.fn(() => release);
    const section = vi.fn();
    const dispose = apply({
      systemPrompt: {
        getSectionOrder: () => 1,
        section,
      },
      tools: { register },
    });
    expect(section).toHaveBeenCalledTimes(1);
    expect(register).toHaveBeenCalledWith(
      expect.objectContaining({ name: "rich_ui_validate" }),
    );
    dispose?.();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("does not advertise the tool when registration fails", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const section = vi.fn();
    const dispose = apply({
      systemPrompt: { getSectionOrder: () => 1, section },
      tools: {
        register: () => {
          throw new Error("unsupported schema");
        },
      },
    });
    expect(dispose).toBeUndefined();
    const text = (section.mock.calls[0]![0].text as () => string)();
    expect(text).toContain("No `rich_ui_validate` tool is registered");
    expect(text).not.toContain(
      "The host registers the `rich_ui_validate` tool",
    );
  });

  it("hides the tool instructions when the session's tool root excludes it", () => {
    const tool = buildValidateTool();
    const register = vi.fn(() => vi.fn());
    const get = vi.fn((name: string, scope?: unknown) =>
      name === "rich_ui_validate" && scope !== "chat" ? tool : undefined,
    );
    const section = vi.fn();
    apply({
      systemPrompt: { getSectionOrder: () => 1, section },
      tools: { register, get },
    });
    const text = section.mock.calls[0]![0].text as (context?: {
      scope?: unknown;
    }) => string;

    const standard = text({ scope: "standard" });
    expect(standard).toContain(
      "The host registers the `rich_ui_validate` tool",
    );
    expect(standard).toContain("rich_ui_validate({helpFor:");

    const chat = text({ scope: "chat" });
    expect(chat).not.toContain(
      "The host registers the `rich_ui_validate` tool",
    );
    expect(chat).not.toContain("rich_ui_validate({helpFor:");
    expect(chat).toContain("No `rich_ui_validate` tool is registered");
    expect(get).toHaveBeenCalledWith("rich_ui_validate", "chat");
  });

  it("makes ChatGPT-style structure the default and keeps one decision ladder", () => {
    const section = buildSection();
    expect(section).toContain("## Choose the surface");
    expect(section).toContain(
      "Never answer a collection with a Markdown table",
    );
    expect(section).toContain("Structure every substantive reply like ChatGPT");
    expect(section).toContain("anime");
    expect(section).toContain("Stop after two failed validations");
    expect(section).toContain('"entity-list"');
    expect(section).not.toContain("Use this skill for");
    expect(section).not.toContain("Do not force every answer into UI");

    const always = buildSection(true, "always");
    expect(always).toContain(
      "Use a fenced rich-ui block by default for every substantive reply",
    );
    const onDemand = buildSection(true, "on-demand");
    expect(onDemand).toContain(
      "Structure replies cleanly in scannable Markdown",
    );
  });

  it("advertises checklist in rich_ui_validate layout help", async () => {
    const result = await buildValidateTool().execute({ helpFor: "layout" }, {});
    expect(result.valid).toBe(true);
    expect(String(result.help)).toContain("checklist(");
  });

  it("keeps the inline example valid and the prompt within budget for all active modes", () => {
    for (const mode of ["default", "always", "on-demand"] as const) {
      const section = buildSection(true, mode);
      const block = /```rich-ui\n([\s\S]*?)\n```/.exec(section)?.[1];
      expect(block).toBeTruthy();
      const spec = parseRichSpec(JSON.parse(block!));
      expect(spec.entities).toHaveLength(1);
      expect(spec.nodes.map((node) => node.type)).toEqual([
        "text",
        "entity-list",
      ]);
      const normalized = section.replace(
        /\/[^\n]*?\/references\/(schema|examples)\.md/g,
        "<skill>/references/$1.md",
      );
      const words = normalized.split(/\s+/).filter(Boolean).length;
      expect(words).toBeLessThan(1250);
    }
  });

  it("is advertised in the system prompt as a tool, not a chat message", () => {
    const section = buildSection();
    expect(section).toContain("rich_ui_validate");
    expect(section).not.toContain("No rich-ui validation tool is installed");
  });
});

describe("buildConfigSchema resolution", () => {
  const makeFakeSchemastery = () => {
    const node = (kind: string, value?: unknown) => ({
      kind,
      value,
      default(v: unknown) {
        return { ...this, defaultValue: v };
      },
      description(d: string) {
        return { ...this, descriptionText: d };
      },
    });
    return {
      object: (shape: Record<string, unknown>) => ({ type: "object", shape }),
      union: (items: unknown[]) => node("union", items),
      const: (v: unknown) => node("const", v),
      boolean: () => node("boolean"),
    };
  };

  it("prefers DSH_INSTALL_DIR when available and falls back to default resolution", () => {
    const fake = makeFakeSchemastery();
    const resolve = vi.fn(
      (_id: string, opts?: { paths?: string[] }): string => {
        if (opts?.paths) throw new Error("missing in DSH_INSTALL_DIR");
        return "/default/schemastery.cjs";
      },
    );
    const loader = Object.assign((_id: string) => fake, { resolve });
    const schema = buildConfigSchema({
      installDir: "/custom/dsh",
      loader,
    }) as { type: string; shape: Record<string, unknown> };
    expect(resolve).toHaveBeenNthCalledWith(1, "@deepseek-ai/schemastery", {
      paths: ["/custom/dsh"],
    });
    expect(resolve).toHaveBeenNthCalledWith(
      2,
      "@deepseek-ai/schemastery",
      undefined,
    );
    expect(schema?.type).toBe("object");
    expect(Object.keys(schema.shape)).toEqual(["promptMode", "validateTool"]);
  });

  it("returns undefined when resolution fails or the module shape is invalid", () => {
    const missing = Object.assign(() => ({}), {
      resolve: () => {
        throw new Error("not found");
      },
    });
    expect(
      buildConfigSchema({ installDir: "/missing", loader: missing }),
    ).toBeUndefined();

    const invalid = Object.assign(() => ({ default: {} }), {
      resolve: () => "/bad/schemastery.cjs",
    });
    expect(buildConfigSchema({ loader: invalid })).toBeUndefined();
  });

  it("marks promptMode and validateTool volatile when schemastery supports it", () => {
    const volatileCalls: string[] = [];
    const makeVolatileNode = (kind: string, value?: unknown) => ({
      kind,
      value,
      default(v: unknown) {
        return { ...this, defaultValue: v };
      },
      description(d: string) {
        return { ...this, descriptionText: d };
      },
      volatile() {
        volatileCalls.push(kind);
        return { ...this, isVolatile: true };
      },
    });
    const fake = {
      object: (shape: Record<string, unknown>) => ({ type: "object", shape }),
      union: (items: unknown[]) => makeVolatileNode("union", items),
      const: (v: unknown) => makeVolatileNode("const", v),
      boolean: () => makeVolatileNode("boolean"),
    };
    const loader = Object.assign(() => fake, {
      resolve: () => "/mock/schemastery.cjs",
    });
    const schema = buildConfigSchema({ loader }) as {
      shape: {
        promptMode: { isVolatile?: boolean };
        validateTool: { isVolatile?: boolean };
      };
    };
    expect(volatileCalls).toEqual(["union", "boolean"]);
    expect(schema.shape.promptMode.isVolatile).toBe(true);
    expect(schema.shape.validateTool.isVolatile).toBe(true);
  });
});

describe("volatile config live reload", () => {
  it("syncs promptMode and validateTool on loader/volatile-update and cleans up on dispose", () => {
    let listener: ((paths?: readonly string[]) => void) | undefined;
    const unsubscribeVolatile = vi.fn();
    const disposeToolFns: ReturnType<typeof vi.fn>[] = [];
    const disposePromptFns: ReturnType<typeof vi.fn>[] = [];
    const registerTool = vi.fn(() => {
      const fn = vi.fn();
      disposeToolFns.push(fn);
      return fn;
    });
    const sectionCalls: Array<{
      text: (assembly?: { scope?: unknown }) => string;
    }> = [];
    const registerSection = vi.fn((spec) => {
      sectionCalls.push(spec);
      const fn = vi.fn();
      disposePromptFns.push(fn);
      return fn;
    });

    let mode: "default" | "always" | "on-demand" | "off" = "default";
    let enableTool = true;
    const config = {
      promptMode: { get: () => mode } as unknown as "default",
      validateTool: { get: () => enableTool } as unknown as boolean,
    };

    const dispose = apply(
      {
        systemPrompt: {
          getSectionOrder: () => 9900,
          section: registerSection,
        },
        tools: { register: registerTool },
        on: (event, cb) => {
          if (event === "loader/volatile-update") listener = cb;
          return unsubscribeVolatile;
        },
      },
      config,
    );

    expect(registerTool).toHaveBeenCalledTimes(1);
    expect(registerSection).toHaveBeenCalledTimes(1);
    expect(sectionCalls[0]!.text()).toContain(
      "Structure every substantive reply like ChatGPT",
    );
    expect(sectionCalls[0]!.text()).toContain(
      "The host registers the `rich_ui_validate` tool",
    );

    // Switch default -> always (live text callback updates without re-registering)
    mode = "always";
    listener?.(["promptMode"]);
    expect(registerSection).toHaveBeenCalledTimes(1);
    expect(sectionCalls[0]!.text()).toContain(
      "Use a fenced rich-ui block by default for every substantive reply",
    );

    // Switch always -> on-demand (live text callback updates without re-registering)
    mode = "on-demand";
    listener?.(["promptMode"]);
    expect(registerSection).toHaveBeenCalledTimes(1);
    expect(disposePromptFns[0]).not.toHaveBeenCalled();
    expect(sectionCalls[0]!.text()).toContain("when asked for visual layouts");

    // Disable validateTool -> disposes tool and removes tool instructions
    enableTool = false;
    listener?.(["validateTool"]);
    expect(disposeToolFns[0]).toHaveBeenCalledTimes(1);
    expect(sectionCalls[0]!.text()).toContain(
      "No `rich_ui_validate` tool is registered",
    );

    // Turn promptMode off -> disposes prompt section
    mode = "off";
    listener?.(["promptMode"]);
    expect(disposePromptFns[0]).toHaveBeenCalledTimes(1);

    // Re-enable both -> re-registers tool and prompt
    mode = "default";
    enableTool = true;
    listener?.(["promptMode", "validateTool"]);
    expect(registerTool).toHaveBeenCalledTimes(2);
    expect(registerSection).toHaveBeenCalledTimes(2);
    expect(sectionCalls[1]!.text()).toContain(
      "Structure every substantive reply like ChatGPT",
    );
    expect(sectionCalls[1]!.text()).toContain(
      "The host registers the `rich_ui_validate` tool",
    );

    dispose?.();
    expect(unsubscribeVolatile).toHaveBeenCalledTimes(1);
    expect(disposePromptFns[1]).toHaveBeenCalledTimes(1);
    expect(disposeToolFns[1]).toHaveBeenCalledTimes(1);
  });
});

describe("resolveSectionOrder across DSH versions", () => {
  it("uses STRUCTURED_OUTPUT when provided (DSH 0.3.x)", () => {
    const order = resolveSectionOrder({
      section: vi.fn(),
      getSectionOrder: (name) =>
        name === "STRUCTURED_OUTPUT"
          ? 9900
          : name === "DELIVERABLE_FILE_REFERENCES"
            ? 9000
            : undefined,
    });
    expect(order).toBe(9900);
  });

  it("falls back to DELIVERABLE_FILE_REFERENCES + 500 when STRUCTURED_OUTPUT is absent (DSH 0.4.x)", () => {
    const order = resolveSectionOrder({
      section: vi.fn(),
      getSectionOrder: (name) =>
        name === "DELIVERABLE_FILE_REFERENCES" ? 9000 : undefined,
    });
    expect(order).toBe(9500);
  });

  it("falls back to 9900 when neither key is defined or getSectionOrder is absent", () => {
    expect(
      resolveSectionOrder({
        section: vi.fn(),
        getSectionOrder: () => undefined,
      }),
    ).toBe(9900);
    expect(resolveSectionOrder({ section: vi.fn() })).toBe(9900);
  });

  it("passes the resolved DSH 0.4 section order when apply registers the prompt", () => {
    const section = vi.fn();
    apply({
      systemPrompt: {
        getSectionOrder: (name) =>
          name === "DELIVERABLE_FILE_REFERENCES" ? 9000 : undefined,
        section,
      },
      tools: { register: vi.fn(() => vi.fn()) },
    });
    expect(section).toHaveBeenCalledWith(
      expect.objectContaining({ name: "rich-ui:fence", order: 9500 }),
    );
  });
});
