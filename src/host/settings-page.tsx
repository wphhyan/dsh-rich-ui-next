import React, { useEffect, useRef, useState } from "react";
import { t } from "../ui/i18n";
import { releaseHandle, type Disposable } from "./entity-tab";
import { themeOf } from "../ui/theme";

export const SETTINGS_SLOT_NAME = "plugins.row.config";
export const SETTINGS_BUNDLE_SLOT_NAME = "plugins.bundle.config";
export const SETTINGS_SECTION_SLOT_NAME = "settings.section";
export const SETTINGS_SECTION_ICON_SLOT_NAME = "settings.section.icon";
export const SETTINGS_NAMESPACE = "rich-ui-next";
export const SETTINGS_BUNDLE_KEY = "dsh-rich-ui-next";
export const SETTINGS_SLOT_KEY = `${SETTINGS_BUNDLE_KEY}#${SETTINGS_NAMESPACE}`;
export const SETTINGS_SECTION_ID = SETTINGS_NAMESPACE;
export const SETTINGS_SECTION_ORDER = 54;

type PromptMode = "default" | "always" | "on-demand" | "off";

export type ConfigPathOp =
  | {
      readonly op: "set";
      readonly path: readonly string[];
      readonly value: unknown;
    }
  | { readonly op: "unset"; readonly path: readonly string[] };

export interface ConfigFormSnapshot {
  readonly status: "loading" | "ready" | "unavailable";
  readonly value?: Record<string, unknown>;
  readonly revision?: number;
  readonly writable?: boolean;
  readonly reason?: string;
}

export interface ConfigPageForm {
  readonly state: ConfigFormSnapshot;
  readonly mutate: (
    ops: readonly ConfigPathOp[],
    expectedRevision?: number,
  ) => Promise<boolean>;
}

export interface LiveConfigForm {
  getSnapshot(): ConfigFormSnapshot;
  subscribe(listener: () => void): () => void;
  mutate(
    ops: readonly ConfigPathOp[],
    expectedRevision?: number,
  ): Promise<boolean>;
  ensure?(): void | Promise<void>;
  refresh?(): void | Promise<void>;
}

export interface RemoteSettingsNamespaceView {
  readonly ns: string;
  readonly value?: Record<string, unknown>;
  readonly revision?: number;
  readonly writable?: boolean;
}

export interface RemoteSettingsDescribeResult {
  readonly writable?: boolean;
  readonly namespaces?: readonly RemoteSettingsNamespaceView[];
}

export interface RemoteSettingsApi {
  describe?: () => Promise<unknown>;
  mutate?: (
    ns: string,
    ops: readonly ConfigPathOp[],
    expectedRevision?: number,
  ) => Promise<unknown>;
  update?: (
    ns: string,
    patch: Record<string, unknown>,
    expectedRevision?: number,
  ) => Promise<unknown>;
}

export interface RemoteHost {
  readonly settings?: RemoteSettingsApi;
  readonly $on?: (event: string, listener: () => void) => Disposable;
}

/** Unwrap a DSH 0.3 / 0.4 gateway RemoteResult (`{ ok, value | error }`). */
export function unwrapRemote<T>(result: unknown): T {
  if (
    result !== null &&
    typeof result === "object" &&
    typeof (result as { ok?: unknown }).ok === "boolean"
  ) {
    const res = result as {
      ok: boolean;
      value?: unknown;
      error?: unknown;
    };
    if (!res.ok) {
      const err = res.error;
      if (err instanceof Error) throw err;
      const msg =
        typeof (err as { message?: unknown } | null)?.message === "string"
          ? (err as { message: string }).message
          : String(err ?? "remote call failed");
      throw new Error(msg);
    }
    if ("value" in res) return res.value as T;
  }
  return result as T;
}

function isNamespaceView(value: unknown): value is RemoteSettingsNamespaceView {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof (value as { ns?: unknown }).ns === "string" &&
    typeof (value as { value?: unknown }).value === "object" &&
    (value as { value?: unknown }).value !== null
  );
}

/**
 * Direct `remote.settings` fallback for DSH 0.3 / 0.4 hosts where a plugin
 * does not receive the `configForms` service through Cordis injection.
 */
export function createRemoteSettingsForm(
  getRemote: () => RemoteHost | undefined,
  namespaces: readonly string[] = [SETTINGS_NAMESPACE, SETTINGS_BUNDLE_KEY],
): LiveConfigForm & { connect(): void; dispose(): void } {
  let snapshot: ConfigFormSnapshot = { status: "loading", writable: false };
  let matchedNs: string | undefined;
  let fetched = false;
  let disposed = false;
  let generation = 0;
  let inFlight: Promise<void> | undefined;
  let boundRemote: RemoteHost | undefined;
  let offEvent: Disposable;
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch {
        /* Ignore subscriber errors during teardown. */
      }
    }
  };

  const setSnapshot = (next: ConfigFormSnapshot) => {
    snapshot = next;
    emit();
  };

  const detachEvent = () => {
    releaseHandle(offEvent, "remote settings listener release");
    offEvent = undefined;
    boundRemote = undefined;
  };

  const readSettings = (
    remote: RemoteHost | undefined,
  ): RemoteSettingsApi | undefined => {
    try {
      return remote?.settings;
    } catch {
      return undefined;
    }
  };

  const refresh = async (): Promise<void> => {
    if (disposed) return;
    if (inFlight) return inFlight;
    const gen = ++generation;
    const task = (async () => {
      fetched = true;
      let settings: RemoteSettingsApi | undefined;
      try {
        settings = readSettings(getRemote());
      } catch (error) {
        if (!disposed && gen === generation) {
          setSnapshot({
            status: "unavailable",
            writable: false,
            reason: error instanceof Error ? error.message : String(error),
          });
        }
        return;
      }
      if (!settings || typeof settings.describe !== "function") {
        if (!disposed && gen === generation) {
          setSnapshot({
            status: "unavailable",
            writable: false,
            reason: "no-channel",
          });
        }
        return;
      }
      try {
        const described = unwrapRemote<RemoteSettingsDescribeResult>(
          await settings.describe(),
        );
        if (disposed || gen !== generation) return;
        const rows = described?.namespaces ?? [];
        const view = namespaces
          .map((ns) => rows.find((row) => row?.ns === ns))
          .find((row): row is RemoteSettingsNamespaceView => row !== undefined);
        if (!view) {
          setSnapshot({
            status: "unavailable",
            writable: described?.writable !== false,
            reason: "no-namespace",
          });
          return;
        }
        matchedNs = view.ns;
        setSnapshot({
          status: "ready",
          value: view.value ?? {},
          revision: view.revision,
          writable: described?.writable !== false && view.writable !== false,
        });
      } catch (error) {
        if (!disposed && gen === generation) {
          setSnapshot({
            status: "unavailable",
            writable: false,
            reason: error instanceof Error ? error.message : String(error),
          });
        }
      }
    })();
    const wrapped = task.finally(() => {
      if (inFlight === wrapped) inFlight = undefined;
    });
    inFlight = wrapped;
    return wrapped;
  };

  const connect = () => {
    if (disposed) return;
    let remote: RemoteHost | undefined;
    try {
      remote = getRemote();
    } catch {
      remote = undefined;
    }
    if (remote !== boundRemote) {
      detachEvent();
      if (remote && typeof remote.$on === "function") {
        try {
          boundRemote = remote;
          offEvent = remote.$on("settings/document-updated", () => {
            void refresh();
          });
        } catch {
          boundRemote = undefined;
        }
      }
    }
    if (typeof readSettings(remote)?.describe === "function") {
      void refresh();
    }
  };

  const ensure = () => {
    if (disposed) return;
    connect();
    if (!fetched) {
      return refresh();
    }
    if (snapshot.status === "unavailable") {
      try {
        if (typeof readSettings(getRemote())?.describe === "function") {
          return refresh();
        }
      } catch {
        /* Ignore getter errors until explicit retry. */
      }
    }
  };

  const mutate = async (
    ops: readonly ConfigPathOp[],
    expectedRevision?: number,
  ): Promise<boolean> => {
    if (disposed) return false;
    let settings: RemoteSettingsApi | undefined;
    try {
      settings = getRemote()?.settings;
    } catch {
      return false;
    }
    if (!settings) return false;
    const ns = matchedNs ?? SETTINGS_NAMESPACE;
    const rev = expectedRevision ?? snapshot.revision;
    try {
      let result: unknown;
      if (typeof settings.mutate === "function") {
        result = unwrapRemote(await settings.mutate(ns, ops, rev));
      } else if (typeof settings.update === "function") {
        const patch: Record<string, unknown> = {};
        for (const op of ops) {
          if (op.op === "set" && op.path.length === 1) {
            patch[op.path[0]!] = op.value;
          }
        }
        result = unwrapRemote(await settings.update(ns, patch, rev));
      } else {
        return false;
      }
      if (disposed) return true;
      if (isNamespaceView(result)) {
        matchedNs = result.ns;
        setSnapshot({
          status: "ready",
          value: result.value ?? {},
          revision: result.revision,
          writable: snapshot.writable !== false && result.writable !== false,
        });
      } else {
        await refresh();
      }
      return true;
    } catch {
      await refresh();
      return false;
    }
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    mutate,
    ensure,
    refresh,
    connect,
    dispose() {
      if (disposed) return;
      disposed = true;
      generation += 1;
      detachEvent();
      listeners.clear();
    },
  };
}

/**
 * Pick the healthiest snapshot between primary (`configForms`) and fallback
 * (`remote.settings`), keeping subscriptions synced to both.
 */
export function createCompositeConfigForm(
  getPrimary: () => LiveConfigForm | undefined,
  fallback: LiveConfigForm,
): LiveConfigForm {
  const select = (): LiveConfigForm => {
    const primary = getPrimary();
    if (!primary) return fallback;
    const pSnap = primary.getSnapshot();
    const fSnap = fallback.getSnapshot();
    if (pSnap.status === "ready") return primary;
    if (fSnap.status === "ready") return fallback;
    if (pSnap.status === "loading") return primary;
    if (fSnap.status === "loading") return fallback;
    if (fSnap.reason && fSnap.reason !== "no-channel") return fallback;
    return primary;
  };
  return {
    getSnapshot: () => select().getSnapshot(),
    subscribe(listener) {
      const offs: Array<() => void> = [];
      const primary = getPrimary();
      if (primary?.subscribe) {
        try {
          offs.push(primary.subscribe(listener));
        } catch {
          /* Ignore optional subscribe failures. */
        }
      }
      if (fallback.subscribe) {
        try {
          offs.push(fallback.subscribe(listener));
        } catch {
          /* Ignore optional subscribe failures. */
        }
      }
      return () => {
        for (const off of offs) {
          try {
            off();
          } catch {
            /* Ignore unsubscribe errors. */
          }
        }
      };
    },
    mutate: (ops, expectedRevision) => select().mutate(ops, expectedRevision),
    ensure: () => {
      void getPrimary()?.ensure?.();
      return fallback.ensure?.();
    },
    refresh: async () => {
      await Promise.allSettled([
        Promise.resolve(getPrimary()?.refresh?.()),
        Promise.resolve(fallback.refresh?.()),
      ]);
    },
  };
}

export interface SettingsViewProps {
  readonly view?: "summary" | "page";
  readonly form?: ConfigPageForm;
  readonly showHeader?: boolean;
}

export interface SettingsSectionIconProps {
  readonly size?: number;
}

export type SettingsSlotRegisterOptions =
  | { readonly name: string; readonly key: string }
  | {
      readonly name: string;
      readonly id: string;
      readonly order?: number;
      readonly label?: () => string;
    };

export interface SettingsSlotRegistry {
  inject(name: string, callback: () => () => void): Disposable;
  register(
    options: SettingsSlotRegisterOptions,
    component: React.ComponentType<
      SettingsViewProps & SettingsSectionIconProps
    >,
  ): Disposable;
}

export interface SettingsPageHandle {
  dispose(): void;
}

function readPromptMode(
  value: Record<string, unknown> | undefined,
): PromptMode {
  const raw = value?.promptMode;
  if (raw === "always" || raw === "on-demand" || raw === "off") return raw;
  return "default";
}

function readValidateTool(value: Record<string, unknown> | undefined): boolean {
  const raw = value?.validateTool;
  return typeof raw === "boolean" ? raw : true;
}

/** Follow the same host-theme signals as the entity drawer, including
 * data-ds-dark-theme and theme classes on ancestors of <body>. */
function useHostTheme(): string | undefined {
  const [theme, setTheme] = useState<string>();
  useEffect(() => {
    if (typeof document === "undefined" || !document.body) return;
    const sync = () => {
      const next = themeOf(document.body);
      setTheme(next === "dark" ? "dark" : undefined);
    };
    sync();
    const observer = new MutationObserver(sync);
    for (const element of [document.documentElement, document.body]) {
      if (!element) continue;
      observer.observe(element, {
        attributes: true,
        attributeFilter: ["data-theme", "data-ds-dark-theme", "class"],
      });
    }
    return () => observer.disconnect();
  }, []);
  return theme;
}

export function RichUiSectionIcon({ size = 16 }: SettingsSectionIconProps) {
  const iconSize = typeof size === "number" ? size : 16;
  return (
    <svg
      width={iconSize}
      height={iconSize}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M3 9h18" />
      <path d="M9 21V9" />
    </svg>
  );
}

export function makeSettingsPage(
  getLiveForm?: () => LiveConfigForm | undefined,
  subscribeForm?: (listener: () => void) => () => void,
  defaultShowHeader = false,
): React.ComponentType<SettingsViewProps> {
  function RichUiSettingsForm({
    form: propForm,
    showHeader,
  }: {
    form?: ConfigPageForm;
    showHeader?: boolean;
  }) {
    const [, setTick] = useState(0);

    useEffect(() => {
      if (propForm || !subscribeForm) return;
      try {
        return subscribeForm(() => setTick((n) => n + 1));
      } catch {
        return;
      }
    }, [propForm]);

    const liveForm = getLiveForm?.();

    useEffect(() => {
      if (!liveForm) return;
      const off = liveForm.subscribe
        ? (() => {
            try {
              return liveForm.subscribe(() => setTick((n) => n + 1));
            } catch {
              return undefined;
            }
          })()
        : undefined;
      void liveForm.ensure?.();
      return off;
    }, [liveForm]);

    const liveSnap = liveForm?.getSnapshot();
    const useLive =
      !propForm ||
      (propForm.state.status === "unavailable" && liveSnap?.status === "ready");
    const form: ConfigPageForm | undefined = useLive
      ? liveForm && liveSnap
        ? {
            state: liveSnap,
            mutate: (ops, revision) => liveForm.mutate(ops, revision),
          }
        : undefined
      : propForm;

    const snapshot = form?.state;
    const acceptedMode = readPromptMode(snapshot?.value);
    const acceptedValidate = readValidateTool(snapshot?.value);

    const [promptMode, setPromptMode] = useState<PromptMode>(acceptedMode);
    const [validateTool, setValidateTool] = useState<boolean>(acceptedValidate);
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [retrying, setRetrying] = useState(false);
    const [feedback, setFeedback] = useState<"saved" | "error" | null>(null);
    const prevAccepted = useRef({
      mode: acceptedMode,
      validate: acceptedValidate,
      revision: snapshot?.revision,
    });

    useEffect(() => {
      const prev = prevAccepted.current;
      const changed =
        prev.mode !== acceptedMode ||
        prev.validate !== acceptedValidate ||
        prev.revision !== snapshot?.revision;
      if (changed) {
        prevAccepted.current = {
          mode: acceptedMode,
          validate: acceptedValidate,
          revision: snapshot?.revision,
        };
        if (!dirty) {
          setPromptMode(acceptedMode);
          setValidateTool(acceptedValidate);
        }
      }
    }, [acceptedMode, acceptedValidate, snapshot?.revision, dirty]);

    const theme = useHostTheme();
    const header =
      (showHeader ?? defaultShowHeader) ? (
        <header className="ru-settings-header">
          <h2 className="ru-settings-title">{t("settingsPageTitle")}</h2>
          <p className="ru-settings-hint">{t("settingsSummary")}</p>
        </header>
      ) : null;

    if (!form || !snapshot || snapshot.status === "unavailable") {
      const reasonHint =
        snapshot?.reason === "no-namespace"
          ? t("settingsUnavailableNoNamespace")
          : snapshot?.reason === "no-channel"
            ? t("settingsUnavailableNoChannel")
            : undefined;
      const handleRetry = () => {
        if (!liveForm?.refresh || retrying) return;
        setRetrying(true);
        void Promise.resolve(liveForm.refresh()).finally(() => {
          setRetrying(false);
        });
      };
      return (
        <div className="rich-ui ru-settings" data-theme={theme}>
          {header}
          <p className="ru-settings-note">{t("settingsUnavailable")}</p>
          {reasonHint ? <p className="ru-settings-hint">{reasonHint}</p> : null}
          {liveForm?.refresh ? (
            <div className="ru-settings-actions">
              <button
                type="button"
                className="ru-settings-btn"
                disabled={retrying}
                onClick={handleRetry}
              >
                {retrying ? t("settingsLoading") : t("settingsRefresh")}
              </button>
            </div>
          ) : null}
        </div>
      );
    }

    if (snapshot.status === "loading") {
      return (
        <div className="rich-ui ru-settings" data-theme={theme}>
          {header}
          <p className="ru-settings-note">{t("settingsLoading")}</p>
        </div>
      );
    }

    const writable = snapshot.writable !== false;

    const handleModeChange = (next: PromptMode) => {
      setPromptMode(next);
      setDirty(next !== acceptedMode || validateTool !== acceptedValidate);
      setFeedback(null);
    };

    const handleValidateChange = (next: boolean) => {
      setValidateTool(next);
      setDirty(promptMode !== acceptedMode || next !== acceptedValidate);
      setFeedback(null);
    };

    const handleReset = () => {
      setPromptMode(acceptedMode);
      setValidateTool(acceptedValidate);
      setDirty(false);
      setFeedback(null);
    };

    const handleSave = async (event: React.FormEvent) => {
      event.preventDefault();
      if (!writable || !dirty || saving) return;
      const ops: ConfigPathOp[] = [];
      if (promptMode !== acceptedMode) {
        ops.push({ op: "set", path: ["promptMode"], value: promptMode });
      }
      if (validateTool !== acceptedValidate) {
        ops.push({ op: "set", path: ["validateTool"], value: validateTool });
      }
      if (ops.length === 0) {
        setDirty(false);
        return;
      }
      setSaving(true);
      setFeedback(null);
      try {
        const ok = await form.mutate(ops, snapshot.revision);
        if (ok) {
          setDirty(false);
          setFeedback("saved");
        } else {
          setFeedback("error");
        }
      } catch {
        setFeedback("error");
      } finally {
        setSaving(false);
      }
    };

    return (
      <form
        className="rich-ui ru-settings"
        data-theme={theme}
        onSubmit={(event) => void handleSave(event)}
      >
        {header}
        <div className="ru-settings-field">
          <label className="ru-settings-label" htmlFor="ru-setting-prompt-mode">
            {t("settingsPromptModeLabel")}
          </label>
          <p className="ru-settings-hint">{t("settingsPromptModeHint")}</p>
          <select
            id="ru-setting-prompt-mode"
            className="ru-settings-select"
            value={promptMode}
            disabled={!writable || saving}
            onChange={(event) =>
              handleModeChange(event.target.value as PromptMode)
            }
          >
            <option value="default">{t("settingsPromptModeDefault")}</option>
            <option value="always">{t("settingsPromptModeAlways")}</option>
            <option value="on-demand">{t("settingsPromptModeOnDemand")}</option>
            <option value="off">{t("settingsPromptModeOff")}</option>
          </select>
        </div>

        <div className="ru-settings-field ru-settings-field-inline">
          <input
            id="ru-setting-validate-tool"
            className="ru-settings-checkbox"
            type="checkbox"
            checked={validateTool}
            disabled={!writable || saving}
            onChange={(event) => handleValidateChange(event.target.checked)}
          />
          <div className="ru-settings-field-copy">
            <label
              className="ru-settings-label"
              htmlFor="ru-setting-validate-tool"
            >
              {t("settingsValidateToolLabel")}
            </label>
            <p className="ru-settings-hint">{t("settingsValidateToolHint")}</p>
          </div>
        </div>

        {!writable ? (
          <p className="ru-settings-note" role="status">
            {t("settingsReadOnly")}
          </p>
        ) : null}

        <div className="ru-settings-actions">
          <button
            type="submit"
            className="ru-settings-btn ru-settings-btn-primary"
            disabled={!writable || !dirty || saving}
          >
            {saving ? t("settingsSaving") : t("settingsSave")}
          </button>
          <button
            type="button"
            className="ru-settings-btn"
            disabled={!dirty || saving}
            onClick={handleReset}
          >
            {t("settingsReset")}
          </button>
          {feedback ? (
            <span
              className="ru-settings-status"
              data-tone={feedback === "error" ? "danger" : "success"}
              role="status"
            >
              {feedback === "error"
                ? t("settingsSaveFailed")
                : t("settingsSaved")}
            </span>
          ) : null}
        </div>
      </form>
    );
  }

  return function RichUiSettingsPage(props: SettingsViewProps) {
    if (props.view === "summary") {
      return <>{t("settingsSummary")}</>;
    }
    return (
      <RichUiSettingsForm form={props.form} showHeader={props.showHeader} />
    );
  };
}

/**
 * Register the plugin's settings UI across DSH 0.3 / 0.4 surfaces:
 * 1. `settings.section` + `settings.section.icon` (top-level item in the
 *    Settings dialog sidebar, right beside other installed plugins).
 * 2. `plugins.bundle.config` (direct form on the bundle's detail page).
 * 3. `plugins.row.config` (row-level configure page compatibility).
 * Safe no-op on hosts that do not expose any of these slots.
 */
export function installSettingsPage(
  slots: SettingsSlotRegistry | undefined,
  getLiveForm?: () => LiveConfigForm | undefined,
  subscribeForm?: (listener: () => void) => () => void,
): SettingsPageHandle {
  if (!slots?.inject || !slots?.register) {
    return { dispose() {} };
  }
  let disposed = false;
  const pageComponent = makeSettingsPage(getLiveForm, subscribeForm, false);
  const sectionComponent = makeSettingsPage(getLiveForm, subscribeForm, true);
  const handles: Disposable[] = [];

  const mountSlot = (
    slotName: string,
    options: SettingsSlotRegisterOptions,
    component: React.ComponentType<
      SettingsViewProps & SettingsSectionIconProps
    >,
    label: string,
  ) => {
    try {
      const handle = slots.inject(slotName, () => {
        if (disposed) return () => {};
        try {
          const release = slots.register(options, component);
          return () => releaseHandle(release, `${label} release`);
        } catch (error) {
          console.warn(`[rich-ui] ${label} unavailable`, error);
          return () => {};
        }
      });
      handles.push(handle);
    } catch (error) {
      console.warn(`[rich-ui] ${label} slot unavailable`, error);
    }
  };

  mountSlot(
    SETTINGS_SECTION_SLOT_NAME,
    {
      name: SETTINGS_SECTION_SLOT_NAME,
      id: SETTINGS_SECTION_ID,
      order: SETTINGS_SECTION_ORDER,
      label: () => t("settingsSectionTitle"),
    },
    sectionComponent,
    "settings section",
  );
  mountSlot(
    SETTINGS_SECTION_ICON_SLOT_NAME,
    {
      name: SETTINGS_SECTION_ICON_SLOT_NAME,
      id: SETTINGS_SECTION_ID,
    },
    RichUiSectionIcon,
    "settings section icon",
  );
  mountSlot(
    SETTINGS_BUNDLE_SLOT_NAME,
    {
      name: SETTINGS_BUNDLE_SLOT_NAME,
      key: SETTINGS_BUNDLE_KEY,
    },
    pageComponent,
    "bundle config page",
  );
  mountSlot(
    SETTINGS_SLOT_NAME,
    {
      name: SETTINGS_SLOT_NAME,
      key: SETTINGS_SLOT_KEY,
    },
    pageComponent,
    "row config page",
  );

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const handle of handles.splice(0)) {
        releaseHandle(handle, "settings slot release");
      }
    },
  };
}
