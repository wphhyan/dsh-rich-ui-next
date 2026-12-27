import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import type { ChartNode } from "../../../core/schema";
import { t } from "../../i18n";
import { useCopyFeedback } from "../../useCopyFeedback";
import { downloadChartPng, serializeChartSvg } from "./exportChart";
import { formatTick, niceTicks, type ChartMargin } from "./shared";

/** Scatter: raw numeric points on two axes, one series, no category slots. */
export function Scatter({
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
  M: ChartMargin;
}) {
  const points = node.points ?? [];
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const { state: copyState, copy: copyText } = useCopyFeedback<"svg">(2000);
  const copiedSvg = copyState === "svg";
  const [pngState, setPngState] = useState<
    "idle" | "saving" | "saved" | "failed"
  >("idle");
  const pngTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pngTimer.current), []);

  if (points.length === 0) {
    return <p className="ru-empty">{t("chartNoData")}</p>;
  }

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
      <div className="ru-chart-head">
        {node.unit ? (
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
            onClick={() => void exportPng(node.caption ?? description)}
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
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={description}
        >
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
