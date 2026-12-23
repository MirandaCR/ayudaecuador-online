import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  createLiveSource,
  parseQuakes,
  parseRain,
  parseRivers,
  parseSeaTemperature,
  parseWmoAlerts,
  provincesForZone,
} from '../server/liveSources.ts';
import { withoutExpired } from '../src/lib/liveAlerts.ts';
import { ECUADOR_PROVINCES } from '../src/types/sitedeck.ts';
import { jsonFetch, startTestServer, type StartedServer } from './helpers.ts';

// Avisos reales de la OMM (consulta del 2026-12-22), más uno de otro país.
const alert = (n: string, areaDesc: string, s: number, sent: string) => ({
  id: `urn:oid:2.49.0.1.218.0.${n}`,
  event: 'lluvia tormenta eléctrica',
  headline: 'LLUVIAS Y TORMENTAS ELÉCTRICAS',
  sent,
  expires: '2026-12-25 21:00:00',
  areaDesc,
  s,
});
const WMO = {
  items: [
    { ...alert('x', 'Texas', 4, '2026-12-22 18:52:00'), id: 'urn:oid:2.49.0.1.840.0.a0f7' },
    alert('1', 'El Oro y Loja', 3, '2026-12-20 21:58:10'),
    alert('2', 'El Oro y Loja', 4, '2026-12-20 22:03:02'),
    alert('3', 'Ecuador Continental', 2, '2026-12-20 21:52:15'),
    alert('4', 'Litoral y Estribación de Cordillera Occidental', 4, '2026-12-20 22:03:49'),
    { ...alert('5', 'Amazonía', 3, 'ayer') },
  ],
};

describe('avisos del INAMHI', () => {
  const alerts = parseWmoAlerts(WMO);

  it('deja solo Ecuador, un aviso por zona con su nivel más grave, y los ordena', () => {
    assert.deepEqual(alerts.map((a) => [a.zone, a.severity]), [
      ['Litoral y Estribación de Cordillera Occidental', 'extrema'],
      ['El Oro y Loja', 'extrema'],
      ['Ecuador Continental', 'moderada'],
    ]);
    assert.equal(alerts[0].title, 'Lluvias y tormentas eléctricas');
    assert.equal(alerts[0].expiresAt, '2026-12-25T21:00:00.000Z');
  });

  it('retira los vencidos, y con una copia vieja no afirma que ya no hay avisos', () => {
    const section = { status: 'saved' as const, fetchedAt: '2026-12-22T00:00:00Z', data: alerts };
    assert.equal(withoutExpired(section, Date.parse('2026-12-25T20:59:00Z')).data?.length, 3);
    const expired = Date.parse('2026-12-25T21:00:00Z');
    assert.deepEqual(withoutExpired(section, expired), { status: 'unavailable', fetchedAt: null, data: null });
    assert.deepEqual(withoutExpired({ ...section, status: 'live' }, expired).data, []);
  });

  it('traduce zonas a provincias existentes y no inventa las que no reconoce', () => {
    assert.deepEqual(provincesForZone('El Oro y Loja').sort(), ['El Oro', 'Loja']);
    assert.deepEqual(provincesForZone('Galápagos'), ['Galápagos']);
    assert.equal(provincesForZone('Ecuador Continental').length, 23);
    assert.equal(provincesForZone('Amazonía').length, 6);
    assert.deepEqual(provincesForZone('Zona 7'), []);
    for (const zone of ['Ecuador Continental', 'Litoral y Estribación de Cordillera Occidental', 'Sierra']) {
      for (const name of provincesForZone(zone)) assert.ok(ECUADOR_PROVINCES.includes(name as never), name);
    }
  });

  it('rechaza una respuesta con otra forma', () => {
    assert.throws(() => parseWmoAlerts({ error: 'mantenimiento' }));
  });
});

describe('mar, lluvia, ríos y sismos', () => {
  it('lee la tabla de la NOAA aunque el signo pegue las columnas', () => {
    const weeks = parseSeaTemperature(
      ' Week          SST SSTA     SST SSTA\n 24DEC2025     22.9-0.4     25.1 0.1     26.2-0.5     28.1-0.3\n 16DEC2026     28.8 6.0     30.1 4.9     30.2 3.6     29.9 1.4\n'
    );
    assert.deepEqual(weeks, [
      { week: '2025-12-24', temperature: 22.9, anomaly: -0.4 },
      { week: '2026-12-16', temperature: 28.8, anomaly: 6 },
    ]);
    assert.throws(() => parseSeaTemperature('<html>Mantenimiento</html>'));
  });

  it('conserva los huecos de lluvia como huecos y no como cero', () => {
    const place = { daily: { time: ['2026-12-22', '2026-12-23'], precipitation_sum: [43.2, null] } };
    const rain = parseRain(Array.from({ length: 9 }, () => place));
    assert.deepEqual(rain.cities[0], { name: 'Esmeraldas', millimeters: [43.2, null] });
    assert.throws(() => parseRain([place]));
  });

  it('omite los días sin dato de los ríos', () => {
    const place = { daily: { time: ['2026-12-22', '2026-12-23'], river_discharge: [4148.54, null] } };
    assert.deepEqual(parseRivers([place, place, place])[0].days, [{ date: '2026-12-22', flow: 4148.54 }]);
  });

  it('traduce el lugar del sismo y solo enlaza al USGS', () => {
    const quake = (place: string, url: string) => ({
      id: 'us1',
      properties: { mag: 4.3, place, time: 1797876809933, url },
      geometry: { coordinates: [-78.5, -5.1, 10.2] },
    });
    const [first, second] = parseQuakes({
      features: [
        quake('48 km NNW of La Peca, Peru', 'https://earthquake.usgs.gov/earthquakes/eventpage/us1'),
        quake('18 km W of Palora, Ecuador', 'javascript:alert(1)'),
      ],
    });
    assert.equal(first.place, '48 km al NNO de La Peca, Perú');
    assert.equal(first.depthKm, 10);
    assert.equal(second.place, '18 km al O de Palora, Ecuador');
    assert.equal(second.url, 'https://earthquake.usgs.gov/');
  });
});

describe('copia guardada de cada fuente', () => {
  it('muestra la última copia cuando la fuente falla y se recupera después', async () => {
    let now = 1_000_000;
    let calls = 0;
    let broken = false;
    const read = createLiveSource(
      async () => {
        calls += 1;
        if (broken) throw new Error('caída');
        return calls;
      },
      1_000,
      () => now
    );
    assert.deepEqual([(await read()).status, (await read()).data, calls], ['live', 1, 1]);

    broken = true;
    now += 5_000;
    const saved = await read();
    assert.deepEqual([saved.status, saved.data], ['saved', 1]);
    assert.equal(saved.fetchedAt, new Date(1_000_000).toISOString());
    await read();
    assert.equal(calls, 2, 'no insiste durante el minuto de espera');

    broken = false;
    now += 61_000;
    assert.deepEqual(await read(), { status: 'live', fetchedAt: new Date(now).toISOString(), data: 3 });
  });

  it('no inventa datos si la fuente nunca respondió, y une las consultas simultáneas', async () => {
    let calls = 0;
    const read = createLiveSource(async () => {
      calls += 1;
      throw new Error('caída');
    }, 1_000);
    const results = await Promise.all([read(), read(), read()]);
    assert.equal(calls, 1);
    assert.deepEqual(results[2], { status: 'unavailable', fetchedAt: null, data: null });
  });
});

describe('GET /api/v1/live', () => {
  let server: StartedServer;
  before(async () => {
    server = await startTestServer({ LIVE_SOURCES: 'off' });
  });
  after(() => server.stop());

  it('responde completo con las fuentes apagadas', async () => {
    const { res, body } = await jsonFetch(`${server.baseUrl}/api/v1/live`);
    assert.equal(res.status, 200);
    assert.deepEqual(Object.keys(body).sort(), ['alerts', 'quakes', 'rain', 'rivers', 'sea']);
    assert.deepEqual(body.alerts, { status: 'unavailable', fetchedAt: null, data: null });
  });
});
