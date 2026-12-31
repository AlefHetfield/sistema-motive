// Padronizar nomes na API de verdade: o que muda, o que fica registrado e quem pode.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startLocalApi } from './support/localApi.mjs';

let api;
let admin;
let assistant;
const long = new Date('2026-10-01T12:00:00Z');
const newClient = (data = {}) => api.prisma.client.create({ data: { nome: 'QA PESSOA DE TESTE', corretor: 'QA', status: 'Aprovado', ultimaAtualizacao: long, ultimoUsuarioAlteracao: 'Outra pessoa', ...data } });
const read = client => api.prisma.client.findUnique({ where: { id: client.id } });
// Um CPF válido, novo a cada execução: o banco de teste guarda os clientes das anteriores.
const freeCpf = () => {
  const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  for (const size of [9, 10]) digits.push((digits.slice(0, size).reduce((sum, digit, index) => sum + digit * (size + 1 - index), 0) * 10) % 11 % 10);
  return digits.join('');
};
const rename = (user, items) => user.call('POST', '/api/clients/names', { items });

before(async () => { api = await startLocalApi(); admin = await api.login('ADM'); assistant = await api.login('ASSISTENTE'); });
after(() => api?.stop());

test('troca o nome sem mexer na última alteração, guarda o antigo e não reinicia a etapa', async () => {
  const [first, second] = [await newClient(), await newClient({ nome: "QA D'ÁVILA" })];
  const since = new Date('2026-11-01T12:00:00Z');
  await api.prisma.activityLog.create({ data: { clientId: first.id, clientNome: first.nome, action: 'status_changed', statusAntes: 'Inconforme', statusDepois: 'Aprovado', userName: 'QA', createdAt: since } });
  const items = [{ id: first.id, from: first.nome, to: 'Qa Pessoa de Teste' }, { id: second.id, from: second.nome, to: "Qa D'Ávila" }];
  const { status, data } = await rename(admin, items);
  assert.equal(status, 200);
  assert.deepEqual(data.renamed.toSorted((a, b) => a.id - b.id), items);
  const saved = await read(first);
  assert.deepEqual([saved.nome, saved.ultimaAtualizacao.toISOString(), saved.ultimoUsuarioAlteracao], ['Qa Pessoa de Teste', long.toISOString(), 'Outra pessoa']);
  assert.equal((await read(second)).nome, "Qa D'Ávila");
  const shown = (await admin.call('GET', `/api/clients/${first.id}`)).data;
  assert.equal(new Date(shown.statusSince).toISOString(), since.toISOString());
  const [log] = (await admin.call('GET', `/api/clients/${first.id}/activities`)).data;
  assert.deepEqual([log.action, log.clientNome, log.userName], ['renamed', 'QA PESSOA DE TESTE', admin.nome]);
  const recent = (await admin.call('GET', '/api/activities/recent?limit=50')).data;
  assert.equal(recent.some(item => item.action === 'renamed'), false, 'muitos nomes de uma vez não tomam o Dashboard');
});

test('quem mudou enquanto isso ou está na lixeira fica como está', async () => {
  const [changed, trashed] = [await newClient({ nome: 'Nome Novo' }), await newClient({ excluidoEm: new Date() })];
  const { status, data } = await rename(admin, [{ id: changed.id, from: 'QA PESSOA DE TESTE', to: 'Errado' }, { id: trashed.id, from: trashed.nome, to: 'Errado' }, { id: 2147483647, from: 'X', to: 'Errado' }]);
  assert.deepEqual([status, data.renamed], [200, []]);
  assert.deepEqual([(await read(changed)).nome, (await read(trashed)).nome], ['Nome Novo', trashed.nome]);
  assert.equal(await api.prisma.activityLog.count({ where: { clientId: { in: [changed.id, trashed.id] } } }), 0);
});

test('só administradores padronizam, e pedidos errados não gravam nada', async () => {
  const client = await newClient();
  assert.equal((await rename(assistant, [{ id: client.id, from: client.nome, to: 'Errado' }])).status, 403);
  const wrong = [undefined, [], 'x', [{ id: 'a', from: 'A', to: 'B' }], [{ id: client.id, from: client.nome, to: '  ' }], [{ id: client.id, from: client.nome, to: 'a'.repeat(161) }], [{ id: client.id, from: client.nome }],
    [{ id: client.id, from: client.nome, to: 'Errado' }, { id: client.id, from: client.nome, to: 'Errado 2' }]];
  for (const items of wrong) assert.equal((await rename(admin, items)).status, 400, JSON.stringify(items)?.slice(0, 80));
  assert.equal((await read(client)).nome, client.nome);
});

test('cliente criado pelo gerador de contratos nasce com o nome no padrão, e o contrato fica como foi digitado', async () => {
  const cpf = freeCpf();
  const person = { cpf, rg: '1234567', orgaoEmissor: 'SSP', ufRg: 'SP', estadoCivil: 'Solteiro', genero: 'M', endereco: 'Rua de Teste, 1' };
  const { status, data } = await admin.call('POST', '/api/contracts/from-new-client', {
    vendedores: [{ ...person, nome: 'QA VENDEDOR' }], compradores: [{ ...person, nome: 'QA COMPRADOR DA SILVA' }], imovel: { descricao: 'Imóvel de teste' },
    valores: { valorImovel: 100000, sinal: 0, fgts: 0, recursosProprios: 20000, financiamento: 80000, reservaDocumentacao: 0, banco: 'Banco de teste', prazoDias: 60 },
    contrato: { cidade: 'Sumaré', data: '2026-12-31' },
  });
  assert.equal(status, 201, JSON.stringify(data));
  assert.equal(data.client.nome, 'Qa Comprador da Silva');
  const [contract] = await api.prisma.contract.findMany({ where: { clientId: data.client.id } });
  assert.deepEqual([contract.buyerName, contract.contractData.compradores[0].nome], ['QA COMPRADOR DA SILVA', 'QA COMPRADOR DA SILVA']);
  const logs = await api.prisma.activityLog.findMany({ where: { clientId: data.client.id } });
  assert.deepEqual([...new Set(logs.map(log => log.clientNome))], ['Qa Comprador da Silva']);
});
