import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ExternalLink,
  LocateFixed,
  Route as RouteIcon,
  Search,
} from 'lucide-react';
import HumanitarianMapDeck from './HumanitarianMapDeck';
import IntelligenceReportsSection from './IntelligenceReportsSection';
import MapDetailModal, { type MapModalSubject } from './MapDetailModal';
import OperationalWorkflowsDeck from './OperationalWorkflowsDeck';
import QrPosterModal from './QrPosterModal';
import { Button } from '@/components/ui/button';
import { CHIP, FIELD, LABEL } from '../lib/formStyles';
import Notice from './shell/Notice';
import PageIntro from './shell/PageIntro';
import PillTabs from './shell/PillTabs';
import type { InfrastructureReport } from './InfrastructureReportsPanel';
import type { TacticalRoleId } from '../data/tacticalCatalog';
import { OFFICIAL_ASAMBLEA_CENTERS } from '../data/officialAsambleaCenters';
import { MTDH_2026_PDF_URL, OFFICIAL_MTDH_CENTERS } from '../data/officialMtdhCenters';
import {
  DONOR_ORIGINS,
  ENTITY_SECTOR_LABELS,
  INITIAL_BULLETINS,
  INITIAL_INTELLIGENCE_REPORTS,
  INITIAL_PENDING_REQUESTS,
  SECTOR_PRIORITY_ORDER,
  VERIFIED_SAMPLE_CENTERS,
  sortCentersByHierarchy,
  type DonorOriginOption,
  type IntelligenceReportItem,
  type OfficialBulletinItem,
  type PendingCenterRequest,
  type PreviewCenter,
  type PreviewNeed,
} from '../types/sitedeck';

interface SiteDeckPreviewProps {
  quotaExceeded: boolean;
  onOpenPrivacy: () => void;
  selectedProvince: string;
  onSelectProvince: (province: string) => void;
  activeRole: TacticalRoleId;
  infrastructureReports?: InfrastructureReport[];
  externalFocusRequest?: { slug: string; openDrawer: boolean; nonce: number } | null;
  onCountsChange?: (counts: {
    centers: PreviewCenter[];
    pendingCenters: number;
    pendingReports: number;
  }) => void;
}

interface RouteMetricsState {
  centerSlug: string;
  originLabel: string;
  distanceKm: number;
  durationMinutes: number;
}

const CATEGORIES: { id: string; label: string }[] = [
  { id: '', label: 'Todo' },
  { id: 'agua', label: 'Agua' },
  { id: 'alimentos', label: 'Alimentos' },
  { id: 'medicina', label: 'Medicina' },
  { id: 'albergue', label: 'Albergue' },
  { id: 'saneamiento', label: 'Saneamiento' },
  { id: 'ropa', label: 'Ropa' },
  { id: 'rescate', label: 'Rescate' },
  { id: 'energia', label: 'Energía' },
  { id: 'conectividad', label: 'Conectividad' },
  { id: 'logistica', label: 'Logística' },
  { id: 'voluntarios', label: 'Voluntarios' },
  { id: 'salud_mental', label: 'Salud mental' },
  { id: 'veterinaria', label: 'Mascotas' },
];

const STATUS_LABEL: Record<PreviewCenter['operational_status'], string> = {
  activo: 'Activo',
  casi_lleno: 'Casi lleno',
  saturado: 'Lleno por ahora',
  reubicado: 'Cambió de lugar',
  cerrado_temporal: 'Cerrado por ahora',
};

const STATUS_TONE: Record<PreviewCenter['operational_status'], string> = {
  activo: 'text-[var(--accent-ink)]',
  casi_lleno: 'text-[var(--alert-orange)]',
  saturado: 'text-[var(--alert-orange)]',
  reubicado: 'text-[var(--alert-orange)]',
  cerrado_temporal: 'text-[var(--alert-red)]',
};

export default function SiteDeckPreview({
  quotaExceeded,
  onOpenPrivacy,
  selectedProvince,
  onSelectProvince,
  activeRole,
  infrastructureReports = [],
  externalFocusRequest,
  onCountsChange,
}: SiteDeckPreviewProps) {
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedSector, setSelectedSector] = useState('');
  const [selectedUrgency, setSelectedUrgency] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [viewMode, setViewMode] = useState<'spatial' | 'table'>('spatial');
  const [tableSort, setTableSort] = useState<{
    key: 'hierarchy' | 'name' | 'location' | 'status' | 'urgency' | 'hours';
    dir: 'asc' | 'desc';
  }>({ key: 'hierarchy', dir: 'asc' });
  const [shown, setShown] = useState(12);
  const [toolsOpened, setToolsOpened] = useState(false);

  // Live Spatial Catalog & Operational Workflows State (public-first hierarchy)
  const [centers, setCenters] = useState<PreviewCenter[]>(() =>
    sortCentersByHierarchy([...OFFICIAL_MTDH_CENTERS, ...OFFICIAL_ASAMBLEA_CENTERS])
  );
  const [localInfra, setLocalInfra] = useState<InfrastructureReport[]>(infrastructureReports);
  const [pendingRequests, setPendingRequests] = useState<PendingCenterRequest[]>(
    INITIAL_PENDING_REQUESTS
  );
  const [bulletins, setBulletins] = useState<OfficialBulletinItem[]>(INITIAL_BULLETINS);

  // Map & Route State
  const [selectedCenter, setSelectedCenter] = useState<PreviewCenter | null>(null);
  const [modalSubject, setModalSubject] = useState<MapModalSubject | null>(null);
  const [qrPosterCenter, setQrPosterCenter] = useState<PreviewCenter | null>(null);
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [originId, setOriginId] = useState<string>('quito');
  const [customGpsOrigin, setCustomGpsOrigin] = useState<DonorOriginOption | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [routeTargetSlug, setRouteTargetSlug] = useState<string | null>(null);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetricsState | null>(null);

  // Interactive Intelligence Reports Stream
  const [reports, setReports] = useState<IntelligenceReportItem[]>(INITIAL_INTELLIGENCE_REPORTS);

  // Live Gemini Citizen Matcher
  const [donorQuery, setDonorQuery] = useState('');
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [matchResult, setMatchResult] = useState<{
    model: string;
    latency_ms: number;
    result: { answer: string; recommended_slugs: string[]; practical_tip: string };
  } | null>(null);

  useEffect(() => {
    onCountsChange?.({
      centers,
      pendingCenters: pendingRequests.length,
      pendingReports: reports.filter((r) => r.status === 'pending_review').length,
    });
  }, [centers, pendingRequests, reports, onCountsChange]);

  useEffect(() => {
    setLocalInfra(infrastructureReports);
  }, [infrastructureReports]);

  useEffect(() => {
    fetch('/api/public/centers')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { centers?: PreviewCenter[] } | null) => {
        if (d?.centers?.length) {
          setCenters(
            sortCentersByHierarchy(d.centers.map((c) => ({ ...c, public_phone: undefined })))
          );
        }
      })
      .catch(() => {
        // Offline keeps sanitized bundled snapshot / Workbox cache
      });

    fetch('/api/v1/infrastructure')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { reports?: InfrastructureReport[] } | null) => {
        if (d?.reports) setLocalInfra(d.reports);
      })
      .catch(() => {
        // Offline gracefully
      });
  }, []);

  useEffect(() => {
    if (!externalFocusRequest) return;
    const found = centers.find((c) => c.slug === externalFocusRequest.slug);
    if (found) {
      setSelectedCenter(found);
      setViewMode('spatial');
      if (externalFocusRequest.openDrawer) {
        setModalSubject({ kind: 'center', center: found });
      }
    }
  }, [externalFocusRequest, centers]);

  const donorOrigin = useMemo<DonorOriginOption>(() => {
    if (originId === 'gps' && customGpsOrigin) return customGpsOrigin;
    return DONOR_ORIGINS.find((o) => o.id === originId) || DONOR_ORIGINS[0];
  }, [originId, customGpsOrigin]);

  const provinces = useMemo(
    () => Array.from(new Set(centers.map((c) => c.province))).sort(),
    [centers]
  );

  const filteredCenters = useMemo(() => {
    const filtered = centers.filter((c) => {
      if (selectedProvince && c.province !== selectedProvince) return false;
      if (selectedSector && c.sector !== selectedSector) return false;
      if (onlyActive && c.operational_status !== 'activo') return false;
      if (
        selectedUrgency &&
        !c.needs.some((n) => n.urgency === selectedUrgency)
      ) {
        return false;
      }
      if (
        selectedCategory &&
        !c.needs.some((n) => n.category === selectedCategory && n.urgency !== 'cubierta')
      ) {
        return false;
      }
      if (searchText.trim()) {
        const q = searchText.toLowerCase();
        const blob = `${c.name} ${c.province} ${c.canton} ${c.address_line} ${c.needs
          .map((n) => n.item_name)
          .join(' ')}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
    return sortCentersByHierarchy(filtered);
  }, [centers, selectedProvince, selectedSector, selectedUrgency, onlyActive, selectedCategory, searchText]);

  const sortedTableCenters = useMemo(() => {
    const urgencyRank = (u?: PreviewNeed['urgency']) =>
      u === 'critica' ? 0 : u === 'alta' ? 1 : u === 'media' ? 2 : 3;
    const statusRank = (s: PreviewCenter['operational_status']) =>
      s === 'activo' ? 0 : s === 'saturado' ? 1 : 2;
    const copy = [...filteredCenters];
    copy.sort((a, b) => {
      let cmp = 0;
      if (tableSort.key === 'hierarchy') {
        cmp = (SECTOR_PRIORITY_ORDER[a.sector] ?? 9) - (SECTOR_PRIORITY_ORDER[b.sector] ?? 9);
        if (cmp === 0) cmp = (a.official_source_url ? 0 : 1) - (b.official_source_url ? 0 : 1);
        if (cmp === 0) cmp = a.province.localeCompare(b.province, 'es');
      } else if (tableSort.key === 'name') {
        cmp = a.name.localeCompare(b.name, 'es');
      } else if (tableSort.key === 'location') {
        cmp = `${a.province} ${a.canton}`.localeCompare(`${b.province} ${b.canton}`, 'es');
      } else if (tableSort.key === 'status') {
        cmp = statusRank(a.operational_status) - statusRank(b.operational_status);
      } else if (tableSort.key === 'urgency') {
        cmp = urgencyRank(a.needs[0]?.urgency) - urgencyRank(b.needs[0]?.urgency);
      } else if (tableSort.key === 'hours') {
        cmp = a.operating_hours.localeCompare(b.operating_hours, 'es');
      }
      return tableSort.dir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filteredCenters, tableSort]);

  const toggleTableSort = (key: typeof tableSort.key) => {
    setTableSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    );
  };

  const filteredInfra = useMemo(() => {
    return localInfra.filter((r) => {
      if (selectedProvince && r.province !== selectedProvince) return false;
      if (selectedUrgency && r.urgency !== selectedUrgency) return false;
      return true;
    });
  }, [localInfra, selectedProvince, selectedUrgency]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Este navegador no permite usar tu ubicación.');
      return;
    }
    setGpsStatus('Obteniendo ubicación...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomGpsOrigin({
          id: 'gps',
          label: 'Mi ubicación GPS actual',
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setOriginId('gps');
        setGpsStatus(null);
      },
      () => {
        setGpsStatus('No pudimos obtener tu ubicación. Elige una ciudad de la lista.');
      },
      { enableHighAccuracy: false, timeout: 7000 }
    );
  };

  const handleCitizenMatch = async () => {
    setMatchLoading(true);
    setMatchError(null);
    try {
      const res = await fetch('/api/ai/citizen-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: donorQuery, centers }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMatchError(data.error || 'No se pudo consultar el asistente ciudadano.');
        return;
      }
      setMatchResult(data);
    } catch {
      setMatchError('Error de conexión con el servidor.');
    } finally {
      setMatchLoading(false);
    }
  };

  const handleRequestRoute = useCallback((center: PreviewCenter) => {
    setSelectedCenter(center);
    setRouteTargetSlug(center.slug);
    setViewMode('spatial');
  }, []);

  const handleClearRoute = useCallback(() => {
    setRouteTargetSlug(null);
    setRouteMetrics(null);
  }, []);

  const handleAddReport = useCallback((report: IntelligenceReportItem) => {
    setReports((prev) => [report, ...prev]);
  }, []);

  const handleUpdateReport = useCallback(
    (id: string, patch: Partial<IntelligenceReportItem>) => {
      setReports((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    },
    []
  );

  const handleSubmitPendingRequest = useCallback((req: PendingCenterRequest) => {
    setPendingRequests((prev) => [req, ...prev]);
  }, []);

  const handleUpdatePendingRequest = useCallback(
    (id: string, patch: Partial<PendingCenterRequest>) => {
      setPendingRequests((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    },
    []
  );

  const handleApproveCenter = useCallback((req: PendingCenterRequest) => {
    const slugBase = req.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 42);
    const sector =
      req.entity_type === 'municipio' || req.entity_type === 'universidad'
        ? 'publico'
        : req.entity_type === 'empresa'
          ? 'privado'
          : req.entity_type === 'ong'
            ? 'ong'
            : 'ciudadano';
    const newCenter: PreviewCenter = {
      slug: `${slugBase || 'centro'}-${Date.now().toString().slice(-4)}`,
      name: req.name,
      entity_type: req.entity_type,
      sector,
      province: req.province,
      canton: req.canton,
      address_line: req.address_line,
      operating_hours: req.operating_hours,
      operational_status: 'activo',
      capacity_level: 'media',
      latitude: req.latitude,
      longitude: req.longitude,
      emergency_types: ['inundaciones'],
      accepted_types: ['agua', 'alimentos', 'medicina', 'saneamiento', 'ropa', 'logistica'],
      needs: [
        {
          category: 'agua',
          item_name: 'Agua embotellada y kits básicos de apertura',
          urgency: 'alta',
          quantity_needed: 'Por definir en recepción',
        },
      ],
      updates: [
        {
          type: 'Verificación',
          time: 'Ahora mismo',
          message: `Centro aprobado tras auditoría documental (RUC/ID ${req.ruc_or_id}).`,
        },
      ],
    };
    setPendingRequests((prev) => prev.filter((p) => p.id !== req.id));
    setCenters((prev) => sortCentersByHierarchy([newCenter, ...prev]));
    setSelectedCenter(newCenter);
    onSelectProvince('');
    setSelectedCategory('');
  }, [onSelectProvince]);

  const handleRejectCenter = useCallback((id: string) => {
    setPendingRequests((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handlePublishBulletin = useCallback((bulletin: OfficialBulletinItem) => {
    setBulletins((prev) => [bulletin, ...prev]);
  }, []);

  const handleUpdateCenterStatus = useCallback(
    (slug: string, status: PreviewCenter['operational_status']) => {
      setCenters((prev) =>
        prev.map((c) => (c.slug === slug ? { ...c, operational_status: status } : c))
      );
      setSelectedCenter((prev) =>
        prev && prev.slug === slug ? { ...prev, operational_status: status } : prev
      );
      setModalSubject((prev) =>
        prev && prev.kind === 'center' && prev.center.slug === slug
          ? { kind: 'center', center: { ...prev.center, operational_status: status } }
          : prev
      );
    },
    []
  );

  const handleAddCenterNeeds = useCallback((slug: string, needs: PreviewNeed[]) => {
    setCenters((prev) =>
      prev.map((c) => (c.slug === slug ? { ...c, needs: [...needs, ...c.needs] } : c))
    );
    setSelectedCenter((prev) =>
      prev && prev.slug === slug ? { ...prev, needs: [...needs, ...prev.needs] } : prev
    );
    setModalSubject((prev) =>
      prev && prev.kind === 'center' && prev.center.slug === slug
        ? { kind: 'center', center: { ...prev.center, needs: [...needs, ...prev.center.needs] } }
        : prev
    );
  }, []);

  const openCenter = (center: PreviewCenter) => {
    setSelectedCenter(center);
    setModalSubject({ kind: 'center', center });
  };

  return (
    <div className="space-y-8">
      <PageIntro title="Centros que reciben ayuda" picture="donacion">
        Antes de ir, confirma con el centro que hoy está recibiendo. Lo que piden es una lista general.
      </PageIntro>

      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_1fr_1fr]">
          <label className="relative block sm:col-span-2 lg:col-span-1">
            <span className="sr-only">Buscar centro, cantón o insumo</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-[var(--accent)]" aria-hidden="true" />
            <input type="search" value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Centro, cantón o insumo" className={`${FIELD} pl-11`} />
          </label>
          <select aria-label="Provincia" value={selectedProvince} onChange={(e) => onSelectProvince(e.target.value)} className={FIELD}>
            <option value="">Todas las provincias</option>
            {provinces.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select aria-label="Qué quieres llevar" value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className={FIELD}>
            {CATEGORIES.map((cat) => (
              <option key={cat.id || 'all'} value={cat.id}>{cat.id ? cat.label : 'Cualquier donación'}</option>
            ))}
          </select>
        </div>

        <details className="space-y-4">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center text-base font-semibold text-[var(--ink-primary)] underline underline-offset-4">
            Más filtros
          </summary>
          <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={LABEL}>
              <span>Quién lo maneja</span>
              <select value={selectedSector} onChange={(e) => setSelectedSector(e.target.value)} className={FIELD}>
                <option value="">Todos</option>
                <option value="publico">Instituciones públicas</option>
                <option value="privado">Empresas</option>
                <option value="ong">Organizaciones sociales</option>
                <option value="ciudadano">Ciudadanía</option>
              </select>
            </label>
            <label className={LABEL}>
              <span>Urgencia de lo que piden</span>
              <select value={selectedUrgency} onChange={(e) => setSelectedUrgency(e.target.value)} className={FIELD}>
                <option value="">Cualquiera</option>
                <option value="critica">Crítica</option>
                <option value="alta">Alta</option>
                <option value="media">Media</option>
              </select>
            </label>
            <label className={CHIP}>
              <input type="checkbox" className="sr-only" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} />
              Solo los activos
            </label>
          </div>
        </details>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)]">
          <span role="status">{filteredCenters.length} {filteredCenters.length === 1 ? 'centro' : 'centros'}</span>
        </h3>
        <PillTabs
          label="Forma de ver los centros"
          active={viewMode}
          onSelect={setViewMode}
          tabs={[
            { id: 'spatial', label: 'Mapa' },
            { id: 'table', label: 'Tabla' },
          ]}
        />
      </div>

      {viewMode === 'spatial' ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="isolate space-y-4 lg:sticky lg:top-24">
            <HumanitarianMapDeck
              centers={filteredCenters}
              infrastructureReports={filteredInfra}
              selectedCenter={selectedCenter}
              hoveredSlug={hoveredSlug}
              donorOrigin={donorOrigin}
              routeTargetSlug={routeTargetSlug}
              quotaExceeded={quotaExceeded}
              onSelectCenter={(c) => setSelectedCenter(c)}
              onOpenDrawer={openCenter}
              onOpenInfraReport={(r) => setModalSubject({ kind: 'infra', report: r })}
              onRequestRoute={handleRequestRoute}
              onClearRoute={handleClearRoute}
              onRouteMetricsChange={setRouteMetrics}
            />
            <div className="flex flex-wrap items-end gap-3">
              <label className={`${LABEL} min-w-0 flex-1`}>
                <span>Las rutas salen desde</span>
                <select value={originId} onChange={(e) => setOriginId(e.target.value)} className={FIELD}>
                  {customGpsOrigin && <option value="gps">Mi ubicación</option>}
                  {DONOR_ORIGINS.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
              </label>
              <Button variant="outline" className="h-12 cursor-pointer px-4" onClick={handleUseMyLocation}>
                <LocateFixed aria-hidden="true" />
                Usar mi ubicación
              </Button>
            </div>
            {gpsStatus && <p role="status" className="text-base text-[var(--ink-secondary)]">{gpsStatus}</p>}
          </div>

          {filteredCenters.length === 0 ? (
            <p className="text-base text-[var(--ink-secondary)]">No hay centros con esa búsqueda. Prueba con otra provincia.</p>
          ) : (
            <div className="space-y-4">
              <ul className="space-y-3">
                {filteredCenters.slice(0, shown).map((center) => {
                  const metrics = routeTargetSlug === center.slug && routeMetrics?.centerSlug === center.slug ? routeMetrics : null;
                  return (
                    <li
                      key={center.slug}
                      onMouseEnter={() => setHoveredSlug(center.slug)}
                      onMouseLeave={() => setHoveredSlug(null)}
                      className={`rounded-2xl p-5 ${selectedCenter?.slug === center.slug ? 'bg-[var(--accent-soft)]' : 'bg-[var(--surface-panel)]'}`}
                    >
                      <p className={`text-sm font-bold ${STATUS_TONE[center.operational_status]}`}>{STATUS_LABEL[center.operational_status]}</p>
                      <h4 className="mt-0.5 text-lg font-bold leading-snug text-[var(--ink-primary)]">{center.name}</h4>
                      <p className="mt-1 text-base leading-relaxed text-[var(--ink-secondary)]">
                        {center.address_line}. {center.canton}, {center.province}
                      </p>
                      <p className="text-base text-[var(--ink-secondary)]">{center.operating_hours}</p>
                      {metrics && (
                        <p role="status" className="mt-1 text-base font-bold tabular-nums text-[var(--ink-primary)]">
                          A {metrics.distanceKm} km, unos {metrics.durationMinutes} minutos
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button className="h-11 cursor-pointer px-4" aria-label={`Ver datos de ${center.name}`} onClick={() => openCenter(center)}>
                          Ver datos
                        </Button>
                        <Button variant="outline" className="h-11 cursor-pointer px-4" aria-label={`Cómo llegar a ${center.name}`} onClick={() => handleRequestRoute(center)}>
                          <RouteIcon aria-hidden="true" />
                          Cómo llegar
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {filteredCenters.length > shown && (
                <Button variant="outline" className="h-12 w-full cursor-pointer" onClick={() => setShown((n) => n + 12)}>
                  Ver más centros
                </Button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-[var(--surface-panel)]" tabIndex={0} role="region" aria-label="Tabla de centros">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-strong)]">
                {(
                  [
                    { key: 'name', label: 'Centro' },
                    { key: 'location', label: 'Lugar' },
                    { key: 'status', label: 'Estado' },
                    { key: 'hours', label: 'Horario' },
                    { key: 'hierarchy', label: 'Quién lo maneja' },
                  ] as const
                ).map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={tableSort.key === col.key ? (tableSort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className="px-4"
                  >
                    <button
                      type="button"
                      onClick={() => toggleTableSort(col.key)}
                      className="inline-flex min-h-12 cursor-pointer items-center gap-1.5 whitespace-nowrap font-bold text-[var(--ink-primary)]"
                    >
                      {col.label}
                      <ArrowUpDown className="size-3.5" aria-hidden="true" />
                    </button>
                  </th>
                ))}
                <th scope="col" className="px-4"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] text-[var(--ink-secondary)]">
              {sortedTableCenters.map((c) => (
                <tr key={c.slug}>
                  <th scope="row" className="px-4 py-3 font-normal">
                    <span className="block text-base font-semibold text-[var(--ink-primary)]">{c.name}</span>
                    {c.address_line}
                  </th>
                  <td className="px-4 py-3">{c.canton}, {c.province}</td>
                  <td className={`px-4 py-3 font-semibold ${STATUS_TONE[c.operational_status]}`}>{STATUS_LABEL[c.operational_status]}</td>
                  <td className="px-4 py-3">{c.operating_hours}</td>
                  <td className="px-4 py-3">{ENTITY_SECTOR_LABELS[c.sector]}</td>
                  <td className="px-4 py-3">
                    <Button variant="outline" className="h-11 cursor-pointer px-4" aria-label={`Ver datos de ${c.name}`} onClick={() => openCenter(c)}>
                      Ver datos
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {sortedTableCenters.length === 0 && <p className="p-5 text-base text-[var(--ink-secondary)]">No hay centros con esa búsqueda.</p>}
        </div>
      )}

      <section aria-labelledby="pregunta-centros" className="space-y-4 rounded-2xl bg-[var(--task-help)] p-5 text-[var(--ink-primary)] sm:p-7">
        <div>
          <h3 id="pregunta-centros" className="text-xl font-extrabold">¿No sabes a dónde llevarlo?</h3>
          <p className="mt-1 text-base leading-relaxed">Cuéntanos qué tienes y dónde estás. La respuesta la da una IA: confírmala con el centro.</p>
        </div>
        <form
          className="flex flex-wrap gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void handleCitizenMatch();
          }}
        >
          <input
            required
            aria-label="Qué tienes y dónde estás"
            value={donorQuery}
            onChange={(e) => setDonorQuery(e.target.value)}
            placeholder="Tengo agua y pañales en Quito"
            className={`${FIELD} min-w-0 flex-1 basis-64`}
          />
          <Button type="submit" className="h-12 cursor-pointer px-5" disabled={matchLoading}>
            {matchLoading ? 'Buscando…' : 'Preguntar'}
          </Button>
        </form>
        {matchError && <Notice tone="error">{matchError}</Notice>}
        {matchResult && (
          <div role="status" className="space-y-2 text-base leading-relaxed">
            <p className="font-semibold">{matchResult.result.answer}</p>
            <p>{matchResult.result.practical_tip}</p>
            <div className="flex flex-wrap gap-2">
              {matchResult.result.recommended_slugs?.map((slug) => {
                const found = centers.find((c) => c.slug === slug);
                return found ? (
                  <Button key={slug} variant="outline" className="h-auto min-h-11 cursor-pointer whitespace-normal px-4 py-2 text-left" onClick={() => openCenter(found)}>
                    {found.name}
                  </Button>
                ) : null;
              })}
            </div>
          </div>
        )}
      </section>

      <p className="text-base text-[var(--ink-secondary)]">
        Fuente de los centros oficiales:{' '}
        <a href={MTDH_2026_PDF_URL} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-[var(--accent-ink)] underline underline-offset-4">
          listado MTDH 2026 (PDF)
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      </p>

      <details className="space-y-6" onToggle={(e) => e.currentTarget.open && setToolsOpened(true)}>
        <summary className="flex min-h-11 w-fit cursor-pointer items-center text-base font-semibold text-[var(--ink-primary)] underline underline-offset-4">
          Herramientas del equipo: análisis y registro de centros
        </summary>
        <Notice tone="info">
          Es una demostración. Los centros, reportes y boletines que agregues aquí no se guardan ni los ven otras personas.
        </Notice>
        {toolsOpened && (
          <>
            <IntelligenceReportsSection
              allCenters={centers}
              selectedCategory={selectedCategory}
              selectedProvince={selectedProvince}
              reports={reports}
              onToggleCategory={setSelectedCategory}
              onToggleProvince={onSelectProvince}
              onAddReport={handleAddReport}
              onUpdateReport={handleUpdateReport}
              onOpenPrivacy={onOpenPrivacy}
            />
            <OperationalWorkflowsDeck
              centers={centers}
              pendingRequests={pendingRequests}
              bulletins={bulletins}
              onSubmitPendingRequest={handleSubmitPendingRequest}
              onUpdatePendingRequest={handleUpdatePendingRequest}
              onApproveCenter={handleApproveCenter}
              onRejectCenter={handleRejectCenter}
              onPublishBulletin={handlePublishBulletin}
              onUpdateCenterStatus={handleUpdateCenterStatus}
              onAddCenterNeeds={handleAddCenterNeeds}
              onOpenPrivacy={onOpenPrivacy}
            />
          </>
        )}
      </details>

      <MapDetailModal
        subject={modalSubject}
        activeRole={activeRole}
        donorOrigin={donorOrigin}
        onClose={() => setModalSubject(null)}
        onRequestRoute={handleRequestRoute}
        onOpenQrPoster={(c) => setQrPosterCenter(c)}
      />

      <QrPosterModal center={qrPosterCenter} onClose={() => setQrPosterCenter(null)} />
    </div>
  );
}
