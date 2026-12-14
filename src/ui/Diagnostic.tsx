import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Copy } from "lucide-react";
import { detectLocale, t } from "./i18n";

export interface DiagnosticProps {
  /** Validator message; plain text, never HTML. */
  error: string;
  /** Rejected fence source, shown behind a disclosure and copied on request. */
  source: string;
}

const SHOWN = 20_000;

/** Plain-language summary; the exact validator text stays visible below. */
export function explain(error: string): string {
  const core = error.replace(/^\$[^:]*:\s*/, "");
  const zh = detectLocale() === "zh";
  const missing = /^Missing ([A-Za-z0-9_]+)/.exec(core);
  if (missing)
    return zh
      ? `缺少必填字段“${missing[1]}”。`
      : `Missing required field "${missing[1]}".`;
  const unknown = /^Unknown field: ([^(\s]+)/.exec(core);
  if (unknown)
    return zh
      ? `存在未知字段“${unknown[1]}”。`
      : `Unknown field "${unknown[1]}".`;
  const entity = /^Unknown entity: (.+)$/.exec(core);
  if (entity)
    return zh
      ? `引用了未声明的实体“${entity[1]}”。`
      : `Reference to a missing entity "${entity[1]}".`;
  if (/^Unknown node type/.test(core))
    return zh ? "未知的组件块类型。" : "Unknown block type.";
  if (/^Unsupported spec version/.test(core))
    return zh ? "不支持的文档版本。" : "Unsupported document version.";
  if (/^Duplicate /.test(core))
    return zh ? "存在重复的标识符。" : "Duplicate identifier.";
  if (/URL|protocol/.test(core))
    return zh ? "链接地址不合法。" : "Invalid link.";
  if (/budget|too long|too many|exceeded/i.test(core))
    return zh ? "文档超出大小或数量限制。" : "Document exceeds the size limit.";
  if (/^Expected /.test(core))
    return zh ? "字段值类型不匹配。" : "Wrong value type.";
  if (/^Invalid enum value/.test(core))
    return zh
      ? "字段值不在允许的枚举范围内。"
      : "Value is not in the allowed set.";
  if (/^Number out of bounds/.test(core))
    return zh ? "数值超出允许范围。" : "Number is out of range.";
  return zh ? "文档不符合 Schema 规范。" : "Document does not match the schema.";
}

/**
 * A claimed rich-ui fence that the strict parser rejected. The code block stays
 * hidden because this card carries the same source plus the actionable reason;
 * nothing is repaired or executed silently.
 */
export function Diagnostic({ error, source }: DiagnosticProps) {
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        `rich-ui error: ${error}\n\n${source}`,
      );
      setCopied("done");
    } catch {
      setCopied("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied("idle"), 2200);
  };
  const visible =
    source.length > SHOWN ? `${source.slice(0, SHOWN)}\n…truncated` : source;
  return (
    <section className="rich-ui ru-diagnostic" aria-label="rich-ui error">
      <header className="ru-diagnostic-head">
        <AlertTriangle size={18} aria-hidden="true" />
        <div>
          <strong>{t("diagTitle")}</strong>
          <span>{t("diagSubtitle")}</span>
        </div>
      </header>
      <p className="ru-diagnostic-summary">{explain(error)}</p>
      <p className="ru-diagnostic-error">
        <span>Schema:</span> {error}
      </p>
      <div className="ru-diagnostic-actions">
        <button type="button" className="ru-button" onClick={() => void copy()}>
          {copied === "done" ? <Check size={14} /> : <Copy size={14} />}
          <span aria-live="polite">
            {copied === "done"
              ? t("copied")
              : copied === "failed"
                ? t("failed")
                : t("diagCopyError")}
          </span>
        </button>
      </div>
      <details>
        <summary>{t("diagShowSource")}</summary>
        <pre>{visible}</pre>
      </details>
      <p className="ru-diagnostic-note">{t("diagNote")}</p>
    </section>
  );
}
