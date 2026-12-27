import { useEffect, useState } from "react";
import { evaluate } from "../../../core/evaluator";
import type { ChartNode, Scalar } from "../../../core/schema";
import { t } from "../../i18n";
import { formatNumber } from "../Metrics";

export const COLORS = [
  "var(--ru-chart-1)",
  "var(--ru-chart-2)",
  "var(--ru-chart-3)",
  "var(--ru-chart-4)",
  "var(--ru-chart-5)",
  "var(--ru-chart-6)",
];

export interface ChartMargin {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Series {
  label: string;
  values: number[];
}

/**
 * SVG text scales with the viewBox, so a 680-unit chart squeezed into a narrow
 * column turns 10px labels into 5px ones. Measure the actual container instead
 * of the viewport: a 320px answer column on a 1200px screen has the same
 * problem as a phone.
 */
export function useContainerWidth(
  ref: React.RefObject<HTMLElement | null>,
): number {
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

export function allValues(series: Series[]): number[] {
  return series.flatMap((s) => s.values).filter((v) => Number.isFinite(v));
}

export function ticksFor(
  min: number,
  max: number,
  count = 5,
  zeroBaseline = true,
) {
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
export const TOTAL_FORMAT = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
});

export function compact(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) < 1000) return formatNumber(value);
  return COMPACT_FORMAT.format(value);
}

export function readable(value: number, unit?: string): string {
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
export function readSeries(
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

/** Round axis steps so labels read 0, 25, 50 instead of 35.52 and 51.76.
 *
 * Generate ticks by index, never by repeated addition: at 1e12 a 5e-5 step is
 * absorbed by the float and `value += step` stops making progress. A bounded
 * count also keeps a pathological span from allocating forever.
 */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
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
export function formatTick(value: number): string {
  return formatNumber(value);
}
