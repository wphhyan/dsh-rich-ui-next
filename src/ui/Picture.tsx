import React, { useState } from "react";
import { ImageOff } from "lucide-react";
import { t } from "./i18n";

/** Image with a stable, accessible fallback. The caller owns sizing classes. */
export function Picture({
  src,
  alt,
  ...props
}: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const decorative = !alt;
  return failedSrc === src ? (
    <div
      className={`ru-image-fallback ${props.className ?? ""}`}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : alt}
      aria-hidden={decorative ? "true" : undefined}
    >
      <ImageOff size={22} aria-hidden="true" />
      <span>{t("imageUnavailable")}</span>
    </div>
  ) : (
    <img
      {...props}
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailedSrc(src)}
    />
  );
}
