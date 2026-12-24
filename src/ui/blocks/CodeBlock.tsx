import React, { useMemo, useState } from "react";
import { AlertCircle, Check, Code2, Copy } from "lucide-react";
import { t } from "../i18n";
import { useCopyFeedback } from "../useCopyFeedback";

interface Token {
  text: string;
  kind?:
    | "comment"
    | "string"
    | "number"
    | "keyword"
    | "literal"
    | "function"
    | "type"
    | "meta";
}

const KEYWORDS: Record<string, Set<string>> = {
  js: new Set(
    "await async break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch this throw try typeof var void while with yield".split(
      " ",
    ),
  ),
  ts: new Set(
    "abstract as asserts await async break case catch class const continue debugger declare default delete do else enum export extends finally for from function get if implements import in infer instanceof interface is keyof let module namespace never new of override private protected public readonly return satisfies set static super switch this throw try type typeof unique unknown var void while with yield".split(
      " ",
    ),
  ),
  json: new Set(),
  go: new Set(
    "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var".split(
      " ",
    ),
  ),
  python: new Set(
    "and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(
      " ",
    ),
  ),
  bash: new Set(
    "case do done elif else esac fi for function if in local readonly return select then until while".split(
      " ",
    ),
  ),
  sql: new Set(
    "select from where group by order having join left right inner outer full cross on insert into values update set delete create table alter drop index view and or not null is in as limit offset union all distinct case when then else end exists between like asc desc primary key foreign references default".split(
      " ",
    ),
  ),
  rust: new Set(
    "as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait type unsafe use where while".split(
      " ",
    ),
  ),
  java: new Set(
    "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while".split(
      " ",
    ),
  ),
  cpp: new Set(
    "auto bool break case catch char class const constexpr continue default delete do double else enum explicit extern float for friend goto if inline int long namespace new noexcept nullptr operator private protected public return short signed sizeof static struct switch template this throw try typedef typename union unsigned using virtual void volatile while".split(
      " ",
    ),
  ),
  yaml: new Set(),
  css: new Set(),
};

const LANGUAGES: Record<string, { id: string; label: string }> = {
  js: { id: "js", label: "JavaScript" },
  javascript: { id: "js", label: "JavaScript" },
  jsx: { id: "js", label: "JSX" },
  ts: { id: "ts", label: "TypeScript" },
  typescript: { id: "ts", label: "TypeScript" },
  tsx: { id: "ts", label: "TSX" },
  json: { id: "json", label: "JSON" },
  go: { id: "go", label: "Go" },
  golang: { id: "go", label: "Go" },
  python: { id: "python", label: "Python" },
  py: { id: "python", label: "Python" },
  bash: { id: "bash", label: "Shell" },
  sh: { id: "bash", label: "Shell" },
  shell: { id: "bash", label: "Shell" },
  zsh: { id: "bash", label: "Shell" },
  sql: { id: "sql", label: "SQL" },
  postgres: { id: "sql", label: "PostgreSQL" },
  postgresql: { id: "sql", label: "PostgreSQL" },
  mysql: { id: "sql", label: "MySQL" },
  sqlite: { id: "sql", label: "SQLite" },
  rust: { id: "rust", label: "Rust" },
  rs: { id: "rust", label: "Rust" },
  java: { id: "java", label: "Java" },
  c: { id: "cpp", label: "C" },
  cpp: { id: "cpp", label: "C++" },
  "c++": { id: "cpp", label: "C++" },
  css: { id: "css", label: "CSS" },
  html: { id: "plain", label: "HTML" },
  xml: { id: "plain", label: "XML" },
  yaml: { id: "yaml", label: "YAML" },
  yml: { id: "yaml", label: "YAML" },
  text: { id: "plain", label: "text" },
  plaintext: { id: "plain", label: "plaintext" },
};

const LITERALS = new Set([
  "true",
  "false",
  "null",
  "undefined",
  "nil",
  "None",
  "True",
  "False",
  "NaN",
  "Infinity",
]);

const HASH_COMMENT = new Set(["python", "bash", "yaml"]);
const DASH_COMMENT = new Set(["sql"]);
const SLASH_COMMENT = new Set(["js", "ts", "go", "rust", "java", "cpp", "css"]);

function buildPattern(lang: string): RegExp {
  const commentParts: string[] = [];
  if (SLASH_COMMENT.has(lang)) {
    commentParts.push("\\/\\/[^\\n]*", "\\/\\*[\\s\\S]*?\\*\\/");
  }
  if (HASH_COMMENT.has(lang)) {
    commentParts.push("#[^\\n]*");
  }
  if (DASH_COMMENT.has(lang)) {
    commentParts.push("--[^\\n]*", "\\/\\*[\\s\\S]*?\\*\\/");
  }
  const commentGroup =
    commentParts.length > 0 ? `(${commentParts.join("|")})` : "($^)";
  return new RegExp(
    `${commentGroup}|("(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*'|\`(?:[^\`\\\\]|\\\\.)*\`)|(\\b0[xX][0-9a-fA-F]+\\b|\\b\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?\\b)|([A-Za-z_$][\\w$]*)|(\\s+)|([^\\s])`,
    "g",
  );
}

const PATTERN_CACHE = new Map<string, RegExp>();
function patternFor(lang: string): RegExp {
  let cached = PATTERN_CACHE.get(lang);
  if (!cached) {
    cached = buildPattern(lang);
    PATTERN_CACHE.set(lang, cached);
  }
  return new RegExp(cached.source, cached.flags);
}

export function tokenize(code: string, language: string): Token[] {
  const languageKey = language.toLowerCase();
  const lang = LANGUAGES[languageKey]?.id ?? languageKey;
  if (lang === "plain") return [{ text: code }];
  const keywords = KEYWORDS[lang] ?? new Set<string>();
  const caseInsensitive = lang === "sql";
  const pattern = patternFor(lang);
  const tokens: Token[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(code))) {
    if (match.index > last)
      tokens.push({ text: code.slice(last, match.index) });
    const [text, comment, string, number, word] = match;
    last = match.index + text.length;
    if (comment !== undefined) {
      tokens.push({ text, kind: "comment" });
    } else if (string !== undefined) tokens.push({ text, kind: "string" });
    else if (number !== undefined) tokens.push({ text, kind: "number" });
    else if (word !== undefined) {
      const lookup = caseInsensitive ? word.toLowerCase() : word;
      tokens.push({
        text,
        kind: keywords.has(lookup)
          ? "keyword"
          : LITERALS.has(word)
            ? "literal"
            : undefined,
      });
    } else tokens.push({ text });
  }
  if (last < code.length) tokens.push({ text: code.slice(last) });
  const isBlank = (token: Token) =>
    token.kind === undefined && !token.text.trim();
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.kind !== undefined) continue;
    if (!/^[A-Za-z_$][\w$]*$/.test(token.text)) continue;
    let next: Token | undefined;
    for (let probe = index + 1; probe < tokens.length; probe += 1) {
      if (isBlank(tokens[probe]!)) continue;
      next = tokens[probe];
      break;
    }
    if (next?.text.startsWith("(")) token.kind = "function";
    else if (/^[A-Z][A-Za-z0-9_]*$/.test(token.text)) token.kind = "type";
  }
  return tokens;
}

function splitLines(tokens: Token[]): Token[][] {
  const lines: Token[][] = [[]];
  for (const token of tokens) {
    const pieces = token.text.split("\n");
    pieces.forEach((piece, index) => {
      if (index > 0) lines.push([]);
      if (piece)
        lines[lines.length - 1]!.push({ text: piece, kind: token.kind });
    });
  }
  return lines;
}

export const CodeBlock = React.memo(function CodeBlock({
  code,
  language,
  title,
  lineNumbers,
}: {
  code: string;
  language?: string;
  title?: string;
  lineNumbers?: boolean;
}) {
  const { state: copyState, copy: copyText } = useCopyFeedback<"code">(2200);
  const copied =
    copyState === "code" ? "done" : copyState === "failed" ? "failed" : "idle";
  const [wrapped, setWrapped] = useState(false);
  const languageKey = (language ?? "").toLowerCase();
  const label =
    LANGUAGES[languageKey]?.label ?? (language ? language : t("code"));
  const lines = useMemo(
    () => splitLines(tokenize(code, languageKey)),
    [code, languageKey],
  );
  const gutter = lineNumbers ?? lines.length > 12;
  const copy = () => void copyText("code", code);
  return (
    <figure className={`ru-code${wrapped ? " ru-code-wrap" : ""}`}>
      <figcaption className="ru-code-head">
        <span className="ru-code-lang">
          <Code2 size={14} aria-hidden="true" />
          {label}
        </span>
        {title ? <span className="ru-code-title">{title}</span> : null}
        <button
          type="button"
          className="ru-code-copy"
          onClick={() => setWrapped((v) => !v)}
          aria-pressed={wrapped}
          aria-label={wrapped ? t("wrapOff") : t("wrapOn")}
          title={wrapped ? t("wrapOff") : t("wrapOn")}
        >
          <span className="ru-code-action-label">{wrapped ? "↩" : "→"}</span>
        </button>
        <button
          type="button"
          className="ru-code-copy"
          onClick={() => void copy()}
          aria-label={t("copyCode")}
          title={
            copied === "done"
              ? t("copied")
              : copied === "failed"
                ? t("copyFailed")
                : t("copyCode")
          }
        >
          {copied === "done" ? (
            <Check size={15} aria-hidden="true" />
          ) : copied === "failed" ? (
            <AlertCircle size={15} aria-hidden="true" />
          ) : (
            <Copy size={15} aria-hidden="true" />
          )}
          <span className="ru-sr-only" aria-live="polite">
            {copied === "done"
              ? t("copied")
              : copied === "failed"
                ? t("failed")
                : t("copyCode")}
          </span>
        </button>
      </figcaption>
      <pre>
        <code>
          {lines.map((line, index) => (
            <span className="ru-code-line" key={index}>
              {gutter && (
                <span className="ru-code-number" aria-hidden="true">
                  {index + 1}
                </span>
              )}
              <span className="ru-code-text">
                {line.length === 0
                  ? "\u00a0"
                  : line.map((token, position) =>
                      token.kind ? (
                        <span key={position} className={`ru-tok-${token.kind}`}>
                          {token.text}
                        </span>
                      ) : (
                        <React.Fragment key={position}>
                          {token.text}
                        </React.Fragment>
                      ),
                    )}
              </span>
            </span>
          ))}
        </code>
      </pre>
    </figure>
  );
});
