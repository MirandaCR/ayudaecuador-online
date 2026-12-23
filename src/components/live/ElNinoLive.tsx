import { useState, type ReactNode } from 'react';
import { ArrowRight, CloudLightning, CloudOff, ExternalLink, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLive } from '../../hooks/useLive';
import {
  SEVERITY_LABEL,
  formatAnomaly,
  formatDay,
  formatLocalDay,
  formatNumber,
  formatShortDay,
  rainHeadline,
  riverHeadline,
  riverIndex,
  seaHeadline,
  todayInEcuador,
} from '../../lib/live';
import { formatUpdatedAt } from '../../lib/situation';
import type { AlertSeverity, LiveSection } from '../../types/live';
import ListSkeleton from '../shell/ListSkeleton';
import LineChart from './LineChart';
import RainTable from './RainTable';

interface ElNinoLiveProps {
  onOpenNews: () => void;
  onOpenVerification: () => void;
}

const SEVERITY_TONE: Record<AlertSeverity, string> = {
  extrema: 'bg-[var(--alert-red-soft)] text-[var(--alert-red)]',
  severa: 'bg-[var(--alert-orange-soft)] text-[var(--alert-orange)]',
  moderada: 'bg-[var(--task-inform)] text-[var(--ink-primary)]',
  menor: 'bg-[var(--surface-subtle)] text-[var(--ink-primary)]',
  desconocida: 'bg-[var(--surface-subtle)] text-[var(--ink-primary)]',
};

const percent = (value: number) => `${Math.round(value)} %`;

function DataTable({ head, rows }: { head: [string, string]; rows: [string, string][] }) {
  return (
    <details className="text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-[var(--accent-ink)] hover:underline">
        Ver los datos en tabla
      </summary>
      <div className="max-h-64 overflow-y-auto" tabIndex={0} role="region" aria-label={`Tabla: ${head.join(' y ')}`}>
        <table className="w-full tabular-nums">
          <thead>
            <tr className="text-left text-[var(--ink-muted)]">
              {head.map((name) => (
                <th key={name} scope="col" className="py-1.5 font-semibold">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, value]) => (
              <tr key={name} className="border-t border-[var(--border-hairline)]">
                <td className="py-1.5">{name}</td>
                <td className="py-1.5">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Panel<T>({
  id,
  title,
  fallbackTitle,
  detail,
  section,
  loading,
  source,
  sourceUrl,
  note,
  onRetry,
  className = '',
  children,
}: {
  id: string;
  title: (data: T) => string;
  fallbackTitle: string;
  detail: string;
  section: LiveSection<T> | undefined;
  loading: boolean;
  source: string;
  sourceUrl: string;
  note?: string;
  onRetry: () => void;
  className?: string;
  children: (data: T) => ReactNode;
}) {
  const data = section?.data ?? null;
  return (
    <section
      aria-labelledby={id}
      className={`flex flex-col rounded-2xl bg-[var(--surface-panel)] p-4 sm:p-6 ${className}`}
    >
      <h3 id={id} className="text-xl font-bold leading-tight tracking-tight text-[var(--ink-primary)] sm:text-2xl">
        {data ? title(data) : fallbackTitle}
      </h3>
      <p className="mb-5 mt-1.5 max-w-prose text-sm leading-relaxed text-[var(--ink-secondary)]">{detail}</p>

      <div className="flex-1">
        {data ? (
          children(data)
        ) : loading ? (
          <ListSkeleton label={`Cargando: ${fallbackTitle}`} rows={3} rowClassName="space-y-2 py-3" />
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4 text-sm text-[var(--ink-secondary)]">
            <CloudOff className="size-5 shrink-0" aria-hidden="true" />
            <p className="flex-1">Esta fuente no responde en este momento.</p>
            <Button variant="outline" className="h-11 cursor-pointer px-4" onClick={onRetry}>
              <RefreshCw aria-hidden="true" />
              Reintentar
            </Button>
          </div>
        )}
      </div>

      <p className="mt-4 text-[0.8125rem] leading-relaxed text-[var(--ink-muted)]">
        {section?.status === 'saved' && (
          <strong className="font-semibold text-[var(--alert-orange)]">La fuente no responde; esta es la última copia. </strong>
        )}
        Fuente:{' '}
        <a href={sourceUrl} target="_blank" rel="noreferrer" className="text-[var(--accent-ink)] underline underline-offset-2">
          {source}
          <ExternalLink className="ml-1 inline size-3" aria-hidden="true" />
          <span className="sr-only">(abre en otra pestaña)</span>
        </a>
        {section?.fetchedAt && `, consultada ${formatUpdatedAt(section.fetchedAt)}`}. {note}
      </p>
    </section>
  );
}

export default function ElNinoLive({ onOpenNews, onOpenVerification }: ElNinoLiveProps) {
  const { snapshot, status, savedAt, reload } = useLive();
  const [riverId, setRiverId] = useState('babahoyo');
  const loading = status === 'loading';
  const today = todayInEcuador();
  const retry = () => void reload();

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="text-[clamp(1.75rem,1.4rem+1.5vw,2.5rem)] font-extrabold leading-[1.08] tracking-[-0.025em] text-[var(--ink-primary)]">
            El Niño en vivo
          </h2>
          <p className="mt-2 max-w-prose text-base leading-relaxed text-[var(--ink-secondary)]">
            Avisos, mar, lluvia, ríos y sismos, directo de quien los mide o pronostica.
          </p>
        </div>
        <Button variant="outline" className="h-11 cursor-pointer px-4" onClick={retry}>
          <RefreshCw aria-hidden="true" />
          Actualizar
        </Button>
      </header>

      {(savedAt || (status === 'error' && snapshot)) && (
        <p role="status" className="rounded-xl bg-[var(--alert-orange-soft)] px-4 py-3 text-sm font-medium text-[var(--alert-orange)]">
          Sin conexión con el servidor. Ves datos guardados{savedAt ? ` del ${formatUpdatedAt(savedAt)}` : ''}; pueden haber cambiado.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2 lg:gap-6">
        <Panel
          id="vivo-avisos"
          title={(alerts) =>
            alerts.length > 0 ? 'Avisos vigentes del INAMHI' : 'El INAMHI no tiene avisos vigentes'
          }
          fallbackTitle="Avisos del INAMHI"
          detail="El nivel más grave en cada zona. Dentro de una zona, la intensidad varía según el lugar."
          section={snapshot?.alerts}
          loading={loading}
          source="INAMHI, a través de la OMM"
          sourceUrl="https://severeweather.wmo.int/"
          onRetry={retry}
        >
          {(alerts) => (
            <ul>
              {alerts.map((alert) => (
                <li
                  key={alert.id}
                  className="flex items-start gap-4 border-t border-[var(--border-hairline)] py-3.5 first:border-t-0 first:pt-0"
                >
                  <span className={`grid size-12 shrink-0 place-items-center rounded-full ${SEVERITY_TONE[alert.severity]}`}>
                    <CloudLightning className="size-6" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h4 className="text-base font-semibold leading-snug text-[var(--ink-primary)]">{alert.zone}</h4>
                    <p className="text-sm text-[var(--ink-secondary)]">
                      {alert.title}, hasta el {formatLocalDay(alert.expiresAt)}
                    </p>
                    <p className="text-[0.8125rem] font-semibold text-[var(--ink-secondary)]">{SEVERITY_LABEL[alert.severity]}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          id="vivo-mar"
          title={seaHeadline}
          fallbackTitle="Temperatura del mar"
          detail="Diferencia semanal con el promedio frente a Ecuador y Perú (región Niño 1+2). Un mar más caliente trae más lluvia a la Costa."
          section={snapshot?.sea}
          loading={loading}
          source="NOAA"
          sourceUrl="https://www.cpc.ncep.noaa.gov/data/indices/"
          onRetry={retry}
        >
          {(weeks) => {
            const latest = weeks[weeks.length - 1];
            return (
              <>
                <LineChart
                  points={weeks.map((week) => ({ label: formatShortDay(week.week), value: week.anomaly }))}
                  baseline={0}
                  baselineLabel="normal"
                  format={formatAnomaly}
                  summary={`Diferencia de temperatura del mar en ${weeks.length} semanas. La más reciente, del ${formatDay(latest.week)}, es ${formatAnomaly(latest.anomaly)}.`}
                />
                <p className="mt-3 text-sm text-[var(--ink-secondary)]">
                  Semana del {formatDay(latest.week)}: {formatNumber(latest.temperature)} °C en el agua.
                </p>
                <DataTable
                  head={['Semana', 'Diferencia']}
                  rows={[...weeks].reverse().map((week) => [`${formatDay(week.week)} de ${week.week.slice(0, 4)}`, formatAnomaly(week.anomaly)])}
                />
              </>
            );
          }}
        </Panel>

        <Panel
          id="vivo-lluvia"
          title={(forecast) => rainHeadline(forecast, today)}
          fallbackTitle="Lluvia prevista"
          detail="Milímetros por día. Cuanto más intenso el color, más lluvia."
          section={snapshot?.rain}
          loading={loading}
          source="Open-Meteo"
          sourceUrl="https://open-meteo.com/"
          note="Es un pronóstico de modelo y no reemplaza los avisos del INAMHI."
          onRetry={retry}
        >
          {(forecast) => <RainTable forecast={forecast} />}
        </Panel>

        <Panel
          id="vivo-rios"
          title={(rivers) => riverHeadline(rivers.find((river) => river.id === riverId) ?? rivers[0], today)}
          fallbackTitle="Tendencia de los ríos"
          detail="Caudal estimado frente al promedio de los últimos 30 días, que equivale a 100 %. La línea punteada es pronóstico."
          section={snapshot?.rivers}
          loading={loading}
          source="GloFAS, a través de Open-Meteo"
          sourceUrl="https://open-meteo.com/en/docs/flood-api"
          note="Es una estimación de modelo, no una medición en el río. No sirve para decidir si cruzar o evacuar."
          onRetry={retry}
        >
          {(rivers) => {
            const river = rivers.find((item) => item.id === riverId) ?? rivers[0];
            const { points, todayAt } = riverIndex(river, today);
            return (
              <>
                <div role="group" aria-label="Elegir río" className="mb-3 flex flex-wrap gap-2">
                  {rivers.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={item.id === river.id}
                      onClick={() => setRiverId(item.id)}
                      className={`min-h-11 cursor-pointer rounded-full px-4 text-sm font-semibold ${
                        item.id === river.id
                          ? 'bg-[var(--accent)] text-[var(--primary-foreground)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--ink-primary)] hover:bg-[var(--accent-soft-strong)]'
                      }`}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
                <LineChart
                  points={points.map((point) => ({ label: formatShortDay(point.date), value: point.index }))}
                  baseline={100}
                  baselineLabel="promedio"
                  observedUntil={todayAt}
                  format={percent}
                  summary={`${riverHeadline(river, today)}. Hoy está en ${percent(points[todayAt]?.index ?? 0)} del promedio de los últimos 30 días.`}
                />
                <DataTable
                  head={['Día', 'Frente al promedio']}
                  rows={points.map((point) => [
                    `${formatDay(point.date)}${point.date > today ? ' (pronóstico)' : ''}`,
                    percent(point.index),
                  ])}
                />
              </>
            );
          }}
        </Panel>

        <Panel
          id="vivo-sismos"
          title={(quakes) =>
            quakes.length === 0
              ? 'Sin sismos de magnitud 4 o más en 30 días'
              : quakes.length === 1
                ? 'Un sismo de magnitud 4 o más en 30 días'
                : `${quakes.length} sismos de magnitud 4 o más en 30 días`
          }
          fallbackTitle="Sismos recientes"
          detail="En Ecuador y zonas cercanas de Colombia y Perú."
          section={snapshot?.quakes}
          loading={loading}
          source="USGS"
          sourceUrl="https://earthquake.usgs.gov/"
          note="La fuente nacional es el Instituto Geofísico de la EPN."
          onRetry={retry}
        >
          {(quakes) => (
            <>
            <ul>
              {quakes.slice(0, 5).map((quake) => (
                <li key={quake.id} className="flex items-center gap-4 border-t border-[var(--border-hairline)] py-3 first:border-t-0 first:pt-0">
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[var(--alert-orange-soft)] text-base font-extrabold tabular-nums text-[var(--alert-orange)]">
                    {quake.magnitude.toFixed(1).replace('.', ',')}
                  </span>
                  <div className="min-w-0">
                    <a
                      href={quake.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-base font-semibold leading-snug text-[var(--ink-primary)] hover:underline"
                    >
                      {quake.place}
                    </a>
                    <p className="text-sm text-[var(--ink-secondary)]">
                      {formatUpdatedAt(quake.at)}
                      {quake.depthKm !== null && `, a ${quake.depthKm} km de profundidad`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            {quakes.length > 5 && <p className="text-sm text-[var(--ink-secondary)]">Se muestran los 5 más recientes.</p>}
            </>
          )}
        </Panel>

        <section
          aria-labelledby="vivo-mas"
          className="flex flex-col justify-center gap-4 rounded-2xl bg-[var(--task-help)] p-5 text-[var(--ink-primary)] sm:p-7"
        >
          <h3 id="vivo-mas" className="text-xl font-bold leading-tight tracking-tight sm:text-2xl">
            ¿Te llegó una noticia por redes?
          </h3>
          <p className="max-w-prose text-base leading-relaxed">
            Compárala con los comunicados oficiales antes de compartirla. Si tienes dudas, pide que la verifiquen.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Button className="h-12 cursor-pointer px-5 text-[0.9375rem]" onClick={onOpenNews}>
              Ver noticias oficiales
              <ArrowRight aria-hidden="true" />
            </Button>
            <Button variant="outline" className="h-12 cursor-pointer px-5 text-[0.9375rem]" onClick={onOpenVerification}>
              Verificar información
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
