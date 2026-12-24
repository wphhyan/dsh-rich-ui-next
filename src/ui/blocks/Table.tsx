import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Copy,
  Search,
  X,
} from "lucide-react";
import type { Scalar, TableColumn, TableNode, Tone } from "../../core/schema";
import { evaluate } from "../../core/evaluator";
import { localeTag, t } from "../i18n";
import { formatNumber } from "./Metrics";
import { sameStateForNode } from "../stateDeps";
import { useCopyFeedback } from "../useCopyFeedback";

type CellTone = Exclude<Tone, "default">;
type Cell = { value: Scalar; text: string; tone?: CellTone };
type IndexedRow = { id: number; cells: Cell[]; haystack: string };

const ROW_COLLAPSE_LIMIT = 50;

function percentOf(column: TableColumn, value: Scalar): number {
  const max = column.max && column.max > 0 ? column.max : 100;
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round((Math.min(max, Math.max(0, numeric)) / max) * 100);
}

function display(column: TableColumn, value: Scalar): Cell {
  if (value === null || value === "")
    return { value, text: "—", tone: column.tones?.[""] };
  if (column.format === "progress")
    return { value, text: `${percentOf(column, value)}%` };
  const text =
    typeof value === "number" && column.format !== "status"
      ? formatNumber(value)
      : String(value);
  return { value, text, tone: column.tones?.[String(value)] };
}

const COLLATORS = new Map<string, Intl.Collator>();
function collatorFor(loc: string): Intl.Collator {
  let collator = COLLATORS.get(loc);
  if (!collator) {
    collator = new Intl.Collator(loc, { numeric: true });
    COLLATORS.set(loc, collator);
  }
  return collator;
}

function compare(left: Scalar, right: Scalar, loc: string): number {
  const emptyLeft = left === null || left === "";
  const emptyRight = right === null || right === "";
  if (emptyLeft && emptyRight) return 0;
  if (emptyLeft) return 1;
  if (emptyRight) return -1;
  if (typeof left === "number" && typeof right === "number")
    return left - right;
  if (typeof left === "boolean" || typeof right === "boolean")
    return Number(left) - Number(right);
  return collatorFor(loc).compare(String(left), String(right));
}

function csvCell(value: string): string {
  // Neutralize spreadsheet formula injection while keeping negative numbers (-42) intact.
  const safe = /^(?:[=+@\t\r]|-(?!\d))/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`;
  return safe;
}

export function formatTableCsv(
  columns: readonly TableColumn[],
  rows: readonly { cells: readonly { text: string }[] }[],
): string {
  const head = columns.map((c) => csvCell(c.label)).join(",");
  const body = rows.map((row) =>
    row.cells.map((cell) => csvCell(cell.text)).join(","),
  );
  return [head, ...body].join("\n");
}

function mdCell(value: string): string {
  return value.replaceAll("|", "\\|").replace(/\r?\n/g, " ");
}

export function formatTableMarkdown(
  columns: readonly TableColumn[],
  rows: readonly { cells: readonly { text: string }[] }[],
): string {
  const head = `| ${columns.map((c) => mdCell(c.label)).join(" | ")} |`;
  const sep = `| ${columns
    .map((c) =>
      c.align === "right" ? "---:" : c.align === "center" ? ":---:" : "---",
    )
    .join(" | ")} |`;
  const body = rows.map(
    (row) => `| ${row.cells.map((cell) => mdCell(cell.text)).join(" | ")} |`,
  );
  return [head, sep, ...body].join("\n");
}

/** Horizontal scroll frame. The hint is a visual affordance only: it appears
 * when content continues to the right and disappears at the end, so the last
 * column is never permanently dimmed. The scroller stays keyboard reachable. */
function TableFrame({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const measure = () => {
      const overflow = element.scrollWidth - element.clientWidth > 1;
      const atEnd =
        element.scrollLeft + element.clientWidth >= element.scrollWidth - 1;
      setMore(overflow && !atEnd);
    };
    measure();
    element.addEventListener("scroll", measure, { passive: true });
    const table = element.firstElementChild;
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(measure);
    if (observer) {
      observer.observe(element);
      if (table) observer.observe(table);
    }
    return () => {
      element.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, []);
  return (
    <div className="ru-table-frame">
      <div
        className="ru-table-wrap"
        ref={scroller}
        tabIndex={0}
        aria-label={label}
      >
        {children}
      </div>
      {more && (
        <span className="ru-table-more" aria-hidden="true">
          {t("scrollRight")}
        </span>
      )}
    </div>
  );
}

function SortableTableImpl({
  node,
  state,
}: {
  node: TableNode;
  state: Record<string, Scalar>;
}) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const { state: copiedKind, copy: copyText } = useCopyFeedback<"csv" | "md">(
    2000,
  );

  const loc = localeTag();
  const rows = useMemo<IndexedRow[]>(
    () =>
      node.rows.map((row, id) => {
        const cells = node.columns.map((column) => {
          const expr = row[column.key];
          if (expr === undefined) return { value: null, text: "—" };
          try {
            return display(column, evaluate(expr, state, true));
          } catch {
            return { value: null, text: "—" };
          }
        });
        return {
          id,
          cells,
          haystack: cells
            .map((cell) => cell.text)
            .join("\n")
            .toLocaleLowerCase(loc),
        };
      }),
    [node, state, loc],
  );
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(loc);
    const filtered = needle
      ? rows.filter((row) => row.haystack.includes(needle))
      : rows;
    if (!sort) return filtered;
    const index = node.columns.findIndex((column) => column.key === sort.key);
    if (index < 0) return filtered;
    return [...filtered].sort(
      (left, right) =>
        compare(left.cells[index]!.value, right.cells[index]!.value, loc) *
        sort.dir,
    );
  }, [rows, sort, query, node.columns, loc]);
  const numeric = useMemo(
    () =>
      node.columns.map((column, index) =>
        column.format === "number"
          ? true
          : rows.every(
              (row) =>
                row.cells[index] === undefined ||
                row.cells[index]!.value === null ||
                typeof row.cells[index]!.value === "number",
            ),
      ),
    [node.columns, rows],
  );
  if (rows.length === 0)
    return <p className="ru-empty">{node.empty ?? t("noData")}</p>;

  const renderedRows =
    !expanded && visible.length > ROW_COLLAPSE_LIMIT
      ? visible.slice(0, ROW_COLLAPSE_LIMIT)
      : visible;

  const copyExport = async (kind: "csv" | "md") => {
    const payload =
      kind === "csv"
        ? formatTableCsv(node.columns, visible)
        : formatTableMarkdown(node.columns, visible);
    await copyText(kind, payload);
  };

  const table = (
    <TableFrame label={node.caption ?? "Table"}>
      <table>
        {node.caption && <caption>{node.caption}</caption>}
        <thead>
          <tr>
            {node.columns.map((column, index) => {
              const active = sort?.key === column.key;
              const align =
                column.align ??
                (column.format === "status" || column.format === "progress"
                  ? "left"
                  : numeric[index]
                    ? "right"
                    : "left");
              return (
                <th
                  key={column.key}
                  scope="col"
                  data-align={align}
                  data-format={column.format ?? "text"}
                  aria-sort={
                    active
                      ? sort.dir === 1
                        ? "ascending"
                        : "descending"
                      : node.sortable
                        ? "none"
                        : undefined
                  }
                >
                  {node.sortable ? (
                    <button
                      type="button"
                      className="ru-th-button"
                      onClick={() =>
                        setSort((current) => {
                          if (current?.key !== column.key)
                            return { key: column.key, dir: 1 };
                          return current.dir === 1
                            ? { key: column.key, dir: -1 }
                            : null;
                        })
                      }
                    >
                      <span className="ru-th-label">{column.label}</span>
                      {active ? (
                        sort.dir === 1 ? (
                          <ArrowUp size={13} aria-hidden="true" />
                        ) : (
                          <ArrowDown size={13} aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown size={13} aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    column.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {renderedRows.map((row) => (
            <tr key={row.id}>
              {node.columns.map((column, cell) => {
                const value = row.cells[cell]!;
                const align =
                  column.align ??
                  (column.format === "status" || column.format === "progress"
                    ? "left"
                    : numeric[cell]
                      ? "right"
                      : "left");
                return (
                  <td
                    key={column.key}
                    data-align={align}
                    data-format={column.format ?? "text"}
                  >
                    {column.format === "status" ? (
                      <span
                        className="ru-status-pill"
                        data-tone={value.tone ?? "muted"}
                      >
                        <i aria-hidden="true" />
                        {value.text}
                      </span>
                    ) : column.format === "progress" ? (
                      <span
                        className="ru-table-progress"
                        data-tone={column.tone ?? "accent"}
                      >
                        <span
                          className="ru-table-bar"
                          role="progressbar"
                          aria-label={column.label}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={percentOf(column, value.value)}
                        >
                          <i
                            style={{
                              width: `${percentOf(column, value.value)}%`,
                            }}
                          />
                        </span>
                        <output>{value.text}</output>
                      </span>
                    ) : (
                      value.text
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          {visible.length === 0 && (
            <tr>
              <td
                colSpan={node.columns.length}
                className="ru-table-none"
                role="status"
              >
                {t("nothingFound")}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </TableFrame>
  );

  const exportButtons = (
    <div className="ru-table-exports">
      <button
        type="button"
        className="ru-table-export-btn"
        onClick={() => void copyExport("md")}
        aria-label={t("copyMarkdown")}
        title={copiedKind === "md" ? t("copied") : t("copyMarkdown")}
      >
        {copiedKind === "md" ? (
          <Check size={12} aria-hidden="true" />
        ) : (
          <Copy size={12} aria-hidden="true" />
        )}
        <span>{copiedKind === "md" ? t("copied") : "MD"}</span>
      </button>
      <button
        type="button"
        className="ru-table-export-btn"
        onClick={() => void copyExport("csv")}
        aria-label={t("copyCsv")}
        title={copiedKind === "csv" ? t("copied") : t("copyCsv")}
      >
        {copiedKind === "csv" ? (
          <Check size={12} aria-hidden="true" />
        ) : (
          <Copy size={12} aria-hidden="true" />
        )}
        <span>{copiedKind === "csv" ? t("copied") : "CSV"}</span>
      </button>
    </div>
  );

  return (
    <div className="ru-table-block">
      <div className="ru-table-toolbar">
        {node.filterable ? (
          <>
            <label className="ru-table-filter">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={query}
                aria-label={t("filterTable")}
                placeholder={node.filterPlaceholder ?? t("filterPlaceholder")}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query !== "" && (
                <button
                  type="button"
                  className="ru-table-clear"
                  aria-label={t("clearFilter")}
                  onClick={() => setQuery("")}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </label>
            {query.trim() !== "" && (
              <span className="ru-table-count" role="status">
                {t("rowCount", { visible: visible.length, total: rows.length })}
              </span>
            )}
          </>
        ) : (
          <span className="ru-table-spacer" />
        )}
        {exportButtons}
      </div>
      {table}
      {!expanded && visible.length > ROW_COLLAPSE_LIMIT && (
        <button
          type="button"
          className="ru-table-expand"
          onClick={() => setExpanded(true)}
        >
          {t("showMoreRows", { total: visible.length })}
        </button>
      )}
    </div>
  );
}

export const SortableTable = React.memo(
  SortableTableImpl,
  (previous, next) =>
    previous.node === next.node &&
    sameStateForNode(previous.node, previous.state, next.state),
);
