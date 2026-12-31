// A lista de contratos gerados e a abertura de um deles, na API de verdade: quem vê o quê.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startLocalApi } from './support/localApi.mjs';

let api;
const users = {};
const made = {};
const data = (nome, endereco) => ({ vendedores: [{ nome: 'QA Vendedora' }, { nome: 'QA Vendedor' }], compradores: [{ nome, cpf: '529.982.247-25', rg: '123' }], imovel: { endereco, cartorio: 'QA Cartório' } });
const create = (user, more = {}) => api.prisma.contract.create({ data: { createdById: user.id, createdByName: user.nome, buyerName: 'QA Compradora', propertyValue: 300000, financed: 200000, contractData: data('QA Compradora', 'QA Rua, 1'), ...more } });
const listed = async user => { const { status, data: list } = await user.call('GET', '/api/contracts'); assert.equal(status, 200); return Object.values(made).filter(contract => list.some(item => item.id === contract.id)).map(contract => contract.id); };

before(async () => {
  api = await startLocalApi();
  for (const role of ['ADM', 'ASSISTENTE', 'CORRETOR']) users[role] = await api.login(role);
  const client = more => api.prisma.client.create({ data: { nome: 'QA Cliente', corretor: 'QA', status: 'Aprovado', ...more } });
  made.client = await create(users.ADM, { clientId: (await client()).id });
  made.trashed = await create(users.ADM, { clientId: (await client({ excluidoEm: new Date() })).id });
  made.broker = await create(users.CORRETOR);
  made.assistant = await create(users.ASSISTENTE);
});
after(() => api?.stop());

test('cada perfil vê o que já podia baixar; contrato de quem está na lixeira não aparece', async () => {
  assert.deepEqual(await listed(users.ADM), [made.client.id, made.broker.id, made.assistant.id]);
  assert.deepEqual(await listed(users.ASSISTENTE), [made.client.id, made.assistant.id]);
  assert.deepEqual(await listed(users.CORRETOR), [made.broker.id]);
});

test('a lista tem o necessário para reconhecer o contrato, sem documentos', async () => {
  const { data: list } = await users.ADM.call('GET', '/api/contracts');
  const item = list.find(contract => contract.id === made.client.id);
  assert.deepEqual([item.buyers, item.sellers, item.address, item.registry, item.client.nome, item.createdByName, Number(item.propertyValue)], ['QA Compradora', 'QA Vendedora e QA Vendedor', 'QA Rua, 1', 'QA Cartório', 'QA Cliente', users.ADM.nome, 300000]);
  assert.equal(JSON.stringify(list).includes('529.982.247-25'), false);
  assert.equal('financed' in item, false);
});

test('abrir um contrato segue o mesmo alcance', async () => {
  const open = async (user, contract) => (await user.call('GET', `/api/contracts/${contract.id}`)).status;
  assert.deepEqual([await open(users.ADM, made.broker), await open(users.ASSISTENTE, made.client), await open(users.CORRETOR, made.broker)], [200, 200, 200]);
  assert.deepEqual([await open(users.ASSISTENTE, made.broker), await open(users.CORRETOR, made.client), await open(users.ADM, made.trashed)], [404, 404, 404]);
  assert.equal((await users.ADM.call('GET', `/api/contracts/${made.broker.id}`)).data.contractData.compradores[0].rg, '123');
  assert.equal((await users.ADM.call('GET', '/api/contracts/abc')).status, 400);
});
