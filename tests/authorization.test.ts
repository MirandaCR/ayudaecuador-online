import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  TEST_ADMIN_TOKEN,
  TEST_CURATOR_TOKEN,
  curatorTokenHeader,
  jsonFetch,
  sha256Hex,
  startTestServer,
  type StartedServer,
} from './helpers.ts';

const MEDIA_TOKEN = 'test-media-token-ayudaecuador';
const CENTER_TOKEN = 'test-center-token-ayudaecuador';
const JSON_HEADERS = { 'Content-Type': 'application/json' };

describe('el rol sale de la credencial, no del cliente', { timeout: 60000 }, () => {
  let server: StartedServer;

  const send = (method: string, path: string, body: unknown, headers: Record<string, string> = JSON_HEADERS) =>
    jsonFetch(`${server.baseUrl}${path}`, { method, headers, body: JSON.stringify(body) });

  before(async () => {
    server = await startTestServer({
      CURATOR_TOKENS: [
        `coordinator:${sha256Hex(TEST_CURATOR_TOKEN)}`,
        `super_admin:${sha256Hex(TEST_ADMIN_TOKEN)}`,
        `official_media:${sha256Hex(MEDIA_TOKEN)}`,
        `center_admin:${sha256Hex(CENTER_TOKEN)}`,
      ].join(','),
    });
  });

  after(async () => {
    await server?.stop();
  });

  // Cuerpos válidos salvo por la credencial: si el rol declarado volviera a contar, no darían 403.
  const forged: Array<[string, string, Record<string, unknown>]> = [
    ['PATCH', '/api/v1/emergencies/emg_seed_v-14/status', { status: 'cerrada' }],
    ['PATCH', '/api/v1/factcheck/x/review', { verdict: 'verificado_real', explanation: 'Explicación de prueba' }],
    ['POST', '/api/v1/intelligence/rss-sources', { name: 'Fuente falsa', url: 'https://example.org/rss' }],
    ['DELETE', '/api/v1/intelligence/rss-sources/x?actor_role=super_admin', {}],
    ['PATCH', '/api/v1/volunteers/activities/x/verify', { status: 'verificado' }],
    ['PATCH', '/api/v1/governance/entities/x/status', { status: 'verificado' }],
    ['POST', '/api/v1/governance/entities/x/assign-manager', { manager_label: 'Gestor falso' }],
    ['PATCH', '/api/v1/infrastructure/x', { status: 'cerrado' }],
    ['PATCH', '/api/v1/messages/threads/x/flag', { status: 'bloqueado' }],
    ['PATCH', '/api/v1/sources/AN-CASAS-2026/review', { action: 'revoke', reason: 'Prueba' }],
    ['POST', '/api/v2/reunification/cases/reu-m-2003/moderate', { decision: 'reject' }],
    ['POST', '/api/v2/reunification/claims/x/review', { decision: 'reject' }],
    ['POST', '/api/v2/reunification/matches/x/review', { decision: 'dismiss' }],
    ['POST', '/api/v1/paquidermus/apps', { name: 'App falsa' }],
    ['POST', '/api/v1/paquidermus/apps/x/rotate', {}],
    ['POST', '/api/v1/paquidermus/apps/x/revoke', {}],
    ['POST', '/api/v1/ucan/issue', { ability_can: 'package/track', resource_with: 'ayudaec:lot:1' }],
    ['POST', '/api/v1/ucan/revoke', { target: 'abcd1234' }],
    ['POST', '/api/v1/redir/branded-domain', { domain: 'qr.example.org' }],
    ['POST', '/api/v1/federated/custody/create', { cargo_summary: 'Agua', origin_center: 'A', destination_center: 'B' }],
  ];

  for (const [method, path, body] of forged) {
    it(`rechaza super_admin declarado: ${method} ${path}`, async () => {
      const { res } = await send(method, path, { ...body, actor_role: 'super_admin' });
      assert.equal(res.status, 403);
    });
  }

  it('no abre la bandeja de mensajes con actor_role en la URL', async () => {
    const { res } = await jsonFetch(`${server.baseUrl}/api/v1/messages/threads?actor_role=super_admin`);
    assert.equal(res.status, 401);
  });

  it('no responde como moderador en un hilo ajeno', async () => {
    const identity = async (name: string, id: string) =>
      (await send('POST', '/api/v1/identity/session', { full_name: name, id_document: id })).body.token as string;
    const owner = await identity('Persona Remitente', '1710034065');
    const created = await send('POST', '/api/v1/messages/threads', {
      target_slug: 'mtdh-napo-tena', target_name: 'Tena', subject: 'Consulta', message: 'Mensaje de prueba',
    }, { ...JSON_HEADERS, Authorization: `Bearer ${owner}` });
    assert.equal(created.res.status, 201);
    const id = (created.body.thread as { id: string }).id;

    const forgedReply = await send('POST', `/api/v1/messages/threads/${id}/reply`, {
      message: 'Respuesta falsa', actor_role: 'super_admin',
    });
    assert.equal(forgedReply.res.ok, false);

    // La identidad ocupa Authorization; la credencial viaja aparte y debe reconocerse.
    const blocked = await send('PATCH', `/api/v1/messages/threads/${id}/flag`, { status: 'bloqueado' }, {
      ...JSON_HEADERS, Authorization: `Bearer ${owner}`, 'X-Curator-Token': CENTER_TOKEN,
    });
    assert.equal(blocked.res.status, 200);
  });

  it('deja como público lo que envía un super_admin declarado', async () => {
    const source = await send('POST', '/api/v1/sources', {
      title: 'Fuente de prueba falsificada', issuer_name: 'Emisor falso', address_summary: 'Dirección de prueba',
      origin_kind: 'pdf_oficial', requested_tier: 1, actor_role: 'super_admin',
    });
    assert.equal(source.res.status, 201);
    const record = source.body.source as { verification_status: string; submitted_by_role: string };
    assert.notEqual(record.verification_status, 'verificada');
    assert.equal(record.submitted_by_role, 'public');

    const check = await send('POST', '/api/v1/factcheck', {
      headline: 'Titular falsificado de prueba', claim_summary: 'Afirmación de prueba sin revisar',
      media_kind: 'texto', verdict: 'verificado_real', explanation: 'Publicación directa falsa', actor_role: 'super_admin',
    });
    assert.equal(check.res.status, 201);
    assert.equal((check.body.item as { published_at: string | null }).published_at, null);
  });

  it('un delta federado no hereda el rol que declara', async () => {
    const delta = (key: string) => ({
      events: [{
        event_id: key, idempotency_key: key, origin_node_id: 'main-ec-01', origin_layer: 'main',
        hlc: { wall_ms: Date.now(), logical: 1, node_id: 'main' }, entity_type: 'identity', entity_id: key,
        prev_state: 'pending', next_state: 'verified', actor_role: 'super_admin', human_signed: true,
      }],
    });
    const outcome = (body: Record<string, unknown>) => (body.results as Array<{ outcome: string }>)[0].outcome;
    const forgedDelta = await send('POST', '/api/v1/federated/deltas/sync', delta('forged-1'));
    assert.equal(outcome(forgedDelta.body), 'rejected_rbac');
    const signed = await send('POST', '/api/v1/federated/deltas/sync', delta('signed-1'), curatorTokenHeader(TEST_ADMIN_TOKEN));
    assert.equal(outcome(signed.body), 'applied');
  });

  it('acepta la credencial correcta y respeta los límites de cada rol', async () => {
    const path = '/api/v1/emergencies/emg_seed_v-14/status';
    const byCoordinator = await send('PATCH', path, { status: 'en_monitoreo' }, curatorTokenHeader());
    assert.equal(byCoordinator.res.status, 403);
    const byMedia = await send('PATCH', path, { status: 'en_monitoreo' }, curatorTokenHeader(MEDIA_TOKEN));
    assert.equal(byMedia.res.status, 200);

    const app = await send('POST', '/api/v1/paquidermus/apps', { name: 'App legítima' }, curatorTokenHeader());
    assert.equal(app.res.status, 201);

    const custody = { cargo_summary: 'Agua', origin_center: 'A', destination_center: 'B' };
    const byCenter = await send('POST', '/api/v1/federated/custody/create', custody, curatorTokenHeader(CENTER_TOKEN));
    assert.equal(byCenter.res.status, 201);
    const centerCurates = await send('POST', '/api/v1/ontology/edges', {}, curatorTokenHeader(CENTER_TOKEN));
    assert.equal(centerCurates.res.status, 403);
  });
});
