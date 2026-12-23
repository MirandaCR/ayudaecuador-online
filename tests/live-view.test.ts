import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  alertsForProvince,
  formatAnomaly,
  formatDay,
  isLiveSnapshot,
  rainHeadline,
  riverHeadline,
  riverIndex,
  seaHeadline,
  todayInEcuador,
} from '../src/lib/live.ts';
import type { WeatherAlert } from '../src/types/live.ts';

const week = (anomaly: number) => [{ week: '2026-12-16', temperature: 25, anomaly }];
const river = (...flows: number[]) => ({
  id: 'r',
  name: 'Daule',
  days: flows.map((flow, i) => ({ date: `2026-12-${20 + i}`, flow })),
});

describe('titulares de El Niño en vivo', () => {
  it('dicen lo que muestran los datos, en ambos sentidos', () => {
    assert.equal(seaHeadline(week(6)), 'El mar está 6 °C más caliente de lo normal');
    assert.equal(seaHeadline(week(-1.2)), 'El mar está 1,2 °C más frío de lo normal');
    assert.equal(seaHeadline(week(0.3)), 'El mar está cerca de su temperatura normal');
    assert.equal(riverHeadline(river(100, 100, 100, 140), '2026-12-22'), 'El río en Daule subiría en los próximos días');
    assert.equal(riverHeadline(river(100, 100, 100, 60), '2026-12-22'), 'El río en Daule bajaría en los próximos días');
    assert.equal(riverHeadline(river(100, 100, 100, 104), '2026-12-22'), 'El río en Daule se mantendría estable');
    assert.equal(riverHeadline(river(100, 100), '2026-12-25'), 'Río en Daule');
  });

  it('señalan la ciudad y el día de más lluvia, e ignoran los huecos', () => {
    const days = ['2026-12-24', '2026-12-25'];
    assert.equal(
      rainHeadline({ days, cities: [{ name: 'Quito', millimeters: [null, 3] }, { name: 'Machala', millimeters: [8, 43] }] }, '2026-12-24'),
      'La lluvia más fuerte se espera el viernes en Machala'
    );
    assert.equal(rainHeadline({ days, cities: [{ name: 'Quito', millimeters: [null, 0.2] }] }, '2026-12-24'), 'Casi sin lluvia en los próximos días');
  });

  it('compara el río con los días ya transcurridos, no con el pronóstico', () => {
    const { points, todayAt } = riverIndex(river(50, 150, 900), '2026-12-21');
    assert.equal(todayAt, 1);
    assert.deepEqual(points.map((point) => point.index), [50, 150, 900]);
    assert.deepEqual(riverIndex(river(0, 0), '2026-12-21'), { points: [], todayAt: -1 });
  });
});

describe('avisos y fechas', () => {
  const alert = (provinces: string[]) => ({ provinces }) as WeatherAlert;

  it('filtra por provincia, pero nunca oculta un aviso con zona desconocida', () => {
    const alerts = [alert(['Manabí']), alert(['Loja']), alert([])];
    assert.equal(alertsForProvince(alerts, '').length, 3);
    assert.deepEqual(alertsForProvince(alerts, 'Manabi'), [alerts[0], alerts[2]]);
  });

  it('no corre las fechas de día y usa la hora de Ecuador', () => {
    assert.equal(formatDay('2026-12-01'), '1 de diciembre');
    assert.equal(todayInEcuador(new Date('2026-12-23T03:00:00Z')), '2026-12-22');
    assert.equal(formatAnomaly(6), '+6°');
    assert.equal(formatAnomaly(-0.4), '-0,4°');
  });

  it('rechaza respuestas incompletas', () => {
    assert.equal(isLiveSnapshot(null), false);
    assert.equal(isLiveSnapshot({ alerts: { status: 'live' } }), false);
  });
});
