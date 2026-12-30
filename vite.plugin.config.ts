import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

const pkg = JSON.parse(readFileSync(resolve("package.json"), "utf8")) as {
  name: string;
};
const id = pkg.name;

/**
 * Rewrite `import { Foo, Bar } from "lucide-react"` to direct icon subpath
 * imports during bundling so Rollup skips parsing the 1,557-export barrel.
 */
function lucideSubpathImports(): Plugin {
  const iconsDir = resolve("node_modules/lucide-react/dist/esm/icons");
  const toKebab = (name: string) =>
    name
      .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
      .replace(/([A-Za-z])(\d)/g, "$1-$2")
      .toLowerCase();
  return {
    name: "dsh-rich-ui-lucide-subpaths",
    enforce: "pre",
    transform(code, fileId) {
      if (fileId.includes("node_modules") || !code.includes("lucide-react"))
        return null;
      const rewritten = code.replace(
        /import\s*\{([^}]*)\}\s*from\s*["']lucide-react["'];?/g,
        (full, specifiers: string) => {
          const lines: string[] = [];
          const keepRuntime: string[] = [];
          const keepType: string[] = [];
          for (const rawPart of specifiers.split(",")) {
            const part = rawPart.trim();
            if (!part) continue;
            if (part.startsWith("type ")) {
              keepType.push(part.slice(5).trim());
              continue;
            }
            const [orig, alias] = part.split(/\s+as\s+/).map((s) => s.trim());
            const local = alias ?? orig!;
            const kebab = toKebab(orig!);
            const file = `${kebab}.js`;
            if (existsSync(resolve(iconsDir, file))) {
              lines.push(`import ${local} from "lucide-react/icons/${kebab}";`);
            } else {
              keepRuntime.push(part);
            }
          }
          if (lines.length === 0) return full;
          if (keepType.length > 0)
            lines.push(
              `import type { ${keepType.join(", ")} } from "lucide-react";`,
            );
          if (keepRuntime.length > 0)
            lines.push(
              `import { ${keepRuntime.join(", ")} } from "lucide-react";`,
            );
          return lines.join("\n");
        },
      );
      return rewritten === code ? null : { code: rewritten, map: null };
    },
  };
}

/**
 * Wrap the post-minified browser artifact inside DSH's Lazy-CJS loader so:
 * 1. Zero top-level vars leak into combo scripts (`/plugins/??a.js,b.js`).
 * 2. Zero DOM side effects happen at script load or factory materialization;
 *    CSS text is embedded into `src/host/styles.ts` and mounted/removed in
 *    `apply()` / `dispose()`.
 * 3. Style tags carry `data-plugin="<id>"` for DSH HMR ownership.
 */
function dshClientArtifact(): Plugin {
  const placeholder = "__DSH_RICH_UI_CSS_PLACEHOLDER__";
  return {
    name: "dsh-rich-ui-client-artifact",
    enforce: "post",
    generateBundle(_options, bundle) {
      const css: string[] = [];
      for (const [file, output] of Object.entries(bundle)) {
        if (output.type === "asset" && file.endsWith(".css")) {
          css.push(String(output.source));
          delete bundle[file];
        }
      }
      const entry = Object.values(bundle).find(
        (output) => output.type === "chunk" && output.isEntry,
      );
      if (entry?.type !== "chunk") return;
      const cssText = css.join("\n");
      let code = entry.code;
      if (cssText) {
        const doubleQuoted = `"${placeholder}"`;
        const singleQuoted = `'${placeholder}'`;
        if (code.includes(doubleQuoted)) {
          code = code.replace(doubleQuoted, () => JSON.stringify(cssText));
        } else if (code.includes(singleQuoted)) {
          code = code.replace(singleQuoted, () => JSON.stringify(cssText));
        } else {
          throw new Error(
            `dsh-rich-ui-client-artifact: missing CSS placeholder ${placeholder}`,
          );
        }
      }
      entry.code =
        `window.__ModuleLoader__.load({id:${JSON.stringify(id)},factory:(require)=>{\n` +
        `"use strict";\n` +
        `var module={exports:{}};var exports=module.exports;\n` +
        code +
        `\nreturn module.exports;\n}});\n`;
    },
  };
}

export default defineConfig(({ mode }) => {
  const node = mode === "host-node";
  return {
    plugins: node ? [] : [lucideSubpathImports(), dshClientArtifact()],
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    esbuild: {
      // Strip 155+ per-icon license banners (~26.7 KB); LICENSE is shipped in package.
      legalComments: "none",
    },
    build: {
      outDir: "lib/host",
      emptyOutDir: false,
      minify: !node,
      ...(node ? { target: "es2022" } : {}),
      lib: {
        entry: resolve(node ? "src/host/index.ts" : "src/host/client.tsx"),
        formats: [node ? "es" : "cjs"],
        fileName: () => (node ? "index.js" : "client.js"),
      },
      rollupOptions: {
        external: (specifier) =>
          (node &&
            (specifier.startsWith("node:") ||
              specifier === "@deepseek-ai/schemastery")) ||
          [
            "react",
            "react/jsx-runtime",
            "react-dom",
            "react-dom/client",
          ].includes(specifier),
        output: node
          ? {}
          : {
              inlineDynamicImports: true,
            },
      },
    },
  };
});
