// Interessados: a frase do que a pessoa procura, a ordem da lista e o que vai para o cadastro de cliente.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientDraft, contactDay, lastContact, leadMoney, leadView, leadWish, roundMoney, samePhone } from '../src/utils/leadList.js';
import { formatPhone, typePhone } from '../src/utils/phone.js';

const TODAY = '2027-01-01'; // sexta-feira
const lead = (id, more = {}) => ({ id, ownerId: 1, ownerName: 'Ana Corretora', name: `Pessoa ${id}`, phone: null, source: null, propertyTypes: [], cities: [], bedrooms: null, maxPrice: null, details: null, income: null, downPayment: null, property: null, stage: 'NEW', nextContactAt: null, lastContactAt: null, closedAt: null, clientId: null, ...more });

test('a frase diz só o que foi informado', () => {
  assert.equal(leadWish(lead(1)), '');
  assert.equal(leadWish({ propertyTypes: ['Casa', 'Sobrado'], cities: ['Sumaré', 'Hortolândia', 'Paulínia'], bedrooms: 3, maxPrice: 350000 }), 'Casa ou sobrado com 3 quartos ou mais em Sumaré, Hortolândia ou Paulínia, até R$ 350 mil');
  assert.equal(leadWish({ propertyTypes: ['Terreno'], maxPrice: 1250000 }), 'Terreno até R$ 1,25 milhão');
  assert.equal(leadWish({ cities: ['Sumaré'], bedrooms: 1 }), 'Imóvel com 1 quarto ou mais em Sumaré');
  assert.deepEqual([350000, 349900, 999, 2000000, 1234567].map(roundMoney), ['R$ 350 mil', 'R$ 349.900', 'R$ 999', 'R$ 2 milhões', 'R$ 1.234.567']);
  assert.equal(leadMoney({ income: 7000, downPayment: 40000 }), 'Renda de R$ 7 mil e entrada de R$ 40 mil');
  assert.equal(leadMoney({ downPayment: 40000 }), 'Entrada de R$ 40 mil');
  assert.equal(leadMoney({}), '');
});

test('WhatsApp enquanto se digita e colado com o 55', () => {
  assert.deepEqual(['1', '199', '19988887', '1938887777', '19988887777'].map(formatPhone), ['(1', '(19) 9', '(19) 9888-87', '(19) 3888-7777', '(19) 98888-7777']);
  assert.equal(typePhone('+55 19 98888-7777'), '(19) 98888-7777');
  assert.equal(typePhone('(19) 98888-77771'), '(19) 98888-7777');
});

test('datas como se fala', () => {
  assert.deepEqual(['2026-12-29', '2026-12-31', TODAY, '2027-01-02', '2027-01-07', '2027-01-08', null].map(date => contactDay(date, TODAY)), ['Há 3 dias', 'Ontem', 'Hoje', 'Amanhã', 'Quinta', '8 jan', 'Sem data']);
  // 1h da manhã em UTC ainda é o dia anterior em São Paulo.
  assert.deepEqual([null, '2027-01-01T13:00:00Z', '2027-01-01T01:00:00Z', '2026-12-28T13:00:00Z'].map(lastContactAt => lastContact({ lastContactAt }, TODAY)), ['Nenhum contato ainda', 'Último contato hoje', 'Último contato ontem', 'Último contato há 4 dias']);
});

test('a lista começa por quem precisa de um contato', () => {
  const leads = [
    lead(1, { nextContactAt: '2027-02-01' }), lead(2, { nextContactAt: TODAY }), lead(3, { nextContactAt: '2026-12-30', stage: 'TALKING' }), lead(4), lead(5, { nextContactAt: '2026-12-20' }),
    lead(6, { nextContactAt: '2027-01-08', ownerId: 2, phone: '19988887777' }), lead(7, { stage: 'WON', closedAt: '2026-12-01' }), lead(8, { stage: 'LOST', closedAt: '2026-12-02' }), lead(9, { stage: 'LOST', closedAt: '2026-12-09' }),
  ];
  const ids = view => view.groups.map(group => [group.key, ...group.leads.map(item => item.id)]);
  const all = leadView(leads, { today: TODAY });
  assert.deepEqual(ids(all), [['late', 5, 3], ['today', 2], ['none', 4], ['week', 6], ['later', 1]]);
  assert.deepEqual(all.counts, { open: 6, won: 1, lost: 2 });
  assert.deepEqual(all.stages.map(item => item.count), [5, 1, 0, 0]);
  assert.deepEqual(ids(leadView(leads, { today: TODAY, stage: 'TALKING' })), [['late', 3]]);
  assert.deepEqual(leadView(leads, { today: TODAY, stage: 'TALKING' }).stages.map(item => item.count), [5, 1, 0, 0], 'a etapa escolhida não zera as outras');
  assert.deepEqual(leadView(leads, { today: TODAY, owner: '2' }).counts, { open: 1, won: 0, lost: 0 });
  assert.deepEqual(ids(leadView(leads, { today: TODAY, tab: 'lost' })), [['lost', 9, 8]], 'encerrados: os últimos primeiro');
  assert.deepEqual(ids(leadView(leads, { today: TODAY, query: '8888-7777' })), [['week', 6]]);
});

test('a busca entende cidade, tipo, imóvel e detalhes, sem acento', () => {
  const leads = [lead(1, { cities: ['Sumaré'], propertyTypes: ['Casa'] }), lead(2, { details: 'Quer quintal para o cachorro' }), lead(3, { property: { code: 'AP-123', neighborhood: 'Jardim Um', title: 'Condomínio Aurora' } })];
  const found = query => leadView(leads, { query, today: TODAY }).groups.flatMap(group => group.leads.map(item => item.id));
  assert.deepEqual([found('casa sumare'), found('QUINTAL'), found('ap-123'), found('aurora'), found('xyz')], [[1], [2], [3], [3], []]);
});

test('mesmo WhatsApp: só entre quem está em atendimento', () => {
  const leads = [lead(1, { phone: '19988887777' }), lead(2, { phone: '19988887777', ownerName: 'Beto' }), lead(3, { phone: '19988887777', stage: 'LOST' }), lead(4, { phone: '19911112222' }), lead(5)];
  assert.deepEqual(Object.entries(samePhone(leads)).map(([id, other]) => [id, other.id]), [['1', 2], ['2', 1]]);
});

test('virar cliente leva o que já se sabe', () => {
  const draft = clientDraft(lead(5, { name: 'Carla Teste', phone: '19988887777', cities: ['Sumaré'], income: 7000, details: 'Tem um cachorro', property: { id: 9, code: 'AP-123', neighborhood: 'Jardim Um', city: 'Sumaré' } }));
  assert.deepEqual(draft, { leadId: 5, nome: 'Carla Teste', telefone: '19988887777', corretor: 'Ana Corretora', propertyId: 9, imovel: 'AP-123 - Jardim Um', cidade: 'Sumaré', observacoes: 'Procura: Imóvel em Sumaré\nRenda de R$ 7 mil\nTem um cachorro' });
  assert.deepEqual(clientDraft(lead(6, { name: 'Davi' })), { leadId: 6, nome: 'Davi', telefone: '', corretor: 'Ana Corretora', observacoes: '' });
});
