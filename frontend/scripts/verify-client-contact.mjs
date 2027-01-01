// WhatsApp do cliente, nomes parecidos e o que a tela de Clientes guarda.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { missingFields, similarNames } from '../src/utils/clientList.js';
import { cleanListView, loadListView, saveListView, START_VIEW } from '../src/utils/clientListView.js';
import { formatPhone, typePhone, whatsappUrl } from '../src/utils/phone.js';

test('o telefone aparece com DDD e vira endereço do WhatsApp', () => {
  assert.equal(formatPhone('19999990001'), '(19) 99999-0001');
  assert.equal(formatPhone(null), '');
  assert.equal(typePhone('+55 (19) 99999-0001'), '(19) 99999-0001');
  assert.equal(whatsappUrl('19999990001'), 'https://wa.me/5519999990001');
});

test('nomes parecidos', () => {
  const people = ['Luiz Carlos Modelo', 'Ana Paula de Souza', 'Thiago Amostra', 'Fernanda Exemplo', 'Bia'].map((nome, index) => ({ id: index + 1, nome }));
  const found = (name, id) => similarNames(people, name, id).map(person => person.nome);
  assert.deepEqual(found('luis modelo'), ['Luiz Carlos Modelo']);
  assert.deepEqual(found('ANA SOUSA'), ['Ana Paula de Souza']);
  assert.deepEqual(found('Ana Paula Souza Lima'), ['Ana Paula de Souza']);
  assert.deepEqual(found('Tiago Amostra'), ['Thiago Amostra']);
  for (const name of ['', 'Ana', 'Ana So', 'Ana Lima', 'Fernando Exemplo', 'Carlos Modelo', 'Souza Ana', 'Bia']) assert.deepEqual(found(name), [], name);
  assert.deepEqual(found('Thiago Amostra', 3), [], 'o próprio cliente não conta');
});

test('o que falta no cadastro', () => {
  assert.deepEqual(missingFields({}), ['imovel', 'valorFinanciado', 'responsavel']);
  assert.deepEqual(missingFields({}, false), ['imovel', 'responsavel']);
  assert.deepEqual(missingFields({ propertyId: 3, valorFinanciado: '1000.00', responsavel: 'Lia' }), []);
  assert.deepEqual(missingFields({ imovel: ' ', valorFinanciado: 0, responsavel: ' ' }), ['imovel', 'valorFinanciado', 'responsavel']);
});

test('a lista guardada só vale para a mesma pessoa e só com o que ainda existe', () => {
  const memory = new Map(), storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  const view = { tab: 'signed', query: 'ana', filters: { ...START_VIEW.filters, cidade: 'Sumaré' }, quick: 'owed', phase: 2, sorts: { active: 'name', signed: 'amount', archived: 'signature' } };
  assert.deepEqual(loadListView(storage, 1, true), START_VIEW);
  saveListView(storage, 1, view);
  assert.deepEqual(loadListView(storage, 1, true), view);
  assert.deepEqual(loadListView(storage, 2, true), START_VIEW);
  const quiet = loadListView(storage, 1, false);
  assert.deepEqual([quiet.quick, quiet.sorts.signed], ['', 'signature'], 'quem não vê valores não herda filtro de valor');
  assert.deepEqual(cleanListView({ tab: 'x', query: 5, filters: { status: 3, outro: 'a' }, quick: 'nada', phase: 99, sorts: { active: 'x' } }), START_VIEW);
  storage.setItem('motive-clients-list', '{quebrado');
  assert.deepEqual(loadListView(storage, 1, true), START_VIEW);
  assert.deepEqual(loadListView({ getItem() { throw Error('bloqueado'); } }, 1, true), START_VIEW);
});
