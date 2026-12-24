import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startLocalApi } from './support/localApi.mjs';

let api;
let admin;
let assistant;

const newClient = (data = {}) => api.prisma.client.create({ data: { nome: 'QA lixeira', corretor: 'QA', status: 'Aprovado', ...data } });
const newContract = clientId => api.prisma.contract.create({ data: { clientId, createdById: admin.id, createdByName: 'QA', buyerName: 'QA', propertyValue: 1, financed: 1, contractData: {} } });
const trash = (user, client) => user.call('DELETE', `/api/clients/${client.id}`);

before(async () => { api = await startLocalApi(); admin = await api.login('ADM'); assistant = await api.login('ASSISTENTE'); });
after(() => api?.stop());

test('excluir manda para a lixeira, guarda os contratos e registra quem excluiu', async () => {
  const client = await newClient({ comissaoEstimada: '1000.00' });
  await newContract(client.id);
  assert.equal((await trash(assistant, client)).status, 204);
  assert.equal((await admin.call('GET', '/api/clients')).data.some(item => item.id === client.id), false);
  assert.equal(await api.prisma.contract.count({ where: { clientId: client.id } }), 1);
  const [log] = await api.prisma.activityLog.findMany({ where: { clientId: client.id, action: 'deleted' } });
  assert.equal(log?.userName, assistant.nome);
  const { status, data } = await assistant.call('GET', '/api/clients/trash');
  assert.equal(status, 200);
  const item = data.find(entry => entry.id === client.id);
  assert.equal(item.excluidoPor, assistant.nome);
  assert.ok(Date.now() - new Date(item.excluidoEm).getTime() < 60_000);
  assert.equal(item.contratos, 1);
  assert.equal(Object.hasOwn(item, 'comissaoEstimada'), false, 'A lixeira não pode mostrar a comissão ao assistente.');
});

test('restaurar devolve o cliente como estava, com contratos e tempo de etapa', async () => {
  const client = await newClient({ status: 'Inconforme', emEspera: true, motivoEspera: 'QA' });
  await newContract(client.id);
  const since = new Date('2026-11-01T12:00:00Z');
  await api.prisma.activityLog.create({ data: { clientId: client.id, clientNome: client.nome, action: 'status_changed', statusAntes: 'Aprovado', statusDepois: 'Inconforme', userName: 'QA', createdAt: since } });
  await trash(admin, client);
  assert.equal((await assistant.call('POST', `/api/clients/${client.id}/restore`)).status, 200);
  const { status, data } = await admin.call('GET', `/api/clients/${client.id}`);
  assert.equal(status, 200);
  assert.deepEqual([data.status, data.emEspera, data.motivoEspera, data.excluidoEm, data.excluidoPor], ['Inconforme', true, 'QA', null, null]);
  assert.equal(new Date(data.statusSince).toISOString(), since.toISOString());
  assert.equal((await admin.call('GET', `/api/clients/${client.id}/contracts`)).data.length, 1);
  assert.equal(await api.prisma.activityLog.count({ where: { clientId: client.id, action: 'restored', userName: assistant.nome } }), 1);
  assert.equal((await admin.call('GET', '/api/clients/trash')).data.some(entry => entry.id === client.id), false);
});

test('cliente na lixeira não abre, não muda e não recebe nada novo', async () => {
  const client = await newClient();
  const contract = await newContract(client.id);
  await trash(admin, client);
  const base = `/api/clients/${client.id}`;
  const attempts = [
    ['GET', base], ['PUT', base, { nome: 'Alterado' }], ['DELETE', base],
    ['GET', `${base}/activities`], ['GET', `${base}/contracts`], ['GET', `${base}x/contracts`], ['GET', `${base}/simulations`],
    ['POST', `${base}/simulations`, {}], ['POST', `${base}/contracts`, {}],
    ['GET', `/api/contracts/${contract.id}/download`], ['DELETE', `/api/contracts/${contract.id}`],
  ];
  const results = await Promise.all(attempts.map(async ([method, path, body]) => [`${method} ${path}`, (await admin.call(method, path, body)).status]));
  assert.deepEqual(results.filter(([, status]) => status !== 404), []);
  assert.equal((await api.prisma.client.findUnique({ where: { id: client.id } })).nome, 'QA lixeira');
  assert.equal(await api.prisma.contract.count({ where: { id: contract.id } }), 1);
});

test('comissões e tarefas novas ignoram a lixeira', async () => {
  const client = await newClient({ venda: true, comissaoEstimada: '500.00' });
  const report = () => admin.call('POST', '/api/clients/commission-report', { ids: [client.id] });
  assert.equal((await report()).data.items.length, 1);
  assert.equal((await admin.call('GET', `/api/tasks/clients?id=${client.id}`)).data.length, 1);
  await trash(admin, client);
  assert.equal((await report()).data.items.length, 0);
  assert.equal((await admin.call('GET', `/api/tasks/clients?id=${client.id}`)).data.length, 0);
  assert.equal((await admin.call('POST', '/api/tasks', { title: 'QA', clientId: client.id })).status, 400);
});

test('tarefa já vinculada continua editável com o cliente na lixeira', async () => {
  const client = await newClient();
  const created = await admin.call('POST', '/api/tasks', { title: 'QA tarefa', clientId: client.id });
  assert.equal(created.status, 201);
  await trash(admin, client);
  const edited = await admin.call('PATCH', `/api/tasks/${created.data.id}`, { title: 'QA editada', clientId: client.id, version: created.data.version });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.clientId, client.id);
});

test('salvar o cadastro não exclui nem restaura por engano', async () => {
  const client = await newClient();
  const { status } = await admin.call('PUT', `/api/clients/${client.id}`, { observacoes: 'ok', excluidoEm: new Date().toISOString(), excluidoPor: 'Outro' });
  assert.equal(status, 200);
  const saved = await api.prisma.client.findUnique({ where: { id: client.id } });
  assert.deepEqual([saved.observacoes, saved.excluidoEm, saved.excluidoPor], ['ok', null, null]);
});

test('restaurar quem não está na lixeira e excluir quem não existe respondem 404', async () => {
  const client = await newClient();
  assert.equal((await admin.call('POST', `/api/clients/${client.id}/restore`)).status, 404);
  assert.equal((await admin.call('DELETE', '/api/clients/2147483647')).status, 404);
});

test('corretor não vê nem mexe na lixeira', async () => {
  const broker = await api.login('CORRETOR');
  const client = await newClient();
  assert.equal((await broker.call('GET', '/api/clients/trash')).status, 403);
  assert.equal((await trash(broker, client)).status, 403);
  await trash(admin, client);
  assert.equal((await broker.call('POST', `/api/clients/${client.id}/restore`)).status, 403);
});

test('relatórios automáticos contam só clientes fora da lixeira', async () => {
  const { reportClients } = await import('../api/clientTrash.js');
  const kept = await newClient();
  const removed = await newClient();
  await trash(admin, removed);
  const ids = (await reportClients(api.prisma)).map(client => client.id);
  assert.ok(ids.includes(kept.id));
  assert.ok(!ids.includes(removed.id));
});

const purge = (user, client) => user.call('DELETE', `/api/clients/${client.id}/permanent`);
const daysAgo = days => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
const newSimulation = clientId => api.prisma.housingSimulation.create({ data: {
  clientId, createdByName: 'QA', bank: 'QA', program: 'QA', system: 'QA', propertyValue: 1, financed: 1, requiredEntry: 0, firstInstallment: 1, term: 1, effectiveRate: 1, quota: 1, inputSnapshot: {}, resultSnapshot: {},
} });
const exists = async client => Boolean(await api.prisma.client.findUnique({ where: { id: client.id } }));

test('administrador apaga de vez: some com contratos e simulações, e a tarefa fica sem o vínculo', async () => {
  const client = await newClient();
  await newContract(client.id);
  await newSimulation(client.id);
  const task = await admin.call('POST', '/api/tasks', { title: 'QA tarefa', clientId: client.id });
  await trash(admin, client);
  assert.equal((await purge(admin, client)).status, 204);
  assert.equal(await exists(client), false);
  assert.equal(await api.prisma.contract.count({ where: { clientId: client.id } }), 0);
  assert.equal(await api.prisma.housingSimulation.count({ where: { clientId: client.id } }), 0);
  assert.equal((await api.prisma.task.findUnique({ where: { id: task.data.id } })).clientId, null);
  const [log] = await api.prisma.activityLog.findMany({ where: { clientId: client.id, action: 'purged' } });
  assert.deepEqual([log?.userName, log?.clientNome], [admin.nome, 'QA lixeira']);
  assert.equal((await admin.call('POST', `/api/clients/${client.id}/restore`)).status, 404);
});

test('só administrador apaga de vez, e só quem está na lixeira', async () => {
  const active = await newClient();
  assert.equal((await purge(admin, active)).status, 404);
  assert.equal(await exists(active), true);
  const trashed = await newClient();
  await trash(admin, trashed);
  assert.equal((await purge(assistant, trashed)).status, 403);
  assert.equal(await exists(trashed), true);
});

test('a lixeira informa o dia em que cada cliente será apagado', async () => {
  const client = await newClient();
  await trash(admin, client);
  const item = (await assistant.call('GET', '/api/clients/trash')).data.find(entry => entry.id === client.id);
  assert.equal(new Date(item.apagaEm) - new Date(item.excluidoEm), 90 * 24 * 60 * 60 * 1000);
});

test('limpeza automática apaga só quem está na lixeira há mais de 90 dias', async () => {
  const { purgeExpiredClients } = await import('../api/clientTrash.js');
  const expired = await newClient({ excluidoEm: daysAgo(91), excluidoPor: 'QA' });
  const recent = await newClient({ excluidoEm: daysAgo(89), excluidoPor: 'QA' });
  const active = await newClient();
  await newContract(expired.id);
  assert.ok(await purgeExpiredClients(api.prisma) >= 1);
  assert.deepEqual([await exists(expired), await exists(recent), await exists(active)], [false, true, true]);
  assert.equal(await api.prisma.contract.count({ where: { clientId: expired.id } }), 0);
  assert.equal(await api.prisma.activityLog.count({ where: { clientId: expired.id, action: 'purged', userName: 'Limpeza automática' } }), 1);
  assert.equal(await purgeExpiredClients(api.prisma), 0);
});

test('cliente restaurado durante a limpeza automática não é apagado', async () => {
  const { purgeExpiredClients } = await import('../api/clientTrash.js');
  const client = await newClient({ excluidoEm: daysAgo(120), excluidoPor: 'QA' });
  // Restaura entre a busca dos vencidos e a hora de apagar.
  const racing = api.prisma.$extends({ query: { client: { async findMany({ args, query }) {
    const rows = await query(args);
    await api.prisma.client.update({ where: { id: client.id }, data: { excluidoEm: null, excluidoPor: null } });
    return rows;
  } } } });
  await purgeExpiredClients(racing);
  assert.equal(await exists(client), true);
  assert.equal(await api.prisma.activityLog.count({ where: { clientId: client.id, action: 'purged' } }), 0);
});
