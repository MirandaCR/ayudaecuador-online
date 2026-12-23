import { useEffect, useRef, useState } from 'react';

export interface ChartPoint {
  label: string;
  value: number;
}

interface LineChartProps {
  points: ChartPoint[];
  /** Resumen para quien no ve el gráfico; los valores van en la tabla que lo acompaña. */
  summary: string;
  format: (value: number) => string;
  /** Valor de referencia: se dibuja como línea base y desde ahí nace el relleno. */
  baseline: number;
  baselineLabel?: string;
  /** Último punto observado; lo que sigue se dibuja punteado como pronóstico. */
  observedUntil?: number;
  height?: number;
}

const PAD = { top: 26, right: 62, bottom: 28, left: 46 };

function niceStep(span: number): number {
  const raw = span / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((n) => n * power).find((step) => step >= raw) ?? raw;
}

export default function LineChart({
  points,
  summary,
  format,
  baseline,
  baselineLabel,
  observedUntil = points.length - 1,
  height = 230,
}: LineChartProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => setWidth(Math.max(240, box.clientWidth)));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  if (points.length < 2) return null;

  const values = [...points.map((point) => point.value), baseline];
  const step = niceStep(Math.max(...values) - Math.min(...values) || 1);
  const low = Math.floor(Math.min(...values) / step) * step;
  const high = Math.ceil(Math.max(...values) / step) * step;
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step);

  const plotWidth = width - PAD.left - PAD.right;
  const plotBottom = height - PAD.bottom;
  const x = (index: number) => PAD.left + (index * plotWidth) / (points.length - 1);
  const y = (value: number) => PAD.top + ((high - value) * (plotBottom - PAD.top)) / (high - low);
  const path = (from: number, to: number) =>
    points
      .slice(from, to + 1)
      .map((point, i) => `${i ? 'L' : 'M'}${x(from + i).toFixed(1)} ${y(point.value).toFixed(1)}`)
      .join('');

  const last = points.length - 1;
  const forecast = observedUntil < last;
  const labelled = [0, Math.round(last / 3), Math.round((last * 2) / 3), last];
  const active = hover ?? null;
  const tipWidth = 158;

  return (
    <div ref={boxRef} className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label={summary}
        className="block max-w-full touch-pan-y select-none overflow-visible text-xs"
        onPointerMove={(event) => {
          const left = event.currentTarget.getBoundingClientRect().left;
          const index = Math.round(((event.clientX - left - PAD.left) / plotWidth) * last);
          setHover(Math.max(0, Math.min(last, index)));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <path d={`M${PAD.left} ${y(tick)}H${width - PAD.right}`} stroke="var(--border-hairline)" />
            <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" fill="var(--ink-muted)">
              {format(tick)}
            </text>
          </g>
        ))}
        <path d={`${path(0, observedUntil)}L${x(observedUntil)} ${y(baseline)}L${x(0)} ${y(baseline)}Z`} fill="var(--water)" opacity="0.16" />
        <path d={`M${PAD.left} ${y(baseline)}H${width - PAD.right}`} stroke="var(--ink-muted)" strokeWidth="1.5" />
        {baselineLabel && (
          <text x={width - PAD.right + 8} y={y(baseline) + 4} fill="var(--ink-muted)">
            {baselineLabel}
          </text>
        )}
        <path d={path(0, observedUntil)} fill="none" stroke="var(--water)" strokeWidth="2.5" strokeLinejoin="round" />
        {forecast && (
          <>
            <path
              d={path(observedUntil, last)}
              fill="none"
              stroke="var(--water)"
              strokeWidth="2.5"
              strokeDasharray="1 6"
              strokeLinecap="round"
            />
            <path d={`M${x(observedUntil)} ${PAD.top - 6}V${plotBottom}`} stroke="var(--ink-muted)" strokeDasharray="3 4" />
            <text x={x(observedUntil)} y={PAD.top - 12} textAnchor="middle" fill="var(--ink-secondary)" className="font-semibold">
              hoy
            </text>
          </>
        )}
        {!forecast && (
          <>
            <circle cx={x(last)} cy={y(points[last].value)} r="5" fill="var(--water)" stroke="var(--surface-panel)" strokeWidth="2" />
            <text x={x(last) + 10} y={y(points[last].value) + 5} fill="var(--ink-primary)" className="text-base font-extrabold">
              {format(points[last].value)}
            </text>
          </>
        )}
        {labelled.map((index, i) => (
          <text
            key={index}
            x={x(index)}
            y={height - 6}
            textAnchor={i === 0 ? 'start' : 'middle'}
            fill="var(--ink-muted)"
          >
            {points[index].label}
          </text>
        ))}
        {active !== null && (
          <g pointerEvents="none">
            <path d={`M${x(active)} ${PAD.top}V${plotBottom}`} stroke="var(--ink-primary)" />
            <circle cx={x(active)} cy={y(points[active].value)} r="5" fill="var(--water)" stroke="var(--surface-panel)" strokeWidth="2" />
            <g transform={`translate(${Math.max(2, Math.min(width - tipWidth - 2, x(active) - tipWidth / 2))} ${plotBottom - 32})`}>
              <rect width={tipWidth} height="27" rx="7" fill="var(--ink-primary)" />
              <text x={tipWidth / 2} y="18" textAnchor="middle" fill="var(--surface-canvas)" className="text-[0.8125rem] font-semibold">
                {points[active].label}: {format(points[active].value)}
              </text>
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
