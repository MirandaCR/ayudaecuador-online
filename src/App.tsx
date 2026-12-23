import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { NavigationDrawer } from '@/components/cilo/b-drawer-12';
import AccessibilityDrawer from './components/AccessibilityDrawer';
import { ActivityTimelineHub } from './components/ActivityTimelineHub';
import ApiMcpHub, { type ApiSubTab } from './components/ApiMcpHub';
import PillTabs from './components/shell/PillTabs';
import { CuratorTokenBar } from './components/CuratorTokenBar';
import CitizenHome from './components/home/CitizenHome';
import ElNinoLive from './components/live/ElNinoLive';
import CommunityDocsPage from './components/CommunityDocsPage';
import CommunityRoadmapHub from './components/CommunityRoadmapHub';
import ConfigurableWidgetDeck, { type WidgetId } from './components/ConfigurableWidgetDeck';
import ConnectorInspectorModal from './components/ConnectorInspectorModal';
import DonatePage from './components/donate/DonatePage';
import FactCheckDesk from './components/FactCheckDesk';
import { FederatedOpsHub } from './components/FederatedOpsHub';
import GovernanceHub from './components/GovernanceHub';
import InfrastructureReportsPanel, { type InfrastructureReport } from './components/InfrastructureReportsPanel';
import LndReportBuilder from './components/LndReportBuilder';
import LndSemanticExplorer from './components/LndSemanticExplorer';
import LopdpPrivacyModal from './components/LopdpPrivacyModal';
import { OntologyAtlasHub } from './components/OntologyAtlasHub';
import { PaquidermusAppManager } from './components/PaquidermusAppManager';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import DataSaverToggle from './components/DataSaverToggle';
import QuickHelpCompass from './components/QuickHelpCompass';
import { QuickIntakeHub } from './components/QuickIntakeHub';
import ReunificationPhase2Deck from './components/ReunificationPhase2Deck';
import RoleWorkflowGuide from './components/RoleWorkflowGuide';
import MobileTabBar from './components/shell/MobileTabBar';
import NavList from './components/shell/NavList';
import SectionNav from './components/shell/SectionNav';
import TopBar from './components/shell/TopBar';
import { findActiveNav, type InfraTab, type NavItem, type WorkspaceView } from './components/shell/navigation';
import SiteDeckPreview from './components/SiteDeckPreview';
import SourceRepositoryHub from './components/SourceRepositoryHub';
import { StackLicensesEnvHub } from './components/StackLicensesEnvHub';
import TacticalCommandModal from './components/TacticalCommandModal';
import TacticalNewsPanel from './components/TacticalNewsPanel';
import { UcantoMeshHub } from './components/UcantoMeshHub';
import VolunteersHub from './components/VolunteersHub';
import { useUiPreferences } from './context/UiPreferencesContext';
import { findDeliveryCode, findFolio } from './lib/donation';
import { useCuratorRole } from './hooks/useCuratorRole';
import { OFFICIAL_ASAMBLEA_CENTERS } from './data/officialAsambleaCenters';
import { OFFICIAL_MTDH_CENTERS } from './data/officialMtdhCenters';
import {
  TACTICAL_ROLES,
  type IntegrationConnectorSpec,
  type TacticalRoleId,
} from './data/tacticalCatalog';
import {
  INITIAL_INTELLIGENCE_REPORTS,
  INITIAL_PENDING_REQUESTS,
  sortCentersByHierarchy,
  type NeedCategory,
  type PreviewCenter,
} from './types/sitedeck';

type VerificationSubTab = 'sources' | 'desk' | 'emergencies';
type ReportsSubTab = 'explorer' | 'builder';
type StackSubTab = 'stack_env' | 'docs' | 'roadmap';

/** Vistas de rol cuyas acciones exigen una credencial del servidor. */
const CREDENTIAL_ROLES: ReadonlySet<TacticalRoleId> = new Set([
  'reporter',
  'coordinator',
  'center_admin',
  'official_media',
  'super_admin',
]);

export default function App() {
  const { setDrawerOpen } = useUiPreferences();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const viewTitleRef = useRef<HTMLHeadingElement>(null);
  const [widgetsEditing, setWidgetsEditing] = useState(false);
  const [highlightedWidgetId, setHighlightedWidgetId] = useState<WidgetId | null>(null);

  const [activeView, setActiveView] = useState<WorkspaceView>('home');
  const [infraSubTab, setInfraSubTab] = useState<InfraTab>('roads');
  const [verificationSubTab, setVerificationSubTab] = useState<VerificationSubTab>('desk');
  const [highlightedSourceCode, setHighlightedSourceCode] = useState<string | null>(null);
  const [reportsSubTab, setReportsSubTab] = useState<ReportsSubTab>('explorer');
  const [stackSubTab, setStackSubTab] = useState<StackSubTab>('stack_env');
  const [donorPresetProvince, setDonorPresetProvince] = useState<string>('');
  const [donorPresetCategory, setDonorPresetCategory] = useState<NeedCategory | ''>('');
  const [scannedFolio, setScannedFolio] = useState('');
  const [scannedCode, setScannedCode] = useState('');
  const [volunteerInitialTab, setVolunteerInitialTab] = useState<'register' | 'log' | 'directory' | 'worker'>('register');
  const [apiSubTab, setApiSubTab] = useState<ApiSubTab>('endpoints');
  // El selector solo cambia la vista; los permisos salen de la sesión verificada por el servidor.
  const [activeRole, setActiveRole] = useState<TacticalRoleId>('public');
  const sessionRole = useCuratorRole();
  const { section: activeSection, item: activeNavItem } = findActiveNav(activeView, infraSubTab);
  // Reportar y Ontología ya incluyen su propia barra de credencial.
  const showCredentialBar =
    (CREDENTIAL_ROLES.has(activeRole) || sessionRole !== 'public') &&
    activeView !== 'intake' &&
    activeView !== 'ontology';
  const [selectedProvince, setSelectedProvince] = useState<string>('');

  // Only real verified official public centers (zero fabricated sample data).
  const [centers, setCenters] = useState<PreviewCenter[]>(() =>
    sortCentersByHierarchy([
      ...OFFICIAL_MTDH_CENTERS,
      ...OFFICIAL_ASAMBLEA_CENTERS,
    ])
  );
  const [infraReports, setInfraReports] = useState<InfrastructureReport[]>([]);
  const [externalFocusRequest, setExternalFocusRequest] = useState<{
    slug: string;
    openDrawer: boolean;
    nonce: number;
  } | null>(null);

  const [commandOpen, setCommandOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [inspectedConnector, setInspectedConnector] = useState<IntegrationConnectorSpec | null>(null);
  const [counts, setCounts] = useState({
    pendingCenters: INITIAL_PENDING_REQUESTS.length,
    pendingReports: INITIAL_INTELLIGENCE_REPORTS.filter((r) => r.status === 'pending_review').length,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const goTo = useCallback((view: WorkspaceView) => {
    setActiveView(view);
    setScannedFolio('');
    setScannedCode('');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0 });
    // Quien usa lector de pantalla o teclado empieza en la vista nueva, no en el botón anterior.
    viewTitleRef.current?.focus({ preventScroll: true });
  }, []);

  const openNavItem = useCallback(
    (item: NavItem) => {
      if (item.infraTab) setInfraSubTab(item.infraTab);
      setDonorPresetCategory('');
      goTo(item.view);
    },
    [goTo]
  );

  const jumpToWidget = useCallback((widgetId: WidgetId) => {
    setActiveView('overview');
    setMobileMenuOpen(false);
    setHighlightedWidgetId(widgetId);
    window.setTimeout(() => {
      const el = document.getElementById(`widget-${widgetId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 90);
    window.setTimeout(() => {
      setHighlightedWidgetId((curr) => (curr === widgetId ? null : curr));
    }, 2400);
  }, []);

  // Deep-link hash routing for QR scans and A2A links
  useEffect(() => {
    const applyHashRoute = () => {
      const hash = window.location.hash || '';
      if (hash.startsWith('#centro-')) {
        const slug = decodeURIComponent(hash.slice('#centro-'.length));
        if (slug) {
          setActiveView('centers');
          setExternalFocusRequest({ slug, openDrawer: true, nonce: Date.now() });
        }
      } else if (hash.startsWith('#lote-')) {
        const folio = findFolio(hash) ?? '';
        const code = findDeliveryCode(hash);
        setScannedFolio(folio);
        if (code) {
          setScannedCode(code);
          // El código no se queda en la barra de direcciones: compartir ese enlace permitiría confirmar la entrega.
          window.history.replaceState(window.history.state, '', `#lote-${folio}`);
        }
        setActiveView('donate');
      } else if (hash.startsWith('#fuente-')) {
        const code = decodeURIComponent(hash.slice('#fuente-'.length));
        if (code) {
          setActiveView('verification');
          setVerificationSubTab('sources');
          setHighlightedSourceCode(code);
        }
      } else if (hash === '#paquidermus') {
        setActiveView('paquidermus');
      } else if (hash === '#mesh' || hash === '#ucan') {
        setActiveView('mesh');
      } else if (hash === '#federado' || hash === '#federated') {
        setActiveView('federated');
      } else if (hash === '#ontologia' || hash === '#ontology') {
        setActiveView('ontology');
      } else if (hash === '#timeline') {
        setActiveView('timeline');
      } else if (hash === '#stack') {
        setActiveView('stack');
      }
    };
    applyHashRoute();
    window.addEventListener('hashchange', applyHashRoute);
    return () => window.removeEventListener('hashchange', applyHashRoute);
  }, []);

  const metrics = useMemo(() => {
    const activeCenters = centers.filter((c) => c.operational_status === 'activo').length;
    const criticalNeeds = centers.reduce(
      (sum, c) => sum + c.needs.filter((n) => n.urgency === 'critica').length,
      0
    );
    const provincesCovered = new Set(centers.map((c) => c.province)).size;
    return { activeCenters, criticalNeeds, provincesCovered };
  }, [centers]);

  const handleFocusCenter = useCallback((center: PreviewCenter, openDrawer: boolean) => {
    setActiveView('centers');
    setExternalFocusRequest({ slug: center.slug, openDrawer, nonce: Date.now() });
  }, []);

  const handleCountsChange = useCallback(
    (next: { centers: PreviewCenter[]; pendingCenters: number; pendingReports: number }) => {
      setCenters(next.centers);
      setCounts({ pendingCenters: next.pendingCenters, pendingReports: next.pendingReports });
    },
    []
  );

  const handleNavigateLegacySection = useCallback(
    (
      section:
        | 'sitedeck'
        | 'reunification'
        | 'ai'
        | 'integrations'
        | 'playbook'
        | 'folders'
        | 'schema'
        | 'routes'
        | 'plan'
    ) => {
      if (section === 'sitedeck') {
        goTo('centers');
      } else if (section === 'reunification') {
        goTo('reunification');
      } else if (section === 'ai') {
        setApiSubTab('ai');
        goTo('api');
      } else if (section === 'integrations') {
        setApiSubTab('connectors');
        goTo('api');
      } else if (section === 'playbook') {
        setApiSubTab('mcp');
        goTo('api');
      } else {
        setApiSubTab('endpoints');
        goTo('api');
      }
    },
    [goTo]
  );

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-[var(--surface-elevated)] focus:px-4 focus:py-3 focus:text-sm focus:font-semibold"
      >
        Saltar al contenido
      </a>

      <TopBar
        activeSection={activeSection.id}
        menuOpen={mobileMenuOpen}
        onSelect={openNavItem}
        onOpenMenu={() => setMobileMenuOpen(true)}
        onOpenSearch={() => setCommandOpen(true)}
        onOpenDisplay={() => setDrawerOpen(true)}
      />
      <SectionNav section={activeSection} activeKey={activeNavItem.key} onSelect={openNavItem} />

      <NavigationDrawer
        open={mobileMenuOpen}
        onOpenChange={setMobileMenuOpen}
        title="Menú"
        closeLabel="Cerrar menú"
        showTrigger={false}
      >
        {(currentLink) => (
          <div className="space-y-5">
            <NavList activeKey={activeNavItem.key} activeRef={currentLink} onSelect={openNavItem} />
            <label className="block space-y-1.5 px-2.5 text-[0.8125rem] font-semibold text-[var(--ink-muted)]">
              Ver la app como
              <select
                value={activeRole}
                onChange={(e) => setActiveRole(e.target.value as TacticalRoleId)}
                className="nb-input h-11 w-full px-2.5 text-sm font-medium text-[var(--ink-primary)]"
              >
                {TACTICAL_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2 border-t border-[var(--border-hairline)] px-2.5 pt-5">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setDrawerOpen(true);
                }}
                className="nb-btn inline-flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm"
              >
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                Pantalla y accesibilidad
              </button>
              <DataSaverToggle />
              <PWAInstallButton />
            </div>
          </div>
        )}
      </NavigationDrawer>

      <div className="flex-1 min-w-0 flex flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <OfflineBanner />

        <main id="contenido" className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 cq-shell">
          <h1 ref={viewTitleRef} tabIndex={-1} className="sr-only">
            {activeNavItem.label}
          </h1>
          {showCredentialBar && (
            <div className="mb-6">
              <CuratorTokenBar />
            </div>
          )}
          {activeView === 'home' && (
            <div className="space-y-12 sm:space-y-14">
              <CitizenHome
                centers={centers}
                province={selectedProvince}
                onProvinceChange={setSelectedProvince}
                onHelp={() => {
                  setDonorPresetProvince(selectedProvince);
                  setDonorPresetCategory('');
                  goTo('donate');
                }}
                onDonateCategory={(category) => {
                  setDonorPresetProvince(selectedProvince);
                  setDonorPresetCategory(category);
                  goTo('donate');
                }}
                onReport={() => goTo('intake')}
                onOpenLive={() => goTo('live')}
                onOpenCenters={() => goTo('centers')}
                onOpenInfra={(tab) => {
                  setInfraSubTab(tab);
                  goTo('infra');
                }}
                onFocusCenter={(slug) => {
                  setExternalFocusRequest({ slug, openDrawer: true, nonce: Date.now() });
                  goTo('centers');
                }}
              />

              <QuickHelpCompass
                key={selectedProvince}
                centers={centers}
                initialProvince={selectedProvince}
                onSelectProvinceFilter={setSelectedProvince}
                onGoDonate={(prov) => {
                  if (prov) setDonorPresetProvince(prov);
                  setDonorPresetCategory('');
                  goTo('donate');
                }}
                onGoVolunteer={(prov, openWorkerTab) => {
                  if (prov) setSelectedProvince(prov);
                  setVolunteerInitialTab(openWorkerTab ? 'worker' : 'register');
                  goTo('volunteers');
                }}
                onGoVerify={() => {
                  setVerificationSubTab('desk');
                  goTo('verification');
                }}
                onGoInfra={() => {
                  setInfraSubTab('roads');
                  goTo('infra');
                }}
                onFocusCenter={(slug) => {
                  setActiveView('centers');
                  setExternalFocusRequest({ slug, openDrawer: true, nonce: Date.now() });
                }}
              />
            </div>
          )}

          {activeView === 'overview' && (
            <div className="space-y-8">
              <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[var(--border-hairline)] pb-6">
                <div className="max-w-2xl space-y-2.5">
                  <p className="text-xs font-medium text-[var(--accent)]">
                    Red ciudadana complementaria al ECU 911
                  </p>
                  <h2 className="fluid-display font-bold tracking-tight text-[var(--ink-primary)]">
                    Coordina ayuda verificada y datos abiertos en Ecuador
                  </h2>
                  <p className="text-sm sm:text-base text-[var(--ink-secondary)] leading-relaxed">
                    Consulta centros de acopio, vías cerradas y voluntarios. Los contactos operativos publicados por entidades verificadas son públicos y no piden registro.
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => goTo('intake')}
                      className="min-h-[42px] px-4 rounded-lg bg-[var(--accent)] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Reportar en 1 minuto
                    </button>
                    <button
                      type="button"
                      onClick={() => goTo('timeline')}
                      className="min-h-[42px] px-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-panel)] text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer whitespace-nowrap"
                    >
                      Línea de tiempo (50)
                    </button>
                    <button
                      type="button"
                      onClick={() => goTo('paquidermus')}
                      className="min-h-[42px] px-3.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-panel)] text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer whitespace-nowrap"
                    >
                      Apps y tokens Paquidermus
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-6 shrink-0">
                  <div>
                    <p className="text-2xl font-bold text-[var(--ink-primary)] tabular-nums">{metrics.activeCenters}</p>
                    <p className="text-xs text-[var(--ink-muted)]">Entidades activas</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-[var(--ink-primary)] tabular-nums">{metrics.criticalNeeds}</p>
                    <p className="text-xs text-[var(--ink-muted)]">Urgencias críticas</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-[var(--ink-primary)] tabular-nums">{metrics.provincesCovered}</p>
                    <p className="text-xs text-[var(--ink-muted)]">Provincias</p>
                  </div>
                </div>
              </section>

              {/* Jump-to-widget strip */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[var(--ink-muted)] font-medium mr-1">Ir directo a:</span>
                {(
                  [
                    { id: 'metrics', label: 'Resumen' },
                    { id: 'urgent_needs', label: 'Urgencias' },
                    { id: 'ontology_overview', label: 'Ontología e IA' },
                    { id: 'architecture_preview', label: 'Arquitectura' },
                    { id: 'sync_status', label: 'Offline / .lnd' },
                  ] as Array<{ id: WidgetId; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => jumpToWidget(item.id)}
                    className="min-h-[36px] px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)]/60 cursor-pointer transition-colors"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* 4 Separated Operational Flows */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => goTo('centers')}
                  className="text-left rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-4 hover:bg-[var(--surface-subtle)] cursor-pointer space-y-1"
                >
                  <p className="text-xs font-semibold text-[var(--accent)]">1. Centros operativos</p>
                  <p className="text-sm font-semibold text-[var(--ink-primary)]">Acopios y albergues</p>
                  <p className="text-xs text-[var(--ink-secondary)]">74 oficiales verificados + cola curada. TTL 48 h.</p>
                </button>
                <button
                  type="button"
                  onClick={() => goTo('intake')}
                  className="text-left rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-4 hover:bg-[var(--surface-subtle)] cursor-pointer space-y-1"
                >
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">2. Necesidades urgentes</p>
                  <p className="text-sm font-semibold text-[var(--ink-primary)]">Qué falta en territorio</p>
                  <p className="text-xs text-[var(--ink-secondary)]">Reporte sin cédula ni RUC. TTL 12 h.</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInfraSubTab('roads');
                    goTo('infra');
                  }}
                  className="text-left rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-4 hover:bg-[var(--surface-subtle)] cursor-pointer space-y-1"
                >
                  <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">3. Alertas y vías</p>
                  <p className="text-sm font-semibold text-[var(--ink-primary)]">Cierres, ríos e INAMHI</p>
                  <p className="text-xs text-[var(--ink-secondary)]">5 alertas activas y 7 vías. TTL 6 h.</p>
                </button>
                <button
                  type="button"
                  onClick={() => goTo('reunification')}
                  className="text-left rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-panel)] p-4 hover:bg-[var(--surface-subtle)] cursor-pointer space-y-1"
                >
                  <p className="text-xs font-semibold text-[var(--ink-muted)]">4. Flujo protegido</p>
                  <p className="text-sm font-semibold text-[var(--ink-primary)]">Personas y mascotas</p>
                  <p className="text-xs text-[var(--ink-secondary)]">Aislado de RSS, .lnd y APIs públicas.</p>
                </button>
              </div>

              <RoleWorkflowGuide
                activeRole={activeRole}
                onSelectRole={setActiveRole}
                onNavigate={(target) => {
                  if (target === 'directory') goTo('centers');
                  else if (target === 'infra') {
                    setInfraSubTab('roads');
                    goTo('infra');
                  } else if (target === 'governance') {
                    setInfraSubTab('governance');
                    goTo('infra');
                  } else if (target === 'news') {
                    setInfraSubTab('news');
                    goTo('infra');
                  } else if (target === 'donate') goTo('donate');
                  else if (target === 'volunteers') goTo('volunteers');
                  else if (target === 'verification') goTo('verification');
                  else if (target === 'reunification') goTo('reunification');
                  else if (target === 'reports') goTo('reports');
                  else goTo('stack');
                }}
              />

              <ConfigurableWidgetDeck
                centers={centers}
                editing={widgetsEditing}
                highlightedWidgetId={highlightedWidgetId}
                onToggleEditing={() => setWidgetsEditing((prev) => !prev)}
                onNavigateTab={(target) => {
                  if (target === 'donate') goTo('donate');
                  else if (target === 'volunteers') goTo('volunteers');
                  else if (target === 'news') {
                    setInfraSubTab('news');
                    goTo('infra');
                  } else if (target === 'reports') {
                    setReportsSubTab('explorer');
                    goTo('reports');
                  } else if (target === 'verification') goTo('verification');
                  else if (target === 'reunification') goTo('reunification');
                  else if (target === 'ontology') goTo('ontology');
                  else goTo('stack');
                }}
                onNavigateView={(view) => goTo(view as WorkspaceView)}
                onFocusCenter={(slug) => {
                  setActiveView('centers');
                  setExternalFocusRequest({ slug, openDrawer: true, nonce: Date.now() });
                }}
              />
            </div>
          )}

          {activeView === 'intake' && (
            <QuickIntakeHub
              actorRole={sessionRole}
              onGoPhase2={() => goTo('reunification')}
              onOpenOntology={() => goTo('ontology')}
            />
          )}

          {activeView === 'timeline' && <ActivityTimelineHub />}

          {activeView === 'centers' && (
            <SiteDeckPreview
              quotaExceeded={false}
              onOpenPrivacy={() => setPrivacyOpen(true)}
              selectedProvince={selectedProvince}
              onSelectProvince={setSelectedProvince}
              activeRole={sessionRole}
              infrastructureReports={infraReports}
              externalFocusRequest={externalFocusRequest}
              onCountsChange={handleCountsChange}
            />
          )}

          {activeView === 'live' && (
            <ElNinoLive
              onOpenNews={() => {
                setInfraSubTab('news');
                goTo('infra');
              }}
              onOpenVerification={() => goTo('verification')}
            />
          )}

          {activeView === 'infra' && (
            <div className="space-y-6">
              {infraSubTab === 'roads' && (
                <InfrastructureReportsPanel
                  activeRole={sessionRole}
                  onReportsUpdated={setInfraReports}
                />
              )}
              {infraSubTab === 'news' && (
                <TacticalNewsPanel
                  activeRole={sessionRole}
                  onDonateForEmergency={(prov) => {
                    setDonorPresetProvince(prov);
                    setDonorPresetCategory('');
                    goTo('donate');
                  }}
                  onOpenReports={() => goTo('reports')}
                  onOpenVerification={() => goTo('verification')}
                />
              )}
              {infraSubTab === 'governance' && <GovernanceHub activeRole={sessionRole} />}
            </div>
          )}

          {activeView === 'donate' && (
            <DonatePage
              key={`${scannedFolio}|${donorPresetCategory}`}
              centers={centers}
              initialProvince={donorPresetProvince}
              initialCategory={donorPresetCategory}
              initialFolio={scannedFolio}
              initialCode={scannedCode}
              onOpenCenter={(slug) => {
                setExternalFocusRequest({ slug, openDrawer: true, nonce: Date.now() });
                goTo('centers');
              }}
              onVolunteer={() => goTo('volunteers')}
            />
          )}

          {activeView === 'volunteers' && (
            <VolunteersHub
              activeRole={sessionRole}
              centers={centers}
              initialSubTab={volunteerInitialTab}
            />
          )}

          {activeView === 'verification' && (
            <div className="space-y-6">
              <PillTabs
                label="Verificar información"
                active={verificationSubTab}
                onSelect={setVerificationSubTab}
                tabs={[
                  { id: 'desk', label: 'Revisar una noticia' },
                  { id: 'sources', label: 'Fuentes oficiales' },
                  { id: 'emergencies', label: 'Emergencias registradas' },
                ]}
              />
              {verificationSubTab === 'sources' ? (
                <SourceRepositoryHub
                  activeRole={sessionRole}
                  highlightedCode={highlightedSourceCode}
                  onClearHighlight={() => setHighlightedSourceCode(null)}
                />
              ) : (
                <FactCheckDesk
                  activeRole={sessionRole}
                  section={verificationSubTab === 'emergencies' ? 'emergencies' : 'factcheck'}
                />
              )}
            </div>
          )}

          {activeView === 'paquidermus' && <PaquidermusAppManager actorRole={sessionRole} />}

          {activeView === 'mesh' && <UcantoMeshHub actorRole={sessionRole} />}

          {activeView === 'federated' && <FederatedOpsHub actorRole={sessionRole} />}

          {activeView === 'ontology' && <OntologyAtlasHub actorRole={sessionRole} />}

          {activeView === 'reunification' && <ReunificationPhase2Deck activeRole={sessionRole} />}

          {activeView === 'reports' && (
            <div className="space-y-6">
              <div role="tablist" aria-label="Herramientas de informes y datos" className="seg-bar flex flex-wrap items-center gap-1 w-fit">
                {(
                  [
                    { id: 'explorer', label: 'Buscador y visor .lnd' },
                    { id: 'builder', label: 'Constructor a la medida' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={reportsSubTab === tab.id}
                    onClick={() => setReportsSubTab(tab.id)}
                    className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                      reportsSubTab === tab.id ? 'seg-btn-active' : 'seg-btn-idle'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {reportsSubTab === 'explorer' ? (
                <LndSemanticExplorer />
              ) : (
                <LndReportBuilder centers={centers} onOpenVerification={() => goTo('verification')} />
              )}
            </div>
          )}

          {activeView === 'stack' && (
            <div className="space-y-6">
              <div role="tablist" aria-label="Stack y documentación" className="seg-bar flex flex-wrap items-center gap-1 w-fit">
                {(
                  [
                    { id: 'stack_env', label: 'Stack, ENV, Easypanel y LEAN' },
                    { id: 'docs', label: 'Invitación y colaboradores' },
                    { id: 'roadmap', label: 'Roadmap comunitario' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={stackSubTab === t.id}
                    onClick={() => setStackSubTab(t.id)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                      stackSubTab === t.id ? 'seg-btn-active' : 'seg-btn-idle'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {stackSubTab === 'stack_env' && (
                <StackLicensesEnvHub onNavigateView={(view) => goTo(view as WorkspaceView)} />
              )}
              {stackSubTab === 'docs' && (
                <CommunityDocsPage
                  onOpenApiTab={() => goTo('api')}
                  onJumpToView={(view) => {
                    if (view === 'help') goTo('home');
                    else if (view === 'verification') goTo('verification');
                    else if (view === 'reunification') goTo('reunification');
                    else if (view === 'reports') goTo('reports');
                    else goTo('stack');
                  }}
                  onOpenPrivacy={() => setPrivacyOpen(true)}
                />
              )}
              {stackSubTab === 'roadmap' && <CommunityRoadmapHub />}
            </div>
          )}

          {activeView === 'api' && (
            <ApiMcpHub
              activeRole={activeRole}
              onSelectRole={setActiveRole}
              onInspectConnector={(c) => setInspectedConnector(c)}
              onJumpToReports={() => goTo('reports')}
              onJumpToHelp={() => goTo('home')}
              initialTab={apiSubTab}
            />
          )}
        </main>

        <footer className="border-t border-[var(--border-hairline)] bg-[var(--surface-panel)] mt-8">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-medium text-[var(--ink-primary)]">ayudaecuador.online</span>
              <span aria-hidden="true">·</span>
              <a href="https://entusideas.com" target="_blank" rel="noreferrer" className="hover:underline">
                entusideas.com
              </a>
              <span aria-hidden="true">·</span>
              <a href="https://github.com/the-shop/mitnc" target="_blank" rel="noreferrer" className="hover:underline">
                MITNC-1.0
              </a>
              <span aria-hidden="true">·</span>
              <a href="tel:911" className="hover:underline">Emergencias: ECU 911</a>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 [&>a]:py-1">
              <a href="/.well-known/agent.json" target="_blank" rel="noreferrer" className="hover:underline">
                agent.json
              </a>
              <a href="/api/v1/public/centers.lnd" target="_blank" rel="noreferrer" className="hover:underline">
                centers.lnd
              </a>
              <a href="/api/v1/public/offline-pack.lnd" target="_blank" rel="noreferrer" className="hover:underline">
                offline-pack.lnd
              </a>
              <a href="/api/v1/timeline" target="_blank" rel="noreferrer" className="hover:underline">
                timeline.json
              </a>
              <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer" className="hover:underline">
                OpenAPI
              </a>
              <button
                type="button"
                onClick={() => setPrivacyOpen(true)}
                className="hover:underline cursor-pointer"
              >
                Privacidad LOPDP
              </button>
              <span className="tabular-nums">
                {counts.pendingCenters + counts.pendingReports} pendientes
              </span>
            </div>
          </div>
        </footer>
      </div>

      <MobileTabBar
        activeSection={activeSection.id}
        onSelect={openNavItem}
      />

      <TacticalCommandModal
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        centers={centers}
        activeRole={activeRole}
        onSelectRole={setActiveRole}
        onFocusCenter={handleFocusCenter}
        onSelectProvince={(prov) => {
          setSelectedProvince(prov);
          goTo('centers');
        }}
        onNavigateSection={handleNavigateLegacySection}
        onInspectConnector={(c) => setInspectedConnector(c)}
        onOpenPrivacy={() => setPrivacyOpen(true)}
      />

      <ConnectorInspectorModal
        connector={inspectedConnector}
        onClose={() => setInspectedConnector(null)}
      />

      <LopdpPrivacyModal
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
      />

      <AccessibilityDrawer
        onOpenWidgetEditor={() => {
          goTo('overview');
          setWidgetsEditing(true);
        }}
      />
    </div>
  );
}
