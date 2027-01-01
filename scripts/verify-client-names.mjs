// Os nomes dos clientes no padrão, na API de verdade: ao salvar e, uma vez, nos que já estavam cadastrados.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { clientFixes, standardizeClientNames } from '../api/clientNames.js';
import { startLocalApi } from './support/localApi.mjs';

let api;
let admin;
const long = new Date('2026-10-01T12:00:00Z');
const newClient = (data = {}) => api.prisma.client.create({ data: { nome: 'QA PESSOA DE TESTE', corretor: 'QA', status: 'Aprovado', ultimaAtualizacao: long, ultimoUsuarioAlteracao: 'Outra pessoa', ...data } });
const read = client => api.prisma.client.findUnique({ where: { id: client.id } });
const renames = client => api.prisma.activityLog.findMany({ where: { clientId: client.id, action: 'renamed' } });
// O banco de teste é dividido com outros testes ao mesmo tempo: só mexe nos clientes criados aqui.
const standardize = clients => standardizeClientNames(api.prisma, { id: { in: clients.map(client => client.id) } });
// Um CPF válido, novo a cada execução: o banco de teste guarda os clientes das anteriores.
const freeCpf = () => {
  const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  for (const size of [9, 10]) digits.push((digits.slice(0, size).reduce((sum, digit, index) => sum + digit * (size + 1 - index), 0) * 10) % 11 % 10);
  return digits.join('');
};

before(async () => { api = await startLocalApi(); admin = await api.login('ADM'); });
after(() => api?.stop());

test('a lista de correções traz só quem muda', () => {
  const list = [{ id: 1, nome: 'ZECA EXEMPLO' }, { id: 2, nome: 'Ana Exemplo' }, { id: 3, nome: 'bia exemplo' }, { id: 4, nome: null }, { id: 5, nome: 'Caio  Exemplo ' }];
  assert.deepEqual(clientFixes(list, 'nome'), [{ id: 1, from: 'ZECA EXEMPLO', to: 'Zeca Exemplo' }, { id: 3, from: 'bia exemplo', to: 'Bia Exemplo' }], 'Espaço a mais, que ninguém vê, não vira correção');
});

test('quem já estava cadastrado é acertado sem mexer na última alteração nem nos dias na etapa', async () => {
  const [active, trashed, chosen] = [await newClient(), await newClient({ nome: "qa D'ÁVILA", excluidoEm: new Date() }), await newClient({ nome: 'Qa McDonald' })];
  const since = new Date('2026-11-01T12:00:00Z');
  await api.prisma.activityLog.create({ data: { clientId: active.id, clientNome: active.nome, action: 'status_changed', statusAntes: 'Inconforme', statusDepois: 'Aprovado', userName: 'QA', createdAt: since } });
  assert.equal(await standardize([active, trashed, chosen]), 2);
  const saved = await read(active);
  assert.deepEqual([saved.nome, saved.ultimaAtualizacao.toISOString(), saved.ultimoUsuarioAlteracao], ['Qa Pessoa de Teste', long.toISOString(), 'Outra pessoa']);
  assert.deepEqual([(await read(trashed)).nome, (await read(chosen)).nome], ["Qa D'Ávila", 'Qa McDonald'], 'quem está na lixeira pode voltar');
  const shown = (await admin.call('GET', `/api/clients/${active.id}`)).data;
  assert.equal(new Date(shown.statusSince).toISOString(), since.toISOString());

  const [log] = (await admin.call('GET', `/api/clients/${active.id}/activities`)).data;
  assert.deepEqual([log.action, log.clientNome, log.userName], ['renamed', 'QA PESSOA DE TESTE', 'Sistema'], 'o nome de antes fica no histórico');
  const recent = (await admin.call('GET', '/api/activities/recent?limit=50')).data;
  assert.equal(recent.some(item => item.action === 'renamed'), false, 'muitos nomes de uma vez não tomam o Dashboard');

  assert.equal(await standardize([active, trashed, chosen]), 0, 'de novo, não há o que mudar');
  assert.equal((await renames(active)).length, 1);
});

test('dois servidores ao mesmo tempo não registram a troca duas vezes', async () => {
  const client = await newClient();
  const counts = await Promise.all([standardize([client]), standardize([client])]);
  assert.equal(counts[0] + counts[1], 1);
  assert.equal((await renames(client)).length, 1);
});

test('ao criar e ao editar, o nome é salvo no padrão', async () => {
  const created = await admin.call('POST', '/api/clients', { nome: '  qa CLIENTE dos Santos ', corretor: 'QA', status: 'Aprovado' });
  assert.deepEqual([created.status, created.data.nome], [201, 'Qa Cliente dos Santos']);
  const path = `/api/clients/${created.data.id}`;
  assert.equal((await admin.call('PUT', path, { nome: 'QA outro NOME' })).data.nome, 'Qa Outro Nome');
  assert.equal((await admin.call('PUT', path, { nome: 'Qa McDonald' })).data.nome, 'Qa McDonald', 'maiúsculas escolhidas ficam');
  assert.equal((await admin.call('PUT', path, { cidade: 'Sumaré' })).data.nome, 'Qa McDonald');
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
