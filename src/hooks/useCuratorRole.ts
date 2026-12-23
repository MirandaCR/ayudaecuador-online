import { useEffect, useState } from 'react';
import type { TacticalRoleId } from '../data/tacticalCatalog';
import { createAuthSessionGate } from '../lib/authSessionGate';
import { CURATOR_SESSION_EVENT, readCuratorSession } from '../lib/curatorSession';

const SESSION_ROLES: Record<string, TacticalRoleId> = {
  super_admin: 'super_admin',
  coordinator: 'coordinator',
  official_media: 'official_media',
  center_admin: 'center_admin',
  field_reporter: 'reporter',
};

/** Rol confirmado por el servidor. Sin credencial válida siempre es `public`. */
export function useCuratorRole(): TacticalRoleId {
  const [role, setRole] = useState<TacticalRoleId>('public');

  useEffect(() => {
    const gate = createAuthSessionGate();
    const refresh = () => {
      const generation = gate.begin();
      void readCuratorSession().then((session) => {
        if (!gate.isCurrent(generation)) return;
        setRole(session.authenticated ? SESSION_ROLES[session.role] ?? 'public' : 'public');
      });
    };
    refresh();
    window.addEventListener(CURATOR_SESSION_EVENT, refresh);
    return () => {
      window.removeEventListener(CURATOR_SESSION_EVENT, refresh);
      gate.invalidate();
    };
  }, []);

  return role;
}
