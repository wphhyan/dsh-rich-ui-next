import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { RichResponse } from "../ui/RichResponse";
import { Diagnostic } from "../ui/Diagnostic";
import {
  installEntityTab,
  openEntityInSidebar,
  releaseHandle,
  type Disposable,
  type EntityTabHandle,
} from "./entity-tab";
import {
  createCompositeConfigForm,
  createRemoteSettingsForm,
  installSettingsPage,
  SETTINGS_NAMESPACE,
  type LiveConfigForm,
  type RemoteHost,
  type SettingsPageHandle,
  type SettingsSlotRegistry,
} from "./settings-page";
import {
  installFenceSlot,
  type FenceSlotHandle,
  type FenceSlotRegistry,
} from "./fence-slot";
import { mountPluginStyle } from "./styles";
import {
  actionHandler,
  contentPersistenceKey,
  MAX_FENCE_SOURCE_LENGTH,
  parseFence,
  parseFenceResult,
  RenderBoundary,
  streamingSignature,
  viewedSession,
  type ActionHandler,
  type ClientContext,
  type FenceResult,
} from "./fence-shared";
import { hasStreamingRichHeader, parseStreamingSpec } from "./partial.ts";
import type { RichSpec } from "../core/schema";

export {
  actionHandler,
  contentPersistenceKey,
  MAX_FENCE_SOURCE_LENGTH,
  parseFence,
  parseFenceResult,
  RenderBoundary,
  type ActionHandler,
  type ClientContext,
  type FenceResult,
};

export const name = "dsh-rich-ui-next";
export const inject = ["sessions"];

const surfaces = ".md-code-block, .code-block, .code-block-small";
const own = "[data-rich-ui-root], [data-rich-ui-fence-slot]";
const maxSourceLength = MAX_FENCE_SOURCE_LENGTH;
const GENERIC_BANNER_TOKENS = new Set(["codeblock", "code"]);

interface Mount {
  container: HTMLElement;
  root: Root;
  raw: string;
  hidden: boolean;
  streaming: boolean;
  mode: "rich" | "diagnostic";
  error?: string;
  sessionId?: string;
  /** Row anchor plus ordinal; a recycled DOM fence belongs to a new response. */
  owner?: string;
  /** Lightweight signature of the rendered streaming prefix to skip redundant renders. */
  streamingSignature?: string;
  failed?: boolean;
}

/**
 * Bind a fence to the conversation container that actually renders it
 * (DSH sets `data-conversation-session` on each conversation root), falling
 * back to the main-view session only when no conversation root carries an id.
 */
export function fenceSessionId(
  source: HTMLElement,
  ctx: ClientContext,
): string | undefined {
  const local = source
    .closest("[data-conversation-session]")
    ?.getAttribute("data-conversation-session");
  if (local) return local;
  return viewedSession(ctx);
}

/** Identity of the response row that owns a fence, independent of its content. */
export function fenceOwnerKey(source: HTMLElement): string | undefined {
  const row = source.closest('[data-chat-flow-kind="assistant-step"]');
  const owner = source.closest(
    "[data-chat-anchor-key], [data-chat-node-key], [data-chat-flow-key]",
  );
  const anchor =
    owner?.getAttribute("data-chat-anchor-key") ??
    owner?.getAttribute("data-chat-node-key") ??
    owner?.getAttribute("data-chat-flow-key");
  if (!anchor || !row) return undefined;
  const blocks = [...row.querySelectorAll<HTMLElement>(surfaces)].filter(
    (block) => !block.closest(own) && !block.parentElement?.closest(surfaces),
  );
  const ordinal = blocks.indexOf(source);
  return ordinal >= 0 ? `${anchor}\u0000${ordinal}` : undefined;
}

/** Stable scope identity; schema/content-version hashing remains the renderer's job. */
export function fencePersistenceKey(
  source: HTMLElement,
  sessionId?: string,
  owner = fenceOwnerKey(source),
): string | undefined {
  if (!sessionId) return undefined;
  if (owner) {
    const [anchor, ordinal] = owner.split("\u0000");
    return JSON.stringify(["rich-ui", sessionId, anchor, Number(ordinal)]);
  }
  // Content identity is the conservative fallback: no document-global ordinal.
  // Equal content in the same session shares state when host supplies no anchor.
  const raw =
    (
      source.querySelector("pre") ??
      source.querySelector("[data-code-block-content]")
    )?.textContent ?? "";
  return contentPersistenceKey(raw, sessionId);
}

function bannerLanguageLabel(source: HTMLElement, body: HTMLElement): string {
  const banner = source.querySelector("[data-code-block-banner]");
  if (banner) {
    for (const el of banner.querySelectorAll("*")) {
      if (
        el.children.length === 0 &&
        !el.closest("button, [role='button'], svg")
      ) {
        const text = el.textContent?.trim() ?? "";
        if (text.length > 0) return text;
      }
    }
    return "";
  }
  // Without a banner, inspect only direct non-body children (never walk syntax spans inside body).
  for (const child of source.children) {
    if (
      child === body ||
      child.contains(body) ||
      child.matches("button, [role='button']")
    )
      continue;
    const text = child.textContent?.trim() ?? "";
    if (text.length > 0) return text;
  }
  return "";
}

/**
 * The harness replaces an unrecognized fence language with its localized
 * "Code block" heading, so the literal `rich-ui` label is not visible for a
 * plain ```rich-ui fence. Discovery therefore combines the banner label with a
 * strict payload signature:
 *   - explicit single-token language other than `rich-ui` => never claim it;
 *   - explicit `rich-ui` => claim it;
 *   - generic/absent label => claim only a payload matching a rich-ui v1 spec
 *     (never plain JSON objects like `{"version": 1, "name": "pkg"}`).
 */
export function isRichFence(
  source: HTMLElement,
  body: HTMLElement,
  raw: string,
  streaming = false,
): boolean {
  const label = bannerLanguageLabel(source, body);
  const token = label.toLowerCase();
  if (/^[a-z0-9+#._-]{1,24}$/.test(token) && !GENERIC_BANNER_TOKENS.has(token))
    return token === "rich-ui";
  const payload = raw.trimStart();
  if (!payload.startsWith("{") || payload.length > maxSourceLength)
    return false;
  if (streaming) {
    if (/^\{\s*"version"\s*:\s*1\s*,/.test(payload)) return true;
    return hasStreamingRichHeader(payload);
  }
  return looksLikeSpec(payload);
}

const SPEC_LOOKUP = new Map<string, boolean>();
/** Bounded cache: the scanner sees the same fence on every mutation. */
function looksLikeSpec(raw: string): boolean {
  if (
    !raw.startsWith("{") ||
    !raw.trimEnd().endsWith("}") ||
    raw.length > maxSourceLength
  )
    return false;
  const cached = SPEC_LOOKUP.get(raw);
  if (cached !== undefined) return cached;
  let result = false;
  try {
    const value: unknown = JSON.parse(raw);
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const obj = value as { version?: unknown; nodes?: unknown };
      result = obj.version === 1 && Array.isArray(obj.nodes);
    }
  } catch {
    result = false;
  }
  if (SPEC_LOOKUP.size >= 32) {
    const oldest = SPEC_LOOKUP.keys().next().value;
    if (oldest !== undefined) SPEC_LOOKUP.delete(oldest);
  }
  SPEC_LOOKUP.set(raw, result);
  return result;
}

/** DOM channel follows the stock genui technique; no host/root slot replacement. */
export function installDomRenderer(
  ctx: ClientContext,
  scope: HTMLElement = document.body,
  getSidebar?: () => ClientContext["sidebarRight"],
  entityTabReady?: () => boolean,
): () => void {
  const mounts = new Map<HTMLElement, Mount>();
  const fenceCache = new WeakMap<
    HTMLElement,
    { raw: string; streaming: boolean; isRich: boolean }
  >();
  let disposed = false;
  let scheduled = false;
  const remove = (source: HTMLElement, mount: Mount) => {
    try {
      mount.root.unmount();
    } catch {
      /* A boundary that failed during render may already be detached. */
    }
    mount.container.remove();
    source.hidden = mount.hidden;
    mounts.delete(source);
  };
  const scan = () => {
    scheduled = false;
    if (disposed) return;
    for (const [source, mount] of mounts) {
      if (!scope.contains(source)) remove(source, mount);
    }
    const candidates = new Set(scope.querySelectorAll<HTMLElement>(surfaces));
    for (const body of scope.querySelectorAll<HTMLElement>(
      "[data-code-block-content]",
    )) {
      if (body.parentElement) candidates.add(body.parentElement);
    }
    if (candidates.size === 0) return;
    for (const source of candidates) {
      if (
        source.closest(own) ||
        !source.closest('[data-chat-flow-kind="assistant-step"]')
      )
        continue;
      const sessionId = fenceSessionId(source, ctx);
      const body =
        source.querySelector("pre") ??
        source.querySelector("[data-code-block-content]");
      if (!body) continue;
      const mount = mounts.get(source);
      const raw = body.textContent ?? "";
      const streaming = Boolean(source.closest("[data-streaming]"));
      const cachedFence = fenceCache.get(source);
      let rich: boolean;
      if (
        cachedFence &&
        cachedFence.raw === raw &&
        cachedFence.streaming === streaming
      ) {
        rich = cachedFence.isRich;
      } else {
        rich = isRichFence(source, body, raw, streaming);
        fenceCache.set(source, { raw, streaming, isRich: rich });
      }
      if (!rich) {
        if (mount) remove(source, mount);
        continue;
      }
      const owner = fenceOwnerKey(source);
      // A failed child stays represented by its source until the document text
      // changes. Recreating the same failing tree would loop forever and make a
      // transient render error look like a flickering answer.
      if (
        mount?.failed &&
        mount.raw === raw &&
        mount.sessionId === sessionId &&
        mount.streaming === streaming &&
        mount.owner === owner
      ) {
        if (source.hidden) source.hidden = false;
        continue;
      }
      // Every streamed token mutates the DOM. Reuse the exact parsed result
      // when the text did not change; hidden/sibling repairs still run.
      if (
        mount &&
        mount.raw === raw &&
        mount.sessionId === sessionId &&
        mount.streaming === streaming &&
        mount.owner === owner &&
        !mount.failed
      ) {
        if (source.nextSibling !== mount.container)
          source.after(mount.container);
        if (!source.hidden) source.hidden = true;
        continue;
      }
      let spec: RichSpec | null = null;
      let error: string | undefined;
      if (streaming && raw.length <= maxSourceLength)
        spec = parseStreamingSpec(raw);
      else {
        const result = parseFenceResult(raw);
        spec = result.spec ?? null;
        error = result.error;
      }
      // An unfinished stream stays native code: the model may still close it.
      if (!spec && streaming) {
        if (mount) remove(source, mount);
        continue;
      }
      const mode: Mount["mode"] = spec ? "rich" : "diagnostic";
      const nextSig = streaming && spec ? streamingSignature(spec) : undefined;
      // While streaming, skip redundant React re-renders if no new node closed.
      if (
        mount &&
        mount.streaming &&
        streaming &&
        mount.mode === "rich" &&
        mode === "rich" &&
        !mount.failed &&
        mount.sessionId === sessionId &&
        mount.owner === owner &&
        mount.streamingSignature === nextSig
      ) {
        mount.raw = raw;
        if (source.nextSibling !== mount.container)
          source.after(mount.container);
        if (!source.hidden) source.hidden = true;
        continue;
      }
      const paint = (target: Mount) => {
        if (streaming) target.container.setAttribute("inert", "");
        else target.container.removeAttribute("inert");
        if (spec) {
          target.root.render(
            createElement(RenderBoundary, {
              onFailure: () => {
                target.failed = true;
                target.container.hidden = true;
                source.hidden = target.hidden;
              },
              children: createElement(RichResponse, {
                key: owner ?? "rich-ui",
                spec,
                parsedSpec: spec,
                preview: streaming,
                // Actions and durable state begin only once the block is complete.
                persistenceKey: streaming
                  ? undefined
                  : fencePersistenceKey(source, sessionId, owner),
                onAction: streaming ? undefined : actionHandler(ctx, sessionId),
                onOpenEntity: streaming
                  ? undefined
                  : (entity, entities) =>
                      openEntityInSidebar(
                        { sidebarRight: getSidebar?.() },
                        entity,
                        entities,
                        entityTabReady,
                        sessionId,
                      ),
              }),
            }),
          );
        } else {
          const reason = error ?? "Invalid document";
          target.root.render(
            createElement(Diagnostic, {
              key: `${reason}:${raw}`,
              error: reason,
              source: raw,
            }),
          );
        }
      };
      // Keep one root per fence. A streaming block changes on every token; a
      // remount there recreates the whole tree and restarts every animation.
      if (mount && mount.mode === mode && !mount.failed) {
        mount.raw = raw;
        mount.sessionId = sessionId;
        mount.streaming = streaming;
        mount.error = error;
        mount.owner = owner;
        mount.streamingSignature = nextSig;
        if (source.nextSibling !== mount.container)
          source.after(mount.container);
        if (!source.hidden) source.hidden = true;
        paint(mount);
        continue;
      }
      if (mount) remove(source, mount);
      const container = document.createElement("div");
      container.dataset.richUiRoot = "";
      const root = createRoot(container);
      const next: Mount = {
        container,
        root,
        raw,
        hidden: source.hidden,
        streaming,
        mode,
        error,
        sessionId,
        owner,
        streamingSignature: nextSig,
      };
      mounts.set(source, next);
      source.after(container);
      source.hidden = true;
      paint(next);
    }
  };
  const observer = new MutationObserver((records) => {
    if (
      records.every((record) =>
        (record.target instanceof Element
          ? record.target
          : record.target.parentElement
        )?.closest(own),
      )
    )
      return;
    if (!scheduled && !disposed) {
      scheduled = true;
      // During streaming the host writes on every token. One paint per frame
      // keeps parse/layout work bounded without delaying the settled block.
      if (scope.querySelector("[data-streaming]")) {
        if (typeof requestAnimationFrame === "function")
          requestAnimationFrame(scan);
        else setTimeout(scan, 16);
      } else queueMicrotask(scan);
    }
  });
  observer.observe(scope, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: [
      "data-streaming",
      "hidden",
      "data-chat-anchor-key",
      "data-chat-node-key",
      "data-chat-flow-key",
      "data-conversation-session",
    ],
  });
  scan();
  return () => {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    for (const [source, mount] of mounts) remove(source, mount);
    SPEC_LOOKUP.clear();
  };
}

export function apply(ctx: ClientContext): () => void {
  const disposeStyle = mountPluginStyle();
  const services: {
    sidebar?: ClientContext["sidebarRight"];
    configForm?: LiveConfigForm;
    remote?: RemoteHost;
  } = {};
  const configFormListeners = new Set<() => void>();
  const notifyConfigForm = () => {
    for (const listener of configFormListeners) {
      try {
        listener();
      } catch {
        /* Ignore subscriber errors during teardown. */
      }
    }
  };
  const subscribeConfigForm = (listener: () => void) => {
    configFormListeners.add(listener);
    return () => {
      configFormListeners.delete(listener);
    };
  };
  const safeGetService = <T,>(target: unknown, name: string): T | undefined => {
    if (!target || typeof target !== "object") return undefined;
    try {
      const getter = (target as { get?: unknown }).get;
      if (typeof getter === "function") {
        return getter.call(target, name) as T | undefined;
      }
    } catch {
      return undefined;
    }
    try {
      return (target as Record<string, unknown>)[name] as T | undefined;
    } catch {
      return undefined;
    }
  };
  const resolveConfigFormsService = (
    target: unknown,
  ): LiveConfigForm | undefined => {
    const forms = target as
      { get?(namespace: string): LiveConfigForm | undefined } | undefined;
    return forms?.get?.(SETTINGS_NAMESPACE);
  };
  const resolveRemote = (): RemoteHost | undefined => {
    if (services.remote) return services.remote;
    return safeGetService<RemoteHost>(ctx, "remote");
  };
  services.configForm = resolveConfigFormsService(
    safeGetService(ctx, "configForms"),
  );
  const remoteConfigForm = createRemoteSettingsForm(resolveRemote);
  remoteConfigForm.connect();
  const compositeConfigForm = createCompositeConfigForm(
    () => services.configForm,
    remoteConfigForm,
  );
  // Mount core fence rendering FIRST so optional service failures can never
  // prevent rich-ui blocks from rendering.
  const dispose = installDomRenderer(
    ctx,
    document.body,
    () => services.sidebar,
    () => entityTab?.ready() ?? false,
  );
  let entityTab: EntityTabHandle | undefined;
  let settingsPage: SettingsPageHandle | undefined;
  let fenceSlot: FenceSlotHandle | undefined;
  let seat: Disposable;
  try {
    seat = ctx.inject?.(["sidebarRight"], (injected) => {
      services.sidebar = injected.get("sidebarRight") as
        ClientContext["sidebarRight"] | undefined;
      return () => {
        services.sidebar = undefined;
      };
    });
  } catch (error) {
    console.warn("[rich-ui] sidebarRight unavailable", error);
  }
  let seatConfigForms: Disposable;
  try {
    seatConfigForms = ctx.inject?.(["configForms"], (injected) => {
      const forms = safeGetService(injected, "configForms");
      services.configForm = resolveConfigFormsService(forms);
      notifyConfigForm();
      return () => {
        services.configForm = undefined;
        notifyConfigForm();
      };
    });
  } catch (error) {
    console.warn("[rich-ui] configForms unavailable", error);
  }
  const syncRemote = (next: RemoteHost | undefined, forceConnect = false) => {
    if (next === services.remote && !forceConnect) return;
    services.remote = next;
    try {
      remoteConfigForm.connect();
    } catch {
      /* remote:settings may not be injected yet on Cordis 4.3.0. */
    }
    notifyConfigForm();
  };
  let seatRemote: Disposable;
  try {
    seatRemote = ctx.inject?.(["remote"], (injected) => {
      try {
        const next = safeGetService<RemoteHost>(injected, "remote");
        syncRemote(next);
        return () => {
          if (services.remote === next) syncRemote(undefined);
        };
      } catch (error) {
        console.warn("[rich-ui] remote sync skipped", error);
        return () => {};
      }
    });
  } catch (error) {
    console.warn("[rich-ui] remote unavailable", error);
  }
  let seatRemoteSettings: Disposable;
  try {
    seatRemoteSettings = ctx.inject?.(
      ["remote", "remote:settings"],
      (injected) => {
        try {
          const next = safeGetService<RemoteHost>(injected, "remote");
          if (next) syncRemote(next, true);
          else {
            remoteConfigForm.connect();
            notifyConfigForm();
          }
        } catch (error) {
          console.warn("[rich-ui] remote:settings sync skipped", error);
        }
        return () => {};
      },
    );
  } catch (error) {
    console.warn("[rich-ui] remote:settings unavailable", error);
  }
  // Slots are optional: a host without them keeps the in-page drawer.
  let seatSlots: Disposable;
  try {
    seatSlots = ctx.inject?.(["slots"], (injected) => {
      const slots = injected.get("slots") as
        Parameters<typeof installEntityTab>[0]["slots"] | undefined;
      if (!slots) return;
      entityTab?.dispose();
      entityTab = undefined;
      settingsPage?.dispose();
      settingsPage = undefined;
      fenceSlot?.dispose();
      fenceSlot = undefined;
      try {
        entityTab = installEntityTab(
          {
            inject: (names, callback) =>
              ctx.inject ? ctx.inject(names, callback) : undefined,
            slots,
          },
          () => services.sidebar,
        );
      } catch (error) {
        console.warn("[rich-ui] right sidebar unavailable", error);
      }
      try {
        settingsPage = installSettingsPage(
          slots as unknown as SettingsSlotRegistry,
          () => compositeConfigForm,
          subscribeConfigForm,
        );
      } catch (error) {
        console.warn("[rich-ui] settings page unavailable", error);
      }
      try {
        fenceSlot = installFenceSlot(
          ctx,
          slots as unknown as FenceSlotRegistry,
          () => services.sidebar,
          () => entityTab?.ready() ?? false,
        );
      } catch (error) {
        console.warn("[rich-ui] markdown fence slot unavailable", error);
      }
      return () => {
        entityTab?.dispose();
        entityTab = undefined;
        settingsPage?.dispose();
        settingsPage = undefined;
        fenceSlot?.dispose();
        fenceSlot = undefined;
      };
    });
  } catch (error) {
    console.warn("[rich-ui] slots unavailable", error);
  }
  return () => {
    releaseHandle(seat, "sidebarRight seat release");
    releaseHandle(seatConfigForms, "configForms seat release");
    releaseHandle(seatRemote, "remote seat release");
    releaseHandle(seatRemoteSettings, "remote:settings seat release");
    releaseHandle(seatSlots, "slots seat release");
    remoteConfigForm.dispose();
    entityTab?.dispose();
    entityTab = undefined;
    settingsPage?.dispose();
    settingsPage = undefined;
    fenceSlot?.dispose();
    fenceSlot = undefined;
    dispose();
    disposeStyle();
  };
}
