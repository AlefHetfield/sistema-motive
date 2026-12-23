// Tipo do compromisso na agenda: grava, lê e limpa campos antigos na edição.
// Nenhuma chamada sai para o Google: credenciais falsas e fetch substituído.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.GOOGLE_CALENDAR_CLIENT_EMAIL = 'teste@exemplo.invalid';
process.env.GOOGLE_CALENDAR_PRIVATE_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' });
process.env.GOOGLE_CALENDAR_ID = 'agenda-de-teste';

const calls = [];
globalThis.fetch = async (url, options = {}) => {
  const target = new URL(url);
  if (target.href === 'https://oauth2.googleapis.com/token') {
    return new Response(JSON.stringify({ access_token: 'token-falso', expires_in: 3600 }), { status: 200 });
  }
  assert.equal(target.origin, 'https://www.googleapis.com', 'Só o endereço esperado (simulado)');
  const body = options.body ? JSON.parse(options.body) : null;
  calls.push({ method: options.method || 'GET', path: target.pathname, body });
  return new Response(JSON.stringify({ id: 'evento-1', summary: body?.summary, start: body?.start, end: body?.end, extendedProperties: body?.extendedProperties }), { status: 200 });
};

const { createCalendarRouter, normalizeInput } = await import('../api/calendarRoutes.js');
const { buildEventPayload, createCalendarEvent, normalizeEvent, updateCalendarEvent } = await import('../api/googleCalendar.js');

const base = { title: 'Visita - Alfa', start: '2026-12-03T12:00:00.000Z', end: '2026-12-03T13:30:00.000Z' };

test('aceita só os tipos conhecidos', () => {
  assert.equal(normalizeInput({ ...base, eventType: 'captacao' }).eventType, 'captacao');
  assert.equal(normalizeInput({ ...base, eventType: 'reuniao' }).eventType, '');
  assert.equal(normalizeInput(base).eventType, '');
  assert.equal(normalizeInput({ ...base, propertyId: '12' }).propertyId, 12);
  assert.equal(normalizeInput({ ...base, propertyId: 'abc' }).propertyId, null, 'Imóvel inválido não vira "NaN"');
  assert.equal(normalizeInput({ ...base, propertyId: null }).propertyId, null);
});

test('criar grava o tipo e só os campos preenchidos', async () => {
  calls.length = 0;
  const saved = await createCalendarEvent(normalizeInput({ ...base, eventType: 'visita', propertyId: 7, clientName: 'Ana', brokerName: '' }));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'POST');
  assert.deepEqual(calls[0].body.extendedProperties.private, { source: 'sistema-motive', eventType: 'visita', propertyId: '7', clientName: 'Ana' });
  assert.equal(saved.eventType, 'visita');
  assert.equal(saved.clientName, 'Ana');
});

test('editar apaga no Google o que ficou vazio (visita virou folga)', async () => {
  calls.length = 0;
  await updateCalendarEvent('evento-1', normalizeInput({ title: 'Folga Diego', start: '2026-12-06', end: '2026-12-07', allDay: true, eventType: 'folga', brokerName: 'Diego', propertyId: null, clientName: '' }));
  assert.equal(calls[0].method, 'PATCH');
  assert.match(calls[0].path, /\/events\/evento-1$/);
  assert.deepEqual(calls[0].body.extendedProperties.private, { source: 'sistema-motive', eventType: 'folga', propertyId: null, clientName: null, brokerName: 'Diego' });
  assert.deepEqual(calls[0].body.start, { date: '2026-12-06', dateTime: null, timeZone: null }, 'Virou dia inteiro: o horário antigo é apagado');
  assert.deepEqual(calls[0].body.end, { date: '2026-12-07', dateTime: null, timeZone: null });
});

test('editar folga para engenharia com horário apaga a data antiga (evita "Invalid start time")', async () => {
  calls.length = 0;
  await updateCalendarEvent('evento-1', normalizeInput({ title: 'Engenharia - (alef)', start: '2026-12-10T12:00:00.000Z', end: '2026-12-10T13:30:00.000Z', allDay: false, eventType: 'engenharia', brokerName: 'alef' }));
  assert.deepEqual(calls[0].body.start, { dateTime: '2026-12-10T12:00:00.000Z', timeZone: 'America/Sao_Paulo', date: null });
  assert.deepEqual(calls[0].body.end, { dateTime: '2026-12-10T13:30:00.000Z', timeZone: 'America/Sao_Paulo', date: null });
});

test('criar não manda campos nulos de horário', () => {
  assert.deepEqual(buildEventPayload({ ...base, allDay: false }).start, { dateTime: base.start, timeZone: 'America/Sao_Paulo' });
  assert.deepEqual(buildEventPayload({ ...base, allDay: true, start: '2026-12-06', end: '2026-12-07' }).start, { date: '2026-12-06' });
});

test('sem limpar na criação nem tipo inventado na leitura', () => {
  const payload = buildEventPayload({ ...base, eventType: '', propertyId: null, clientName: '', brokerName: '' });
  assert.deepEqual(payload.extendedProperties.private, { source: 'sistema-motive' });
  assert.equal(normalizeEvent({ id: 'x', extendedProperties: { private: { eventType: 'engenharia' } } }).eventType, 'engenharia');
  assert.equal(normalizeEvent({ id: 'x', extendedProperties: { private: { eventType: 'qualquer' } } }).eventType, '');
  assert.equal(normalizeEvent({ id: 'x' }).eventType, '', 'Evento antigo, sem tipo: o título decide');
});

test('lembrete não é gravado: no Google ele só valeria para a conta de serviço', async () => {
  calls.length = 0;
  await createCalendarEvent(normalizeInput({ ...base, reminderMinutes: '1440' }));
  await updateCalendarEvent('evento-1', normalizeInput({ ...base, reminderMinutes: '1440' }));
  assert.deepEqual(calls.map(call => 'reminders' in call.body), [false, false], 'Editar não mexe no lembrete existente');
});

test('lista de corretores: só nomes de usuários ativos, atrás da permissão', async () => {
  const { default: express } = await import('express');
  const { get } = await import('node:http');
  const queries = [];
  const prisma = { user: { findMany: async query => { queries.push(query); return [{ nome: 'Bia' }, { nome: 'Diego' }]; } } };
  let allowed = true;
  const app = express();
  app.use('/calendar', createCalendarRouter(prisma, (_req, res, next) => (allowed ? next() : res.status(403).json({}))));
  const server = await new Promise(resolve => { const started = app.listen(0, '127.0.0.1', () => resolve(started)); });
  const read = () => new Promise((resolve, reject) => get({ port: server.address().port, host: '127.0.0.1', path: '/calendar/brokers', agent: false }, response => {
    let text = '';
    response.on('data', chunk => { text += chunk; });
    response.on('end', () => resolve({ status: response.statusCode, body: JSON.parse(text) }));
  }).on('error', reject));
  try {
    assert.deepEqual(await read(), { status: 200, body: { brokers: ['Bia', 'Diego'] } });
    assert.deepEqual(queries[0].where, { isActive: true });
    assert.deepEqual(queries[0].select, { nome: true });
    allowed = false;
    assert.equal((await read()).status, 403);
  } finally { server.close(); }
});

test('agenda é exclusiva de administradores e assistentes', async () => {
  const { readFile } = await import('node:fs/promises');
  const server = await readFile(new URL('../api/server.js', import.meta.url), 'utf8');
  assert.match(server, /app\.use\('\/api\/calendar', createCalendarRouter\(prisma, requireRole\('ADM', 'ASSISTENTE'\)\)\)/);
  const app = await readFile(new URL('../frontend/src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /path="agenda" element=\{<PrivateRoute requiredRole=\{\['ADM', 'ASSISTENTE'\]\}><CalendarPage \/>/);
});
