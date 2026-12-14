import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { Entity } from "../core/schema";
import { EntityDetails } from "./EntityDetails";
import { t } from "./i18n";

/** The host may expose the theme as an attribute, a class or only through the
 * effective palette. The drawer is portaled outside the response wrapper, so it
 * has to reproduce that decision instead of assuming the light base tokens. */
export function themeOf(source: HTMLElement): string | undefined {
  let node: HTMLElement | null = source;
  while (node) {
    const explicit = node.getAttribute("data-theme");
    if (explicit) return explicit;
    if (node.hasAttribute("data-ds-dark-theme")) return "dark";
    if (node.classList.contains("dark")) return "dark";
    node = node.parentElement;
  }
  let probe: HTMLElement | null = source;
  while (probe) {
    const background = getComputedStyle(probe).backgroundColor;
    if (background && background !== "transparent") {
      const rgb = background.match(/rgba?\(([^)]+)\)/);
      if (rgb) {
        const [r, g, b, a = "1"] = rgb[1]!
          .split(",")
          .map((part) => part.trim());
        if (Number(a) > 0) {
          const luminance =
            (0.2126 * Number(r) + 0.7152 * Number(g) + 0.0722 * Number(b)) /
            255;
          return luminance < 0.45 ? "dark" : "light";
        }
      }
    }
    probe = probe.parentElement;
  }
  return undefined;
}

export function EntityPanel({
  entity,
  entities,
  onClose,
  onSelect,
  themeSource,
  detailMode,
}: {
  entity: Entity;
  entities: Entity[];
  onClose: () => void;
  onSelect: (id: string) => void;
  themeSource: React.RefObject<HTMLElement>;
  detailMode: "drawer" | "modal";
}) {
  const ref = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [mobile, setMobile] = useState(
    () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia("(max-width: 600px)").matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(max-width: 600px)");
    const change = () => setMobile(query.matches);
    change();
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  const modal = detailMode === "modal" || mobile;
  const title = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [theme, setTheme] = useState<string>();
  useEffect(() => {
    const source = themeSource.current;
    const sync = () => setTheme(source ? themeOf(source) : undefined);
    sync();
    const observer = new MutationObserver(sync);
    if (source) {
      let ancestor: HTMLElement | null = source;
      while (ancestor) {
        observer.observe(ancestor, {
          attributes: true,
          attributeFilter: ["data-theme", "data-ds-dark-theme", "class"],
        });
        ancestor = ancestor.parentElement;
      }
    }
    return () => observer.disconnect();
  }, [themeSource]);
  React.useLayoutEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const panel = ref.current;
    if (!modal && panel && !panel.contains(document.activeElement)) {
      heading.current?.focus({ preventScroll: true });
    }
    return () => {
      if (
        !modal &&
        panel?.contains(document.activeElement) &&
        opener?.isConnected
      )
        opener.focus();
    };
  }, [modal]);
  useEffect(() => {
    if (!modal) {
      const listener = (event: KeyboardEvent) => {
        if (
          event.key === "Escape" &&
          ref.current?.contains(document.activeElement)
        ) {
          event.preventDefault();
          onCloseRef.current();
        }
      };
      document.addEventListener("keydown", listener);
      return () => document.removeEventListener("keydown", listener);
    }
    const previous = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const overlay = ref.current?.parentElement;
    const behind = [...document.body.children].filter(
      (element) => element !== overlay,
    );
    const wasInert = behind.map((element) => element.hasAttribute("inert"));
    for (const element of behind) element.setAttribute("inert", "");
    close.current?.focus();
    const listener = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
      }
      if (event.key === "Tab") {
        const nodes = ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),a[href],input,select,textarea,details>summary,[tabindex="0"]',
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (!ref.current?.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", listener);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", listener);
      behind.forEach((element, index) => {
        if (!wasInert[index]) element.removeAttribute("inert");
      });
      if (previous?.isConnected) previous.focus();
    };
  }, [modal]);
  return createPortal(
    <div
      className={`rich-ui ru-overlay ${modal ? "ru-modal" : "ru-drawer"}`}
      data-rich-ui-root=""
      data-theme={theme}
      onClick={(event) => {
        if (modal && event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={ref}
        className="ru-detail"
        role={modal ? "dialog" : "complementary"}
        aria-modal={modal ? true : undefined}
        aria-labelledby={title}
      >
        {modal && <span className="ru-sheet-handle" aria-hidden="true" />}
        <header className="ru-detail-top">
          <span className="ru-eyebrow">{entity.kind}</span>
          <button
            ref={close}
            type="button"
            aria-label={t("closeDetails")}
            onClick={onClose}
          >
            <X size={19} />
          </button>
        </header>
        <EntityDetails
          entity={entity}
          entities={entities}
          titleId={title}
          titleRef={heading}
          onSelect={(id) => {
            close.current?.focus();
            onSelect(id);
          }}
        />
      </aside>
    </div>,
    document.body,
  );
}
