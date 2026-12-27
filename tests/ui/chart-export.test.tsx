// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Chart } from "../../src/ui/blocks/Chart";
import {
  downloadChartPng,
  sanitizeFilename,
  serializeChartSvg,
} from "../../src/ui/blocks/chart/exportChart";
import { setRichUiLocale } from "../../src/ui/i18n";
import type { ChartNode } from "../../src/core/schema";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  setRichUiLocale("en");
  host = document.createElement("div");
  host.className = "rich-ui";
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  host.remove();
  setRichUiLocale(undefined);
  vi.restoreAllMocks();
});

async function renderChart(node: ChartNode) {
  await act(async () => {
    root.render(<Chart node={node} state={{}} />);
  });
  return host.querySelector(".ru-chart-canvas > svg") as SVGSVGElement;
}

describe("chart standalone SVG & 2x PNG export", () => {
  it("serializes standalone themed SVG without unresolved CSS variables for all chart kinds", async () => {
    host.style.setProperty("--ru-bg", "#212121");
    host.style.setProperty("--ru-ink", "#ececec");
    host.style.setProperty("--ru-muted", "#a3a3a5");
    host.style.setProperty("--ru-grid", "#343436");
    host.style.setProperty("--ru-accent", "#6fc5a6");
    host.style.setProperty("--ru-chart-1", "#6fc5a6");
    host.style.setProperty("--ru-chart-2", "#86aaea");

    const specs: ChartNode[] = [
      {
        type: "chart",
        kind: "bar",
        data: [
          { label: "A", value: 10 },
          { label: "B", value: 25 },
        ],
      },
      {
        type: "chart",
        kind: "horizontal-bar",
        data: [
          { label: "Alpha", value: 40 },
          { label: "Beta", value: 80 },
        ],
      },
      {
        type: "chart",
        kind: "line",
        categories: ["Q1", "Q2"],
        series: [
          { label: "S1", values: [10, 20] },
          { label: "S2", values: [15, 25] },
        ],
      },
      {
        type: "chart",
        kind: "area",
        data: [
          { label: "Jan", value: 12 },
          { label: "Feb", value: 18 },
        ],
      },
      {
        type: "chart",
        kind: "donut",
        data: [
          { label: "Win", value: 70 },
          { label: "Loss", value: 30 },
        ],
      },
      {
        type: "chart",
        kind: "scatter",
        xUnit: "ms",
        unit: "$",
        points: [
          { x: 10, y: 20, label: "P1" },
          { x: 30, y: 50, label: "P2" },
        ],
      },
    ];

    for (const spec of specs) {
      const svg = await renderChart(spec);
      expect(svg).not.toBeNull();
      const markup = serializeChartSvg(svg, { background: true });
      expect(markup).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(
        markup.match(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g),
      ).toHaveLength(1);
      expect(markup).toContain('width="680"');
      expect(markup).not.toContain("var(--ru-");
      expect(markup).toContain("<style");
      expect(markup).toContain(".ru-axis");
      expect(markup).toContain(".ru-donut-value");
      expect(markup).toContain(".ru-grid-line");
      expect(markup).toContain('fill="#212121"');
      expect(markup).not.toContain("tabindex=");

      const transparent = serializeChartSvg(svg, { background: false });
      expect(transparent).not.toContain('rx="8" fill="#212121"');
    }
  });

  it("exports 2x scaled PNG via Canvas and cleans up object URLs", async () => {
    const svg = await renderChart({
      type: "chart",
      kind: "bar",
      caption: "Quarterly Revenue!",
      data: [
        { label: "Q1", value: 100 },
        { label: "Q2", value: 200 },
      ],
    });

    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValueOnce("blob:svg-url")
      .mockReturnValueOnce("blob:png-url");
    const revokeObjectURL = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});

    const origImage = globalThis.Image;
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    globalThis.Image = MockImage as unknown as typeof Image;

    const scaleSpy = vi.fn();
    const drawImageSpy = vi.fn();
    let capturedWidth = 0;
    let capturedHeight = 0;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origToBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
    ) {
      capturedWidth = this.width;
      capturedHeight = this.height;
      return {
        scale: scaleSpy,
        drawImage: drawImageSpy,
      } as unknown as CanvasRenderingContext2D;
    } as unknown as typeof HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.toBlob = function (cb) {
      cb(new Blob(["png-bytes"], { type: "image/png" }));
    };

    const clickedAnchors: Array<{ download: string; href: string }> = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clickedAnchors.push({ download: this.download, href: this.href });
      });

    try {
      const ok = await downloadChartPng(svg, "Quarterly Revenue!", 2);
      expect(ok).toBe(true);
      expect(capturedWidth).toBe(1360);
      expect(capturedHeight).toBe(508);
      expect(scaleSpy).toHaveBeenCalledWith(2, 2);
      expect(drawImageSpy).toHaveBeenCalledTimes(1);
      expect(clickedAnchors).toEqual([
        { download: "quarterly-revenue.png", href: "blob:png-url" },
      ]);
      expect(createObjectURL).toHaveBeenCalledTimes(2);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:svg-url");
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:png-url");
    } finally {
      globalThis.Image = origImage;
      HTMLCanvasElement.prototype.getContext = origGetContext;
      HTMLCanvasElement.prototype.toBlob = origToBlob;
      clickSpy.mockRestore();
    }

    expect(sanitizeFilename("  $$$  ")).toBe("rich-ui-chart");
    expect(sanitizeFilename("季度收入 Q4")).toBe("季度收入-q4");
  });

  it("returns false gracefully when Canvas 2D context is unavailable", async () => {
    const svg = await renderChart({
      type: "chart",
      kind: "bar",
      data: [{ label: "A", value: 1 }],
    });
    const origImage = globalThis.Image;
    class MockImage {
      onload: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    globalThis.Image = MockImage as unknown as typeof Image;
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:svg-url");
    URL.revokeObjectURL = vi.fn();
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);
    try {
      await expect(downloadChartPng(svg, "Fallback", 2)).resolves.toBe(false);
    } finally {
      globalThis.Image = origImage;
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      getContextSpy.mockRestore();
    }
  });
});

describe("chart legend polish and scatter export parity", () => {
  it("toggles multi-series visibility, rescales ticks, and locks the last visible series", async () => {
    await renderChart({
      type: "chart",
      kind: "line",
      categories: ["Jan", "Feb"],
      series: [
        { label: "Small", values: [10, 20] },
        { label: "Huge", values: [1000, 2000] },
      ],
    });
    const legendBtns = () => [
      ...host.querySelectorAll<HTMLButtonElement>(".ru-chart-legend-btn"),
    ];
    expect(legendBtns()).toHaveLength(2);
    expect(legendBtns()[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(legendBtns()[0]!.getAttribute("aria-disabled")).toBeNull();

    const initialTicks = [...host.querySelectorAll(".ru-axis")].map(
      (n) => n.textContent,
    );
    expect(initialTicks.some((t) => t?.includes("2K") || t === "2,000")).toBe(
      true,
    );

    // Hide the large series -> Y axis rescales down and Small becomes locked
    await act(async () => {
      legendBtns()[1]!.click();
    });
    expect(legendBtns()[1]!.getAttribute("aria-pressed")).toBe("false");
    expect(legendBtns()[1]!.getAttribute("data-hidden")).toBe("true");
    expect(legendBtns()[0]!.getAttribute("aria-disabled")).toBe("true");
    expect(legendBtns()[0]!.getAttribute("title")).toBe(
      "Keep at least one visible series",
    );
    const rescaledTicks = [...host.querySelectorAll(".ru-axis")].map(
      (n) => n.textContent,
    );
    expect(rescaledTicks.some((t) => t?.includes("2K") || t === "2,000")).toBe(
      false,
    );

    // Refuses to hide the last visible series
    await act(async () => {
      legendBtns()[0]!.click();
    });
    expect(legendBtns()[0]!.getAttribute("aria-pressed")).toBe("true");

    // Restores the hidden series
    await act(async () => {
      legendBtns()[1]!.click();
    });
    expect(legendBtns()[1]!.getAttribute("aria-pressed")).toBe("true");
    expect(legendBtns()[0]!.getAttribute("aria-disabled")).toBeNull();
  });

  it("shows the tooltip when hovering a donut legend item", async () => {
    await renderChart({
      type: "chart",
      kind: "donut",
      unit: "tasks",
      data: [
        { label: "Done", value: 75 },
        { label: "Open", value: 25 },
      ],
    });
    const legendItems = host.querySelectorAll(".ru-chart-donut-legend-item");
    expect(legendItems).toHaveLength(2);
    await act(async () => {
      legendItems[0]!.dispatchEvent(
        new MouseEvent("pointerover", { bubbles: true }),
      );
    });
    expect(legendItems[0]!.getAttribute("data-active")).toBe("true");
    const tip = host.querySelector(".ru-chart-tip");
    expect(tip?.textContent).toContain("Done");
    expect(tip?.textContent).toContain("75%");
    await act(async () => {
      legendItems[0]!.dispatchEvent(
        new MouseEvent("pointerout", { bubbles: true }),
      );
    });
    expect(host.querySelector(".ru-chart-tip")).toBeNull();
  });

  it("gives scatter charts both SVG copy and PNG download buttons", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText },
    });
    await renderChart({
      type: "chart",
      kind: "scatter",
      xUnit: "latency",
      unit: "score",
      points: [
        { x: 100, y: 90, label: "Model A" },
        { x: 250, y: 95, label: "Model B" },
      ],
    });
    const copyBtn = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Copy SVG"]',
    );
    const pngBtn = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Download PNG"]',
    );
    expect(copyBtn).not.toBeNull();
    expect(pngBtn).not.toBeNull();

    await act(async () => {
      copyBtn!.click();
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    const copied = String(writeText.mock.calls[0]![0]);
    expect(copied).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(copied).not.toContain("var(--ru-");
  });
});
