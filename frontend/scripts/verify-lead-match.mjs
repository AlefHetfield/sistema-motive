// O cruzamento de quem procura com os imóveis: o que serve, o que quase serve e o que é novidade.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leadsFor, matchProperty, offerMessage, offersFor, offersLabel, propertyNews, wishGaps } from '../src/utils/leadMatch.js';
import { whatsappUrl } from '../src/utils/phone.js';

const lead = more => ({ id: 1, name: 'Carla Teste', phone: '19999990000', propertyTypes: [], cities: [], bedrooms: null, maxPrice: null, stage: 'TALKING', propertyId: null, createdAt: '2027-01-01T12:00:00Z', lastContactAt: null, ...more });
const property = more => ({ id: 10, code: 'CA-010', title: 'Jardim Bela Vista', propertyType: 'Casa', city: 'Sumaré', neighborhood: 'Jardim Bela Vista', bedrooms: 3, price: 340000, status: 'Disponível', createdAt: '2026-12-01T12:00:00Z', previousPrice: null, priceDroppedAt: null, ...more });
const wanted = lead({ propertyTypes: ['Casa', 'Sobrado'], cities: ['Sumaré', 'Hortolândia'], bedrooms: 3, maxPrice: 350000 });
const fits = (who, more) => matchProperty(who, property(more))?.reason;

test('serve quem atende a tudo o que a pessoa disse', () => {
  assert.equal(fits(wanted), '');
  assert.equal(fits(wanted, { propertyType: 'Sobrado', city: 'Hortolândia', bedrooms: 4, price: 350000 }), '');
  assert.equal(fits(wanted, { status: 'Com engenharia' }), '', 'com engenharia continua à venda');
  for (const status of ['Em negociação', 'Indisponível', 'Confirmando disponibilidade']) assert.equal(fits(wanted, { status }), undefined, status);
  assert.equal(fits(wanted, { propertyType: 'Apartamento' }), undefined);
  assert.equal(fits(wanted, { city: 'Campinas' }), undefined);
  assert.equal(fits(lead({ maxPrice: 400000 }), { propertyType: 'Chácara', city: 'Campinas', bedrooms: 1 }), '', 'conta só o que foi dito');
});

test('sem nada anotado não há o que cruzar', () => {
  assert.equal(matchProperty(lead(), property()), null);
  assert.deepEqual(offersFor(lead(), [property()]), { fits: [], near: [], news: 0 });
  assert.deepEqual(leadsFor(property(), [lead()]), []);
});

test('cidade e tipo escritos de outro jeito', () => {
  for (const city of ['SUMARE', 'sumaré', 'Sumaré/SP', 'Sumare - SP', ' Sumaré (SP)']) assert.equal(fits(wanted, { city }), '', city);
  assert.equal(fits(lead({ cities: ["Santa Bárbara d'Oeste"] }), { city: 'SANTA BARBARA DOESTE' }), '');
  assert.equal(fits(lead({ propertyTypes: ['Terreno'] }), { propertyType: 'Lote', bedrooms: null }), '');
});

test('em terreno e comercial, quartos não contam', () => {
  const who = lead({ propertyTypes: ['Casa', 'Terreno', 'Comercial'], bedrooms: 3 });
  assert.equal(fits(who, { propertyType: 'Terreno', bedrooms: null }), '');
  assert.equal(fits(who, { propertyType: 'Comercial', bedrooms: 0 }), '');
  assert.equal(fits(who, { propertyType: 'Casa', bedrooms: 1 }), undefined);
});

test('quase serve: uma diferença só, sempre dita', () => {
  assert.equal(fits(wanted, { price: 365000 }), 'R$ 15 mil acima');
  assert.equal(fits(wanted, { price: 385000 }), 'R$ 35 mil acima', 'até 10%');
  assert.equal(fits(wanted, { price: 385001 }), undefined);
  assert.equal(fits(wanted, { bedrooms: 2 }), '1 quarto a menos');
  assert.equal(fits(wanted, { bedrooms: 1 }), undefined);
  for (const price of [null, 0]) assert.equal(fits(wanted, { price }), 'sem preço no cadastro');
  for (const bedrooms of [null, 0]) assert.equal(fits(wanted, { bedrooms }), 'sem quartos no cadastro');
  for (const propertyType of [null, '', 'Usado']) assert.equal(fits(wanted, { propertyType }), 'sem tipo no cadastro');
  assert.equal(fits(wanted, { city: null }), 'sem cidade no cadastro');
  assert.equal(fits(wanted, { propertyType: 'Outro' }), undefined, '"Outro" é um tipo, e não é o que a pessoa quer');
  assert.equal(fits(wanted, { price: 365000, bedrooms: 2 }), undefined, 'duas diferenças já não servem');
  assert.equal(fits(wanted, { price: 365000, city: 'Campinas' }), undefined);
});

test('novidade é o que apareceu ou baixou depois do último contato', () => {
  const news = (who, more) => propertyNews(lead(who), property(more));
  const dropped = { price: 330000, previousPrice: 350000, priceDroppedAt: '2027-01-03T12:00:00Z' };
  assert.equal(news({}, {}), '');
  assert.equal(news({}, { createdAt: '2027-01-02T12:00:00Z' }), 'Novo');
  assert.equal(news({ lastContactAt: '2027-01-02T13:00:00Z' }, { createdAt: '2027-01-02T12:00:00Z' }), '');
  assert.equal(news({}, dropped), 'Baixou R$ 20 mil');
  assert.equal(news({ lastContactAt: '2027-01-04T12:00:00Z' }, dropped), '');
  assert.equal(news({}, { ...dropped, createdAt: '2027-01-02T12:00:00Z' }), 'Novo', 'a pessoa não viu o preço antigo');
});

test('as novidades vêm primeiro, depois os cadastrados por último', () => {
  const list = [
    property({ id: 1, createdAt: '2026-10-01T12:00:00Z' }), property({ id: 2, createdAt: '2026-11-01T12:00:00Z' }), property({ id: 3, createdAt: '2026-09-01T12:00:00Z', previousPrice: 360000, priceDroppedAt: '2027-01-02T12:00:00Z' }),
    property({ id: 4, price: 365000 }), property({ id: 5, price: 365000, createdAt: '2027-01-02T12:00:00Z' }), property({ id: 6, city: 'Campinas' }),
  ];
  const offers = offersFor(wanted, list);
  assert.deepEqual(offers.fits.map(item => [item.property.id, item.news]), [[3, 'Baixou R$ 20 mil'], [2, ''], [1, '']]);
  assert.deepEqual(offers.near.map(item => [item.property.id, item.reason]), [[5, 'R$ 15 mil acima'], [4, 'R$ 15 mil acima']]);
  assert.equal(offers.news, 1, 'só conta como novidade o que serve');
});

test('entre os que quase servem, o mais perto do pedido vem antes, e cadastro incompleto fica no fim', () => {
  const list = [
    property({ id: 1, price: null, createdAt: '2026-12-31T12:00:00Z' }), property({ id: 2, bedrooms: 2, createdAt: '2026-12-30T12:00:00Z' }), property({ id: 3, price: 380000, createdAt: '2026-12-29T12:00:00Z' }),
    property({ id: 4, price: 355000 }), property({ id: 5, bedrooms: null, price: 17000, createdAt: '2027-01-02T12:00:00Z' }),
  ];
  assert.deepEqual(offersFor(wanted, list).near.map(item => item.property.id), [4, 3, 2, 5, 1]);
});

test('a contagem da lista', () => {
  const label = (good, near) => offersLabel({ fits: Array(good).fill({}), near: Array(near).fill({}) });
  assert.deepEqual([label(0, 0), label(1, 4), label(5, 0), label(0, 1), label(0, 3)], ['', '1 imóvel serve', '5 imóveis servem', '1 imóvel quase serve', '3 imóveis quase servem']);
});

test('os interessados de um imóvel: quem perguntou por ele, quem serve e quem quase serve', () => {
  const people = [
    { ...wanted, id: 1 }, { ...wanted, id: 2 }, { ...wanted, id: 3, bedrooms: 4 }, lead({ id: 4, propertyId: 10 }), { ...wanted, id: 5, cities: ['Campinas'] },
    { ...wanted, id: 6, stage: 'CLOSING' }, { ...wanted, id: 7, stage: 'LOST' }, { ...wanted, id: 8, stage: 'WON' }, { ...wanted, id: 9, propertyId: 10 },
  ];
  const found = more => leadsFor(property(more), people).map(item => [item.lead.id, item.asked, item.reason]);
  assert.deepEqual(found(), [[9, true, ''], [4, true, ''], [2, false, ''], [1, false, ''], [3, false, '1 quarto a menos']]);
  assert.deepEqual(found({ status: 'Indisponível' }), [[9, true, ''], [4, true, '']], 'fora de oferta, só quem já perguntou precisa saber');
});

test('o que falta anotar', () => {
  assert.deepEqual(wishGaps(lead()), ['tipo', 'cidade', 'valor máximo']);
  assert.deepEqual(wishGaps(lead({ cities: ['Sumaré'] })), ['tipo', 'valor máximo']);
  assert.deepEqual(wishGaps(wanted), []);
});

test('a mensagem leva o imóvel sem o endereço, e abre na conversa da pessoa', () => {
  const house = property({ address: 'Rua Secreta, 99', ownerName: 'Dono Secreto' });
  const text = offerMessage(wanted, house);
  assert.match(text, /^Olá, Carla! Este imóvel combina com o que você procura:\n\n🏡 \*Jardim Bela Vista\* \(CA-010\)/);
  assert.match(text, /R\$\s340\.000/);
  assert.doesNotMatch(text, /Secret/);
  assert.match(offerMessage(wanted, house, { reason: 'R$ 15 mil acima' }), /^Olá, Carla! Este imóvel chega perto do que você procura:/);
  assert.match(offerMessage(wanted, house, { asked: true }), /^Olá, Carla! Este é o imóvel que chamou a sua atenção:/);
  assert.equal(whatsappUrl('19999990000'), 'https://wa.me/5519999990000');
  assert.equal(whatsappUrl('19999990000', 'Olá, Carla!\n50% & mais'), 'https://wa.me/5519999990000?text=Ol%C3%A1%2C%20Carla!%0A50%25%20%26%20mais');
});
