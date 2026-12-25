import React from "react";
import type { Entity } from "../core/schema";
import { EntityDetails } from "../ui/EntityDetails";
import { t } from "../ui/i18n";

export const ENTITY_TAB_KIND = "rich-ui-entity";
export const ENTITY_TAB_ID = "dsh-rich-ui-next/entity";

/** Last opened entity, used only when the host restores the tab without its
 * navigation params after a reload. It is a display fallback, not a source of
 * truth: the next click from a response replaces it. */
const ENTITY_FALLBACK_PREFIX = "dsh-rich-ui:entity-tab:v1";
const ENTITY_FALLBACK_LIMIT = 200_000;

export type Disposable =
  (() => void) | { dispose?: () => void } | undefined | void;

export function releaseHandle(handle: Disposable, label?: string): void {
  try {
    if (typeof handle === "function") handle();
    else if (handle && typeof handle.dispose === "function") handle.dispose();
  } catch (error) {
    if (label) console.warn(`[rich-ui] ${label} failed`, error);
  }
}

function fallbackKey(sessionId?: string): string {
  return sessionId
    ? `${ENTITY_FALLBACK_PREFIX}:${sessionId}`
    : ENTITY_FALLBACK_PREFIX;
}

function rememberEntity(
  entity: Entity,
  entities: Entity[],
  sessionId?: string,
): void {
  try {
    const value = JSON.stringify({ entity, entities });
    if (value.length <= ENTITY_FALLBACK_LIMIT) {
      sessionStorage.setItem(fallbackKey(sessionId), value);
      if (sessionId) {
        // Also keep unscoped fallback for hosts that restore without sessionId.
        sessionStorage.setItem(ENTITY_FALLBACK_PREFIX, value);
      }
    }
  } catch {
    /* Session storage is optional. */
  }
}

function recallEntity(sessionId?: string): TabParams | undefined {
  try {
    const raw =
      (sessionId ? sessionStorage.getItem(fallbackKey(sessionId)) : null) ??
      sessionStorage.getItem(ENTITY_FALLBACK_PREFIX);
    if (!raw || raw.length > ENTITY_FALLBACK_LIMIT) return undefined;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value))
      return undefined;
    const params = value as TabParams;
    if (
      !params.entity ||
      typeof params.entity.id !== "string" ||
      !params.entity.title ||
      !Array.isArray(params.entities)
    )
      return undefined;
    return params;
  } catch {
    return undefined;
  }
}

interface TabParams {
  entity?: Entity;
  entities?: Entity[];
}
interface TabInfo {
  tab: { navigation: { params?: TabParams } };
}
interface TabProps {
  sessionId?: string;
  useTabInfo?: () => TabInfo;
}

/** Structural faces of the host services; this plugin does not depend on their package types. */
export interface SidebarHost {
  inject?(
    names: string[],
    callback: (injected: { get(name: string): unknown }) => Disposable,
  ): Disposable;
  slots?: {
    inject(name: string, callback: () => () => void): Disposable;
    register(
      options: {
        name: string;
        key: string;
        inject: (sessionId: string) => object;
      },
      component: React.ComponentType<Record<string, unknown>>,
    ): Disposable;
  };
  sidebarRight?: {
    openTab(kind: string, options?: { params?: unknown }): void;
    openTabIn?(
      sessionId: string,
      kind: string,
      options?: { params?: unknown },
    ): void;
  };
}

/**
 * Put the entity into the native right column, which makes room for itself by
 * reflowing the conversation. Returns false when the host has no such column or
 * the open fails, so the caller can keep the in-page drawer.
 */
export function openEntityInSidebar(
  ctx: SidebarHost,
  entity: Entity,
  entities: Entity[],
  isReady?: () => boolean,
  sessionId?: string,
): boolean {
  const sidebar = ctx.sidebarRight;
  if (!sidebar?.openTab && !sidebar?.openTabIn) return false;
  // Never open a tab whose body is not registered: the host would show its
  // empty-pane fallback. Returning false keeps the in-page drawer instead.
  if (isReady && !isReady()) return false;
  const options = { params: { entity, entities } };
  if (sessionId && typeof sidebar.openTabIn === "function") {
    try {
      sidebar.openTabIn(sessionId, ENTITY_TAB_KIND, options);
      rememberEntity(entity, entities, sessionId);
      return true;
    } catch {
      // Fall back to openTab when the host refuses openTabIn for this session.
    }
  }
  if (typeof sidebar.openTab !== "function") return false;
  try {
    sidebar.openTab(ENTITY_TAB_KIND, options);
    rememberEntity(entity, entities, sessionId);
    return true;
  } catch {
    // No mounted session or a host-side refusal: keep the in-page drawer.
    return false;
  }
}

function paramsOf(info: TabInfo | undefined): TabParams | undefined {
  return info?.tab?.navigation?.params;
}

/** Body for a right-sidebar tab; the host delivers the live tab through `useTabInfo`. */
export function makeEntityTabBody(
  open: (entity: Entity, entities: Entity[], sessionId?: string) => boolean,
) {
  return function EntityTabBody({ sessionId, useTabInfo }: TabProps) {
    const params = paramsOf(useTabInfo?.()) ?? recallEntity(sessionId);
    const entity = params?.entity;
    const entities = params?.entities ?? (entity ? [entity] : []);
    if (!entity || typeof entity.id !== "string" || !entity.title)
      return <p className="ru-empty">{t("noEntityData")}</p>;
    return (
      <div data-rich-ui-root="">
        <section
          className="rich-ui ru-entity-tab"
          data-rich-ui-entity-tab=""
          aria-label={t("detailsFor", { title: entity.title })}
        >
          <EntityDetails
            entity={entity}
            entities={entities}
            onSelect={(id) => {
              const next = entities.find((entry) => entry.id === id);
              if (next) {
                if (sessionId !== undefined) open(next, entities, sessionId);
                else open(next, entities);
              }
            }}
          />
        </section>
      </div>
    );
  };
}

/** Chip text for the same tab: the entity's own name, not a generic label. */
export function makeEntityTabTitle() {
  return function EntityTabTitle({ useTabInfo }: TabProps) {
    const entity = paramsOf(useTabInfo?.())?.entity;
    return <>{entity?.title ?? t("entity")}</>;
  };
}

/** Live registration state, so a click can fall back instead of opening an empty tab. */
export interface EntityTabHandle {
  dispose(): void;
  ready(): boolean;
}

/**
 * Register the tab type, its body and its chip title. The service appears after
 * this plugin's apply, so registration waits for it, exactly like the shipped
 * right-sidebar integrations.
 */
export function installEntityTab(
  ctx: SidebarHost,
  getSidebar?: () => SidebarHost["sidebarRight"],
): EntityTabHandle {
  if (typeof ctx.inject !== "function" || !ctx.slots)
    return { dispose() {}, ready: () => false };
  const slots = ctx.slots;
  let bodyReady = false;
  let titleReady = false;
  let typeReady = false;
  let disposed = false;
  const ready = () => !disposed && bodyReady && titleReady && typeReady;
  const body = makeEntityTabBody((entity, entities, sessionId) =>
    openEntityInSidebar(
      { sidebarRight: getSidebar?.() },
      entity,
      entities,
      ready,
      sessionId,
    ),
  );
  const title = makeEntityTabTitle();
  const registerSlot = (
    name: string,
    component: React.ComponentType<Record<string, unknown>>,
    mark: (value: boolean) => void,
  ) =>
    slots.inject(name, () => {
      if (disposed) return () => {};
      try {
        const release = slots.register(
          {
            name,
            key: ENTITY_TAB_ID,
            inject: (sessionId) => ({ sessionId }),
          },
          component,
        );
        mark(true);
        return () => {
          mark(false);
          releaseHandle(release, "right sidebar release");
        };
      } catch (error) {
        console.warn(`[rich-ui] ${name} unavailable`, error);
        return () => {};
      }
    });

  // Registration is transactional enough to survive a partially available
  // host: either both slots are installed or the first one is released before
  // the plugin reports that the native tab is unavailable.
  const slotDisposers: Disposable[] = [];
  try {
    slotDisposers.push(
      registerSlot("sidebar.right.pane.tab", body, (value) => {
        bodyReady = value;
      }),
    );
    slotDisposers.push(
      registerSlot("sidebar.right.pane.tab.title", title, (value) => {
        titleReady = value;
      }),
    );
  } catch (error) {
    console.warn("[rich-ui] right sidebar slots unavailable", error);
    for (const release of slotDisposers)
      releaseHandle(release, "right sidebar release");
    return { dispose() {}, ready: () => false };
  }

  let typeDispose: Disposable;
  let seat: Disposable;
  try {
    seat = ctx.inject(["sidebarRightTabs"], (injected) => {
      if (disposed) return;
      releaseHandle(typeDispose, "entity tab type release");
      typeDispose = undefined;
      typeReady = false;
      let tabs: { register?: (definition: object) => Disposable } | undefined;
      try {
        tabs = injected.get("sidebarRightTabs") as typeof tabs;
      } catch (error) {
        console.warn("[rich-ui] entity tab service unavailable", error);
        return;
      }
      if (!tabs?.register) return;
      let release: Disposable;
      try {
        release = tabs.register({
          id: ENTITY_TAB_ID,
          kind: ENTITY_TAB_KIND,
          keepMounted: true,
          title: () => t("entity"),
        });
        typeReady = true;
      } catch (error) {
        console.warn("[rich-ui] entity tab type unavailable", error);
        return;
      }
      const cleanup = () => {
        typeReady = false;
        releaseHandle(release, "entity tab type release");
      };
      typeDispose = cleanup;
      return cleanup;
    });
  } catch (error) {
    console.warn("[rich-ui] entity tab registration failed", error);
    for (const release of slotDisposers)
      releaseHandle(release, "right sidebar release");
    return { dispose() {}, ready: () => false };
  }

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      releaseHandle(seat, "entity tab seat release");
      releaseHandle(typeDispose, "entity tab type release");
      typeDispose = undefined;
      for (const release of slotDisposers)
        releaseHandle(release, "right sidebar release");
    },
    ready,
  };
}
