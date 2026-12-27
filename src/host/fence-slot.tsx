import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { RichResponse } from "../ui/RichResponse";
import { Diagnostic } from "../ui/Diagnostic";
import {
  actionHandler,
  contentPersistenceKey,
  MAX_FENCE_SOURCE_LENGTH,
  parseFenceResult,
  RenderBoundary,
  streamingSignature,
  type ClientContext,
} from "./fence-shared";
import {
  openEntityInSidebar,
  releaseHandle,
  type Disposable,
} from "./entity-tab";
import { parseStreamingSpec } from "./partial.ts";
import type { RichSpec } from "../core/schema";

export const FENCE_SLOT_NAME = "conversation.chat.markdown.fence";
export const FENCE_SLOT_KEY = "rich-ui";
export const FENCE_SLOT_ID = "dsh-rich-ui-next/fence";

export interface FenceSlotProps {
  readonly lang?: string;
  readonly code: string;
  readonly streaming?: boolean;
  readonly meta?: string;
  readonly children?: ReactNode;
  readonly sessionId?: string;
}

export interface FenceSlotRegistry {
  inject(name: string, callback: () => () => void): Disposable;
  register(
    options: {
      name: string;
      key: string;
      id: string;
      inject?: (sessionId: string) => Record<string, unknown>;
    },
    component: React.ComponentType<FenceSlotProps>,
  ): Disposable;
}

export interface FenceSlotHandle {
  dispose(): void;
}

export interface FenceSlotDeps {
  ctx: ClientContext;
  getSidebar?: () => ClientContext["sidebarRight"];
  entityTabReady?: () => boolean;
}

type ParsedFenceState =
  | { kind: "fallback" }
  | { kind: "preview"; spec: RichSpec }
  | { kind: "rich"; spec: RichSpec }
  | { kind: "diagnostic"; error: string };

const REASONING_SELECTOR =
  '[data-variant="think"], [data-chat-group-part="reasoning"]';

/**
 * Native DSH `conversation.chat.markdown.fence` HOC layer for `rich-ui` fences.
 * Every branch wraps its output in `[data-rich-ui-fence-slot]` so the DOM
 * fallback observer never claims or hides a slot-owned fence.
 */
export function makeRichFenceLayer({
  ctx,
  getSidebar,
  entityTabReady,
}: FenceSlotDeps): React.ComponentType<FenceSlotProps> {
  return function RichFenceLayer({
    code,
    streaming = false,
    children,
    sessionId,
  }: FenceSlotProps) {
    const hostRef = useRef<HTMLDivElement>(null);
    const codeRef = useRef(code);
    codeRef.current = code;
    const streamCacheRef = useRef<{ sig: string; spec: RichSpec } | null>(null);
    const [failedCode, setFailedCode] = useState<string | null>(null);
    const [inReasoning, setInReasoning] = useState(false);
    const [slotOwner, setSlotOwner] = useState<string | undefined>(undefined);
    const failed = failedCode === code;

    useLayoutEffect(() => {
      const el = hostRef.current;
      setInReasoning(Boolean(el?.closest(REASONING_SELECTOR)));
      if (!el) {
        setSlotOwner(undefined);
        return;
      }
      const ownerEl = el.closest(
        "[data-chat-anchor-key], [data-chat-node-key], [data-chat-flow-key]",
      );
      const anchor =
        ownerEl?.getAttribute("data-chat-anchor-key") ??
        ownerEl?.getAttribute("data-chat-node-key") ??
        ownerEl?.getAttribute("data-chat-flow-key");
      if (!anchor || !ownerEl) {
        setSlotOwner(undefined);
        return;
      }
      const container =
        el.closest('[data-chat-flow-kind="assistant-step"]') ?? ownerEl;
      const ordinal = [
        ...container.querySelectorAll<HTMLElement>("[data-rich-ui-fence-slot]"),
      ].indexOf(el);
      setSlotOwner(ordinal >= 0 ? `${anchor}\u0000${ordinal}` : undefined);
    }, []);

    const parsed = useMemo<ParsedFenceState>(() => {
      if (inReasoning || failed) {
        streamCacheRef.current = null;
        return { kind: "fallback" };
      }
      if (streaming) {
        if (code.length <= MAX_FENCE_SOURCE_LENGTH) {
          const spec = parseStreamingSpec(code);
          if (spec) {
            const sig = streamingSignature(spec);
            if (streamCacheRef.current?.sig === sig) {
              return { kind: "preview", spec: streamCacheRef.current.spec };
            }
            streamCacheRef.current = { sig, spec };
            return { kind: "preview", spec };
          }
        }
        streamCacheRef.current = null;
        return { kind: "fallback" };
      }
      streamCacheRef.current = null;
      const result = parseFenceResult(code);
      if (result.spec) return { kind: "rich", spec: result.spec };
      return { kind: "diagnostic", error: result.error };
    }, [code, streaming, inReasoning, failed]);

    const onFailure = useCallback(() => {
      setFailedCode(codeRef.current);
    }, []);

    const previewSpec = parsed.kind === "preview" ? parsed.spec : null;
    const previewNode = useMemo(
      () =>
        previewSpec ? (
          <RenderBoundary onFailure={onFailure}>
            <RichResponse
              key="preview"
              spec={previewSpec}
              parsedSpec={previewSpec}
              preview
            />
          </RenderBoundary>
        ) : null,
      [previewSpec, onFailure],
    );

    // Imperative `inert` works identically across React 18 (tests) and React 19 (DSH 0.3+).
    const isInert = parsed.kind === "preview";
    useEffect(() => {
      const el = hostRef.current;
      if (!el) return;
      if (isInert) el.setAttribute("inert", "");
      else el.removeAttribute("inert");
    }, [isInert]);

    const persistenceKey = useMemo(() => {
      if (parsed.kind !== "rich" || !sessionId) return undefined;
      if (slotOwner) {
        const [anchor, ordinal] = slotOwner.split("\u0000");
        return JSON.stringify([
          "rich-ui",
          sessionId,
          "slot",
          anchor,
          Number(ordinal),
        ]);
      }
      return contentPersistenceKey(code, sessionId);
    }, [parsed.kind, code, sessionId, slotOwner]);
    const onAction = useMemo(
      () =>
        parsed.kind === "rich" ? actionHandler(ctx, sessionId) : undefined,
      [parsed.kind, ctx, sessionId],
    );

    if (parsed.kind === "fallback") {
      return (
        <div ref={hostRef} data-rich-ui-fence-slot="">
          {children}
        </div>
      );
    }

    if (parsed.kind === "preview") {
      return (
        <div ref={hostRef} data-rich-ui-root="" data-rich-ui-fence-slot="">
          {previewNode}
        </div>
      );
    }

    if (parsed.kind === "rich") {
      return (
        <div ref={hostRef} data-rich-ui-root="" data-rich-ui-fence-slot="">
          <RenderBoundary onFailure={onFailure}>
            <RichResponse
              key={persistenceKey ?? "settled"}
              spec={parsed.spec}
              parsedSpec={parsed.spec}
              persistenceKey={persistenceKey}
              onAction={onAction}
              onOpenEntity={(entity, entities) =>
                openEntityInSidebar(
                  { sidebarRight: getSidebar?.() },
                  entity,
                  entities,
                  entityTabReady,
                  sessionId,
                )
              }
            />
          </RenderBoundary>
        </div>
      );
    }

    return (
      <div ref={hostRef} data-rich-ui-root="" data-rich-ui-fence-slot="">
        <Diagnostic
          key={`${parsed.error}:${code}`}
          error={parsed.error}
          source={code}
        />
      </div>
    );
  };
}

/**
 * Register the native `conversation.chat.markdown.fence` layer when the host
 * provides it. Safe no-op on older DSH versions where the DOM fallback handles
 * all fences.
 */
export function installFenceSlot(
  ctx: ClientContext,
  slots: FenceSlotRegistry | undefined,
  getSidebar?: () => ClientContext["sidebarRight"],
  entityTabReady?: () => boolean,
): FenceSlotHandle {
  if (!slots?.inject || !slots?.register) {
    return { dispose() {} };
  }
  let disposed = false;
  const layer = makeRichFenceLayer({ ctx, getSidebar, entityTabReady });
  let handle: Disposable;
  try {
    handle = slots.inject(FENCE_SLOT_NAME, () => {
      if (disposed) return () => {};
      try {
        const release = slots.register(
          {
            name: FENCE_SLOT_NAME,
            key: FENCE_SLOT_KEY,
            id: FENCE_SLOT_ID,
            inject: (sessionId) => ({ sessionId }),
          },
          layer,
        );
        return () => releaseHandle(release, "markdown fence slot release");
      } catch (error) {
        console.warn("[rich-ui] markdown fence slot unavailable", error);
        return () => {};
      }
    });
  } catch (error) {
    console.warn("[rich-ui] markdown fence slot injection failed", error);
    return { dispose() {} };
  }
  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      releaseHandle(handle, "markdown fence slot release");
    },
  };
}
