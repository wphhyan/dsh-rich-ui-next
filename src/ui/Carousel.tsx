import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { t } from "./i18n";

export function Carousel({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ atStart: true, atEnd: false });

  useEffect(() => {
    const track = ref.current;
    if (!track) return;
    const sync = () => {
      const overflow = track.scrollWidth - track.clientWidth > 2;
      const atStart = track.scrollLeft <= 1;
      const atEnd =
        !overflow ||
        track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
      setEdges((prev) =>
        prev.atStart === atStart && prev.atEnd === atEnd
          ? prev
          : { atStart, atEnd },
      );
    };
    sync();
    track.addEventListener("scroll", sync, { passive: true });
    const observer =
      typeof ResizeObserver === "function" ? new ResizeObserver(sync) : null;
    observer?.observe(track);
    return () => {
      track.removeEventListener("scroll", sync);
      observer?.disconnect();
    };
  }, [children]);

  const move = (direction: 1 | -1) => {
    const track = ref.current;
    if (!track) return;
    const card = track.firstElementChild as HTMLElement | null;
    const gap = Number.parseFloat(getComputedStyle(track).columnGap) || 0;
    const distance = card ? card.getBoundingClientRect().width + gap : 330;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({
      left: direction * distance,
      behavior: reduced ? "auto" : "smooth",
    });
  };

  return (
    <div className="ru-carousel">
      <div className="ru-carousel-controls">
        <button
          type="button"
          aria-label={t("prevCards")}
          disabled={edges.atStart}
          onClick={() => move(-1)}
        >
          <ChevronLeft size={17} />
        </button>
        <button
          type="button"
          aria-label={t("nextCards")}
          disabled={edges.atEnd}
          onClick={() => move(1)}
        >
          <ChevronRight size={17} />
        </button>
      </div>
      <div
        ref={ref}
        className="ru-carousel-track"
        tabIndex={0}
        aria-label={t("cardCollection")}
      >
        {children}
      </div>
    </div>
  );
}
