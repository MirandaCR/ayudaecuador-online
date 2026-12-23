import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { jsonFetch, sha256Hex, startTestServer, type StartedServer } from './helpers.ts';

const token = (role: string) => `prueba-entregas-${role}`;
const ROLES = ['super_admin', 'coordinator', 'center_admin', 'field_reporter', 'official_media'];
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const as = (role: string) => ({ ...JSON_HEADERS, Authorization: `Bearer ${token(role)}` });

describe('solo el equipo o quien tiene la etiqueta cambia el estado de una donación', { timeout: 60000 }, () => {
  let server: StartedServer;
  let folio = '';
  let code = '';
  /** Cada caso llega desde otra dirección para no toparse con el límite de solicitudes por minuto. */
  let visitor = 0;
  const from = () => ({ 'X-Forwarded-For': `10.0.0.${visitor}` });

  const send = (method: string, path: string, body: unknown, headers: Record<string, string> = JSON_HEADERS) =>
    jsonFetch(`${server.baseUrl}/api/v1${path}`, { method, headers: { ...headers, ...from() }, body: JSON.stringify(body) });
  const statusOf = async () =>
    ((await jsonFetch(`${server.baseUrl}/api/v1/donations?q=${folio}`, { headers: from() })).body.donations as { status: string }[])[0].status;
  const confirm = (body: Record<string, unknown>, headers?: Record<string, string>) =>
    send('POST', `/donations/${folio}/confirm-qr`, { receiver_name: 'Bodega', ...body }, headers);

  before(async () => {
    server = await startTestServer({
      CURATOR_TOKENS: ROLES.map((role) => `${role}:${sha256Hex(token(role))}`).join(','),
    });
  });
  after(() => server?.stop());

  beforeEach(async () => {
    visitor += 1;
    const { res, body } = await send('POST', '/donations', {
      actor_type: 'persona',
      donor_name: 'Apodo de prueba',
      donor_contact: 'proteccion@example.org',
      category: 'agua',
      item_description: 'Agua: 3 cajas',
      quantity: '3 cajas',
      origin_province: 'Azuay',
      target_center_slug: 'mtdh-azuay-cuenca-sucre',
    });
    assert.equal(res.status, 201);
    folio = (body.donation as { folio: string }).folio;
    code = String(body.delivery_code);
  });

  it('rechaza cambios anónimos, con rol declarado o con un rol que no opera entregas', async () => {
    const path = `/donations/${folio}/status`;
    assert.equal((await send('PATCH', path, { status: 'almacenado' })).res.status, 401);
    assert.equal((await send('PATCH', path, { status: 'almacenado', actor_role: 'super_admin' })).res.status, 401);
    assert.equal((await send('PATCH', path, { status: 'almacenado', delivery_code: code })).res.status, 401);
    assert.equal((await send('PATCH', path, { status: 'almacenado' }, as('official_media'))).res.status, 403);
    assert.equal(await statusOf(), 'comprometido');
  });

  for (const role of ROLES.slice(0, 4)) {
    it(`permite avanzar el estado a ${role}`, async () => {
      assert.equal((await send('PATCH', `/donations/${folio}/status`, { status: 'almacenado' }, as(role))).res.status, 200);
      assert.equal(await statusOf(), 'almacenado');
    });
  }

  it('no confirma la recepción sin código o con uno equivocado', async () => {
    for (const delivery_code of [undefined, '', 'AAAAAAAA', folio, 123, { a: 1 }, 'A'.repeat(5000)]) {
      assert.equal((await confirm({ delivery_code })).res.status, 403);
    }
    assert.equal((await confirm({}, as('official_media'))).res.status, 403);
    assert.equal(await statusOf(), 'comprometido');
  });

  it('confirma con el código de la etiqueta una sola vez, sin duplicar reintentos', async () => {
    const first = await confirm({ delivery_code: code, idempotency_key: 'intento-1' });
    assert.equal(first.res.status, 200);
    assert.equal((await confirm({ delivery_code: code, idempotency_key: 'intento-1' })).body.deduplicated, true);
    assert.equal((await confirm({ delivery_code: code, receiver_name: 'Otra persona' })).res.status, 409);
    const { body } = await jsonFetch(`${server.baseUrl}/api/v1/donations?q=${folio}`, { headers: from() });
    assert.ok(!JSON.stringify(body).includes('Otra persona'));
  });

  it('el código de una donación no sirve para otra', async () => {
    const other = code;
    const created = await send('POST', '/donations', {
      donor_name: 'Otro apodo',
      donor_contact: 'otra@example.org',
      category: 'agua',
      item_description: 'Agua: 1 caja',
      quantity: '1 caja',
      target_center_slug: 'mtdh-azuay-cuenca-sucre',
    });
    folio = (created.body.donation as { folio: string }).folio;
    assert.equal((await confirm({ delivery_code: other })).res.status, 403);
  });

  it('el equipo confirma sin código', async () => {
    assert.equal((await confirm({}, as('center_admin'))).res.status, 200);
  });

  it('ninguna consulta pública revela el código ni su hash', async () => {
    for (const path of [`/donations?q=${folio}`, `/donations/${folio}/qr`, '/short-links', '/short-links?kind=donation_lot']) {
      const text = JSON.stringify((await jsonFetch(`${server.baseUrl}/api/v1${path}`, { headers: from() })).body);
      assert.ok(text.includes(folio), path);
      assert.ok(!text.includes(code) && !text.includes('delivery_code'), path);
    }
  });
});
