// A cidade e o imóvel dos clientes no padrão, na API de verdade: ao salvar e, uma vez, nos que já estavam cadastrados.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { clientFixes, standardizeClientPlaces } from '../api/clientNames.js';
import { startLocalApi } from './support/localApi.mjs';

let api;
let admin;
const long = new Date('2026-10-01T12:00:00Z');
const newClient = (data = {}) => api.prisma.client.create({ data: { nome: 'Qa Lugar', corretor: 'QA', status: 'Aprovado', imovel: 'ApÊ CDHU', cidade: 'SUMARE', ultimaAtualizacao: long, ultimoUsuarioAlteracao: 'Outra pessoa', ...data } });
const read = client => api.prisma.client.findUnique({ where: { id: client.id } });
const logs = client => api.prisma.activityLog.findMany({ where: { clientId: client.id }, orderBy: { action: 'asc' } });
// O banco de teste é dividido com outros testes ao mesmo tempo: só mexe nos clientes criados aqui.
const standardize = clients => standardizeClientPlaces(api.prisma, { id: { in: clients.map(client => client.id) } });
// Um CPF válido, novo a cada execução: o banco de teste guarda os clientes das anteriores.
const freeCpf = () => {
  const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  for (const size of [9, 10]) digits.push((digits.slice(0, size).reduce((sum, digit, index) => sum + digit * (size + 1 - index), 0) * 10) % 11 % 10);
  return digits.join('');
};

before(async () => { api = await startLocalApi(); admin = await api.login('ADM'); });
after(() => api?.stop());

test('a lista de correções traz só o que muda, campo por campo', () => {
  const list = [{ id: 1, imovel: 'ApÊ CDHU', cidade: 'SUMARE' }, { id: 2, imovel: 'Vila Exemplo', cidade: 'Campinas' }, { id: 3, imovel: null, cidade: ' Sumaré' }, { id: 4, imovel: '', cidade: '' }];
  assert.deepEqual(clientFixes(list, 'imovel'), [{ id: 1, from: 'ApÊ CDHU', to: 'Apê CDHU' }]);
  assert.deepEqual(clientFixes(list, 'cidade'), [{ id: 1, from: 'SUMARE', to: 'Sumaré' }], 'Espaço a mais, que ninguém vê, não vira correção');
});

test('quem já estava cadastrado é acertado, com o valor de antes no histórico', async () => {
  const [both, city, right] = [await newClient(), await newClient({ imovel: null, cidade: 'HORTOLANDIA/SP', excluidoEm: new Date() }), await newClient({ imovel: 'CA9001 - Vila Exemplo', cidade: 'Campinas' })];
  assert.equal(await standardize([both, city, right]), 3);
  const saved = await read(both);
  assert.deepEqual([saved.imovel, saved.cidade, saved.ultimaAtualizacao.toISOString(), saved.ultimoUsuarioAlteracao], ['Apê CDHU', 'Sumaré', long.toISOString(), 'Outra pessoa']);
  const other = await read(city);
  assert.deepEqual([other.imovel, other.cidade], [null, 'Hortolândia']);
  assert.deepEqual((await logs(both)).map(log => [log.action, log.clientNome, log.userName]), [['city_renamed', 'SUMARE', 'Sistema'], ['property_renamed', 'ApÊ CDHU', 'Sistema']]);
  assert.equal((await logs(right)).length, 0);
  const recent = (await admin.call('GET', '/api/activities/recent?limit=50')).data;
  assert.equal(recent.some(item => /_renamed$/.test(item.action)), false, 'muitas correções de uma vez não tomam o Dashboard');
  assert.equal(await standardize([both, city, right]), 0, 'de novo, não há o que mudar');
});

test('ao criar e ao editar, a cidade e o imóvel são salvos no padrão', async () => {
  const created = await admin.call('POST', '/api/clients', { nome: 'Qa Lugar', corretor: 'QA', status: 'Aprovado', imovel: ' CONDOMÍNIO EXEMPLO ', cidade: 'sumare' });
  assert.deepEqual([created.status, created.data.imovel, created.data.cidade], [201, 'Condomínio Exemplo', 'Sumaré']);
  const path = `/api/clients/${created.data.id}`;
  assert.equal((await admin.call('PUT', path, { imovel: 'ca9001 - VILA EXEMPLO' })).data.imovel, 'CA9001 - Vila Exemplo');
  const edited = (await admin.call('PUT', path, { cidade: null })).data;
  assert.deepEqual([edited.imovel, edited.cidade], ['CA9001 - Vila Exemplo', null]);
});

test('cliente criado pelo gerador de contratos nasce no padrão, e o contrato fica como foi digitado', async () => {
  const cpf = freeCpf();
  const person = { cpf, rg: '1234567', orgaoEmissor: 'SSP', ufRg: 'SP', estadoCivil: 'Solteiro', genero: 'M', endereco: 'Rua de Teste, 1' };
  const property = { categoria: 'Casa', matricula: '123', cartorio: 'Cartório de Teste', endereco: 'RUA DE TESTE, Nº 12, SUMARÉ/SP' };
  const { status, data } = await admin.call('POST', '/api/contracts/from-new-client', {
    vendedores: [{ ...person, nome: 'Qa Vendedor' }], compradores: [{ ...person, nome: 'Qa Comprador' }], imovel: property,
    valores: { valorImovel: 100000, sinal: 0, fgts: 0, recursosProprios: 20000, financiamento: 80000, reservaDocumentacao: 0, banco: 'Banco de teste', prazoDias: 60 },
    contrato: { cidade: 'SUMARÉ', data: '2026-12-31' },
  });
  assert.equal(status, 201, JSON.stringify(data));
  assert.deepEqual([data.client.imovel, data.client.cidade], ['Rua de Teste, nº 12, Sumaré/SP', 'Sumaré']);
  const [contract] = await api.prisma.contract.findMany({ where: { clientId: data.client.id } });
  assert.deepEqual([contract.contractData.imovel.endereco, contract.contractData.contrato.cidade], ['RUA DE TESTE, Nº 12, SUMARÉ/SP', 'SUMARÉ']);
});
