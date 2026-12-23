import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Cpu,
  FileCode2,
  GitBranch,
  HandHeart,
  HeartHandshake,
  House,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Lock,
  Map,
  MapPin,
  Megaphone,
  Network,
  Newspaper,
  QrCode,
  ShieldCheck,
  Users,
  Waves,
  type LucideIcon,
} from 'lucide-react';

export type WorkspaceView =
  | 'home'
  | 'live'
  | 'overview'
  | 'intake'
  | 'timeline'
  | 'centers'
  | 'infra'
  | 'donate'
  | 'volunteers'
  | 'verification'
  | 'paquidermus'
  | 'mesh'
  | 'federated'
  | 'ontology'
  | 'reunification'
  | 'reports'
  | 'stack'
  | 'api';

/** La vista `infra` reúne tres pantallas que viven en secciones distintas del menú. */
export type InfraTab = 'roads' | 'news' | 'governance';

export interface NavItem {
  key: string;
  view: WorkspaceView;
  infraTab?: InfraTab;
  label: string;
  icon: LucideIcon;
}

export interface NavSection {
  id: 'home' | 'help' | 'map' | 'live' | 'team';
  label: string;
  /** Nombre corto para la barra inferior del teléfono. */
  shortLabel: string;
  icon: LucideIcon;
  /** La primera entrada es la que se abre al tocar la puerta. */
  items: NavItem[];
}

/** Las cuatro puertas públicas, ordenadas por lo que la persona vino a hacer. */
export const NAV_DOORS: NavSection[] = [
  {
    id: 'home',
    label: 'Inicio',
    shortLabel: 'Inicio',
    icon: House,
    items: [{ key: 'home', view: 'home', label: 'Inicio', icon: House }],
  },
  {
    id: 'help',
    label: 'Quiero ayudar',
    shortLabel: 'Ayudar',
    icon: HandHeart,
    items: [
      { key: 'donate', view: 'donate', label: 'Donar', icon: HandHeart },
      { key: 'volunteers', view: 'volunteers', label: 'Voluntarios', icon: Users },
    ],
  },
  {
    id: 'map',
    label: 'Mapa',
    shortLabel: 'Mapa',
    icon: Map,
    items: [
      { key: 'centers', view: 'centers', label: 'Centros', icon: MapPin },
      { key: 'roads', view: 'infra', infraTab: 'roads', label: 'Vías afectadas', icon: AlertTriangle },
      { key: 'intake', view: 'intake', label: 'Reportar', icon: Megaphone },
      { key: 'reunification', view: 'reunification', label: 'Personas y mascotas', icon: HeartHandshake },
    ],
  },
  {
    id: 'live',
    label: 'El Niño en vivo',
    shortLabel: 'En vivo',
    icon: Waves,
    items: [
      { key: 'live', view: 'live', label: 'Clima, mar y ríos', icon: Waves },
      { key: 'news', view: 'infra', infraTab: 'news', label: 'Alertas y noticias', icon: Newspaper },
      { key: 'timeline', view: 'timeline', label: 'Línea de tiempo', icon: CalendarClock },
      { key: 'verification', view: 'verification', label: 'Verificar información', icon: ShieldCheck },
    ],
  },
];

/** Herramientas del equipo: accesibles desde el menú, fuera de las puertas públicas. */
export const TEAM_SECTION: NavSection = {
  id: 'team',
  label: 'Equipo técnico',
  shortLabel: 'Equipo',
  icon: Lock,
  items: [
    { key: 'overview', view: 'overview', label: 'Panel de gestión', icon: LayoutDashboard },
    { key: 'governance', view: 'infra', infraTab: 'governance', label: 'Gobernanza y entidades', icon: Landmark },
    { key: 'reports', view: 'reports', label: 'Informes .lnd', icon: FileCode2 },
    { key: 'mesh', view: 'mesh', label: 'Offline, UCAN y QR', icon: QrCode },
    { key: 'paquidermus', view: 'paquidermus', label: 'Paquidermus y A2A', icon: KeyRound },
    { key: 'federated', view: 'federated', label: 'Arquitectura federada', icon: Network },
    { key: 'ontology', view: 'ontology', label: 'Ontología y Atlas', icon: GitBranch },
    { key: 'stack', view: 'stack', label: 'Stack y docs', icon: BookOpen },
    { key: 'api', view: 'api', label: 'API y MCP', icon: Cpu },
  ],
};

export const NAV_SECTIONS: NavSection[] = [...NAV_DOORS, TEAM_SECTION];

export function findActiveNav(view: WorkspaceView, infraTab: InfraTab): { section: NavSection; item: NavItem } {
  for (const section of NAV_SECTIONS) {
    const item = section.items.find(
      (entry) => entry.view === view && (!entry.infraTab || entry.infraTab === infraTab)
    );
    if (item) return { section, item };
  }
  return { section: NAV_DOORS[0], item: NAV_DOORS[0].items[0] };
}
