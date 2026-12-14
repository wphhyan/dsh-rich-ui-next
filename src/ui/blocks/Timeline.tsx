import React from "react";
import type { TimelineNode } from "../../core/schema";
import { resolveIcon } from "../icons";

/** Chronological milestone list with semantic markers and optional Lucide icons. */
export const Timeline = React.memo(function Timeline({
  node,
}: {
  node: TimelineNode;
}) {
  return (
    <figure className="ru-timeline">
      <ol className="ru-timeline-list">
        {node.items.map((item) => {
          const Glyph = item.icon ? resolveIcon(item.icon) : undefined;
          const tone = item.tone ?? "accent";
          return (
            <li key={item.id} className="ru-timeline-item" data-tone={tone}>
              <span className="ru-timeline-marker" aria-hidden="true">
                {Glyph ? <Glyph size={13} strokeWidth={2} /> : <i />}
              </span>
              <div className="ru-timeline-content">
                <time className="ru-timeline-time">{item.time}</time>
                <strong className="ru-timeline-title">{item.title}</strong>
                {item.detail && (
                  <p className="ru-timeline-detail">{item.detail}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {node.caption && <figcaption>{node.caption}</figcaption>}
    </figure>
  );
});
