import { readFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { mountPluginStyle, PLUGIN_STYLE_ID } from "./styles";

/** Run after build:plugin: verifies actual fetched bytes, not just source transforms. */
describe.skipIf(!existsSync("lib/host/client.js"))(
  "DSH browser artifact protocol",
  () => {
    it("registers the exact module ID, avoids load/factory side effects, and mounts/cleans up data-plugin CSS in apply/dispose", async () => {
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
        body: {
          querySelectorAll: () => [],
          contains: () => false,
        },
      };

      class MockMutationObserver {
        observe() {}
        disconnect() {}
      }

      const sandbox: Record<string, unknown> = {
        window: {
          __ModuleLoader__: {
            load: (value: typeof registration) => {
              registration = value;
            },
          },
        },
        document: doc,
        MutationObserver: MockMutationObserver,
        queueMicrotask,
      };

      runInNewContext(readFileSync("lib/host/client.js", "utf8"), sandbox);

      // Strict Lazy-CJS check: zero global leaks and zero DOM writes at script load.
      expect(Object.keys(sandbox).sort()).toEqual([
        "MutationObserver",
        "document",
        "queueMicrotask",
        "window",
      ]);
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
      }) as {
        inject: string[];
        apply: (ctx: unknown) => () => void;
      };
      expect(client.inject).toEqual(["sessions"]);
      expect(typeof client.apply).toBe("function");

      // No stylesheet injection until apply() runs.
      expect(styles).toHaveLength(0);

      const mockCtx = {
        sessions: {
          list: { getSnapshot: () => ({ ids: [] }) },
          retainInfo: () => ({
            getSnapshot: () => ({ retainedBy: {} }),
          }),
          scope: () => undefined,
        },
      };

      const dispose1 = client.apply(mockCtx);
      const activeStyles = () => styles.filter((s) => !s.removed);
      expect(activeStyles()).toHaveLength(1);
      expect(activeStyles()[0]!.attrs["data-plugin"]).toBe("dsh-rich-ui-next");
      expect(activeStyles()[0]!.textContent.length).toBeGreaterThan(1000);
      expect(activeStyles()[0]!.textContent).not.toContain(
        "__DSH_RICH_UI_CSS_PLACEHOLDER__",
      );
      expect(activeStyles()[0]!.textContent).not.toContain("@import");

      // Disposing removes the stylesheet so disabling leaves no stale CSS.
      dispose1();
      expect(activeStyles()).toHaveLength(0);

      // Re-applying with the cached module re-mounts the stylesheet cleanly.
      const dispose2 = client.apply(mockCtx);
      expect(activeStyles()).toHaveLength(1);
      expect(activeStyles()[0]!.attrs["data-plugin"]).toBe("dsh-rich-ui-next");
      dispose2();
      expect(activeStyles()).toHaveLength(0);
    });

    it("keeps client.js and index.js within gzip size budgets", () => {
      const clientGzip = gzipSync(readFileSync("lib/host/client.js")).length;
      const indexGzip = gzipSync(readFileSync("lib/host/index.js")).length;
      expect(clientGzip).toBeLessThanOrEqual(80_000);
      expect(indexGzip).toBeLessThanOrEqual(25_000);
    });
  },
);

describe("mountPluginStyle ref-counting", () => {
  it("keeps the style element mounted until all active consumers dispose and re-mounts cleanly", () => {
    const styles: Array<{
      attrs: Record<string, string>;
      textContent: string;
      removed: boolean;
      setAttribute: (k: string, v: string) => void;
      remove: () => void;
    }> = [];
    const fakeDoc = {
      querySelector: (selector: string) => {
        const match = /style\[data-plugin="([^"]+)"\]/.exec(selector);
        if (!match) return null;
        return (
          styles.find(
            (s) => !s.removed && s.attrs["data-plugin"] === match[1],
          ) ?? null
        );
      },
      createElement: () => ({
        attrs: {} as Record<string, string>,
        textContent: "",
        removed: false,
        setAttribute(k: string, v: string) {
          this.attrs[k] = v;
        },
        remove() {
          this.removed = true;
        },
      }),
      head: {
        append: (el: (typeof styles)[number]) => styles.push(el),
      },
    } as unknown as Document;

    const release1 = mountPluginStyle(fakeDoc, ".rich-ui{color:red}");
    const release2 = mountPluginStyle(fakeDoc, ".rich-ui{color:red}");
    expect(styles.filter((s) => !s.removed)).toHaveLength(1);
    expect(styles[0]!.attrs["data-plugin"]).toBe(PLUGIN_STYLE_ID);

    release1();
    release1(); // idempotent
    expect(styles.filter((s) => !s.removed)).toHaveLength(1);

    release2();
    expect(styles.filter((s) => !s.removed)).toHaveLength(0);

    const release3 = mountPluginStyle(fakeDoc, ".rich-ui{color:blue}");
    expect(styles.filter((s) => !s.removed)).toHaveLength(1);
    expect(styles.filter((s) => !s.removed)[0]!.textContent).toBe(
      ".rich-ui{color:blue}",
    );
    release3();
    expect(styles.filter((s) => !s.removed)).toHaveLength(0);
  });
});
