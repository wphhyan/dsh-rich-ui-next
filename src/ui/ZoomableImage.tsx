import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { t } from "./i18n";
import { Picture } from "./Picture";

export interface ZoomableImageProps {
  src: string;
  alt: string;
  caption?: string;
  className?: string;
}

/** Standalone image with click-to-zoom lightbox preview and Escape dismissal. */
export const ZoomableImage = React.memo(function ZoomableImage({
  src,
  alt,
  caption,
  className,
}: ZoomableImageProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="ru-image-zoom-trigger"
        onClick={() => setOpen(true)}
        aria-label={t("zoomImage", { alt: alt || caption || "image" })}
      >
        <Picture src={src} alt={alt} className={className} />
      </button>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="rich-ui ru-zoom-backdrop"
            data-rich-ui-root=""
            role="dialog"
            aria-modal="true"
            aria-label={alt || caption || "Image preview"}
            onClick={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <div className="ru-zoom-frame">
              <button
                type="button"
                className="ru-zoom-close"
                aria-label={t("closeImage")}
                onClick={() => setOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
              <img src={src} alt={alt} className="ru-zoom-photo" />
              {caption && <p className="ru-zoom-caption">{caption}</p>}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
});
