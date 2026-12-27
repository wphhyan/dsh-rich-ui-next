import {
  COLORS,
  compact,
  readable,
  type ChartMargin,
  type Series,
} from "./shared";

export function CartesianContent({
  kind,
  W,
  H,
  M,
  plotW,
  plotH,
  slot,
  lo,
  ticks,
  x,
  y,
  narrow,
  labelEvery,
  gradient,
  categories,
  series,
  colorIndices,
  unit,
  safeHover,
  onHover,
}: {
  kind: "bar" | "line" | "area";
  W: number;
  H: number;
  M: ChartMargin;
  plotW: number;
  plotH: number;
  slot: number;
  lo: number;
  ticks: number[];
  x: (index: number) => number;
  y: (value: number) => number;
  narrow: boolean;
  labelEvery: number;
  gradient: string;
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
      {kind === "bar"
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
                  width={Math.max(2, barWidth - (series.length > 1 ? 2 : 0))}
                  height={Math.max(0, barHeight)}
                  rx="4"
                  fill={COLORS[(colorIndices[s] ?? s) % COLORS.length]}
                  opacity={safeHover === null || safeHover === index ? 1 : 0.45}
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
            const seriesColor = COLORS[(colorIndices[s] ?? s) % COLORS.length];
            return (
              <g key={`${s}:${entry.label}`}>
                {kind === "area" && (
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
          kind === "bar"
            ? M.left + slot * index
            : index === 0
              ? M.left
              : (x(index - 1) + x(index)) / 2;
        const hitRight =
          kind === "bar"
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
                  `${entry.label} ${readable(entry.values[index] ?? 0, unit)}`,
              )
              .join(", ")}`}
            onPointerEnter={() => onHover(index)}
            onPointerLeave={() => onHover(null)}
            onFocus={() => onHover(index)}
            onBlur={() => onHover(null)}
            className="ru-chart-hit"
          />
        );
      })}
    </>
  );
}
