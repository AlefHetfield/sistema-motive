import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import { startLocalApi } from './support/localApi.mjs';

process.env.SESSION_SECRET ||= 'segredo-so-de-teste';

// Uma rota de cada parte do sistema. Todas precisam recusar quem foi desativado.
const PROTECTED = [
  ['GET', '/api/auth/me'], ['PUT', '/api/auth/change-password', {}], ['PUT', '/api/auth/profile', {}],
  ['GET', '/api/properties?view=summary'], ['GET', '/api/properties/backup'],
  ['GET', '/api/matriculas/metadata'], ['GET', '/api/market'], ['POST', '/api/receipts/company', {}],
  ['GET', '/api/contracts'], ['GET', '/api/contracts/1'], ['POST', '/api/contracts/standalone', {}], ['POST', '/api/contracts/preview', {}],
  ['GET', '/api/clients'], ['GET', '/api/tasks'], ['GET', '/api/notes'], ['GET', '/api/engineerings'], ['GET', '/api/property-prospects'],
  ['GET', '/api/calendar/status'], ['GET', '/api/releases'], ['GET', '/api/activities/recent'], ['GET', '/api/users'],
];

let api;
let admin;
before(async () => { api = await startLocalApi(); admin = await api.login('ADM'); });
after(() => api?.stop());

test('usuário desativado perde o acesso na hora em todas as áreas', async () => {
  const target = await api.login('ADM');
  assert.equal((await target.call('GET', '/api/properties/backup')).status, 200);
  assert.equal((await target.call('GET', '/api/contracts')).status, 200);
  assert.equal((await admin.call('PUT', `/api/users/${target.id}`, { isActive: false })).status, 200);
  const results = await Promise.all(PROTECTED.map(async ([method, path, body]) => [`${method} ${path}`, (await target.call(method, path, body)).status]));
  assert.deepEqual(results.filter(([, status]) => status !== 401), [], 'Toda rota deve responder 401 para um usuário desativado.');
});

test('usuário reativado volta a usar a mesma sessão', async () => {
  const target = await api.login('CORRETOR');
  await admin.call('PUT', `/api/users/${target.id}`, { isActive: false });
  assert.equal((await target.call('GET', '/api/properties?view=summary')).status, 401);
  await admin.call('PUT', `/api/users/${target.id}`, { isActive: true });
  assert.equal((await target.call('GET', '/api/properties?view=summary')).status, 200);
});

test('usuário excluído perde o acesso na hora', async () => {
  const target = await api.login('CORRETOR');
  assert.equal((await target.call('GET', '/api/matriculas/metadata')).status, 200);
  assert.equal((await admin.call('DELETE', `/api/users/${target.id}`)).status, 204);
  assert.equal((await target.call('GET', '/api/matriculas/metadata')).status, 401);
});

test('troca de perfil vale na hora, sem esperar novo login', async () => {
  const target = await api.login('ADM');
  assert.equal((await target.call('GET', '/api/properties/backup')).status, 200);
  await admin.call('PUT', `/api/users/${target.id}`, { role: 'CORRETOR' });
  assert.equal((await target.call('GET', '/api/properties/backup')).status, 403);
  assert.equal((await target.call('GET', '/api/users')).status, 403);
  assert.equal((await target.call('GET', '/api/properties?view=summary')).status, 200);
});

test('banco fora do ar responde 503, sem liberar a rota nem encerrar a sessão', async t => {
  const { createAuth } = await import('../api/auth.js');
  const { encodeSession } = await import('../api/session.js');
  const { requireAuth, requireRole } = createAuth({ user: { findUnique: async () => { throw new Error('sem banco'); } } });
  const app = express();
  app.use(cookieParser());
  app.get('/livre', requireAuth, (_req, res) => res.json({ liberado: true }));
  app.get('/adm', requireRole('ADM'), (_req, res) => res.json({ liberado: true }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  for (const path of ['/livre', '/adm']) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { headers: { Cookie: `motive_session=${encodeSession({ id: 1, role: 'ADM' })}` } });
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('set-cookie'), null);
  }
});
