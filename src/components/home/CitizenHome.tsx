import { useMemo, useRef } from 'react';
import { AlertTriangle, ArrowRight, BellRing, CloudLightning, LocateFixed, MapPin, Package, Thermometer, ZoomOut, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLive } from '../../hooks/useLive';
import { useNearMe } from '../../hooks/useNearMe';
import { useSituation } from '../../hooks/useSituation';
import { SUPPLIES, deliveryPoints } from '../../lib/donation';
import { alertsForProvince, formatAnomaly, formatLocalDay } from '../../lib/live';
import { filterByProvince, normalizeText } from '../../lib/situation';
import {
  ECUADOR_PROVINCES,
  type EmergencyAlertLevel,
  type NeedCategory,
  type PreviewCenter,
} from '../../types/sitedeck';
import Pictogram, { type PictogramName } from '../illustrations/Pictogram';
import RiverScene from '../illustrations/RiverScene';
import { SkeletonLine } from '../shell/ListSkeleton';
import EcuadorMap from './EcuadorMap';
import { AlertList, PointList, RoadList } from './SituationLists';

interface CitizenHomeProps {
  centers: PreviewCenter[];
  province: string;
  onProvinceChange: (province: string) => void;
  onHelp: () => void;
  onDonateCategory: (category: NeedCategory) => void;
  onReport: () => void;
  onOpenLive: () => void;
  onOpenCenters: () => void;
  onOpenInfra: (tab: 'roads' | 'news') => void;
  onFocusCenter: (slug: string) => void;
}

const POINTS_PREVIEW = 6;
const LEVEL_ORDER: EmergencyAlertLevel[] = ['roja', 'naranja', 'amarilla', 'blanca', 'informativa'];

const LEVEL_BANNER: Partial<Record<EmergencyAlertLevel, { label: string; className: string }>> = {
  roja: { label: 'Alerta roja', className: 'bg-[var(--alert-red-soft)] text-[var(--alert-red)]' },
  naranja: { label: 'Alerta naranja', className: 'bg-[var(--alert-orange-soft)] text-[var(--alert-orange)]' },
  amarilla: { label: 'Alerta amarilla', className: 'bg-[var(--alert-orange-soft)] text-[var(--alert-orange)]' },
};

/** Lleva la vista y el foco del teclado o del lector de pantalla a la sección. */
function goToSection(id: string) {
  const section = document.getElementById(id);
  section?.focus({ preventScroll: true });
  section?.scrollIntoView({ block: 'start' });
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

export default function CitizenHome({
  centers,
  province,
  onProvinceChange,
  onHelp,
  onDonateCategory,
  onReport,
  onOpenLive,
  onOpenCenters,
  onOpenInfra,
  onFocusCenter,
}: CitizenHomeProps) {
  const { alerts, roads, reload } = useSituation();
  const { snapshot: live } = useLive();
  const { position, locating, error: locationError, locate, reset: resetLocation } = useNearMe(() => {
    onProvinceChange('');
    window.requestAnimationFrame(() => goToSection('puntos'));
  });
  /** Con el teclado la lista cambia en cada flecha: solo se baja al mapa si se eligió tocando. */
  const pickedByPointer = useRef(false);
  const mapRef = useRef<HTMLDivElement>(null);

  const openCenters = useMemo(
    () => centers.filter((center) => center.operational_status !== 'cerrado_temporal'),
    [centers]
  );
  const visibleAlerts = filterByProvince(alerts.items, province);
  const visibleRoads = filterByProvince(roads.items, province);

  const listed = useMemo(() => deliveryPoints(centers, [], province, position), [centers, province, position]);

  const alertLevels = useMemo(() => {
    const levels = new Map<string, EmergencyAlertLevel>();
    for (const alert of alerts.items) {
      for (const name of alert.provinces) {
        const key = normalizeText(name);
        const current = levels.get(key);
        if (!current || LEVEL_ORDER.indexOf(alert.level) < LEVEL_ORDER.indexOf(current)) {
          levels.set(key, alert.level);
        }
      }
    }
    return levels;
  }, [alerts.items]);

  const mapPoints = useMemo(
    () => openCenters.map((c) => ({ id: c.slug, latitude: c.latitude, longitude: c.longitude, province: c.province })),
    [openCenters]
  );
  const mapRoads = useMemo(
    () => roads.items.map((r) => ({ id: r.id, latitude: r.latitude, longitude: r.longitude, province: r.province })),
    [roads.items]
  );

  const centersByProvince = useMemo(() => {
    const counts = new Map<string, number>();
    for (const center of openCenters) {
      const key = normalizeText(center.province);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [openCenters]);

  const selectProvince = (next: string) => {
    resetLocation();
    onProvinceChange(next);
  };

  const showOnMap = () => {
    const still =
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.dataset.motion === 'reduced';
    mapRef.current?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
  };

  const place = province || 'Ecuador';
  const counts = [
    { href: '#alertas', id: 'alertas', feed: alerts, value: visibleAlerts.length, one: 'alerta activa', many: 'alertas activas', icon: BellRing, tone: 'bg-[var(--alert-orange-soft)] text-[var(--alert-orange)]' },
    { href: '#vias', id: 'vias', feed: roads, value: visibleRoads.length, one: 'vía afectada', many: 'vías afectadas', icon: AlertTriangle, tone: 'bg-[var(--alert-red-soft)] text-[var(--alert-red)]' },
    { href: '#puntos', id: 'puntos', feed: null, value: listed.length, one: 'punto de donación', many: 'puntos de donación', icon: Package, tone: 'bg-[var(--accent-soft)] text-[var(--accent)]' },
  ].map(({ feed, ...item }) => ({
    ...item,
    waiting: feed?.status === 'loading' && feed.items.length === 0,
    missing: feed?.status === 'error' && feed.items.length === 0,
  }));
  const showPoints = Boolean(province || position);
  const topAlert = visibleAlerts[0];
  const levelBanner = topAlert && LEVEL_BANNER[topAlert.level];
  // Un aviso meteorológico vigente manda; si no hay, la alerta más grave de la provincia.
  const weather = alertsForProvince(live?.alerts.data ?? [], province).find(
    (alert) => alert.severity === 'extrema' || alert.severity === 'severa'
  );
  const banner = weather
    ? {
        icon: CloudLightning,
        label: 'Aviso del INAMHI',
        text: `${weather.title.toLocaleLowerCase('es')} en ${weather.zone}, hasta el ${formatLocalDay(weather.expiresAt)}`,
        className: LEVEL_BANNER.naranja!.className,
        onSelect: onOpenLive,
      }
    : levelBanner && {
        icon: BellRing,
        label: levelBanner.label,
        text: topAlert.title,
        className: levelBanner.className,
        onSelect: () => goToSection('alertas'),
      };
  const sea = live?.sea.data?.at(-1);

  const tasks: { title: string; detail: string; picture: PictogramName; tone: string; onSelect: () => void }[] = [
    {
      title: 'Necesito ayuda',
      detail: 'Reporta una necesidad o un peligro',
      picture: 'salvavidas',
      tone: 'bg-[var(--task-need)]',
      onSelect: onReport,
    },
    {
      title: 'Quiero ayudar',
      detail: 'Dona insumos o sé voluntario',
      picture: 'donacion',
      tone: 'bg-[var(--task-help)]',
      onSelect: onHelp,
    },
    {
      title: 'Quiero informarme',
      detail: 'Lluvia, mar, ríos y sismos en vivo',
      picture: 'monitoreo',
      tone: 'bg-[var(--task-inform)]',
      onSelect: onOpenLive,
    },
  ];

  return (
    <div className="space-y-12 sm:space-y-14">
      <section aria-labelledby="home-title">
        <div className="overflow-hidden rounded-2xl bg-[var(--scene-water-deep)]">
          {banner && (
            <button
              type="button"
              onClick={banner.onSelect}
              className={`flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-5 py-2.5 text-left text-sm hover:underline sm:px-8 ${banner.className}`}
            >
              <banner.icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="line-clamp-2">
                <strong className="font-bold">{banner.label}:</strong>{' '}
                <span className="font-medium text-[var(--ink-primary)]">{banner.text}</span>
              </span>
            </button>
          )}
          <div className="relative isolate px-5 pb-[24.5rem] pt-7 text-[var(--scene-ink)] sm:px-8 md:pb-56 md:pt-10">
            <RiverScene className="absolute inset-x-0 top-0 -z-10 h-[calc(100%-17rem)] w-full md:h-full" />
            <h2
              id="home-title"
              className="max-w-[17ch] text-[clamp(1.875rem,1.3rem+2.4vw,3.25rem)] font-extrabold leading-[1.05] tracking-[-0.03em]"
            >
              Qué pasa en tu provincia y cómo ayudar
            </h2>
            <p className="mt-3 max-w-[44ch] text-pretty text-base font-medium leading-relaxed sm:text-[1.0625rem]">
              Alertas, vías y puntos de donación con su fuente. Si hay vidas en riesgo, llama al 911.
            </p>

            <div className="mt-5 flex max-w-lg gap-2">
              <label className="relative block min-w-0 flex-1">
                <span className="sr-only">Provincia</span>
                <MapPin
                  className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-[var(--accent)]"
                  aria-hidden="true"
                />
                <select
                  id="home-province"
                  value={province}
                  onPointerDown={() => {
                    pickedByPointer.current = true;
                  }}
                  onKeyDown={() => {
                    pickedByPointer.current = false;
                  }}
                  onChange={(event) => {
                    selectProvince(event.target.value);
                    if (event.target.value && pickedByPointer.current) showOnMap();
                  }}
                  className="h-13 w-full cursor-pointer rounded-xl border border-transparent bg-[var(--surface-elevated)] pl-11 pr-3 text-base font-semibold text-[var(--ink-primary)] shadow-[var(--nb-shadow-md)]"
                >
                  <option value="">Todo Ecuador</option>
                  {ECUADOR_PROVINCES.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                className="h-13 cursor-pointer rounded-xl px-4 text-[0.9375rem] font-semibold shadow-[var(--nb-shadow-md)]"
                aria-describedby="home-location-note"
                disabled={locating}
                onClick={locate}
              >
                <LocateFixed aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">{locating ? 'Buscando…' : 'Cerca de mí'}</span>
              </Button>
            </div>
            <p
              id="home-location-note"
              role="status"
              className={
                locationError
                  ? 'mt-2 w-fit rounded-lg bg-[var(--surface-elevated)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)]'
                  : 'sr-only'
              }
            >
              {locationError || 'Tu ubicación se usa solo en este dispositivo.'}
            </p>
          </div>
        </div>

        <ul className="relative -mt-[19rem] grid gap-2.5 px-3 sm:px-6 md:-mt-20 md:grid-cols-3 md:gap-4">
          {tasks.map((task) => (
            <li key={task.title}>
              <button
                type="button"
                onClick={task.onSelect}
                className={`group flex h-full min-h-22 w-full cursor-pointer items-center gap-4 rounded-2xl p-3.5 text-left text-[var(--ink-primary)] shadow-[var(--nb-shadow-lg)] transition-transform hover:-translate-y-0.5 motion-reduce:transform-none md:p-5 ${task.tone}`}
              >
                <Pictogram name={task.picture} className="size-15 shrink-0 lg:size-18" />
                <span>
                  <span className="block text-lg font-bold leading-tight tracking-tight group-hover:underline">
                    {task.title}
                  </span>
                  <span className="mt-1 block text-sm leading-snug">{task.detail}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="situacion-title"
        className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]"
      >
        <div ref={mapRef} className="relative mx-auto w-full max-w-[36rem] scroll-mt-20">
          <EcuadorMap
            points={mapPoints}
            roads={mapRoads}
            alertLevels={alertLevels}
            selectedProvince={province}
            onSelectProvince={selectProvince}
            summary={`Mapa de Ecuador con ${mapPoints.length} puntos de donación y ${mapRoads.length} vías o puentes afectados. Usa la lista de provincias para filtrar.`}
          />
          {province && (
            <Button
              variant="outline"
              className="absolute right-3 top-3 h-11 cursor-pointer rounded-xl px-3.5 shadow-[var(--nb-shadow-md)]"
              onClick={() => selectProvince('')}
            >
              <ZoomOut aria-hidden="true" />
              Ver todo Ecuador
            </Button>
          )}
        </div>

        <div className="space-y-8">
          <div>
            <h3
              id="situacion-title"
              className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-[1.75rem]"
            >
              {province ? `Ahora en ${province}` : 'Ahora en Ecuador'}
            </h3>
            <p className="mt-1 text-sm text-[var(--ink-secondary)]">
              {province ? 'Toca otra provincia para moverte por el mapa.' : 'Toca una provincia para acercarte.'}
            </p>
            <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5" aria-label={`Resumen de ${place}`}>
              {counts.map((item) => {
                const Icon: LucideIcon = item.icon;
                return (
                  <li key={item.id}>
                    <a
                      href={item.href}
                      onClick={(event) => {
                        event.preventDefault();
                        goToSection(item.id);
                      }}
                      className="group flex items-center gap-3 rounded-lg"
                    >
                      <span className={`grid size-12 shrink-0 place-items-center rounded-full ${item.tone}`}>
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block text-3xl font-extrabold leading-none tabular-nums tracking-tight text-[var(--ink-primary)]">
                          {item.waiting ? <SkeletonLine width="w-8" /> : item.missing ? '–' : item.value}
                        </span>
                        <span className="mt-1 block text-[0.8125rem] leading-tight text-[var(--ink-secondary)] group-hover:underline">
                          {item.missing ? `${item.many}: sin datos` : item.waiting ? item.many : plural(item.value, item.one, item.many)}
                        </span>
                      </span>
                    </a>
                  </li>
                );
              })}
              {sea && (
                <li>
                  <button type="button" onClick={onOpenLive} className="group flex cursor-pointer items-center gap-3 rounded-lg text-left">
                    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[var(--task-inform)] text-[var(--water)]">
                      <Thermometer className="size-5" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-3xl font-extrabold leading-none tabular-nums tracking-tight text-[var(--ink-primary)]">
                        {formatAnomaly(sea.anomaly)}
                      </span>
                      <span className="mt-1 block text-[0.8125rem] leading-tight text-[var(--ink-secondary)] group-hover:underline">
                        mar frente a lo normal
                      </span>
                    </span>
                  </button>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h3 className="text-xl font-bold tracking-tight text-[var(--ink-primary)]">¿Qué puedo llevar?</h3>
            <p className="mt-1 text-sm text-[var(--ink-secondary)]">Elige lo que tienes y busca dónde entregarlo.</p>
            <ul className="mt-4 grid grid-cols-3 gap-2.5">
              {SUPPLIES.map((supply) => (
                <li key={supply.category}>
                  <button
                    type="button"
                    onClick={() => onDonateCategory(supply.category)}
                    className="flex h-full w-full cursor-pointer flex-col items-center gap-2 rounded-2xl bg-[var(--surface-elevated)] px-1.5 pb-3 pt-4 text-center text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--accent-soft)]"
                  >
                    <Pictogram name={supply.picture} className="size-15 sm:size-17" />
                    {supply.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <div className="grid gap-x-12 gap-y-12 xl:grid-cols-2">
        <AlertList
          items={visibleAlerts}
          status={alerts.status}
          savedAt={alerts.savedAt}
          province={province}
          onRetry={reload}
          action={
            <Button variant="link" className="h-11 cursor-pointer px-0" onClick={() => onOpenInfra('news')}>
              Ver alertas y noticias
              <ArrowRight aria-hidden="true" />
            </Button>
          }
        />
        <RoadList
          items={visibleRoads}
          status={roads.status}
          savedAt={roads.savedAt}
          province={province}
          onRetry={reload}
          action={
            <Button variant="link" className="h-11 cursor-pointer px-0" onClick={() => onOpenInfra('roads')}>
              Ver o reportar vías
              <ArrowRight aria-hidden="true" />
            </Button>
          }
        />
      </div>

      <section id="puntos" tabIndex={-1} aria-labelledby="puntos-title" className="scroll-mt-20 outline-none">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-[var(--border-strong)] pb-3">
          <h3 id="puntos-title" className="text-lg font-bold tracking-tight text-[var(--ink-primary)]">
            {position ? 'Puntos de donación más cercanos' : province ? `Puntos de donación en ${province}` : 'Puntos de donación por provincia'}
          </h3>
          <Button variant="link" className="h-11 cursor-pointer px-0 md:h-8" onClick={onOpenCenters}>
            Ver directorio completo
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>

        {showPoints ? (
          listed.length > 0 ? (
            <>
              <PointList points={listed.slice(0, POINTS_PREVIEW)} onOpen={onFocusCenter} />
              {listed.length > POINTS_PREVIEW && !position && (
                <Button variant="outline" className="mt-5 h-11 cursor-pointer px-4" onClick={onOpenCenters}>
                  Ver los {listed.length} puntos de {province}
                </Button>
              )}
            </>
          ) : (
            <p className="py-5 text-sm leading-relaxed text-[var(--ink-secondary)]">
              Todavía no hay puntos registrados en {province}. Prueba con una provincia vecina o usa «Puntos cerca de mí».
            </p>
          )
        ) : (
          <ul className="grid grid-cols-2 gap-x-6 sm:gap-x-8 md:grid-cols-3 xl:grid-cols-4">
            {ECUADOR_PROVINCES.map((name) => (
              <li key={name} className="border-b border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => {
                    selectProvince(name);
                    window.requestAnimationFrame(() => goToSection('puntos'));
                  }}
                  className="flex h-full min-h-12 w-full cursor-pointer items-center justify-between gap-3 text-left text-sm font-medium text-[var(--ink-primary)] hover:text-[var(--accent-ink)] hover:underline"
                >
                  {name}
                  <span className="tabular-nums text-[var(--ink-muted)]">
                    {centersByProvince.get(normalizeText(name)) ?? 0}
                    <span className="sr-only"> puntos</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
