import { COLORS, compact, readable, type Series } from "./shared";

export function HorizontalBarContent({
  W,
  hH,
  hTop,
  hBottom,
  hLeft,
  hRowH,
  hZeroX,
  hx,
  ticks,
  categories,
  series,
  colorIndices,
  unit,
  safeHover,
  onHover,
}: {
  W: number;
  hH: number;
  hTop: number;
  hBottom: number;
  hLeft: number;
  hRowH: number;
  hZeroX: number;
  hx: (value: number) => number;
  ticks: number[];
  categories: string[];
  series: Series[];
  colorIndices: number[];
  unit?: string;
  safeHover: number | null;
  onHover: (index: number | null) => void;
}) {
  return (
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
          label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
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
                    height={Math.max(4, barH - (series.length > 1 ? 2 : 0))}
                    rx="4"
                    fill={COLORS[(colorIndices[s] ?? s) % COLORS.length]}
                    opacity={
                      safeHover === null || safeHover === index ? 1 : 0.45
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
                    `${entry.label} ${readable(entry.values[index] ?? 0, unit)}`,
                )
                .join(", ")}`}
              onPointerEnter={() => onHover(index)}
              onPointerLeave={() => onHover(null)}
              onFocus={() => onHover(index)}
              onBlur={() => onHover(null)}
              className="ru-chart-hit"
            />
          </g>
        );
      })}
    </>
  );
}
