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

    const liveForm = propForm ? undefined : getLiveForm?.();

    useEffect(() => {
      if (!liveForm?.subscribe) return;
      try {
        return liveForm.subscribe(() => setTick((n) => n + 1));
      } catch {
        return;
      }
    }, [liveForm]);

    const form: ConfigPageForm | undefined =
      propForm ??
      (liveForm
        ? {
            state: liveForm.getSnapshot(),
            mutate: (ops, revision) => liveForm.mutate(ops, revision),
          }
        : undefined);

    const snapshot = form?.state;
    const acceptedMode = readPromptMode(snapshot?.value);
    const acceptedValidate = readValidateTool(snapshot?.value);

    const [promptMode, setPromptMode] = useState<PromptMode>(acceptedMode);
    const [validateTool, setValidateTool] = useState<boolean>(acceptedValidate);
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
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
      return (
        <div className="rich-ui ru-settings" data-theme={theme}>
          {header}
          <p className="ru-settings-note">{t("settingsUnavailable")}</p>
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
