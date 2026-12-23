import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, ExternalLink, Search } from 'lucide-react';
import { CHIP, FIELD } from '../lib/formStyles';
import Pictogram, { type PictogramName } from './illustrations/Pictogram';
import ListSkeleton from './shell/ListSkeleton';
import Notice from './shell/Notice';
import PageIntro from './shell/PageIntro';

interface TimelineItem {
  id: string;
  category:
    | 'acopio'
    | 'albergue'
    | 'necesidad'
    | 'organizacion'
    | 'alerta'
    | 'via'
    | 'actividad_voluntaria';
  title: string;
  summary: string;
  province: string;
  city: string;
  address_or_ref: string | null;
  public_contact: string | null;
  operating_hours: string | null;
  items_or_capacity: string | null;
  confidence: 'alta' | 'media' | 'baja';
  verification_status: 'verificado_oficial' | 'reportado_medio' | 'por_confirmar';
  needs_verification: boolean;
  verification_note: string | null;
  alternate_route: string | null;
  source_name: string;
  source_uri: string;
  published_at: string;
}

interface TimelineResponse {
  cutoff_utc5: string;
  summary: {
    total_records: number;
    acopios_y_albergues: number;
    necesidades: number;
    organizaciones: number;
    alertas_y_vias: number;
    casos_protegidos_fase_2: number;
    por_confirmar: number;
    provincias: number;
    corte_utc5: string;
  };
  count: number;
  items: TimelineItem[];
}

const CATEGORY_META: Record<TimelineItem['category'], { label: string; picture: PictogramName }> = {
  acopio: { label: 'Acopio', picture: 'donacion' },
  albergue: { label: 'Albergue', picture: 'apoyo' },
  necesidad: { label: 'Necesidad', picture: 'agua' },
  organizacion: { label: 'Organización', picture: 'apoyo' },
  alerta: { label: 'Alerta', picture: 'megafono' },
  via: { label: 'Vía', picture: 'via' },
  actividad_voluntaria: { label: 'Voluntariado', picture: 'camioneta' },
};

function formatDayHeading(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Fecha por confirmar';
  return new Intl.DateTimeFormat('es-EC', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Guayaquil',
  }).format(d);
}

function formatHourUtc5(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return new Intl.DateTimeFormat('es-EC', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Guayaquil',
  }).format(d);
}

function formatDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'unknown';
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'America/Guayaquil',
  }).format(d);
}

export function ActivityTimelineHub() {
  const [data, setData] = useState<TimelineResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [province, setProvince] = useState('');
  const [category, setCategory] = useState('');
  const [onlyVerify, setOnlyVerify] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch('/api/v1/timeline')
      .then((res) => {
        if (!res.ok) throw new Error('No se pudo cargar la línea de tiempo.');
        return res.json();
      })
      .then((json: TimelineResponse) => {
        if (active) setData(json);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Error de red.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const provinces = useMemo(() => {
    const set = new Set<string>();
    for (const item of data?.items || []) set.add(item.province);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.items || []).filter((item) => {
      if (province && item.province !== province) return false;
      if (category && item.category !== category) return false;
      if (onlyVerify && !item.needs_verification) return false;
      if (q) {
        const hay = `${item.id} ${item.title} ${item.summary} ${item.province} ${item.city} ${item.address_or_ref || ''} ${item.source_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, query, province, category, onlyVerify]);

  const groupedByDay = useMemo(() => {
    const map = new Map<string, { heading: string; items: TimelineItem[] }>();
    for (const item of filtered) {
      const key = formatDayKey(item.published_at);
      if (!map.has(key)) {
        map.set(key, { heading: formatDayHeading(item.published_at), items: [] });
      }
      map.get(key)!.items.push(item);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  return (
    <section className="space-y-6">
      <PageIntro title="Qué ha pasado, día por día" picture="monitoreo">
        Alertas, vías, centros y necesidades en orden de llegada.
        {data?.summary?.corte_utc5 && ` Datos hasta: ${data.summary.corte_utc5}.`}
      </PageIntro>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_1fr_1fr]">
        <label className="relative block sm:col-span-2 lg:col-span-1">
          <span className="sr-only">Buscar en la línea de tiempo</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-[var(--accent)]" aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ciudad, vía o centro" className={`${FIELD} pl-11`} />
        </label>
        <select value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Provincia" className={FIELD}>
          <option value="">Todas las provincias</option>
          {provinces.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Tipo" className={FIELD}>
          <option value="">Todo tipo</option>
          {Object.entries(CATEGORY_META).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
      </div>
      <label className={CHIP}>
        <input type="checkbox" className="sr-only" checked={onlyVerify} onChange={(e) => setOnlyVerify(e.target.checked)} />
        Ver solo lo que falta confirmar
      </label>

      {loading && groupedByDay.length === 0 && (
        <ListSkeleton
          label="Cargando cronología de eventos"
          rows={4}
          className="space-y-3 pl-4 sm:pl-6"
          rowClassName="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-4 space-y-2.5"
        />
      )}

      {error && <Notice tone="error">{error}</Notice>}

      {!loading && !error && groupedByDay.length === 0 && (
        <div className="text-base text-[var(--ink-secondary)]">
          No hay nada con esa búsqueda.
        </div>
      )}

      <div className="space-y-8">
        {groupedByDay.map(([dayKey, group]) => (
          <div key={dayKey} className="space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
              <h3 className="inline-flex items-center gap-2 text-lg font-bold text-[var(--ink-primary)]">
                <CalendarClock className="w-4 h-4 text-[var(--accent)]" />
                <span className="inline-block first-letter:uppercase">{group.heading}</span>
              </h3>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {group.items.length} {group.items.length === 1 ? 'evento' : 'eventos'}
              </span>
            </div>

            <ol className="relative space-y-3 pl-4 sm:pl-6 before:absolute before:left-[7px] sm:before:left-[9px] before:top-2 before:bottom-2 before:w-px before:bg-[var(--border-hairline)]">
              {group.items.map((item) => {
                const cat = CATEGORY_META[item.category];
                return (
                  <li key={item.id} className="relative">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[13px] sm:-left-[19px] top-4 h-2.5 w-2.5 rounded-full border-2 border-[var(--surface-canvas)] bg-[var(--accent)]"
                    />
                      <article className="flex gap-4 rounded-2xl bg-[var(--surface-panel)] p-5">
                        <Pictogram name={cat.picture} className="hidden size-14 shrink-0 sm:block" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-[var(--ink-secondary)]">
                            <time dateTime={item.published_at} className="tabular-nums">{formatHourUtc5(item.published_at)}</time>{' '}
                            <strong className="text-[var(--ink-primary)]">{cat.label}</strong>.{' '}
                            {item.needs_verification
                              ? <strong className="text-[var(--alert-orange)]">Falta confirmar</strong>
                              : item.verification_status === 'verificado_oficial'
                                ? <strong className="text-[var(--accent-ink)]">Fuente oficial</strong>
                                : 'Reportado por un medio'}
                          </p>
                          <h4 className="mt-1 text-lg font-bold leading-snug text-[var(--ink-primary)]">{item.title}</h4>
                          <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
                            {item.city}, {item.province}
                            {item.address_or_ref ? `. ${item.address_or_ref}` : ''}
                          </p>
                          <p className="mt-2 max-w-prose text-base leading-relaxed text-[var(--ink-secondary)]">{item.summary}</p>
                          {[item.items_or_capacity, item.operating_hours, item.public_contact && `Contacto: ${item.public_contact}`, item.alternate_route && `Ruta alterna: ${item.alternate_route}`]
                            .filter(Boolean)
                            .map((line) => (
                              <p key={line} className="mt-1 text-base font-medium text-[var(--ink-primary)]">{line}</p>
                            ))}
                          {item.verification_note && (
                            <p className="mt-2 max-w-prose text-sm font-semibold leading-relaxed text-[var(--alert-orange)]">{item.verification_note}</p>
                          )}
                          <p className="mt-2 flex flex-wrap items-center gap-x-4 text-sm text-[var(--ink-secondary)]">
                            Fuente: {item.source_name}
                            {item.source_uri && (
                              <a
                                href={item.source_uri}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Ver publicación: ${item.title}`}
                                className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-[var(--accent-ink)] underline underline-offset-4"
                              >
                                Ver publicación
                                <ExternalLink className="size-3.5" aria-hidden="true" />
                              </a>
                            )}
                          </p>
                        </div>
                    </article>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}
