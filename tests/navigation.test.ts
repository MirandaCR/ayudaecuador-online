import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  NAV_DOORS,
  NAV_SECTIONS,
  TEAM_SECTION,
  findActiveNav,
  type WorkspaceView,
} from '../src/components/shell/navigation.ts';

const ALL_VIEWS: Record<WorkspaceView, true> = {
  home: true, live: true, overview: true, intake: true, timeline: true, centers: true, infra: true,
  donate: true, volunteers: true, verification: true, paquidermus: true, mesh: true,
  federated: true, ontology: true, reunification: true, reports: true, stack: true, api: true,
};

describe('menú de cuatro puertas', () => {
  it('ofrece cuatro puertas y deja lo técnico fuera de ellas', () => {
    assert.deepEqual(NAV_DOORS.map((door) => door.id), ['home', 'help', 'map', 'live']);
    const publicViews = NAV_DOORS.flatMap((door) => door.items.map((item) => item.view));
    for (const { view, infraTab } of TEAM_SECTION.items) {
      if (!infraTab) assert.ok(!publicViews.includes(view), view);
    }
  });

  it('conserva un acceso a cada una de las vistas', () => {
    const reachable = new Set(NAV_SECTIONS.flatMap((section) => section.items.map((item) => item.view)));
    assert.deepEqual([...reachable].sort(), Object.keys(ALL_VIEWS).sort());
  });

  it('conserva un acceso a cada pestaña de vías, alertas y gobernanza', () => {
    for (const [tab, section] of [['roads', 'map'], ['news', 'live'], ['governance', 'team']] as const) {
      const active = findActiveNav('infra', tab);
      assert.equal(active.section.id, section);
      assert.equal(active.item.infraTab, tab);
    }
  });

  it('identifica la sección activa de cualquier vista', () => {
    for (const view of Object.keys(ALL_VIEWS) as WorkspaceView[]) {
      assert.equal(findActiveNav(view, 'roads').item.view, view);
    }
  });

  it('no repite claves', () => {
    const keys = NAV_SECTIONS.flatMap((section) => section.items.map((item) => item.key));
    assert.equal(new Set(keys).size, keys.length);
  });
});
