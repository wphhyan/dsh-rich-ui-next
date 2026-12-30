import { Component, type ReactNode } from "react";
import {
  assertSafeJsonKey,
  parseRichSpec,
  type RichSpec,
} from "../core/schema";
import type { Disposable } from "./entity-tab";

/** Structural subset of the installed session-controller/conversation services. */
export interface ClientContext {
  sessions: {
    list: { getSnapshot(): { ids: readonly string[] } };
    retainInfo(id: string): {
      getSnapshot(): { retainedBy: { mainView?: number } };
    };
    scope(id: string): { get(key: string): unknown } | undefined;
  };
  /** Native right column; absent on hosts without it, which keeps the drawer. */
  sidebarRight?: {
    openTab(kind: string, options?: { params?: unknown }): void;
    openTabIn?(
      sessionId: string,
      kind: string,
      options?: { params?: unknown },
    ): void;
  };
  /** Optional host settings/configForms services on DSH 0.3 / 0.4. */
  remote?: unknown;
  configForms?: unknown;
  get?(name: string): unknown;
  /** Dynamic service lookup (in Cordis returns a Fiber with `.dispose()`). */
  inject?(
    names: string[],
    callback: (injected: { get(name: string): unknown }) => Disposable,
  ): Disposable;
}

export type ActionHandler = (
  action: string,
  payload?: Record<string, unknown>,
) => void;

export const MAX_FENCE_SOURCE_LENGTH = 256_000;

export type FenceResult =
  { spec: RichSpec; error?: undefined } | { spec?: undefined; error: string };

/** Strict JSON only: no eval, repair, executable payloads or partial rendering.
 * The rejection reason is returned verbatim so the UI can explain it and the
 * reader can send it back to the model. */
export function parseFenceResult(raw: string): FenceResult {
  if (raw.length > MAX_FENCE_SOURCE_LENGTH)
    return {
      error: `Document is longer than ${MAX_FENCE_SOURCE_LENGTH} characters`,
    };
  try {
    const value: unknown = JSON.parse(raw, (key, item: unknown) => {
      assertSafeJsonKey(key);
      return item;
    });
    return { spec: parseRichSpec(value) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { error: message.slice(0, 500) };
  }
}

export function parseFence(raw: string): RichSpec | null {
  return parseFenceResult(raw).spec ?? null;
}

export class RenderBoundary extends Component<
  {
    children: ReactNode;
    onFailure: () => void;
  },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function viewedSession(ctx: ClientContext): string | undefined {
  return ctx.sessions.list
    .getSnapshot()
    .ids.find(
      (id) =>
        (ctx.sessions.retainInfo(id).getSnapshot().retainedBy.mainView ?? 0) >
        0,
    );
}

/** Stable content-hash persistence key shared by DOM fallback and native fence slot. */
export function contentPersistenceKey(
  raw: string,
  sessionId?: string,
): string | undefined {
  if (!sessionId) return undefined;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++)
    hash = Math.imul(hash ^ raw.charCodeAt(i), 16777619);
  return JSON.stringify([
    "rich-ui",
    sessionId,
    "content",
    raw.length,
    (hash >>> 0).toString(16),
  ]);
}

export function streamingSignature(spec: RichSpec): string {
  // Completed nodes never change while a later node streams, so only the last
  // completed node plus the counts can change between tokens. This avoids
  // serializing the whole document on every animation frame.
  const last = spec.nodes[spec.nodes.length - 1];
  return [
    spec.title ?? "",
    spec.entities?.length ?? 0,
    spec.nodes.length,
    last === undefined ? "" : JSON.stringify(last),
  ].join("\u0000");
}

/** Captures the session when the fence mounts, never at the later click. */
export function actionHandler(
  ctx: ClientContext,
  sessionId?: string,
): ActionHandler | undefined {
  if (!sessionId) return undefined;
  return (action, payload = {}) => {
    if (
      typeof action !== "string" ||
      action.length === 0 ||
      action.length > 256
    )
      return;
    const conversation = ctx.sessions.scope(sessionId)?.get("conversation") as
      { send?: (text: string) => Promise<unknown> } | undefined;
    if (!conversation?.send) return;
    let text: string;
    try {
      text = `[rich-ui-action] ${JSON.stringify({ action, payload })}`;
    } catch {
      return;
    }
    if (text.length > 32_000) return;
    // Do not log payloads: form values can contain private information.
    void conversation
      .send(text)
      .catch(() => console.warn("[rich-ui] Action delivery failed"));
  };
}
