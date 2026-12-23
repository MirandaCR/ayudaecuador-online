import { useState } from 'react';
import { useCuratorRole } from '../../hooks/useCuratorRole';
import type { TacticalRoleId } from '../../data/tacticalCatalog';
import type { NeedCategory, PreviewCenter } from '../../types/sitedeck';
import PillTabs from '../shell/PillTabs';
import DonatePath from './DonatePath';
import DonationTracker from './DonationTracker';
import TeamLots from './TeamLots';

type Tab = 'donate' | 'track' | 'team';

/** Los mismos roles que acepta el servidor para mover entregas. */
const DELIVERY_ROLES = new Set<TacticalRoleId>(['super_admin', 'coordinator', 'center_admin', 'reporter']);

interface DonatePageProps {
  centers: PreviewCenter[];
  initialProvince?: string;
  initialCategory?: NeedCategory | '';
  /** Folio que trae el QR de una etiqueta. Abre directamente su seguimiento. */
  initialFolio?: string;
  initialCode?: string;
  onOpenCenter: (slug: string) => void;
  onVolunteer: () => void;
}

export default function DonatePage({
  centers,
  initialProvince = '',
  initialCategory = '',
  initialFolio = '',
  initialCode = '',
  onOpenCenter,
  onVolunteer,
}: DonatePageProps) {
  const isTeam = DELIVERY_ROLES.has(useCuratorRole());
  const [tab, setTab] = useState<Tab>(initialFolio ? 'track' : 'donate');
  const [folio, setFolio] = useState(initialFolio);
  const tabs: { id: Tab; label: string }[] = [
    { id: 'donate', label: 'Donar' },
    { id: 'track', label: 'Seguir una donación' },
    ...(isTeam ? [{ id: 'team' as const, label: 'Registro del equipo' }] : []),
  ];
  const active = tabs.some((item) => item.id === tab) ? tab : 'donate';

  return (
    <div className="space-y-8">
      <PillTabs label="Donaciones" tabs={tabs} active={active} onSelect={setTab} />

      {active === 'donate' && (
        <DonatePath
          centers={centers}
          initialProvince={initialProvince}
          initialCategory={initialCategory}
          onOpenCenter={onOpenCenter}
          onVolunteer={onVolunteer}
          onTrack={(created) => {
            setFolio(created);
            setTab('track');
          }}
        />
      )}
      {active === 'track' && <DonationTracker initialFolio={folio} scannedCode={folio === initialFolio ? initialCode : ''} isTeam={isTeam} />}
      {active === 'team' && <TeamLots />}
    </div>
  );
}
