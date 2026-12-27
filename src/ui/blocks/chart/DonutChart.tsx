import { t } from "../../i18n";
import { COLORS, readable, TOTAL_FORMAT } from "./shared";

export function Donut({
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
