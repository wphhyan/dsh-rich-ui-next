// @vitest-environment jsdom
import React from "react";
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { evaluate } from "../../src/core/evaluator";
import { parseRichSpec, validateRichSpec } from "../../src/core/schema";
import { apply as applyClient, isRichFence } from "../../src/host/client";
import { apply as applyHost, buildValidateTool } from "../../src/host/index";
import { Diagnostic, explain } from "../../src/ui/Diagnostic";
import { EntityDetails } from "../../src/ui/EntityDetails";
import { EntityList } from "../../src/ui/EntityList";
import { InlineGallery } from "../../src/ui/Gallery";
import { setRichUiLocale } from "../../src/ui/i18n";
import { resolveIcon } from "../../src/ui/icons";
import { Inline } from "../../src/ui/inline";
import { RichResponse } from "../../src/ui/RichResponse";
import { Picture } from "../../src/ui/Picture";
import { Chart } from "../../src/ui/blocks/Chart";
import { CodeBlock, tokenize } from "../../src/ui/blocks/CodeBlock";
import {
  formatTableCsv,
  formatTableMarkdown,
  SortableTable,
} from "../../src/ui/blocks/Table";

async function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(node);
  });
  return {
    host,
    async unmount() {
      await act(async () => root.unmount());
      host.remove();
    },
  };
}

afterEach(() => {
  setRichUiLocale(undefined);
  document.body.innerHTML = "";
});

describe("dsh-rich-ui-next v0.8 upgrades & regressions", () => {
  it("supports mortgage pow, exact decimal round, no -0, and new evaluator ops", () => {
    expect(evaluate({ op: "pow", args: [1.005, 360] })).toBeCloseTo(
      6.022575,
      4,
    );
    expect(evaluate({ op: "round", args: [1.005, 2] })).toBe(1.01);
    expect(Object.is(evaluate({ op: "round", args: [-0.001, 2] }), 0)).toBe(
      true,
    );
    expect(
      evaluate({ op: "if", args: [false, { op: "div", args: [1, 0] }, 42] }),
    ).toBe(42);
    expect(evaluate({ op: "coalesce", args: [null, "", "fallback"] })).toBe(
      "fallback",
    );
    expect(evaluate({ op: "clamp", args: [150, 0, 100] })).toBe(100);
    expect(evaluate({ op: "fixed", args: [10.5, 2] })).toBe("10.50");
    expect(evaluate({ op: "lt", args: ["2026-01-01", "2026-12-31"] })).toBe(
      true,
    );
  });

  it("fast-paths parsed expressions with orders-of-magnitude lower overhead", () => {
    const spec = parseRichSpec({
      version: 1,
      initialState: { qty: 3, price: 19.99 },
      nodes: [
        {
          type: "computed",
          expr: {
            op: "fixed",
            args: [
              { op: "mul", args: [{ state: "qty" }, { state: "price" }] },
              2,
            ],
          },
        },
      ],
    });
    const expr = (spec.nodes[0] as { expr: Parameters<typeof evaluate>[0] })
      .expr;
    const state = { qty: 3, price: 19.99 };
    const start = performance.now();
    let last: unknown;
    for (let i = 0; i < 10_000; i++) {
      last = evaluate(expr, state);
    }
    const elapsed = performance.now() - start;
    expect(last).toBe("59.97");
    expect(elapsed).toBeLessThan(250);
  });

  it("allows benign 'token' table column while blocking credential state keys and prototype icon names", () => {
    expect(() =>
      parseRichSpec({
        version: 1,
        nodes: [
          {
            type: "table",
            columns: [
              { key: "model", label: "Model" },
              { key: "token", label: "Tokens", format: "number" },
            ],
            rows: [{ model: "DeepSeek", token: 128000 }],
          },
        ],
      }),
    ).not.toThrow();

    for (const bad of [
      "user_password",
      "openai_api_key",
      "client_secret",
      "credit_card",
    ]) {
      expect(() =>
        parseRichSpec({
          version: 1,
          nodes: [{ type: "input", stateKey: bad }],
        }),
      ).toThrow(/Unsafe key/);
    }

    expect(resolveIcon("constructor")).toBeUndefined();
    expect(resolveIcon("__proto__")).toBeUndefined();
    expect(() =>
      parseRichSpec({
        version: 1,
        nodes: [{ type: "icon", name: "constructor" }],
      }),
    ).toThrow(/Invalid icon/);
    expect(() =>
      parseRichSpec({
        version: 1,
        nodes: [
          {
            type: "layers",
            layers: [{ title: "L", icon: "__proto__" }],
          },
        ],
      }),
    ).toThrow(/Invalid layer icon/);
  });

  it("provides path-annotated diagnostics and accepts danger tone alias on callout", () => {
    expect(() =>
      parseRichSpec({
        version: 1,
        nodes: [{ type: "heading", content: "Hi" }],
      }),
    ).toThrow(/\$\.nodes\[0\]\.type:.*use type "text"/);

    const parsed = parseRichSpec({
      version: 1,
      nodes: [{ type: "callout", content: "Alert", tone: "danger" }],
    });
    expect((parsed.nodes[0] as { tone?: string }).tone).toBe("error");
  });

  it("disposes Cordis Fiber handles cleanly on client apply() teardown", () => {
    const disposeSidebar = vi.fn();
    const disposeSlots = vi.fn();
    const disposeConfigForms = vi.fn();
    const disposeRemote = vi.fn();
    const disposeRemoteSettings = vi.fn();
    const dispose = applyClient({
      sessions: {
        list: { getSnapshot: () => ({ ids: [] }) },
        retainInfo: () => ({ getSnapshot: () => ({ retainedBy: {} }) }),
        scope: () => undefined,
      },
      inject(names) {
        if (names.includes("sidebarRight")) return { dispose: disposeSidebar };
        if (names.includes("configForms"))
          return { dispose: disposeConfigForms };
        if (names.includes("remote:settings"))
          return { dispose: disposeRemoteSettings };
        if (names.includes("remote")) return { dispose: disposeRemote };
        return { dispose: disposeSlots };
      },
    });
    expect(() => dispose()).not.toThrow();
    expect(disposeSidebar).toHaveBeenCalledTimes(1);
    expect(disposeSlots).toHaveBeenCalledTimes(1);
    expect(disposeConfigForms).toHaveBeenCalledTimes(1);
    expect(disposeRemote).toHaveBeenCalledTimes(1);
    expect(disposeRemoteSettings).toHaveBeenCalledTimes(1);
  });

  it("never triggers Cordis AccessError when reading uninjected services on a strict Context Proxy", async () => {
    let remoteSettingsInjected = false;
    const registered: Array<{
      options: { name: string; id?: string; key?: string };
      component: React.ComponentType<Record<string, unknown>>;
    }> = [];
    const services: Record<string, unknown> = {
      slots: {
        inject(_name: string, cb: () => () => void) {
          return cb();
        },
        register(
          options: { name: string; id?: string; key?: string },
          component: React.ComponentType<Record<string, unknown>>,
        ) {
          registered.push({ options, component });
          return () => {};
        },
      },
      remote: new Proxy(
        {
          settings: {
            describe: vi.fn(async () => ({
              ok: true,
              value: {
                writable: true,
                namespaces: [
                  {
                    ns: "rich-ui-next",
                    value: { promptMode: "always", validateTool: true },
                    revision: 2,
                    writable: true,
                  },
                ],
              },
            })),
          },
        },
        {
          get(target, prop) {
            if (prop === "settings" && !remoteSettingsInjected) {
              throw new Error(
                'cannot get property "remote:settings" without inject',
              );
            }
            return Reflect.get(target, prop);
          },
        },
      ),
    };
    const makeProxy = (allowed: Set<string>) =>
      new Proxy(
        {
          sessions: {
            list: { getSnapshot: () => ({ ids: [] }) },
            retainInfo: () => ({ getSnapshot: () => ({ retainedBy: {} }) }),
            scope: () => undefined,
          },
          get(name: string) {
            return allowed.has(name) ? services[name] : undefined;
          },
          inject(
            names: string[],
            cb: (injected: { get(name: string): unknown }) => unknown,
          ) {
            if (names.every((n) => n === "remote:settings" || n in services)) {
              if (names.includes("remote:settings")) {
                remoteSettingsInjected = true;
              }
              const child = makeProxy(new Set([...allowed, ...names]));
              return cb(child);
            }
            return () => {};
          },
        },
        {
          get(target, prop) {
            if (typeof prop === "string" && prop in services) {
              if (!allowed.has(prop)) {
                throw new Error(`cannot get property "${prop}" without inject`);
              }
              return services[prop];
            }
            return Reflect.get(target, prop);
          },
        },
      );

    let dispose!: () => void;
    expect(() => {
      dispose = applyClient(
        makeProxy(new Set()) as unknown as Parameters<typeof applyClient>[0],
      );
    }).not.toThrow();

    expect(registered.map((r) => r.options.name)).toContain("settings.section");
    expect(registered.map((r) => r.options.name)).toContain(
      "settings.section.icon",
    );
    expect(registered.map((r) => r.options.name)).toContain(
      "plugins.bundle.config",
    );
    expect(registered.map((r) => r.options.name)).toContain(
      "plugins.row.config",
    );

    const section = registered.find(
      (r) => r.options.name === "settings.section",
    )!;
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(React.createElement(section.component, { view: "page" }));
        for (let i = 0; i < 6; i += 1) await Promise.resolve();
      });
      const select = container.querySelector("select") as HTMLSelectElement;
      const checkbox = container.querySelector(
        'input[type="checkbox"]',
      ) as HTMLInputElement;
      expect(select?.value).toBe("always");
      expect(checkbox?.checked).toBe(true);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      dispose();
    }
  });

  it("does not misclassify plain JSON code blocks as rich-ui and supports out-of-order streaming keys", () => {
    const source = document.createElement("div");
    const body = document.createElement("pre");
    source.append(body);
    expect(
      isRichFence(source, body, '{"version": 1, "name": "pkg"}', false),
    ).toBe(false);
    expect(
      isRichFence(
        source,
        body,
        '{"title": "Dashboard", "version": 1, "nodes": [',
        true,
      ),
    ).toBe(true);
  });

  it("exposes DSH 0.3 tool metadata and actionable JSON errors on rich_ui_validate", async () => {
    const tool = buildValidateTool();
    expect(tool.isConcurrencySafe?.()).toBe(true);
    expect(tool.timeoutMs).toBe(5000);
    expect(tool.presentCall?.({ document: "{}" })).toContain("2 chars");
    expect(
      tool.presentResult?.({}, { valid: true, nodes: 3, entities: 1 }),
    ).toContain("3 nodes");

    const fenced = await tool.execute({ document: "```rich-ui\n{}\n```" }, {});
    expect(fenced.valid).toBe(false);
    expect(String(fenced.error)).toContain("Remove markdown fence markers");

    const doubleEncoded = await tool.execute(
      { document: JSON.stringify('{"version":1,"nodes":[]}') },
      {},
    );
    expect(doubleEncoded.valid).toBe(false);
    expect(String(doubleEncoded.error)).toContain("stringified twice");
  });

  it("fixes CodeBlock highlighting for CSS hex/vars, JS decrements, uppercase SQL and TS labels", async () => {
    const cssTokens = tokenize("color: #fff; background: var(--ru-bg);", "css");
    expect(cssTokens.some((tok) => tok.kind === "comment")).toBe(false);
    const jsTokens = tokenize("let i = 1; i--; return i;", "js");
    expect(
      jsTokens.some((tok) => tok.text === "return" && tok.kind === "keyword"),
    ).toBe(true);
    const sqlTokens = tokenize("SELECT id FROM users WHERE active = 1;", "sql");
    expect(
      sqlTokens.filter((tok) => tok.kind === "keyword").map((tok) => tok.text),
    ).toEqual(["SELECT", "FROM", "WHERE"]);

    const view = await mount(
      <CodeBlock code="const x: number = 1;" language="typescript" />,
    );
    expect(view.host.querySelector(".ru-code-lang")?.textContent).toBe(
      "TypeScript",
    );
    const wrapBtn = view.host.querySelector<HTMLButtonElement>(
      "button[aria-pressed]",
    );
    expect(wrapBtn).toBeTruthy();
    await act(async () => wrapBtn!.click());
    expect(view.host.querySelector(".ru-code-wrap")).toBeTruthy();
    await view.unmount();
  });

  it("parses parenthesized URLs, bold with asterisks, and literal triple backticks safely in Inline", async () => {
    const view = await mount(
      <Inline text="See [Rust](https://en.wikipedia.org/wiki/Rust_(programming_language)) and **a * b** and **c * d** and ```" />,
    );
    const link = view.host.querySelector("a");
    expect(link?.getAttribute("href")).toBe(
      "https://en.wikipedia.org/wiki/Rust_(programming_language)",
    );
    const strongs = [...view.host.querySelectorAll("strong")].map(
      (el) => el.textContent,
    );
    expect(strongs).toEqual(["a * b", "c * d"]);
    expect(view.host.querySelector("code")).toBeNull();
    await view.unmount();
  });

  it("renders Donut tooltips, empty Scatter guard, safe EntityDetails URLs, Picture a11y and Chinese i18n", async () => {
    const donutView = await mount(
      <Chart
        node={{
          type: "chart",
          kind: "donut",
          data: [{ label: "Only", value: 100 }],
        }}
        state={{}}
      />,
    );
    const slice =
      donutView.host.querySelector<SVGCircleElement>('circle[role="img"]');
    expect(slice).toBeTruthy();
    await act(async () => slice!.focus());
    expect(
      donutView.host.querySelector(".ru-chart-tip")?.textContent,
    ).toContain("Only");
    await donutView.unmount();

    const scatterView = await mount(
      <Chart
        node={{ type: "chart", kind: "scatter", points: [] }}
        state={{}}
      />,
    );
    expect(scatterView.host.innerHTML).not.toContain("NaN");
    await scatterView.unmount();

    const entityView = await mount(
      <EntityDetails
        entity={{
          id: "e1",
          kind: "Note",
          title: "Test",
          sources: [{ title: "Broken", url: "not-a-url" }],
        }}
        entities={[]}
        onSelect={() => {}}
      />,
    );
    expect(entityView.host.textContent).toContain("not-a-url");
    await entityView.unmount();

    const picView = await mount(
      <Picture src="https://example.org/x.png" alt="" />,
    );
    const img = picView.host.querySelector("img")!;
    await act(async () => {
      img.dispatchEvent(new Event("error"));
    });
    const fallback = picView.host.querySelector(".ru-image-fallback")!;
    expect(fallback.getAttribute("role")).toBeNull();
    expect(fallback.getAttribute("aria-hidden")).toBe("true");
    await picView.unmount();

    setRichUiLocale("zh");
    expect(explain("$.nodes[0]: Missing title")).toContain("缺少必填字段");
    const diagView = await mount(
      <Diagnostic error="$.nodes[0]: Missing title" source="{}" />,
    );
    expect(diagView.host.textContent).toContain("富交互块未能解析");
    await diagView.unmount();
  });

  it("collects multiple path-annotated errors in one validateRichSpec / rich_ui_validate call", async () => {
    const multiBad = {
      version: 1,
      nodes: [
        { type: "stat", label: "KPI", value: 1, tone: "purple" },
        { type: "text", content: "ok" },
        { type: "heading", content: "bad" },
      ],
    };
    const outcome = validateRichSpec(multiBad);
    expect(outcome.valid).toBe(false);
    if (!outcome.valid) {
      expect(outcome.errors.length).toBe(2);
      expect(outcome.errors[0]).toContain("$.nodes[0].tone");
      expect(outcome.errors[1]).toContain("$.nodes[2].type");
    }

    const tool = buildValidateTool();
    const res = await tool.execute({ document: JSON.stringify(multiBad) }, {});
    expect(res.valid).toBe(false);
    expect(Array.isArray(res.errors)).toBe(true);
    expect((res.errors as string[]).length).toBe(2);
  });

  it("returns in-memory schema help via rich_ui_validate({ helpFor }) without reading disk", async () => {
    const tool = buildValidateTool();
    const chartHelp = await tool.execute({ helpFor: "chart" }, {});
    expect(chartHelp.valid).toBe(true);
    expect(String(chartHelp.help)).toContain("scatter");

    const exprHelp = await tool.execute({ helpFor: "expr" }, {});
    expect(exprHelp.valid).toBe(true);
    expect(String(exprHelp.help)).toContain("coalesce");
    expect(tool.presentCall?.({ helpFor: "chart" })).toContain("chart");
    const trimmed = await tool.execute({ helpFor: "  Chart  " }, {});
    expect(trimmed.valid).toBe(true);
    const unknown = await tool.execute({ helpFor: "unknown-topic" }, {});
    expect(unknown.valid).toBe(false);
    expect(String(unknown.error)).toContain("Unknown topic");
  });

  it("respects DSH 0.3 plugin config promptMode (default/on-demand/off) and validateTool flag", () => {
    const section = vi.fn(
      (_arg: { text: string | ((context?: { scope?: unknown }) => string) }) =>
        () => {},
    );
    const register = vi.fn(() => () => {});
    const ctx = {
      systemPrompt: { getSectionOrder: () => 9000, section },
      tools: { register },
    };

    const offDispose = applyHost(ctx, {
      promptMode: "off",
      validateTool: false,
    });
    expect(section).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
    expect(offDispose).toBeUndefined();

    const onDemandDispose = applyHost(ctx, {
      promptMode: { get: () => "on-demand" } as unknown as "on-demand",
      validateTool: { get: () => true } as unknown as boolean,
    });
    expect(register).toHaveBeenCalledTimes(1);
    expect(section).toHaveBeenCalledTimes(1);
    const text = section.mock.calls[0]![0].text;
    expect(String(typeof text === "function" ? text() : text)).toContain(
      "when asked for visual layouts",
    );
    onDemandDispose?.();
  });

  it("formats Table CSV/Markdown safely and supports filter clear + 50-row collapse/expand", async () => {
    const cols = [
      { key: "name", label: "Name" },
      { key: "note", label: "Note", align: "right" as const },
    ];
    const sampleRows = [
      { cells: [{ text: 'A, "quoted"' }, { text: "a | b" }] },
    ];
    expect(formatTableCsv(cols, sampleRows)).toBe(
      'Name,Note\n"A, ""quoted""",a | b',
    );
    expect(formatTableMarkdown(cols, sampleRows)).toContain("| --- | ---: |");
    expect(formatTableMarkdown(cols, sampleRows)).toContain("a \\| b");

    const manyRows = Array.from({ length: 60 }, (_, idx) => ({
      name: `Row ${idx + 1}`,
      note: idx + 1,
    }));
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const view = await mount(
      <SortableTable
        node={{
          type: "table",
          columns: cols,
          rows: manyRows,
          filterable: true,
        }}
        state={{}}
      />,
    );
    expect(view.host.querySelectorAll("tbody tr")).toHaveLength(50);
    const expandBtn =
      view.host.querySelector<HTMLButtonElement>(".ru-table-expand");
    expect(expandBtn?.textContent).toContain("60");
    await act(async () => expandBtn!.click());
    expect(view.host.querySelectorAll("tbody tr")).toHaveLength(60);

    const mdBtn = view.host.querySelector<HTMLButtonElement>(
      'button[aria-label="Copy Markdown"]',
    );
    await act(async () => mdBtn!.click());
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(String(writeText.mock.calls[0]![0])).toContain("| Row 1 | 1 |");
    await view.unmount();
  });

  it("localizes EntityList and InlineGallery aria labels into Chinese", async () => {
    setRichUiLocale("zh");
    const listView = await mount(
      <EntityList
        node={{ type: "entity-list", entityIds: ["e1"] }}
        entities={[{ id: "e1", kind: "工具", title: "DeepSeek" }]}
        onOpen={() => {}}
      />,
    );
    expect(
      listView.host.querySelector("button")?.getAttribute("aria-label"),
    ).toBe("详情：DeepSeek");
    await listView.unmount();

    const galView = await mount(
      <InlineGallery
        images={[
          { src: "https://example.org/1.png", alt: "图1" },
          { src: "https://example.org/2.png", alt: "图2" },
        ]}
      />,
    );
    expect(
      galView.host.querySelector('button[aria-label="上一张图片"]'),
    ).toBeTruthy();
    expect(
      galView.host.querySelector('button[aria-label="下一张图片"]'),
    ).toBeTruthy();
    await galView.unmount();
  });

  it("renders v1.0 accordion with single/multi toggle and initializes nested controls", async () => {
    const spec = parseRichSpec({
      version: 1,
      initialState: { agree: true },
      nodes: [
        {
          type: "accordion",
          multiple: false,
          items: [
            {
              id: "faq1",
              title: "First question",
              subtitle: "Summary",
              defaultOpen: true,
              children: [
                { type: "checkbox", stateKey: "agree", label: "Confirmed" },
              ],
            },
            {
              id: "faq2",
              title: "Second question",
              children: [{ type: "text", content: "Second body" }],
            },
          ],
        },
      ],
    });
    const view = await mount(<RichResponse spec={spec} parsedSpec={spec} />);
    const buttons = view.host.querySelectorAll<HTMLButtonElement>(
      ".ru-accordion-trigger",
    );
    expect(buttons).toHaveLength(2);
    expect(buttons[0]!.getAttribute("aria-expanded")).toBe("true");
    expect(buttons[1]!.getAttribute("aria-expanded")).toBe("false");
    expect(view.host.textContent).toContain("Confirmed");

    // multiple=false collapses the first panel when opening the second.
    await act(async () => buttons[1]!.click());
    expect(buttons[0]!.getAttribute("aria-expanded")).toBe("false");
    expect(buttons[1]!.getAttribute("aria-expanded")).toBe("true");
    expect(view.host.textContent).toContain("Second body");
    await view.unmount();

    expect(() =>
      parseRichSpec({
        version: 1,
        nodes: [{ type: "accordion", items: [] }],
      }),
    ).toThrow(/Accordion needs items/);
  });

  it("renders v1.0 timeline with semantic tones, icons, and validates duplicates/unsafe icons", async () => {
    const spec = parseRichSpec({
      version: 1,
      nodes: [
        {
          type: "timeline",
          caption: "Release cadence",
          items: [
            {
              id: "m1",
              time: "2026-10",
              title: "Alpha",
              detail: "Initial prototype",
              tone: "info",
              icon: "rocket",
            },
            {
              id: "m2",
              time: "2026-12",
              title: "v1.0 GA",
              tone: "success",
            },
          ],
        },
      ],
    });
    const view = await mount(<RichResponse spec={spec} parsedSpec={spec} />);
    expect(view.host.querySelectorAll(".ru-timeline-item")).toHaveLength(2);
    expect(view.host.textContent).toContain("Release cadence");
    expect(view.host.textContent).toContain("v1.0 GA");
    await view.unmount();

    expect(() =>
      parseRichSpec({
        version: 1,
        nodes: [
          {
            type: "timeline",
            items: [{ id: "a", time: "now", title: "X", icon: "__proto__" }],
          },
        ],
      }),
    ).toThrow(/Invalid timeline icon/);
  });

  it("supports horizontal-bar charts, zeroBaseline:false on line charts, and SVG copy", async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const hbarSpec = parseRichSpec({
      version: 1,
      nodes: [
        {
          type: "chart",
          kind: "horizontal-bar",
          unit: "分",
          data: [
            { label: "深度求索 DeepSeek-R1", value: 96 },
            { label: "对比基准模型", value: 88 },
          ],
        },
      ],
    });
    const hbarView = await mount(
      <RichResponse spec={hbarSpec} parsedSpec={hbarSpec} />,
    );
    expect(hbarView.host.textContent).toContain("深度求索");
    const svgBtn = hbarView.host.querySelector<HTMLButtonElement>(
      'button[aria-label="Copy SVG"]',
    );
    await act(async () => svgBtn!.click());
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(String(writeText.mock.calls[0]![0])).toContain(
      'xmlns="http://www.w3.org/2000/svg"',
    );
    await hbarView.unmount();

    const tightLine = parseRichSpec({
      version: 1,
      nodes: [
        {
          type: "chart",
          kind: "line",
          zeroBaseline: false,
          data: [
            { label: "Mon", value: 98.2 },
            { label: "Tue", value: 98.5 },
            { label: "Wed", value: 98.4 },
          ],
        },
      ],
    });
    const lineView = await mount(
      <RichResponse spec={tightLine} parsedSpec={tightLine} />,
    );
    const axisLabels = [...lineView.host.querySelectorAll(".ru-axis")].map(
      (el) => el.textContent,
    );
    expect(axisLabels).not.toContain("0");
    await lineView.unmount();

    expect(() =>
      parseRichSpec({
        version: 1,
        nodes: [
          {
            type: "chart",
            kind: "bar",
            zeroBaseline: false,
            data: [{ label: "A", value: 1 }],
          },
        ],
      }),
    ).toThrow(/zeroBaseline requires kind: line or area/);
  });

  it("filters searchable EntityList locally and supports click-to-zoom on standalone Image", async () => {
    const spec = parseRichSpec({
      version: 1,
      entities: [
        { id: "a", kind: "Model", title: "DeepSeek R1", subtitle: "Reasoning" },
        { id: "b", kind: "Tool", title: "Antigravity", subtitle: "Agent" },
      ],
      nodes: [
        {
          type: "entity-list",
          entityIds: ["a", "b"],
          searchable: true,
          searchPlaceholder: "Find tool…",
        },
        {
          type: "image",
          src: "https://example.org/hero.png",
          alt: "Architecture diagram",
          caption: "Full system view",
        },
      ],
    });
    const view = await mount(<RichResponse spec={spec} parsedSpec={spec} />);
    expect(view.host.querySelectorAll(".ru-entity-row")).toHaveLength(2);
    const input = view.host.querySelector<HTMLInputElement>(
      'input[placeholder="Find tool…"]',
    )!;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!;
    await act(async () => {
      setter.call(input, "deepseek");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(view.host.querySelectorAll(".ru-entity-row")).toHaveLength(1);
    expect(view.host.textContent).toContain("DeepSeek R1");

    const zoomBtn = view.host.querySelector<HTMLButtonElement>(
      ".ru-image-zoom-trigger",
    )!;
    await act(async () => zoomBtn.click());
    expect(document.querySelector(".ru-zoom-backdrop")).toBeTruthy();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(document.querySelector(".ru-zoom-backdrop")).toBeNull();
    await view.unmount();
  });
});

it("escapes CSV formula prefixes while keeping negative numbers", () => {
  const cols = [{ key: "v", label: "=SUM(1,2)" }];
  const rows = [
    { cells: [{ text: '=HYPERLINK("http://x")' }] },
    { cells: [{ text: "+cmd" }] },
    { cells: [{ text: "@mention" }] },
    { cells: [{ text: "-2+3" }] },
    { cells: [{ text: "-42" }] },
  ];
  expect(formatTableCsv(cols, rows)).toBe(
    `"'=SUM(1,2)"\n"'=HYPERLINK(""http://x"")"\n'+cmd\n'@mention\n-2+3\n-42`,
  );
});
