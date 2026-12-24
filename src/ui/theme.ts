/** The host may expose the theme as an attribute, a class or only through the
 * effective palette. The drawer is portaled outside the response wrapper, so it
 * has to reproduce that decision instead of assuming the light base tokens. */
export function themeOf(source: HTMLElement): string | undefined {
  let node: HTMLElement | null = source;
  while (node) {
    const explicit = node.getAttribute("data-theme");
    if (explicit) {
      // Non-"dark" custom dark-looking themes (e.g. "dark-2025") still resolve
      // through CSS dark bridge selectors when normalized, while "auto" is
      // intentionally preserved for the host's own system-theme handling.
      if (explicit !== "auto" && explicit.startsWith("dark")) return "dark";
      return explicit;
    }
    if (node.hasAttribute("data-ds-dark-theme")) return "dark";
    if (node.classList.contains("dark")) return "dark";
    node = node.parentElement;
  }
  let probe: HTMLElement | null = source;
  while (probe) {
    const background = getComputedStyle(probe).backgroundColor;
    if (background && background !== "transparent") {
      const match = background.match(/rgba?\(([^)]+)\)/i);
      if (match) {
        // Accept legacy comma `rgb(1, 2, 3)` and modern space syntax `rgb(1 2 3 / 0.5)`.
        const parts = match[1]!.split(/[,\s/]+/).filter(Boolean);
        const [r = "0", g = "0", b = "0", a = "1"] = parts;
        if (parts.length >= 3 && Number(a) > 0) {
          const luminance =
            (0.2126 * Number(r) + 0.7152 * Number(g) + 0.0722 * Number(b)) /
            255;
          return luminance < 0.45 ? "dark" : "light";
        }
      }
    }
    probe = probe.parentElement;
  }
  return undefined;
}
