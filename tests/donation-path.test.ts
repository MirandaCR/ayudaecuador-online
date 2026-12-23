import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { OFFICIAL_ASAMBLEA_CENTERS } from '../src/data/officialAsambleaCenters.ts';
import { OFFICIAL_MTDH_CENTERS } from '../src/data/officialMtdhCenters.ts';
import {
  QUANTITY_MAX,
  SUPPLIES,
  TRACK_STAGES,
  TRACK_STATUS,
  deliveryPoints,
  describeDelivery,
  distanceKm,
  findDeliveryCode,
  findFolio,
  formatDeliveryCode,
  supplyNames,
} from '../src/lib/donation.ts';
import { DONATION_STATUS_LABELS } from '../src/types/sitedeck.ts';
import { jsonFetch, startTestServer, type StartedServer } from './helpers.ts';

const CENTERS = [...OFFICIAL_MTDH_CENTERS, ...OFFICIAL_ASAMBLEA_CENTERS];
const ALL = SUPPLIES.map((supply) => supply.category);
const GUAYAQUIL = { latitude: -2.19, longitude: -79.89 };

describe('elegir insumos y punto de entrega', () => {
  it('ordena por cercanía y todos los puntos reciben lo elegido', () => {
    const points = deliveryPoints(CENTERS, ['agua', 'ropa'], '', GUAYAQUIL);
    assert.ok(points.length > 0);
    points.forEach(({ center, distanceKm: km }, i) => {
      assert.ok(center.accepted_types.includes('agua') && center.accepted_types.includes('ropa'));
      if (i > 0) assert.ok(km! >= points[i - 1].distanceKm!);
    });
    assert.equal(points[0].center.province, 'Guayas');
  });

  it('filtra por provincia sin depender de tildes y omite cerrados o incompatibles', () => {
    assert.ok(deliveryPoints(CENTERS, ['agua'], 'Manabi', null).every((p) => p.center.province === 'Manabí'));
    const [first] = CENTERS;
    assert.equal(deliveryPoints([{ ...first, operational_status: 'cerrado_temporal' }], ['agua'], '', null).length, 0);
    assert.equal(deliveryPoints([{ ...first, accepted_types: ['agua'] }], ['agua', 'ropa'], '', null).length, 0);
  });

  it('mide distancias reales', () => {
    const km = distanceKm(GUAYAQUIL, { latitude: -0.22, longitude: -78.51 });
    assert.ok(km > 260 && km < 275, String(km));
  });

  it('describe una entrega con uno o varios insumos', () => {
    assert.deepEqual(describeDelivery(['agua'], { agua: ' 4 cajas ' }), {
      category: 'agua',
      item_description: 'Agua: 4 cajas',
      quantity: '4 cajas',
    });
    const both = describeDelivery(['ropa', 'agua'], { ropa: '2 fundas', agua: '4 cajas' });
    assert.equal(both.item_description, 'Agua: 4 cajas · Ropa: 2 fundas');
    assert.equal(both.quantity, '2 tipos de insumo');
    assert.equal(supplyNames(['ropa', 'agua']), 'agua y ropa');
  });

  it('reconoce el folio escrito o dentro del enlace del QR', () => {
    assert.equal(findFolio(' don-ec-20261222-a1b2 '), 'DON-EC-20261222-A1B2');
    assert.equal(findFolio('https://ayudaecuador.online/r/lot-DON-EC-20261222-A1B2'), 'DON-EC-20261222-A1B2');
    assert.equal(findFolio('#lote-DON-EC-20261222-A1B2'), 'DON-EC-20261222-A1B2');
    assert.equal(findFolio('hola'), null);
  });

  it('reconoce el código de entrega del QR o escrito a mano, y no lo confunde con el folio', () => {
    assert.equal(findDeliveryCode('https://x.ec/#lote-DON-EC-20261222-A1B2.K7QM2P9D'), 'K7QM2P9D');
    assert.equal(findDeliveryCode(' k7qm-2p9d '), 'K7QM2P9D');
    assert.equal(findDeliveryCode('#lote-DON-EC-20261222-A1B2'), null);
    assert.equal(findDeliveryCode('K7QM'), null);
    assert.equal(formatDeliveryCode('K7QM2P9D'), 'K7QM-2P9D');
  });

  it('explica cada estado que existe en el servidor', () => {
    assert.deepEqual(Object.keys(TRACK_STATUS).sort(), Object.keys(DONATION_STATUS_LABELS).sort());
    for (const { stage } of Object.values(TRACK_STATUS)) assert.ok(TRACK_STAGES[stage]);
  });
});

describe('registrar, seguir y confirmar una donación', () => {
  let server: StartedServer;
  before(async () => {
    server = await startTestServer();
  });
  after(() => server.stop());

  it('completa el camino con los seis insumos a la vez y no publica el contacto', async () => {
    const quantities = Object.fromEntries(ALL.map((category) => [category, 'x'.repeat(QUANTITY_MAX)]));
    const headers = { 'Content-Type': 'application/json' };
    const created = await jsonFetch(`${server.baseUrl}/api/v1/donations`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        actor_type: 'persona',
        donor_name: 'Apodo de prueba',
        donor_contact: 'camino@example.org',
        intent: 'donar_bienes',
        ...describeDelivery(ALL, quantities),
        origin_province: 'Guayas',
        target_center_slug: CENTERS[0].slug,
      }),
    });
    assert.equal(created.res.status, 201, JSON.stringify(created.body));
    const { folio } = created.body.donation as { folio: string };
    const code = String(created.body.delivery_code);
    assert.equal(findDeliveryCode(code), code);

    const label = await jsonFetch(`${server.baseUrl}/api/v1/donations/${folio}/qr`, { headers: { 'X-Delivery-Code': code } });
    assert.match(String(label.body.qr_svg), /<svg/);
    assert.equal(findFolio(String(label.body.target_url)), folio, 'el QR lleva al folio');
    assert.equal(findDeliveryCode(String(label.body.target_url)), code, 'y a su código');

    const confirmed = await jsonFetch(`${server.baseUrl}/api/v1/donations/${folio}/confirm-qr`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ receiver_name: 'Bodega', delivery_code: formatDeliveryCode(code).toLowerCase() }),
    });
    assert.equal(confirmed.res.status, 200);

    const found = await jsonFetch(`${server.baseUrl}/api/v1/donations?q=${folio}`);
    const [lot] = found.body.donations as { status: string }[];
    assert.equal(lot.status, 'verificado');
    assert.ok(!JSON.stringify(found.body).includes('camino@example.org'));
  });
});
