import React, { useEffect, useId, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { evaluate } from "../../core/evaluator";
import type { ChartNode, Scalar } from "../../core/schema";
import { t } from "../i18n";
import { formatNumber } from "./Metrics";
import { sameStateForNode } from "../stateDeps";
import { useCopyFeedback } from "../useCopyFeedback";

const COLORS = [
  "var(--ru-chart-1)",
  "var(--ru-chart-2)",
  "var(--ru-chart-3)",
  "var(--ru-chart-4)",
  "var(--ru-chart-5)",
  "var(--ru-chart-6)",
];

/**
 * SVG text scales with the viewBox, so a 680-unit chart squeezed into a narrow
 * column turns 10px labels into 5px ones. Measure the actual container instead
 * of the viewport: a 320px answer column on a 1200px screen has the same
 * problem as a phone.
 */
function useContainerWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setWidth(element.getBoundingClientRect().width);
    update();
    if (typeof ResizeObserver === "function") {
      const observer = new ResizeObserver(update);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [ref]);
  return width;
}

interface Series {
  label: string;
  values: number[];
}

function allValues(series: Series[]): number[] {
  return series.flatMap((s) => s.values).filter((v) => Number.isFinite(v));
}

function ticksFor(min: number, max: number, count = 5, zeroBaseline = true) {
  let lo = zeroBaseline ? Math.min(0, min) : min;
  let hi = zeroBaseline ? Math.max(0, max) : max;
  if (!zeroBaseline && hi > lo) {
    const pad = (hi - lo) * 0.1;
    lo -= pad;
    hi += pad;
  }
  if (hi === lo) {
    lo = zeroBaseline ? lo : lo - 1;
    hi = lo + (zeroBaseline ? 1 : 2);
  }
  const raw = (hi - lo) / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normal = raw / (magnitude || raw);
  const candidate =
    (normal <= 1
      ? 1
      : normal <= 2
        ? 2
        : normal <= 2.5
          ? 2.5
          : normal <= 5
            ? 5
            : 10) * (magnitude || raw);
  const step =
    Number.isFinite(candidate) && candidate > 0 ? candidate : raw || 1;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  // Indexed ticks stop at 1000 iterations even when the range is so small that
  // floating-point addition would no longer advance the loop variable.
  for (let index = 0; index <= 1000; index++) {
    const value = lo + index * step;
    if (value > hi + step / 2) break;
    // Fixed decimal rounding collapses legitimate sub-micro data into duplicate
    // zero ticks. Twelve significant digits preserves the step at any scale.
    const tick = Number(value.toPrecision(12));
    if (ticks[ticks.length - 1] !== tick) ticks.push(tick);
  }
  return { lo, hi, ticks };
}

const COMPACT_FORMAT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const TOTAL_FORMAT = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
});

function compact(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) < 1000) return formatNumber(value);
  return COMPACT_FORMAT.format(value);
}

function readable(value: number, unit?: string): string {
  const text = formatNumber(value);
  return unit ? `${text} ${unit}` : text;
}

/** Charts need finite numbers. A missing state key or a text value must be an
 * error, not a plausible zero: silently flattening data is worse than saying
 * the chart could not be rendered. */
function chartNumber(value: Scalar): number {
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(numeric) || Math.abs(numeric) > 1e12)
    throw new Error("Chart value is not a finite number");
  return numeric;
}

/** Resolve both the single-series and the multi-series shape into one model. */
function readSeries(
  node: ChartNode,
  state: Readonly<Record<string, Scalar>>,
): { categories: string[]; series: Series[] } {
  if (node.series?.length && node.categories?.length)
    return {
      categories: node.categories,
      series: node.series.map((entry) => ({
        label: entry.label,
        values: entry.values.map((value) =>
          chartNumber(evaluate(value, state, true)),
        ),
      })),
    };
  const data = node.data ?? [];
  return {
    categories: data.map((entry) => entry.label),
    series: [
      {
        label: node.kind === "donut" ? t("share") : t("value"),
        values: data.map((entry) =>
          chartNumber(evaluate(entry.value, state, true)),
        ),
      },
    ],
  };
}

function ChartImpl({
  node,
  state,
}: {
  node: ChartNode;
  state: Record<string, Scalar>;
}) {
  const shell = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const measured = useContainerWidth(shell);
  const gradient = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const { state: copyState, copy: copyText } = useCopyFeedback<"svg">(2000);
  const copiedSvg = copyState === "svg";
  const [hiddenSeries, setHiddenSeries] = useState<Set<number>>(
    () => new Set(),
  );

  const copySvg = async () => {
    const svg = svgRef.current;
    if (!svg) return;
    const markup = svg.outerHTML.includes("xmlns=")
      ? svg.outerHTML
      : svg.outerHTML.replace(
          "<svg ",
          '<svg xmlns="http://www.w3.org/2000/svg" ',
        );
    await copyText("svg", markup);
  };
  const W =
    measured > 0 ? Math.min(680, Math.max(280, Math.round(measured))) : 680;
  const narrow = W < 520;
  const H = narrow ? 236 : 254;
  const M = narrow
    ? { top: 16, right: 12, bottom: 32, left: 44 }
    : { top: 18, right: 18, bottom: 38, left: 62 };
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  if (node.kind === "scatter") {
    return (
      <div className="ru-chart-shell" ref={shell}>
        <Scatter node={node} narrow={narrow} W={W} H={H} M={M} />
      </div>
    );
  }
  let model: { categories: string[]; series: Series[] };
  try {
    model = readSeries(node, state);
  } catch {
    return (
      <div className="ru-chart-shell" ref={shell}>
        <p role="alert" className="ru-evaluation-error">
          {t("chartError")}
        </p>
      </div>
    );
  }
  const { categories, series: allSeries } = model;
  const activeSeriesEntries = allSeries
    .map((entry, idx) => ({ entry, colorIndex: idx }))
    .filter((item) => !hiddenSeries.has(item.colorIndex));
  const series =
    activeSeriesEntries.length > 0
      ? activeSeriesEntries.map((item) => item.entry)
      : allSeries;
  const colorIndices =
    activeSeriesEntries.length > 0
      ? activeSeriesEntries.map((item) => item.colorIndex)
      : allSeries.map((_, idx) => idx);
  const safeHover =
    hover !== null && hover >= 0 && hover < categories.length ? hover : null;
  if (
    node.kind === "donut" &&
    allSeries.some((entry) => entry.values.some((v) => v < 0))
  )
    return (
      <div className="ru-chart-shell" ref={shell}>
        <p role="alert" className="ru-evaluation-error">
          {t("donutNegative")}
        </p>
      </div>
    );
  const values = allValues(series);
  const total = series.reduce(
    (sum, entry) =>
      sum +
      entry.values.reduce((inner, value) => inner + Math.max(0, value), 0),
    0,
  );
  const useZeroBase =
    node.kind === "line" || node.kind === "area"
      ? node.zeroBaseline !== false
      : true;
  const minVal = values.length > 0 ? Math.min(...values) : 0;
  const maxVal = values.length > 0 ? Math.max(...values) : 0;
  const { lo, hi, ticks } = ticksFor(minVal, maxVal, 5, useZeroBase);
  const span = hi - lo || 1;
  const y = (value: number) => M.top + plotH - ((value - lo) / span) * plotH;
  const slot = plotW / Math.max(1, categories.length);
  const x = (index: number) =>
    node.kind === "bar"
      ? M.left + slot * (index + 0.5)
      : M.left +
        (categories.length === 1
          ? plotW / 2
          : (index * plotW) / (categories.length - 1));
  const multi = allSeries.length > 1;
  const labelEvery = Math.ceil(categories.length / (narrow ? 6 : 9));
  const kindLabel = t(
    node.kind === "donut"
      ? "chartKindDonut"
      : node.kind === "horizontal-bar"
        ? "chartKindHorizontalBar"
        : node.kind === "bar"
          ? "chartKindBar"
          : node.kind === "area"
            ? "chartKindArea"
            : "chartKindLine",
  );
  const description = multi
    ? t("chartDescCategoriesSeries", {
        kind: kindLabel,
        count: categories.length,
        series: allSeries.length,
      })
    : t("chartDescCategories", {
        kind: kindLabel,
        count: categories.length,
      });

  if (categories.length === 0)
    return (
      <div className="ru-chart-shell" ref={shell}>
        <p className="ru-empty">{t("chartNoData")}</p>
      </div>
    );

  const toggleSeries = (idx: number) => {
    setHiddenSeries((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else if (allSeries.length - next.size > 1) {
        next.add(idx);
      }
      return next;
    });
  };

  // Horizontal bar geometry: generous left label lane for Chinese/long labels.
  const isHorizontal = node.kind === "horizontal-bar";
  const longestLabel = categories.reduce(
    (acc, item) => Math.max(acc, item.length),
    4,
  );
  const hLeft = Math.min(
    Math.round(W * (narrow ? 0.36 : 0.32)),
    Math.max(84, longestLabel * 8 + 20),
  );
  const hRight = narrow ? 48 : 64;
  const hTop = 12;
  const hBottom = 28;
  const hRowH = Math.max(28, series.length * 16 + 14);
  const hH = Math.max(140, hTop + hBottom + categories.length * hRowH);
  const hPlotW = Math.max(80, W - hLeft - hRight);
  const hx = (value: number) => hLeft + ((value - lo) / span) * hPlotW;
  const hZeroX = hx(Math.max(lo, Math.min(hi, 0)));

  return (
    <div className="ru-chart-shell" ref={shell}>
      <figure className="ru-chart" aria-label={description}>
        <div className="ru-chart-head">
          {node.kind !== "donut" && node.unit ? (
            <div className="ru-chart-unit">{node.unit}</div>
          ) : (
            <span />
          )}
          <button
            type="button"
            className="ru-chart-copy"
            onClick={() => void copySvg()}
            aria-label={t("copySvg")}
            title={copiedSvg ? t("copied") : t("copySvg")}
          >
            {copiedSvg ? (
              <Check size={12} aria-hidden="true" />
            ) : (
              <Copy size={12} aria-hidden="true" />
            )}
            <span>{copiedSvg ? t("copied") : "SVG"}</span>
          </button>
        </div>
        <div className="ru-chart-canvas">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${isHorizontal ? hH : H}`}
            role="img"
            aria-label={description}
          >
            {node.kind === "donut" ? (
              <Donut
                categories={categories}
                values={series[0]?.values ?? []}
                total={total}
                unit={node.unit}
                centerX={W / 2}
                centerY={H / 2 - 6}
                hover={safeHover}
                onHover={setHover}
              />
            ) : isHorizontal ? (
              <>
                {ticks.map((tick) => (
                  <g key={`ht-${tick}`}>
                    <line
                      x1={hx(tick)}
                      x2={hx(tick)}
                      y1={hTop}
                      y2={hH - hBottom}
                      stroke="var(--ru-grid)"
                      strokeWidth="1"
                    />
                    <text
                      x={hx(tick)}
                      y={hH - hBottom + 16}
                      textAnchor="middle"
                      className="ru-axis"
                    >
                      {compact(tick)}
                    </text>
                  </g>
                ))}
                {categories.map((label, index) => {
                  const rowTop = hTop + index * hRowH;
                  const groupH = hRowH * 0.68;
                  const barH = Math.max(6, groupH / Math.max(1, series.length));
                  const groupStart = rowTop + (hRowH - groupH) / 2;
                  const maxChars = Math.max(6, Math.floor((hLeft - 14) / 7.5));
                  const shownLabel =
                    label.length > maxChars
                      ? `${label.slice(0, maxChars - 1)}…`
                      : label;
                  return (
                    <g key={`hb-${index}-${label}`}>
                      <text
                        x={hLeft - 10}
                        y={rowTop + hRowH / 2 + 3.5}
                        textAnchor="end"
                        className="ru-axis"
                      >
                        {shownLabel}
                      </text>
                      {series.map((entry, s) => {
                        const value = entry.values[index] ?? 0;
                        const xVal = hx(value);
                        const bx = Math.min(hZeroX, xVal);
                        const bw = Math.max(2, Math.abs(xVal - hZeroX));
                        const by = groupStart + s * barH;
                        return (
                          <g key={`hbs-${index}-${s}`}>
                            <rect
                              x={bx}
                              y={by + (series.length > 1 ? 1 : 0)}
                              width={bw}
                              height={Math.max(
                                4,
                                barH - (series.length > 1 ? 2 : 0),
                              )}
                              rx="4"
                              fill={
                                COLORS[(colorIndices[s] ?? s) % COLORS.length]
                              }
                              opacity={
                                safeHover === null || safeHover === index
                                  ? 1
                                  : 0.45
                              }
                            />
                            {series.length === 1 && (
                              <text
                                x={Math.min(W - 4, bx + bw + 6)}
                                y={by + barH / 2 + 3.5}
                                textAnchor="start"
                                className="ru-axis"
                              >
                                {compact(value)}
                              </text>
                            )}
                          </g>
                        );
                      })}
                      <rect
                        x={0}
                        y={rowTop}
                        width={W}
                        height={hRowH}
                        fill="transparent"
                        tabIndex={0}
                        role="img"
                        aria-label={`${label}: ${series
                          .map(
                            (entry) =>
                              `${entry.label} ${readable(entry.values[index] ?? 0, node.unit)}`,
                          )
                          .join(", ")}`}
                        onPointerEnter={() => setHover(index)}
                        onPointerLeave={() => setHover(null)}
                        onFocus={() => setHover(index)}
                        onBlur={() => setHover(null)}
                        className="ru-chart-hit"
                      />
                    </g>
                  );
                })}
              </>
            ) : (
              <>
                {ticks.map((tick) => (
                  <g key={tick}>
                    <line
                      x1={M.left}
                      x2={W - M.right}
                      y1={y(tick)}
                      y2={y(tick)}
                      stroke="var(--ru-grid)"
                      strokeWidth="1"
                    />
                    <text
                      x={M.left - 10}
                      y={y(tick) + 3.5}
                      textAnchor="end"
                      className="ru-axis"
                    >
                      {compact(tick)}
                    </text>
                  </g>
                ))}
                {categories.map((label, index) =>
                  index % labelEvery === 0 ? (
                    <text
                      key={`${label}-${index}`}
                      x={x(index)}
                      y={H - M.bottom + 20}
                      textAnchor="middle"
                      className="ru-axis"
                    >
                      {label.length > (narrow ? 8 : 14)
                        ? `${label.slice(0, narrow ? 7 : 13)}…`
                        : label}
                    </text>
                  ) : null,
                )}
                {node.kind === "bar"
                  ? categories.map((label, index) => {
                      const groupWidth = slot * 0.66;
                      const barWidth = Math.max(
                        3,
                        groupWidth / Math.max(1, series.length),
                      );
                      return series.map((entry, s) => {
                        const value = entry.values[index] ?? 0;
                        const barHeight = Math.abs(y(value) - y(0));
                        return (
                          <rect
                            key={`${index}:${label}-${s}`}
                            x={
                              x(index) -
                              groupWidth / 2 +
                              s * barWidth +
                              (series.length > 1 ? 1 : 0)
                            }
                            y={value >= 0 ? y(value) : y(0)}
                            width={Math.max(
                              2,
                              barWidth - (series.length > 1 ? 2 : 0),
                            )}
                            height={Math.max(0, barHeight)}
                            rx="4"
                            fill={
                              COLORS[(colorIndices[s] ?? s) % COLORS.length]
                            }
                            opacity={
                              safeHover === null || safeHover === index
                                ? 1
                                : 0.45
                            }
                          />
                        );
                      });
                    })
                  : series.map((entry, s) => {
                      const points = entry.values.map((value, index) => ({
                        px: x(index),
                        py: y(value),
                        value,
                      }));
                      const line = points
                        .map(
                          (point, index) =>
                            `${index === 0 ? "M" : "L"} ${point.px} ${point.py}`,
                        )
                        .join(" ");
                      const seriesColor =
                        COLORS[(colorIndices[s] ?? s) % COLORS.length];
                      return (
                        <g key={`${s}:${entry.label}`}>
                          {node.kind === "area" && (
                            <>
                              <defs>
                                <linearGradient
                                  id={`${gradient}-${s}`}
                                  x1="0"
                                  y1="0"
                                  x2="0"
                                  y2="1"
                                >
                                  <stop
                                    offset="0%"
                                    stopColor={seriesColor}
                                    stopOpacity="0.28"
                                  />
                                  <stop
                                    offset="100%"
                                    stopColor={seriesColor}
                                    stopOpacity="0"
                                  />
                                </linearGradient>
                              </defs>
                              <path
                                d={`${line} L ${points[points.length - 1]?.px ?? M.left} ${y(lo)} L ${points[0]?.px ?? M.left} ${y(lo)} Z`}
                                fill={`url(#${gradient}-${s})`}
                              />
                            </>
                          )}
                          <path
                            d={line}
                            fill="none"
                            stroke={seriesColor}
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          {points.map((point, index) => (
                            <circle
                              key={index}
                              cx={point.px}
                              cy={point.py}
                              r={safeHover === index ? 5.5 : 4}
                              fill="var(--ru-bg)"
                              stroke={seriesColor}
                              strokeWidth="2.5"
                            />
                          ))}
                        </g>
                      );
                    })}
                {categories.map((label, index) => {
                  const hitX =
                    node.kind === "bar"
                      ? M.left + slot * index
                      : index === 0
                        ? M.left
                        : (x(index - 1) + x(index)) / 2;
                  const hitRight =
                    node.kind === "bar"
                      ? M.left + slot * (index + 1)
                      : index === categories.length - 1
                        ? M.left + plotW
                        : (x(index) + x(index + 1)) / 2;
                  return (
                    <rect
                      key={`hit-${index}-${label}`}
                      x={hitX}
                      y={M.top}
                      width={Math.max(1, hitRight - hitX)}
                      height={plotH}
                      fill="transparent"
                      tabIndex={0}
                      role="img"
                      aria-label={`${label}: ${series
                        .map(
                          (entry) =>
                            `${entry.label} ${readable(entry.values[index] ?? 0, node.unit)}`,
                        )
                        .join(", ")}`}
                      onPointerEnter={() => setHover(index)}
                      onPointerLeave={() => setHover(null)}
                      onFocus={() => setHover(index)}
                      onBlur={() => setHover(null)}
                      className="ru-chart-hit"
                    />
                  );
                })}
              </>
            )}
          </svg>
          {safeHover !== null && node.kind !== "donut" && (
            <div
              className="ru-chart-tip"
              style={{
                left: isHorizontal
                  ? "50%"
                  : `${Math.min(86, Math.max(14, (x(safeHover) / W) * 100))}%`,
              }}
            >
              <strong>{categories[safeHover]}</strong>
              {series.map((entry, s) => (
                <span key={`${s}:${entry.label}`}>
                  <i
                    style={{
                      background:
                        COLORS[(colorIndices[s] ?? s) % COLORS.length],
                    }}
                  />
                  {multi ? `${entry.label}: ` : ""}
                  {readable(entry.values[safeHover] ?? 0, node.unit)}
                </span>
              ))}
            </div>
          )}
          {safeHover !== null && node.kind === "donut" && (
            <div className="ru-chart-tip" style={{ left: "50%" }}>
              <strong>{categories[safeHover]}</strong>
              <span>
                <i
                  style={{
                    background: COLORS[safeHover % COLORS.length],
                  }}
                />
                {readable(series[0]?.values[safeHover] ?? 0, node.unit)}
                {total > 0
                  ? ` · ${Math.round(((series[0]?.values[safeHover] ?? 0) / total) * 100)}%`
                  : ""}
              </span>
            </div>
          )}
        </div>
        <figcaption>
          {node.kind === "donut"
            ? categories.map((label, index) => (
                <span key={`${index}:${label}`}>
                  <i style={{ background: COLORS[index % COLORS.length] }} />
                  {label}
                  <strong>
                    {readable(series[0]?.values[index] ?? 0, node.unit)}
                    {total > 0
                      ? ` · ${Math.round(((series[0]?.values[index] ?? 0) / total) * 100)}%`
                      : ""}
                  </strong>
                </span>
              ))
            : multi
              ? allSeries.map((entry, index) => {
                  const hidden = hiddenSeries.has(index);
                  return (
                    <button
                      type="button"
                      key={`${index}:${entry.label}`}
                      className="ru-chart-legend-btn"
                      aria-pressed={!hidden}
                      data-hidden={hidden || undefined}
                      onClick={() => toggleSeries(index)}
                    >
                      <i
                        style={{ background: COLORS[index % COLORS.length] }}
                      />
                      {entry.label}
                    </button>
                  );
                })
              : null}
          {node.caption && <p className="ru-chart-caption">{node.caption}</p>}
        </figcaption>
        <div className="ru-sr-only">
          <table>
            <caption>{description}</caption>
            <thead>
              <tr>
                <th>{t("chartCategory")}</th>
                {allSeries.map((entry, idx) => (
                  <th key={`${idx}:${entry.label}`}>{entry.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {categories.map((label, index) => (
                <tr key={`${index}:${label}`}>
                  <th>{label}</th>
                  {allSeries.map((entry, idx) => (
                    <td key={`${idx}:${entry.label}`}>
                      {entry.values[index] ?? 0}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </figure>
    </div>
  );
}

export const Chart = React.memo(
  ChartImpl,
  (previous, next) =>
    previous.node === next.node &&
    sameStateForNode(previous.node, previous.state, next.state),
);

function Donut({
  categories,
  values,
  total,
  unit,
  centerX,
  centerY,
  hover,
  onHover,
}: {
  categories: string[];
  values: number[];
  total: number;
  unit?: string;
  centerX: number;
  centerY: number;
  hover: number | null;
  onHover: (index: number | null) => void;
}) {
  const radius = 74;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const summary = total > 0 ? total : 1;
  const positiveCount = values.filter((v) => v > 0).length;
  return (
    <g transform={`translate(${centerX} ${centerY})`}>
      <circle r={radius} fill="none" stroke="var(--ru-grid)" strokeWidth="26" />
      {values.map((value, index) => {
        const share = Math.max(0, value) / summary;
        const dash = share * circumference;
        const gap = positiveCount <= 1 ? 0 : Math.min(2, dash * 0.25);
        const active = hover === index;
        const element = (
          <circle
            key={`${index}:${categories[index] ?? index}`}
            r={radius}
            fill="none"
            stroke={COLORS[index % COLORS.length]}
            strokeWidth={active ? 30 : 26}
            strokeDasharray={`${Math.max(0, dash - gap)} ${circumference}`}
            strokeDashoffset={-offset}
            transform="rotate(-90)"
            strokeLinecap="butt"
            tabIndex={0}
            role="img"
            aria-label={`${categories[index] ?? index}: ${readable(value, unit)}`}
            onPointerEnter={() => onHover(index)}
            onPointerLeave={() => onHover(null)}
            onFocus={() => onHover(index)}
            onBlur={() => onHover(null)}
            style={{ cursor: "pointer", transition: "stroke-width 100ms ease" }}
          />
        );
        offset += dash;
        return element;
      })}
      <text
        textAnchor="middle"
        y="-2"
        className="ru-donut-value"
        fill="var(--ru-ink)"
      >
        {TOTAL_FORMAT.format(total)}
      </text>
      <text textAnchor="middle" y="20" className="ru-axis">
        {unit ?? t("total")}
      </text>
    </g>
  );
}

/** Scatter: raw numeric points on two axes, one series, no category slots. */
function Scatter({
  node,
  narrow,
  W,
  H,
  M,
}: {
  node: ChartNode;
  narrow: boolean;
  W: number;
  H: number;
  M: { top: number; right: number; bottom: number; left: number };
}) {
  const points = node.points ?? [];
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) {
    return <p className="ru-empty">{t("chartNoData")}</p>;
  }
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  let xLo = Math.min(...xs);
  let xHi = Math.max(...xs);
  let yLo = Math.min(...ys);
  let yHi = Math.max(...ys);
  if (xHi - xLo === 0) {
    xLo -= 1;
    xHi += 1;
  }
  if (yHi - yLo === 0) {
    yLo -= 1;
    yHi += 1;
  }
  const xPad = (xHi - xLo) * 0.05;
  const yPad = (yHi - yLo) * 0.08;
  xLo -= xPad;
  xHi += xPad;
  yLo -= yPad;
  yHi += yPad;
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const sx = (value: number) => M.left + ((value - xLo) / (xHi - xLo)) * plotW;
  const sy = (value: number) =>
    M.top + plotH - ((value - yLo) / (yHi - yLo)) * plotH;
  const xTicks = niceTicks(xLo, xHi, narrow ? 4 : 5);
  const yTicks = niceTicks(yLo, yHi, 5);
  const label = (value: number) => formatTick(value);
  const description = t("chartDescScatter", {
    count: points.length,
  });
  const active = hover === null ? null : points[hover];
  return (
    <figure className="ru-chart ru-chart-scatter" aria-label={description}>
      {node.unit ? <div className="ru-chart-unit">{node.unit}</div> : null}
      <div className="ru-chart-canvas">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={description}>
          {yTicks.map((tick) => (
            <g key={`y${tick}`}>
              <line
                x1={M.left}
                x2={W - M.right}
                y1={sy(tick)}
                y2={sy(tick)}
                className="ru-grid-line"
              />
              <text
                x={M.left - 10}
                y={sy(tick)}
                dy="0.32em"
                textAnchor="end"
                className="ru-axis"
              >
                {label(tick)}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <g key={`x${tick}`}>
              <line
                x1={sx(tick)}
                x2={sx(tick)}
                y1={M.top}
                y2={H - M.bottom}
                className="ru-grid-line ru-grid-line-x"
              />
              <text
                x={sx(tick)}
                y={H - M.bottom + 16}
                textAnchor="middle"
                className="ru-axis"
              >
                {label(tick)}
              </text>
            </g>
          ))}
          <line
            x1={M.left}
            x2={W - M.right}
            y1={H - M.bottom}
            y2={H - M.bottom}
            className="ru-axis-line"
          />
          <line
            x1={M.left}
            x2={M.left}
            y1={M.top}
            y2={H - M.bottom}
            className="ru-axis-line"
          />
          {node.xUnit ? (
            <text
              x={W - M.right}
              y={H - M.bottom + 30}
              textAnchor="end"
              className="ru-axis"
            >
              {node.xUnit}
            </text>
          ) : null}
          {points.map((point, index) => {
            const spoken = `${point.label ? `${point.label}: ` : ""}${label(
              point.x,
            )}${node.xUnit ? ` ${node.xUnit}` : ""}, ${label(point.y)}${
              node.unit ? ` ${node.unit}` : ""
            }`;
            return (
              <circle
                key={`${point.x}:${point.y}:${index}`}
                cx={sx(point.x)}
                cy={sy(point.y)}
                r={hover === index ? 5.2 : 3.6}
                className="ru-scatter-point"
                tabIndex={0}
                role="img"
                aria-label={spoken}
                onMouseEnter={() => setHover(index)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(index)}
                onBlur={() => setHover(null)}
              >
                <title>{spoken}</title>
              </circle>
            );
          })}
        </svg>
        {active ? (
          <div
            className="ru-chart-tip"
            style={{
              left: `${Math.min(86, Math.max(14, (sx(active.x) / W) * 100))}%`,
              top: `${Math.min(84, Math.max(2, (sy(active.y) / H) * 100 - 14))}%`,
            }}
          >
            <strong>{active.label ?? t("point")}</strong>
            <span>
              {label(active.x)}
              {node.xUnit ? ` ${node.xUnit}` : ""}
            </span>
            <span>
              {label(active.y)}
              {node.unit ? ` ${node.unit}` : ""}
            </span>
          </div>
        ) : null}
      </div>
      {node.caption ? (
        <figcaption>
          <p className="ru-chart-caption">{node.caption}</p>
        </figcaption>
      ) : null}
      <div className="ru-sr-only">
        <table>
          <caption>{description}</caption>
          <thead>
            <tr>
              <th>{node.xUnit ?? "X"}</th>
              <th>{node.unit ?? "Y"}</th>
              <th>{t("chartLabel")}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point, index) => (
              <tr key={`${point.x}:${point.y}:${index}`}>
                <td>{point.x}</td>
                <td>{point.y}</td>
                <td>{point.label ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** Round axis steps so labels read 0, 25, 50 instead of 35.52 and 51.76.
 *
 * Generate ticks by index, never by repeated addition: at 1e12 a 5e-5 step is
 * absorbed by the float and `value += step` stops making progress. A bounded
 * count also keeps a pathological span from allocating forever.
 */
function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const raw = span / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  if (!Number.isFinite(magnitude) || magnitude <= 0) return [lo, hi];
  const normalized = raw / magnitude;
  const step =
    (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) *
    magnitude;
  if (!Number.isFinite(step) || step <= 0) return [lo, hi];
  const start = Math.ceil(lo / step) * step;
  const ticks: number[] = [];
  for (let index = 0; index <= count + 1; index += 1) {
    const value = start + index * step;
    if (!Number.isFinite(value) || value > hi + step * 0.001) break;
    const rounded = Number(value.toPrecision(12));
    if (!ticks.length || rounded !== ticks[ticks.length - 1])
      ticks.push(rounded);
  }
  return ticks.length > 1 ? ticks : [lo, hi];
}

/** Tick formatter: keeps significant digits for small values instead of
 * rounding 0.001 to 0. */
function formatTick(value: number): string {
  return formatNumber(value);
}
