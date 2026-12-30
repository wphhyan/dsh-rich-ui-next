// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setRichUiLocale } from "../ui/i18n";
import { RichResponse } from "../ui/RichResponse";
import {
  createCompositeConfigForm,
  createRemoteSettingsForm,
  installSettingsPage,
  makeSettingsPage,
  SETTINGS_BUNDLE_KEY,
  SETTINGS_BUNDLE_SLOT_NAME,
  SETTINGS_SECTION_ICON_SLOT_NAME,
  SETTINGS_SECTION_ID,
  SETTINGS_SECTION_ORDER,
  SETTINGS_SECTION_SLOT_NAME,
  SETTINGS_SLOT_KEY,
  SETTINGS_SLOT_NAME,
  unwrapRemote,
  type ConfigPageForm,
  type LiveConfigForm,
  type RemoteHost,
  type SettingsSlotRegisterOptions,
  type SettingsViewProps,
} from "./settings-page";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe("settings-page slot & v1.0.4 regressions", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    setRichUiLocale("en");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    document.body.removeAttribute("data-ds-dark-theme");
    container.remove();
    setRichUiLocale(undefined);
  });

  it("registers settings.section, icon, plugins.bundle.config, and plugins.row.config and cleans up", () => {
    const registered: SettingsSlotRegisterOptions[] = [];
    const released = vi.fn();
    const uninjected = vi.fn();
    const teardowns: Array<() => void> = [];
    const injectedNames: string[] = [];

    const handle = installSettingsPage({
      inject(name, cb) {
        injectedNames.push(name);
        teardowns.push(cb());
        return uninjected;
      },
      register(options) {
        registered.push(options);
        return released;
      },
    });

    expect(injectedNames).toEqual([
      SETTINGS_SECTION_SLOT_NAME,
      SETTINGS_SECTION_ICON_SLOT_NAME,
      SETTINGS_BUNDLE_SLOT_NAME,
      SETTINGS_SLOT_NAME,
    ]);
    expect(registered).toEqual([
      expect.objectContaining({
        name: "settings.section",
        id: SETTINGS_SECTION_ID,
        order: SETTINGS_SECTION_ORDER,
      }),
      { name: "settings.section.icon", id: SETTINGS_SECTION_ID },
      { name: "plugins.bundle.config", key: SETTINGS_BUNDLE_KEY },
      { name: "plugins.row.config", key: SETTINGS_SLOT_KEY },
    ]);
    const sectionOpt = registered[0] as { label?: () => string };
    expect(sectionOpt.label?.()).toBe("Rich UI");

    for (const td of teardowns) td();
    expect(released).toHaveBeenCalledTimes(4);

    handle.dispose();
    expect(uninjected).toHaveBeenCalledTimes(4);
  });

  it("renders a header in settings.section mode and reacts when configForms resolves later", async () => {
    let liveForm: LiveConfigForm | undefined;
    const listeners = new Set<() => void>();
    const Page = makeSettingsPage(
      () => liveForm,
      (cb) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
      true,
    );

    await act(async () => {
      root.render(React.createElement(Page, { view: "page" }));
    });
    expect(container.querySelector(".ru-settings-title")?.textContent).toBe(
      "Rich UI Next",
    );
    expect(container.textContent).toContain("not exposed");

    liveForm = {
      getSnapshot: () => ({
        status: "ready",
        value: { promptMode: "always", validateTool: true },
        revision: 3,
        writable: true,
      }),
      subscribe: () => () => {},
      mutate: vi.fn().mockResolvedValue(true),
    };
    await act(async () => {
      for (const cb of listeners) cb();
    });
    const select = container.querySelector("select") as HTMLSelectElement;
    expect(select?.value).toBe("always");
  });

  it("renders summary view without crashing when switching to page view", async () => {
    const Page = makeSettingsPage();
    const form: ConfigPageForm = {
      state: {
        status: "ready",
        value: { promptMode: "default", validateTool: true },
        revision: 1,
        writable: true,
      },
      mutate: vi.fn().mockResolvedValue(true),
    };

    await act(async () => {
      root.render(React.createElement(Page, { view: "summary" }));
    });
    expect(container.textContent).toContain("Configure rich-ui");

    await act(async () => {
      root.render(React.createElement(Page, { view: "page", form }));
    });
    const select = container.querySelector("select") as HTMLSelectElement;
    expect(select?.value).toBe("default");
    expect([...select.options].map((opt) => opt.value)).toEqual([
      "default",
      "always",
      "on-demand",
      "off",
    ]);
  });

  it("submits only changed fields with expected revision and preserves values after save", async () => {
    const mutate = vi.fn().mockResolvedValue(true);
    const form: ConfigPageForm = {
      state: {
        status: "ready",
        value: { promptMode: "default", validateTool: true },
        revision: 7,
        writable: true,
      },
      mutate,
    };
    const Page = makeSettingsPage();

    await act(async () => {
      root.render(React.createElement(Page, { view: "page", form }));
    });

    const select = container.querySelector("select") as HTMLSelectElement;
    const checkbox = container.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    const submit = container.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;

    expect(submit.disabled).toBe(true);

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        "value",
      )?.set;
      setter?.call(select, "on-demand");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(submit.disabled).toBe(false);

    await act(async () => {
      checkbox.click();
    });
    expect(checkbox.checked).toBe(false);

    await act(async () => {
      submit.click();
    });

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith(
      [
        { op: "set", path: ["promptMode"], value: "on-demand" },
        { op: "set", path: ["validateTool"], value: false },
      ],
      7,
    );
    expect(select.value).toBe("on-demand");
    expect(container.textContent).toContain("Saved.");
  });

  it("shows read-only, unavailable, and save-failure states", async () => {
    const Page = makeSettingsPage();

    await act(async () => {
      root.render(
        React.createElement(Page, { view: "page" } as SettingsViewProps),
      );
    });
    expect(container.textContent).toContain("not exposed");

    const failMutate = vi.fn().mockResolvedValue(false);
    const roForm: ConfigPageForm = {
      state: {
        status: "ready",
        value: { promptMode: "off", validateTool: false },
        revision: 2,
        writable: false,
      },
      mutate: failMutate,
    };
    await act(async () => {
      root.render(React.createElement(Page, { view: "page", form: roForm }));
    });
    expect(container.textContent).toContain("read-only");
    expect(
      (container.querySelector("select") as HTMLSelectElement).disabled,
    ).toBe(true);

    const rwFailForm: ConfigPageForm = {
      state: {
        status: "ready",
        value: { promptMode: "default", validateTool: true },
        revision: 3,
        writable: true,
      },
      mutate: failMutate,
    };
    await act(async () => {
      root.render(
        React.createElement(Page, { view: "page", form: rwFailForm }),
      );
    });
    await act(async () => {
      (
        container.querySelector('input[type="checkbox"]') as HTMLInputElement
      ).click();
    });
    await act(async () => {
      (
        container.querySelector('button[type="submit"]') as HTMLButtonElement
      ).click();
    });
    expect(container.textContent).toContain("Failed to save");
  });

  it("localizes chart and table filter aria-labels in Chinese", async () => {
    setRichUiLocale("zh");
    await act(async () => {
      root.render(
        React.createElement(RichResponse, {
          spec: {
            version: 1,
            nodes: [
              {
                type: "chart",
                kind: "bar",
                data: [
                  { label: "苹果", value: 120 },
                  { label: "香蕉", value: 85 },
                ],
              },
              {
                type: "table",
                filterable: true,
                columns: [{ key: "name", label: "水果" }],
                rows: [{ name: "苹果" }],
              },
            ],
          },
        }),
      );
    });

    expect(
      container.querySelector('figure[aria-label="柱状图：2 项"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('input[aria-label="筛选表格"]'),
    ).not.toBeNull();
  });

  it("follows host dark theme via data-ds-dark-theme on body", async () => {
    document.body.setAttribute("data-ds-dark-theme", "");
    const Page = makeSettingsPage();
    const form: ConfigPageForm = {
      state: {
        status: "ready",
        value: { promptMode: "default", validateTool: true },
        revision: 1,
        writable: true,
      },
      mutate: vi.fn().mockResolvedValue(true),
    };
    await act(async () => {
      root.render(React.createElement(Page, { view: "page", form }));
    });
    expect(container.querySelector("form")?.getAttribute("data-theme")).toBe(
      "dark",
    );
  });

  it("scopes chart svg width rule to .ru-chart-canvas > svg so the copy icon does not stretch", () => {
    const css = readdirSync("src/ui/styles")
      .filter((f) => f.endsWith(".css"))
      .sort()
      .map((f) => readFileSync(`src/ui/styles/${f}`, "utf8"))
      .join("\n");
    expect(css).toContain(".ru-chart-canvas > svg {");
    expect(css).not.toMatch(/\.ru-chart\s+svg\s*\{/);
  });

  it("keeps .ru-settings inside its modal column with border-box sizing", () => {
    const css = readFileSync("src/ui/styles/enhancements.css", "utf8");
    const block = css.match(/\.ru-settings\s*\{[^}]*\}/)?.[0] ?? "";
    expect(block).toContain("box-sizing: border-box;");
    expect(block).toContain("max-width: min(560px, 100%);");
  });

  it("reads and writes config via remote.settings fallback when configForms is absent", async () => {
    let remoteListener: (() => void) | undefined;
    let currentValue = { promptMode: "default", validateTool: true };
    let revision = 4;

    const describe = vi.fn(async () => ({
      ok: true,
      value: {
        writable: true,
        namespaces: [
          {
            ns: "rich-ui-next",
            value: { ...currentValue },
            revision,
            writable: true,
          },
        ],
      },
    }));
    const mutate = vi.fn(
      async (
        _ns: string,
        ops: readonly {
          op: string;
          path: readonly string[];
          value?: unknown;
        }[],
      ) => {
        for (const op of ops) {
          if (op.op === "set" && op.path[0] === "promptMode") {
            currentValue = {
              ...currentValue,
              promptMode: String(op.value),
            };
          }
          if (op.op === "set" && op.path[0] === "validateTool") {
            currentValue = {
              ...currentValue,
              validateTool: Boolean(op.value),
            };
          }
        }
        revision += 1;
        return {
          ok: true,
          value: {
            ns: "rich-ui-next",
            value: { ...currentValue },
            revision,
            writable: true,
          },
        };
      },
    );

    const remote: RemoteHost = {
      settings: { describe, mutate },
      $on: (_event, listener) => {
        remoteListener = listener;
        return () => {
          remoteListener = undefined;
        };
      },
    };
    const fallback = createRemoteSettingsForm(() => remote);
    const unavailablePrimary: LiveConfigForm = {
      getSnapshot: () => ({ status: "unavailable", writable: false }),
      subscribe: () => () => {},
      mutate: vi.fn().mockResolvedValue(false),
    };
    const composite = createCompositeConfigForm(
      () => unavailablePrimary,
      fallback,
    );
    const Page = makeSettingsPage(() => composite, undefined, true);

    await act(async () => {
      root.render(React.createElement(Page, { view: "page" }));
    });
    await act(async () => {
      await Promise.resolve();
    });

    const select = container.querySelector("select") as HTMLSelectElement;
    expect(select?.value).toBe("default");
    expect(describe).toHaveBeenCalledTimes(1);

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        "value",
      )?.set;
      setter?.call(select, "always");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      (
        container.querySelector('button[type="submit"]') as HTMLButtonElement
      ).click();
    });

    expect(mutate).toHaveBeenCalledWith(
      "rich-ui-next",
      [{ op: "set", path: ["promptMode"], value: "always" }],
      4,
    );
    expect(container.textContent).toContain("Saved.");

    // Host emits document-updated with external change.
    currentValue = { promptMode: "off", validateTool: false };
    revision = 6;
    await act(async () => {
      remoteListener?.();
      for (let i = 0; i < 6; i += 1) await Promise.resolve();
    });
    expect(select.value).toBe("off");
    expect(
      (container.querySelector('input[type="checkbox"]') as HTMLInputElement)
        .checked,
    ).toBe(false);

    fallback.dispose();
  });

  it("supports remote.settings.update fallback and retry after missing namespace", async () => {
    let served = false;
    const update = vi.fn(async () => ({ ok: true, value: undefined }));
    const remote: RemoteHost = {
      settings: {
        describe: vi.fn(async () => ({
          ok: true,
          value: {
            writable: true,
            namespaces: served
              ? [
                  {
                    ns: "rich-ui-next",
                    value: { promptMode: "default", validateTool: true },
                    revision: 1,
                    writable: true,
                  },
                ]
              : [],
          },
        })),
        update,
      },
    };
    const fallback = createRemoteSettingsForm(() => remote);
    const Page = makeSettingsPage(() => fallback, undefined, true);

    await act(async () => {
      root.render(React.createElement(Page, { view: "page" }));
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.textContent).toContain("rich-ui-next");
    const retryBtn = container.querySelector("button") as HTMLButtonElement;
    expect(retryBtn?.textContent).toBe("Retry");

    served = true;
    await act(async () => {
      retryBtn.click();
      for (let i = 0; i < 6; i += 1) await Promise.resolve();
    });
    const select = container.querySelector("select") as HTMLSelectElement;
    expect(select?.value).toBe("default");

    await act(async () => {
      const ok = await fallback.mutate(
        [{ op: "set", path: ["promptMode"], value: "on-demand" }],
        1,
      );
      expect(ok).toBe(true);
    });
    expect(update).toHaveBeenCalledWith(
      "rich-ui-next",
      { promptMode: "on-demand" },
      1,
    );

    expect(() =>
      unwrapRemote({ ok: false, error: { message: "boom" } }),
    ).toThrow("boom");
    expect(unwrapRemote({ raw: 42 })).toEqual({ raw: 42 });

    fallback.dispose();
  });
});
