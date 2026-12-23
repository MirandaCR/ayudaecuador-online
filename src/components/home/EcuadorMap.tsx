import { useMemo } from 'react';
import {
  ECUADOR_MAP_VIEWBOX,
  GALAPAGOS_INSET,
  PROVINCE_SHAPES,
  focusProvince,
  projectLatLng,
} from '../../data/ecuadorProvinces';
import { normalizeText } from '../../lib/situation';
import type { EmergencyAlertLevel } from '../../types/sitedeck';

export interface MapPoint {
  id: string;
  latitude: number;
  longitude: number;
  /** Atenúa el marcador cuando el mapa está acercado a otra provincia. */
  province?: string;
}

interface EcuadorMapProps {
  points: MapPoint[];
  roads?: MapPoint[];
  /** Nivel de alerta más alto por provincia, con la clave de `normalizeText`. */
  alertLevels?: Map<string, EmergencyAlertLevel>;
  selectedProvince?: string;
  onSelectProvince?: (province: string) => void;
  summary: string;
  className?: string;
}

const LEVEL_FILL: Partial<Record<EmergencyAlertLevel, string>> = {
  roja: 'var(--alert-red-map)',
  naranja: 'var(--alert-orange-map)',
  amarilla: 'var(--alert-orange-map)',
};

const ZOOM_CLASS = 'transition-[transform,opacity] duration-900 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none';

function LegendItem({ swatch, children }: { swatch: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="inline-flex items-center gap-2">
      <span className="inline-flex size-4 shrink-0 items-center justify-center" aria-hidden="true">
        {swatch}
      </span>
      {children}
    </li>
  );
}

/**
 * Mapa de Ecuador dibujado en SVG: no pide clave, no descarga teselas y funciona sin señal.
 * El ratón y el toque son un atajo; cada pantalla ofrece el mismo filtro con un control nativo.
 * Al elegir una provincia el mapa se acerca a ella; los marcadores conservan su tamaño en pantalla.
 */
export default function EcuadorMap({
  points,
  roads,
  alertLevels,
  selectedProvince = '',
  onSelectProvince,
  summary,
  className = '',
}: EcuadorMapProps) {
  const place = (items: MapPoint[]) =>
    items.flatMap((item) => {
      const pos = projectLatLng(item.latitude, item.longitude);
      return pos ? [{ ...item, ...pos }] : [];
    });
  const placedPoints = useMemo(() => place(points), [points]);
  const placedRoads = useMemo(() => place(roads ?? []), [roads]);

  const selectedShape = PROVINCE_SHAPES.find((shape) => shape.name === selectedProvince);
  const focus = useMemo(() => focusProvince(selectedProvince), [selectedProvince]);
  const fade = (point: MapPoint) =>
    selectedShape && point.province && !normalizeText(point.province).includes(normalizeText(selectedShape.name))
      ? 'opacity-30'
      : '';
  const markerStyle = { transform: `scale(${1 / focus.scale})` };

  return (
    <figure className={`m-0 ${className}`}>
      <svg
        viewBox={`0 0 ${ECUADOR_MAP_VIEWBOX.width} ${ECUADOR_MAP_VIEWBOX.height}`}
        role="img"
        aria-label={summary}
        className="block h-auto w-full select-none rounded-2xl bg-[var(--surface-panel)]"
      >
        <g
          className={ZOOM_CLASS}
          style={{ transform: `translate(${focus.x}px, ${focus.y}px) scale(${focus.scale})` }}
        >
          <rect
            {...GALAPAGOS_INSET}
            rx={8}
            fill="transparent"
            stroke="var(--border-strong)"
            vectorEffect="non-scaling-stroke"
            className={`${ZOOM_CLASS} ${selectedShape ? 'opacity-0' : ''} ${onSelectProvince ? 'cursor-pointer' : ''}`}
            onClick={() => onSelectProvince?.(selectedProvince === 'Galápagos' ? '' : 'Galápagos')}
          />
          <g strokeLinejoin="round">
            {PROVINCE_SHAPES.map((shape) => {
              const level = alertLevels?.get(normalizeText(shape.name));
              const dimmed = selectedShape && shape !== selectedShape;
              return (
                <path
                  key={shape.name}
                  d={shape.d}
                  fillRule="evenodd"
                  fill={(level && LEVEL_FILL[level]) || 'var(--map-land)'}
                  stroke="var(--surface-panel)"
                  strokeWidth={1.25}
                  vectorEffect="non-scaling-stroke"
                  className={`transition-[filter,opacity] duration-500 ${dimmed ? 'opacity-35' : ''} ${
                    onSelectProvince ? 'cursor-pointer hover:brightness-95' : ''
                  }`}
                  onClick={() => onSelectProvince?.(shape.name === selectedProvince ? '' : shape.name)}
                >
                  <title>{shape.name}</title>
                </path>
              );
            })}
          </g>

          {selectedShape && (
            <path
              d={selectedShape.d}
              fill="none"
              stroke="var(--ink-primary)"
              strokeWidth={2.5}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className="pointer-events-none"
            />
          )}

          <g className="pointer-events-none">
            {placedPoints.map((point) => (
              <g key={point.id} transform={`translate(${point.x} ${point.y})`}>
                <circle
                  r={selectedShape ? 9 : 5}
                  fill="var(--accent)"
                  stroke="var(--surface-elevated)"
                  strokeWidth={selectedShape ? 2.5 : 1.5}
                  className={`${ZOOM_CLASS} ${fade(point)}`}
                  style={markerStyle}
                />
              </g>
            ))}
          </g>

          <g className="pointer-events-none">
            {placedRoads.map((road) => (
              <g key={road.id} transform={`translate(${road.x} ${road.y})`}>
                <g className={`${ZOOM_CLASS} ${fade(road)}`} style={markerStyle}>
                  <g transform={selectedShape ? 'scale(1.6)' : undefined}>
                    <path
                      d="M0-13 13 11H-13z"
                      fill="var(--alert-red)"
                      stroke="var(--surface-elevated)"
                      strokeWidth={2.5}
                      strokeLinejoin="round"
                    />
                    <path d="M0-4v6M0 6v.5" stroke="var(--surface-elevated)" strokeWidth={3} strokeLinecap="round" />
                  </g>
                </g>
              </g>
            ))}
          </g>
        </g>
      </svg>

      <figcaption>
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5 pt-3 text-[0.8125rem] text-[var(--ink-secondary)]">
          <LegendItem swatch={<span className="size-2.5 rounded-full bg-[var(--accent)]" />}>Punto de donación</LegendItem>
          {roads && (
            <LegendItem swatch={<svg viewBox="0 0 16 14" className="w-4"><path d="M8 0 16 14H0z" fill="var(--alert-red)" /></svg>}>
              Vía o puente afectado (ubicación aproximada)
            </LegendItem>
          )}
          {alertLevels && (
            <>
              <LegendItem swatch={<span className="size-3.5 rounded-[3px] bg-[var(--alert-red-map)]" />}>Alerta roja</LegendItem>
              <LegendItem swatch={<span className="size-3.5 rounded-[3px] bg-[var(--alert-orange-map)]" />}>
                Alerta naranja o amarilla
              </LegendItem>
            </>
          )}
        </ul>
      </figcaption>
    </figure>
  );
}
