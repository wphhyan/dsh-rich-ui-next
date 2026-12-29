// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseRichSpec } from "../../src/core/schema";
import { RichResponse } from "../../src/ui/RichResponse";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  host.remove();
});

describe("checklist node schema & rendering", () => {
  it("accepts valid checklists with all 5 statuses, expressions, details, and custom icons", () => {
    const spec = parseRichSpec({
      version: 1,
      initialState: { count: 17 },
      entities: [{ id: "pkg", kind: "Artifact", title: "Release 2.2.0" }],
      nodes: [
        {
          type: "checklist",
          title: "Verification",
          items: [
            {
              status: "done",
              text: {
                op: "format",
                args: ["{0} tests passed.", { state: "count" }],
              },
              detail: "See [[pkg]] and `ci.yml` for **details**.",
            },
            { status: "warning", text: "Needs live desktop check." },
            { status: "error", text: "Old snapshot mismatched." },
            { status: "info", text: "Uses zero runtime deps." },
            {
              status: "pending",
              text: "Publish awaiting approval.",
              icon: "Clock",
            },
          ],
        },
      ],
    });
    expect(spec.nodes).toHaveLength(1);
  });

  it("rejects empty items, >30 items, invalid status, invalid icon, and unknown fields", () => {
    expect(() =>
      parseRichSpec({
        version: 1,
        nodes: [{ type: "checklist", items: [] }],
      }),
    ).toThrow(/Checklist needs items/);

    expect(() =>
      parseRichSpec({
        version: 1,
        nodes: [
          {
            type: "checklist",
            items: Array.from({ length: 31 }, (_, i) => ({
              text: `Item ${i}`,
            })),
          },
        ],
      }),
    ).toThrow(/Too many checklist items/);

    expect(() =>
      parseRichSpec({
        version: 1,
        nodes: [
          {
            type: "checklist",
            items: [{ text: "Bad status", status: "unknown" }],
          },
        ],
      }),
    ).toThrow(/Invalid enum value/);

    expect(() =>
      parseRichSpec({
        version: 1,
        nodes: [
          {
            type: "checklist",
            items: [{ text: "Bad icon", icon: "__proto__" }],
          },
        ],
      }),
    ).toThrow(/Invalid checklist icon/);

    expect(() =>
      parseRichSpec({
        version: 1,
        nodes: [
          {
            type: "checklist",
            items: [{ text: "Extra", extraField: true }],
          },
        ],
      }),
    ).toThrow(/Unknown field/);
  });

  it("renders title, semantic statuses, evaluated expressions, inline code, bold, links, and entity chips", async () => {
    const spec = parseRichSpec({
      version: 1,
      initialState: { passed: 17 },
      entities: [{ id: "rel", kind: "Release", title: "v2.2.0" }],
      nodes: [
        { type: "divider", label: "三、验收结果" },
        {
          type: "checklist",
          title: "回归检查",
          items: [
            {
              status: "done",
              text: {
                op: "format",
                args: ["**{0}** 个测试全部通过", { state: "passed" }],
              },
              detail:
                "关联 [[rel]] · 运行 `npm test` · [文档](https://example.com/docs)",
            },
            { status: "warning", text: "桌面端资源占用待观察" },
            { status: "error", text: "发现一个失败项" },
            { status: "info", text: "零运行时依赖" },
            { status: "pending", text: "等待发布确认" },
          ],
        },
      ],
    });

    await act(async () => {
      root.render(<RichResponse spec={spec} />);
    });

    expect(host.querySelector(".ru-divider span")?.textContent).toBe(
      "三、验收结果",
    );
    expect(host.querySelector(".ru-checklist-title")?.textContent).toBe(
      "回归检查",
    );
    const items = host.querySelectorAll(".ru-checklist-item");
    expect(items).toHaveLength(5);
    expect([...items].map((el) => el.getAttribute("data-status"))).toEqual([
      "done",
      "warning",
      "error",
      "info",
      "pending",
    ]);

    expect(items[0]!.textContent).toContain("17 个测试全部通过");
    expect(items[0]!.querySelector("strong")?.textContent).toBe("17");
    expect(items[0]!.querySelector("code")?.textContent).toBe("npm test");
    expect(items[0]!.querySelector("a")?.getAttribute("href")).toBe(
      "https://example.com/docs",
    );
    expect(items[0]!.querySelector(".ru-inline-entity")?.textContent).toContain(
      "v2.2.0",
    );
  });
});
