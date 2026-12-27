import React, { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import type { ChartNode, Scalar } from "../../core/schema";
import { t } from "../i18n";
import { sameStateForNode } from "../stateDeps";
import { useCopyFeedback } from "../useCopyFeedback";
import { CartesianContent } from "./chart/CartesianChart";
import { Donut } from "./chart/DonutChart";
import { downloadChartPng, serializeChartSvg } from "./chart/exportChart";
import { HorizontalBarContent } from "./chart/HorizontalBarChart";
import { Scatter } from "./chart/ScatterChart";
import {
  allValues,
  COLORS,
  readable,
  readSeries,
  ticksFor,
  useContainerWidth,
  type Series,
} from "./chart/shared";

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
  const [pngState, setPngState] = useState<
    "idle" | "saving" | "saved" | "failed"
  >("idle");
  const pngTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [hiddenSeries, setHiddenSeries] = useState<Set<number>>(
    () => new Set(),
  );

  useEffect(() => () => clearTimeout(pngTimer.current), []);

  const declaredSeriesCount =
    node.kind === "scatter" ? 0 : (node.series?.length ?? 1);
  useEffect(() => {
    setHiddenSeries((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<number>();
      for (const idx of prev) {
        if (idx >= 0 && idx < declaredSeriesCount) next.add(idx);
        else changed = true;
      }
      if (next.size >= declaredSeriesCount && declaredSeriesCount > 0) {
        return new Set();
      }
      return changed ? next : prev;
    });
  }, [declaredSeriesCount]);

  const copySvg = async () => {
    const svg = svgRef.current;
    if (!svg) return;
    await copyText("svg", serializeChartSvg(svg, { background: true }));
  };

  const exportPng = async (filenameBase: string) => {
    const svg = svgRef.current;
    if (!svg || pngState === "saving") return;
    setPngState("saving");
    const ok = await downloadChartPng(svg, filenameBase, 2);
    setPngState(ok ? "saved" : "failed");
    clearTimeout(pngTimer.current);
    pngTimer.current = setTimeout(() => setPngState("idle"), 2000);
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
          <div className="ru-chart-actions">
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
            <button
              type="button"
              className="ru-chart-copy"
              disabled={pngState === "saving"}
              onClick={() => void exportPng(node.caption ?? kindLabel)}
              aria-label={t("exportPng")}
              title={pngState === "saved" ? t("exportedPng") : t("exportPng")}
            >
              {pngState === "saved" ? (
                <Check size={12} aria-hidden="true" />
              ) : (
                <Download size={12} aria-hidden="true" />
              )}
              <span>
                {pngState === "saved"
                  ? t("exportedPng")
                  : pngState === "failed"
                    ? t("failed")
                    : "PNG"}
              </span>
            </button>
          </div>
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
            ) : node.kind === "horizontal-bar" ? (
              <HorizontalBarContent
                W={W}
                hH={hH}
                hTop={hTop}
                hBottom={hBottom}
                hLeft={hLeft}
                hRowH={hRowH}
                hZeroX={hZeroX}
                hx={hx}
                ticks={ticks}
                categories={categories}
                series={series}
                colorIndices={colorIndices}
                unit={node.unit}
                safeHover={safeHover}
                onHover={setHover}
              />
            ) : (
              <CartesianContent
                kind={node.kind}
                W={W}
                H={H}
                M={M}
                plotW={plotW}
                plotH={plotH}
                slot={slot}
                lo={lo}
                ticks={ticks}
                x={x}
                y={y}
                narrow={narrow}
                labelEvery={labelEvery}
                gradient={gradient}
                categories={categories}
                series={series}
                colorIndices={colorIndices}
                unit={node.unit}
                safeHover={safeHover}
                onHover={setHover}
              />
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
                <span
                  key={`${index}:${label}`}
                  className="ru-chart-donut-legend-item"
                  data-active={safeHover === index || undefined}
                  onPointerEnter={() => setHover(index)}
                  onPointerLeave={() => setHover(null)}
                >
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
                  const isLastVisible =
                    !hidden && activeSeriesEntries.length <= 1;
                  return (
                    <button
                      type="button"
                      key={`${index}:${entry.label}`}
                      className="ru-chart-legend-btn"
                      aria-pressed={!hidden}
                      aria-disabled={isLastVisible || undefined}
                      data-hidden={hidden || undefined}
                      title={
                        isLastVisible ? t("chartKeepOneSeries") : undefined
                      }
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
