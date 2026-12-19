/** The host may expose the theme as an attribute, a class or only through the
 * effective palette. The drawer is portaled outside the response wrapper, so it
 * has to reproduce that decision instead of assuming the light base tokens. */
export function themeOf(source: HTMLElement): string | undefined {
  let node: HTMLElement | null = source;
  while (node) {
    const explicit = node.getAttribute("data-theme");
    if (explicit) return explicit;
    if (node.hasAttribute("data-ds-dark-theme")) return "dark";
    if (node.classList.contains("dark")) return "dark";
    node = node.parentElement;
  }
  let probe: HTMLElement | null = source;
  while (probe) {
    const background = getComputedStyle(probe).backgroundColor;
    if (background && background !== "transparent") {
      const rgb = background.match(/rgba?\(([^)]+)\)/);
      if (rgb) {
        const [r, g, b, a = "1"] = rgb[1]!
          .split(",")
          .map((part) => part.trim());
        if (Number(a) > 0) {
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
