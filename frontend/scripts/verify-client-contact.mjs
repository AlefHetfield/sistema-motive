// WhatsApp do cliente, mensagem do andamento, nomes parecidos e o que a tela de Clientes guarda.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { missingFields, similarNames } from '../src/utils/clientList.js';
import { cleanListView, loadListView, saveListView, START_VIEW } from '../src/utils/clientListView.js';
import { clientProgressText } from '../src/utils/clientMessage.js';
import { ACTIVE_CLIENT_STATUSES } from '../src/utils/clientStatus.js';
import { formatPhone, typePhone, whatsappUrl } from '../src/utils/phone.js';
import { SIGNED_STAGES } from '../src/utils/signedStage.js';

const now = new Date('2027-01-01T15:00:00Z');
const client = more => ({ id: 1, nome: 'Ana Paula Exemplo', status: 'Aprovado', imovel: 'CA0001', corretor: 'Bia', responsavel: 'Lia', cpf: '52998224725', valorFinanciado: 187654, observacoes: 'Anotação interna', ...more });
const body = more => clientProgressText(client(more), now);

test('o telefone aparece com DDD e vira endereço do WhatsApp', () => {
  assert.equal(formatPhone('19999990001'), '(19) 99999-0001');
  assert.equal(formatPhone(null), '');
  assert.equal(typePhone('+55 (19) 99999-0001'), '(19) 99999-0001');
  assert.equal(whatsappUrl('19999990001'), 'https://wa.me/5519999990001');
  assert.equal(whatsappUrl('', 'Olá & até já'), 'https://wa.me/?text=Ol%C3%A1%20%26%20at%C3%A9%20j%C3%A1');
});

test('a mensagem do cliente', () => {
  assert.equal(body(), 'Olá, Ana! Aqui é da Motive Imóveis.\n\nPassando para contar como está o seu financiamento:\n*O seu crédito foi aprovado.*\nPróximo passo: pedido de avaliação do imóvel ao banco.\n\nQualquer dúvida, é só responder esta mensagem.');
  assert.match(body({ nome: '' }), /^Olá! Aqui/);
  assert.match(body({ status: 'Assinando Contrato' }), /pronto para a assinatura\.\*\nPróximo passo: registro do contrato no cartório\./);
  assert.match(body({ status: 'Assinado-Movido', dataAssinaturaContrato: '2026-12-20T00:00:00.000Z' }), /\*O seu contrato foi assinado em 20\/12\/2026\. Parabéns!\*\nPróximo passo: registro do contrato no cartório\./);
  assert.doesNotMatch(body({ status: 'Assinado-Movido', etapaPosAssinatura: 'Garantia Conforme' }), /Próximo passo/);
});

test('toda etapa tem uma frase própria, sem os nomes internos nem dados do cadastro', () => {
  const all = [...ACTIVE_CLIENT_STATUSES.map(status => body({ status })), ...SIGNED_STAGES.map(etapaPosAssinatura => body({ status: 'Assinado-Movido', etapaPosAssinatura }))];
  assert.equal(new Set(all).size, all.length);
  for (const text of all) assert.doesNotMatch(text, /nesta etapa:|undefined|null|onformidade|nconforme|Ag\.|Garantia|Exigência|Engenharia|187|529|Anotação|CA0001|Bia|Lia/);
});

test('em espera, diz que está em pausa, sem o motivo', () => {
  const waiting = { emEspera: true, motivoEspera: 'Restrição no nome', observacaoEspera: 'Interno' };
  assert.match(body({ ...waiting, dataRetomada: '2027-01-15T00:00:00.000Z' }), /\*O seu processo está em pausa, com retomada prevista para 15\/01\/2027\.\*/);
  assert.match(body({ ...waiting, dataRetomada: '2026-12-15T00:00:00.000Z' }), /\*O seu processo está em pausa\.\*/, 'data que já passou não vai');
  assert.doesNotMatch(body(waiting), /Restrição|Interno|Próximo/);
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
