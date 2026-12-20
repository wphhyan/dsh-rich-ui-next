import { readFileSync, existsSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

/** Run after build:plugin: verifies actual fetched bytes, not just source transforms. */
describe.skipIf(!existsSync("lib/host/client.js"))(
  "DSH browser artifact protocol",
  () => {
    it("registers the exact module ID, avoids load-time side effects, and injects data-plugin CSS inside factory", async () => {
      let registration:
        | {
            id: string;
            factory: (
              require: (id: string) => unknown,
            ) => Record<string, unknown>;
          }
        | undefined;
      const styles: Array<{
        attrs: Record<string, string>;
        textContent: string;
        removed?: boolean;
        setAttribute: (k: string, v: string) => void;
        remove: () => void;
      }> = [];
      const doc = {
        querySelector: (selector: string) => {
          const match = /style\[data-plugin="([^"]+)"\]/.exec(selector);
          if (!match) return null;
          return (
            styles.find(
              (s) => !s.removed && s.attrs["data-plugin"] === match[1],
            ) ?? null
          );
        },
        createElement: () => {
          const el = {
            attrs: {} as Record<string, string>,
            textContent: "",
            removed: false,
            setAttribute(k: string, v: string) {
              this.attrs[k] = v;
            },
            remove() {
              this.removed = true;
            },
          };
          return el;
        },
        head: {
          append: (el: (typeof styles)[number]) => {
            styles.push(el);
          },
        },
      };

      const sandbox: Record<string, unknown> = {
        window: {
          __ModuleLoader__: {
            load: (value: typeof registration) => {
              registration = value;
            },
          },
        },
        document: doc,
      };

      runInNewContext(readFileSync("lib/host/client.js", "utf8"), sandbox);

      // Strict Lazy-CJS check: zero global leaks and zero DOM writes at script load.
      expect(Object.keys(sandbox).sort()).toEqual(["document", "window"]);
      expect(styles).toHaveLength(0);
      expect(registration?.id).toBe("dsh-rich-ui-next");

      const modules: Record<string, unknown> = {
        react: await import("react"),
        "react/jsx-runtime": await import("react/jsx-runtime"),
        "react-dom": await import("react-dom"),
        "react-dom/client": await import("react-dom/client"),
      };
      const client = registration!.factory((id) => {
        if (!(id in modules)) throw new Error(`Unseeded dependency: ${id}`);
        return modules[id];
      });
      expect(client.inject).toEqual(["sessions"]);
      expect(typeof client.apply).toBe("function");

      // Style tag must carry DSH's HMR ownership attribute `data-plugin`.
      expect(styles).toHaveLength(1);
      expect(styles[0]!.attrs["data-plugin"]).toBe("dsh-rich-ui-next");
      expect(styles[0]!.textContent.length).toBeGreaterThan(1000);
    });
  },
);
