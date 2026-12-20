import React, { useMemo } from "react";
import { ArrowUpRight } from "lucide-react";
import { parseSafeHttpUrl, type Entity } from "../core/schema";
import { t } from "./i18n";

type Segment =
  | { kind: "text"; value: string }
  | { kind: "code"; value: string }
  | { kind: "bold"; value: string }
  | { kind: "entity"; id: string; raw: string }
  | { kind: "link"; label: string; url: string; raw: string };

// Single-pass matcher: supports single `*` inside bold and one level of balanced `()` in URLs.
const INLINE_RE =
  /`([^`\n]+)`|\*\*((?:[^*\n]|\*(?!\*))+)\*\*|\[\[([A-Za-z_][A-Za-z0-9_-]{0,63})\]\]|\[([^\]]{1,120})\]\((https?:\/\/(?:[^\s()]+|\([^\s()]*\)){1,2040})\)/g;

function parseInline(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE_RE)) {
    const index = match.index ?? 0;
    if (index > last) {
      out.push({ kind: "text", value: text.slice(last, index) });
    }
    if (match[1] !== undefined) {
      out.push({ kind: "code", value: match[1] });
    } else if (match[2] !== undefined) {
      out.push({ kind: "bold", value: match[2] });
    } else if (match[3] !== undefined) {
      out.push({ kind: "entity", id: match[3], raw: match[0] });
    } else if (match[4] !== undefined && match[5] !== undefined) {
      if (parseSafeHttpUrl(match[5])) {
        out.push({
          kind: "link",
          label: match[4],
          url: match[5],
          raw: match[0],
        });
      } else {
        out.push({ kind: "text", value: match[0] });
      }
    }
    last = index + match[0].length;
  }
  if (last < text.length) {
    out.push({ kind: "text", value: text.slice(last) });
  }
  return out;
}

export interface InlineProps {
  text: string;
  /** Declared entities, used to resolve `[[id]]` chips. */
  entities?: Entity[];
  /** Opens a resolved entity; without it the chip stays static. */
  onEntity?: (id: string) => void;
}

/**
 * Four inline marks: code, bold, an explicit http(s) link, and `[[entityId]]`
 * for a declared entity. Anything else stays literal, so a model cannot smuggle
 * markup or a non-web scheme into the answer.
 */
export const Inline = React.memo(function Inline({
  text,
  entities,
  onEntity,
}: InlineProps) {
  const segments = useMemo(() => parseInline(text), [text]);
  const entityMap = useMemo(() => {
    if (!entities?.length) return undefined;
    const map = new Map<string, Entity>();
    for (const entry of entities) map.set(entry.id, entry);
    return map;
  }, [entities]);

  return (
    <>
      {segments.map((seg, index) => {
        switch (seg.kind) {
          case "code":
            return <code key={index}>{seg.value}</code>;
          case "bold":
            return <strong key={index}>{seg.value}</strong>;
          case "entity": {
            const entity = entityMap?.get(seg.id);
            if (!entity)
              return <React.Fragment key={index}>{seg.raw}</React.Fragment>;
            if (!onEntity)
              return (
                <span className="ru-inline-entity" key={index}>
                  {entity.title}
                </span>
              );
            return (
              <button
                type="button"
                className="ru-inline-entity"
                key={index}
                onClick={() => onEntity(entity.id)}
                aria-label={t("openEntity", { title: entity.title })}
              >
                {entity.title}
                <ArrowUpRight size={11} aria-hidden="true" />
              </button>
            );
          }
          case "link":
            return (
              <a
                key={index}
                href={seg.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {seg.label}
              </a>
            );
          default:
            return <React.Fragment key={index}>{seg.value}</React.Fragment>;
        }
      })}
    </>
  );
});
