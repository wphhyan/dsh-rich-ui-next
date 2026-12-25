// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FENCE_SLOT_ID,
  FENCE_SLOT_KEY,
  FENCE_SLOT_NAME,
  installFenceSlot,
  makeRichFenceLayer,
  type FenceSlotProps,
  type FenceSlotRegistry,
} from "./fence-slot";
import { installDomRenderer, type ClientContext } from "./client";
import { ENTITY_TAB_KIND } from "./entity-tab";
import type { RichSpec } from "../core/schema";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const sampleSpec: RichSpec = {
  version: 1,
  title: "Native Slot Card",
  entities: [
    {
      id: "alpha",
      kind: "Service",
      title: "Alpha",
      description: "Primary node",
    },
  ],
  nodes: [
    { type: "text", content: "Hello slot" },
    { type: "entity-ref", entityId: "alpha" },
    {
      type: "button",
      label: "Run action",
      action: { type: "send-message", text: "do-thing" },
    },
  ],
};

function makeCtx(options?: {
  send?: (text: string) => Promise<unknown>;
  openTab?: (kind: string, opts?: { params?: unknown }) => void;
  openTabIn?: (
    sessionId: string,
    kind: string,
    opts?: { params?: unknown },
  ) => void;
}): ClientContext {
  const send = options?.send ?? vi.fn(() => Promise.resolve());
  return {
    sessions: {
      list: { getSnapshot: () => ({ ids: ["s1"] }) },
      retainInfo: () => ({
        getSnapshot: () => ({ retainedBy: { mainView: 1 } }),
      }),
      scope: (id) =>
        id === "s1"
          ? { get: (key) => (key === "conversation" ? { send } : undefined) }
          : undefined,
    },
    ...(options?.openTab || options?.openTabIn
      ? {
          sidebarRight: {
            openTab: options.openTab ?? vi.fn(),
            ...(options.openTabIn ? { openTabIn: options.openTabIn } : {}),
          },
        }
      : {}),
  };
}

let host: HTMLDivElement;
beforeEach(() => {
  sessionStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
});
afterEach(() => {
  host.remove();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("conversation.chat.markdown.fence slot", () => {
  it("registers on the native fence slot with rich-ui key and releases on dispose", () => {
    const release = vi.fn();
    let registeredOptions:
      | {
          name: string;
          key: string;
          id: string;
          inject?: (sessionId: string) => Record<string, unknown>;
        }
      | undefined;
    let registeredComponent: React.ComponentType<FenceSlotProps> | undefined;
    const slots: FenceSlotRegistry = {
      inject: vi.fn((_name, cb) => cb()),
      register: vi.fn((options, component) => {
        registeredOptions = options;
        registeredComponent = component;
        return release;
      }),
    };
    const handle = installFenceSlot(makeCtx(), slots);
    expect(slots.inject).toHaveBeenCalledWith(
      FENCE_SLOT_NAME,
      expect.any(Function),
    );
    expect(registeredOptions).toMatchObject({
      name: FENCE_SLOT_NAME,
      key: FENCE_SLOT_KEY,
      id: FENCE_SLOT_ID,
    });
    expect(registeredOptions?.inject?.("sess-42")).toEqual({
      sessionId: "sess-42",
    });
    expect(typeof registeredComponent).toBe("function");
    handle.dispose();
    expect(release).toHaveBeenCalledTimes(1);
    handle.dispose();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("renders valid settled JSON, delivers actions, and opens entities via openTabIn", async () => {
    const send = vi.fn<(text: string) => Promise<unknown>>(() =>
      Promise.resolve(),
    );
    const openTab = vi.fn();
    const openTabIn = vi.fn();
    const ctx = makeCtx({ send, openTab, openTabIn });
    const Layer = makeRichFenceLayer({
      ctx,
      getSidebar: () => ctx.sidebarRight,
      entityTabReady: () => true,
    });
    const root = createRoot(host);
    await act(async () => {
      root.render(
        <Layer lang="rich-ui" code={JSON.stringify(sampleSpec)} sessionId="s1">
          <pre data-native-fallback="">raw code</pre>
        </Layer>,
      );
    });
    const slotWrap = host.querySelector(
      "[data-rich-ui-root][data-rich-ui-fence-slot]",
    );
    expect(slotWrap).not.toBeNull();
    expect(host.textContent).toContain("Native Slot Card");
    expect(host.textContent).toContain("Hello slot");
    expect(host.querySelector("[data-native-fallback]")).toBeNull();

    const entityBtn = [...host.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Alpha"),
    );
    expect(entityBtn).toBeTruthy();
    await act(async () => {
      entityBtn!.click();
    });
    expect(openTabIn).toHaveBeenCalledWith("s1", ENTITY_TAB_KIND, {
      params: {
        entity: sampleSpec.entities![0],
        entities: sampleSpec.entities,
      },
    });
    expect(openTab).not.toHaveBeenCalled();

    const actionBtn = [...host.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Run action"),
    );
    expect(actionBtn).toBeTruthy();
    await act(async () => {
      actionBtn!.click();
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(String(send.mock.calls[0]![0])).toContain("[rich-ui-action]");
    await act(async () => root.unmount());
  });

  it("renders a Diagnostic card for invalid settled JSON", async () => {
    const Layer = makeRichFenceLayer({ ctx: makeCtx() });
    const root = createRoot(host);
    await act(async () => {
      root.render(
        <Layer
          lang="rich-ui"
          code='{"version":1,"nodes":[{"type":"nope"}]}'
          sessionId="s1"
        >
          <pre>fallback</pre>
        </Layer>,
      );
    });
    expect(
      host.querySelector("[data-rich-ui-root][data-rich-ui-fence-slot]"),
    ).not.toBeNull();
    expect(host.querySelector(".ru-diagnostic")).not.toBeNull();
    await act(async () => root.unmount());
  });

  it("keeps native children for incomplete streams and renders inert preview once parseable", async () => {
    const Layer = makeRichFenceLayer({ ctx: makeCtx() });
    const root = createRoot(host);
    await act(async () => {
      root.render(
        <Layer
          lang="rich-ui"
          code='{"version":1,"nodes":[{"ty'
          streaming
          sessionId="s1"
        >
          <pre data-native-stream="">partial</pre>
        </Layer>,
      );
    });
    expect(host.querySelector("[data-rich-ui-fence-slot]")).not.toBeNull();
    expect(host.querySelector("[data-rich-ui-root]")).toBeNull();
    expect(host.querySelector("[data-native-stream]")).not.toBeNull();

    const partialComplete =
      '{"version":1,"title":"Stream Title","nodes":[{"type":"text","content":"Ready line"},';
    await act(async () => {
      root.render(
        <Layer lang="rich-ui" code={partialComplete} streaming sessionId="s1">
          <pre data-native-stream="">partial</pre>
        </Layer>,
      );
    });
    const previewWrap = host.querySelector(
      "[data-rich-ui-root][data-rich-ui-fence-slot]",
    );
    expect(previewWrap).not.toBeNull();
    expect(previewWrap?.hasAttribute("inert")).toBe(true);
    expect(host.textContent).toContain("Ready line");
    await act(async () => root.unmount());
  });

  it("preserves native children inside reasoning containers", async () => {
    const Layer = makeRichFenceLayer({ ctx: makeCtx() });
    const think = document.createElement("div");
    think.setAttribute("data-variant", "think");
    host.append(think);
    const root = createRoot(think);
    await act(async () => {
      root.render(
        <Layer lang="rich-ui" code={JSON.stringify(sampleSpec)} sessionId="s1">
          <pre data-reasoning-code="">raw</pre>
        </Layer>,
      );
    });
    expect(think.querySelector("[data-rich-ui-fence-slot]")).not.toBeNull();
    expect(think.querySelector("[data-rich-ui-root]")).toBeNull();
    expect(think.querySelector("[data-reasoning-code]")).not.toBeNull();
    await act(async () => root.unmount());

    const group = document.createElement("div");
    group.setAttribute("data-chat-group-part", "reasoning");
    host.append(group);
    const root2 = createRoot(group);
    await act(async () => {
      root2.render(
        <Layer lang="rich-ui" code={JSON.stringify(sampleSpec)} sessionId="s1">
          <pre data-reasoning-group="">raw</pre>
        </Layer>,
      );
    });
    expect(group.querySelector("[data-rich-ui-root]")).toBeNull();
    expect(group.querySelector("[data-reasoning-group]")).not.toBeNull();
    await act(async () => root2.unmount());
  });

  it("falls back to children if rendering throws and recovers when code changes", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const badObserver = globalThis.ResizeObserver;
    class BrokenObserver {
      constructor() {
        throw new Error("observer boom");
      }
    }
    globalThis.ResizeObserver =
      BrokenObserver as unknown as typeof ResizeObserver;
    const Layer = makeRichFenceLayer({ ctx: makeCtx() });
    const root = createRoot(host);
    const chartSpec: RichSpec = {
      version: 1,
      nodes: [
        {
          type: "chart",
          kind: "bar",
          data: [{ label: "A", value: 10 }],
        },
      ],
    };
    try {
      await act(async () => {
        root.render(
          <Layer lang="rich-ui" code={JSON.stringify(chartSpec)} sessionId="s1">
            <pre data-error-fallback="">fallback raw</pre>
          </Layer>,
        );
      });
      expect(host.querySelector("[data-error-fallback]")).not.toBeNull();
      expect(host.querySelector("[data-rich-ui-root]")).toBeNull();

      await act(async () => {
        root.render(
          <Layer
            lang="rich-ui"
            code={JSON.stringify(sampleSpec)}
            sessionId="s1"
          >
            <pre data-error-fallback="">fallback raw</pre>
          </Layer>,
        );
      });
      expect(
        host.querySelector("[data-rich-ui-root][data-rich-ui-fence-slot]"),
      ).not.toBeNull();
      expect(host.textContent).toContain("Hello slot");
    } finally {
      globalThis.ResizeObserver = badObserver;
      errorSpy.mockRestore();
      await act(async () => root.unmount());
    }
  });

  it("prevents installDomRenderer from claiming fences inside [data-rich-ui-fence-slot]", async () => {
    const step = document.createElement("div");
    step.dataset.chatFlowKind = "assistant-step";
    const slotWrap = document.createElement("div");
    slotWrap.setAttribute("data-rich-ui-fence-slot", "");
    const block = document.createElement("div");
    block.className = "md-code-block";
    const pre = document.createElement("pre");
    pre.textContent = JSON.stringify(sampleSpec);
    block.append(pre);
    slotWrap.append(block);
    step.append(slotWrap);
    host.append(step);

    const dispose = installDomRenderer(makeCtx(), host);
    try {
      await Promise.resolve();
      expect(block.hidden).toBe(false);
      expect(step.querySelectorAll("[data-rich-ui-root]")).toHaveLength(0);
    } finally {
      dispose();
    }
  });
});
