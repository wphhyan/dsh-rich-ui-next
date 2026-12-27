export const PLUGIN_STYLE_ID = "dsh-rich-ui-next";

const BUNDLED_CSS = "__DSH_RICH_UI_CSS_PLACEHOLDER__";

function getBundledCss(): string {
  return BUNDLED_CSS.startsWith("__DSH_RICH_UI_CSS_") ? "" : BUNDLED_CSS;
}

const activeMountsByDoc = new WeakMap<Document, number>();

/**
 * Mount the bundled plugin stylesheet while at least one client instance is
 * active, and remove it on the last dispose so disabling leaves no stale CSS
 * and re-enabling (with module cache hits) restores the stylesheet cleanly.
 */
export function mountPluginStyle(
  doc: Document | undefined = typeof document !== "undefined"
    ? document
    : undefined,
  cssText: string = getBundledCss(),
): () => void {
  if (!cssText || !doc?.head) return () => {};
  activeMountsByDoc.set(doc, (activeMountsByDoc.get(doc) ?? 0) + 1);
  const selector = `style[data-plugin="${PLUGIN_STYLE_ID}"]`;
  let style = doc.querySelector(selector) as HTMLStyleElement | null;
  if (!style) {
    style = doc.createElement("style");
    style.setAttribute("data-plugin", PLUGIN_STYLE_ID);
    style.textContent = cssText;
    doc.head.append(style);
  } else if (style.textContent !== cssText) {
    style.textContent = cssText;
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    const next = Math.max(0, (activeMountsByDoc.get(doc) ?? 1) - 1);
    activeMountsByDoc.set(doc, next);
    if (next === 0) {
      const current = doc.querySelector(selector);
      if (current && typeof current.remove === "function") current.remove();
    }
  };
}
