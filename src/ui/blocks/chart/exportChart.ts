const CHART_TOKEN_NAMES = [
  "--ru-bg",
  "--ru-ink",
  "--ru-muted",
  "--ru-grid",
  "--ru-border-strong",
  "--ru-accent",
  "--ru-chart-1",
  "--ru-chart-2",
  "--ru-chart-3",
  "--ru-chart-4",
  "--ru-chart-5",
  "--ru-chart-6",
] as const;

const DEFAULT_LIGHT_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  "--ru-bg": "#ffffff",
  "--ru-ink": "#171717",
  "--ru-muted": "#6b6b6b",
  "--ru-grid": "#ededee",
  "--ru-border-strong": "#d3d3d6",
  "--ru-accent": "#1f7a63",
  "--ru-chart-1": "#1f7a63",
  "--ru-chart-2": "#3f6fc4",
  "--ru-chart-3": "#a16ba6",
  "--ru-chart-4": "#c08a35",
  "--ru-chart-5": "#b5524c",
  "--ru-chart-6": "#4a9490",
});

const TOKEN_REF_RE = /var\(\s*(--ru-[a-z0-9-]+)(?:\s*,\s*([^)]+))?\s*\)/g;
const EXPORT_FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const COLOR_ATTRS = ["fill", "stroke", "stop-color", "style"] as const;

export function resolveChartTokens(svg: SVGSVGElement): Record<string, string> {
  const tokens: Record<string, string> = { ...DEFAULT_LIGHT_TOKENS };
  if (
    typeof window === "undefined" ||
    typeof window.getComputedStyle !== "function"
  ) {
    return tokens;
  }
  const host = (svg.closest(".rich-ui") ?? svg) as Element;
  const computed = window.getComputedStyle(host);
  for (const name of CHART_TOKEN_NAMES) {
    const value = computed.getPropertyValue(name)?.trim();
    if (value) tokens[name] = value;
  }
  return tokens;
}

function parseSvgSize(svg: SVGSVGElement): { width: number; height: number } {
  const viewBox = svg.getAttribute("viewBox");
  if (viewBox) {
    const parts = viewBox
      .trim()
      .split(/[\s,]+/)
      .map((part) => Number(part));
    if (
      parts.length === 4 &&
      Number.isFinite(parts[2]) &&
      Number.isFinite(parts[3]) &&
      parts[2]! > 0 &&
      parts[3]! > 0
    ) {
      return { width: parts[2]!, height: parts[3]! };
    }
  }
  const width = Number(svg.getAttribute("width"));
  const height = Number(svg.getAttribute("height"));
  return {
    width: Number.isFinite(width) && width > 0 ? width : 680,
    height: Number.isFinite(height) && height > 0 ? height : 254,
  };
}

function replaceTokenRefs(
  raw: string,
  tokens: Readonly<Record<string, string>>,
): string {
  return raw.replace(
    TOKEN_REF_RE,
    (_match, name: string, fallback?: string) => {
      const resolved = tokens[name];
      if (resolved) return resolved;
      return fallback?.trim() || DEFAULT_LIGHT_TOKENS[name] || "currentColor";
    },
  );
}

function inlineElementTokens(
  element: Element,
  tokens: Readonly<Record<string, string>>,
): void {
  for (const attr of COLOR_ATTRS) {
    const value = element.getAttribute(attr);
    if (value && value.includes("var(--ru-")) {
      element.setAttribute(attr, replaceTokenRefs(value, tokens));
    }
  }
  if (element.hasAttribute("tabindex")) {
    element.removeAttribute("tabindex");
  }
}

export function serializeChartSvg(
  svg: SVGSVGElement,
  options?: { background?: boolean },
): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const tokens = resolveChartTokens(svg);
  const { width, height } = parseSvgSize(svg);
  const includeBackground = options?.background !== false;

  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));

  inlineElementTokens(clone, tokens);
  for (const child of clone.querySelectorAll("*")) {
    inlineElementTokens(child, tokens);
  }

  const doc = svg.ownerDocument ?? document;
  const svgNs = "http://www.w3.org/2000/svg";
  const styleEl = doc.createElementNS(svgNs, "style");
  styleEl.textContent = [
    `svg { font-family: ${EXPORT_FONT_FAMILY}; }`,
    `.ru-axis { fill: ${tokens["--ru-muted"]}; font-size: 11.5px; font-family: ${EXPORT_FONT_FAMILY}; font-variant-numeric: tabular-nums; }`,
    `.ru-donut-value { fill: ${tokens["--ru-ink"]}; font-size: 26px; font-weight: 650; font-family: ${EXPORT_FONT_FAMILY}; letter-spacing: -0.03em; }`,
    `.ru-grid-line { stroke: ${tokens["--ru-grid"]}; stroke-width: 1; }`,
    `.ru-grid-line-x { opacity: 0.45; }`,
    `.ru-axis-line { stroke: ${tokens["--ru-border-strong"]}; stroke-width: 1; }`,
    `.ru-scatter-point { fill: ${tokens["--ru-accent"]}; }`,
  ].join("\n");

  const firstChild = clone.firstChild;
  clone.insertBefore(styleEl, firstChild);

  if (includeBackground) {
    const bgRect = doc.createElementNS(svgNs, "rect");
    bgRect.setAttribute("x", "0");
    bgRect.setAttribute("y", "0");
    bgRect.setAttribute("width", String(width));
    bgRect.setAttribute("height", String(height));
    bgRect.setAttribute("rx", "8");
    bgRect.setAttribute("fill", tokens["--ru-bg"]!);
    styleEl.after(bgRect);
  }

  let markup =
    typeof XMLSerializer === "function"
      ? new XMLSerializer().serializeToString(clone)
      : clone.outerHTML;
  if (!markup.includes('xmlns="http://www.w3.org/2000/svg"')) {
    markup = markup.replace(
      "<svg ",
      '<svg xmlns="http://www.w3.org/2000/svg" ',
    );
  }
  return markup;
}

export function sanitizeFilename(base?: string): string {
  const cleaned = (base ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || "rich-ui-chart";
}

function triggerDownload(href: string, filename: string): void {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export async function downloadChartPng(
  svg: SVGSVGElement,
  filenameBase?: string,
  scale = 2,
): Promise<boolean> {
  if (
    typeof document === "undefined" ||
    typeof Blob === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function" ||
    typeof Image === "undefined"
  ) {
    return false;
  }

  const safeScale =
    Number.isFinite(scale) && scale > 0 ? Math.min(4, scale) : 2;
  const { width, height } = parseSvgSize(svg);
  const markup = serializeChartSvg(svg, { background: true });
  const svgBlob = new Blob([markup], {
    type: "image/svg+xml;charset=utf-8",
  });
  const svgUrl = URL.createObjectURL(svgBlob);
  let pngUrl: string | undefined;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to decode chart SVG"));
      el.src = svgUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * safeScale));
    canvas.height = Math.max(1, Math.round(height * safeScale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.scale(safeScale, safeScale);
    ctx.drawImage(img, 0, 0, width, height);

    const filename = `${sanitizeFilename(filenameBase)}.png`;
    if (typeof canvas.toBlob === "function") {
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((blob) => resolve(blob), "image/png"),
      );
      if (!pngBlob) return false;
      pngUrl = URL.createObjectURL(pngBlob);
      triggerDownload(pngUrl, filename);
      return true;
    }

    if (typeof canvas.toDataURL === "function") {
      triggerDownload(canvas.toDataURL("image/png"), filename);
      return true;
    }

    return false;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(svgUrl);
    if (pngUrl) URL.revokeObjectURL(pngUrl);
  }
}
