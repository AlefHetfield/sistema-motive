// Mapa de imóveis: cor por cidade, marcas de status, grupos, abertura e desvio da ficha.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { propertyCityColor, propertyMarkerColor } from '../src/components/properties/propertyConstants.js';
import { groupDrawing, markerDrawing, markerTitle } from '../src/components/properties/propertyMarkers.js';
import { groupProperties, groupView, openingView, pixelInMap, uncoverShift } from '../src/utils/propertyMapCamera.js';

const STATUSES = ['Disponível', 'Com engenharia', 'Em negociação', 'Indisponível', 'Confirmando disponibilidade'];
const TIERS = ['dots', 'icons-sm', 'icons', 'prices'];
let nextId = 0;
const home = (latitude, longitude, data = {}) => ({ id: ++nextId, title: 'Casa', propertyType: 'Casa', city: 'Sumaré', status: 'Disponível', price: 250000, latitude, longitude, ...data });
const spread = (count, latitude, longitude, step, data) => Array.from({ length: count }, (_, index) => home(latitude + (index % 10) * step, longitude + Math.floor(index / 10) * step, data));

test('a cor do pin é a da cidade em qualquer status', () => {
  for (const city of ['Sumaré', 'Nova Odessa', 'Hortolândia', 'Paulínia']) {
    for (const status of STATUSES) assert.equal(propertyMarkerColor({ city, status }), propertyCityColor(city), `${city} ${status}`);
  }
});

test('cada status tem um desenho próprio, em todos os zooms e destaques', () => {
  for (const city of ['Paulínia', 'Nova Odessa', 'Hortolândia']) {
    for (const state of [...TIERS.map(tier => ({ tier })), { tier: 'dots', selected: true }, { tier: 'icons', selected: true }, { tier: 'icons', hovered: true }]) {
      for (const price of [250000, null]) {
        const drawings = STATUSES.map(status => markerDrawing(home(0, 0, { city, status, price }), state));
        assert.equal(new Set(drawings.map(item => item.svg)).size, STATUSES.length, `${city} ${JSON.stringify(state)} preço ${price}`);
        assert.equal(new Set(drawings.map(item => item.key)).size, STATUSES.length, 'A chave do cache também separa os status');
      }
    }
  }
});

test('o mesmo status em cidades diferentes não se confunde', () => {
  for (const tier of TIERS) {
    const paulinia = markerDrawing(home(0, 0, { city: 'Paulínia', status: 'Disponível' }), { tier });
    const unavailable = markerDrawing(home(0, 0, { city: 'Paulínia', status: 'Indisponível' }), { tier });
    const sumare = markerDrawing(home(0, 0, { city: 'Sumaré', status: 'Indisponível' }), { tier });
    assert.notEqual(paulinia.svg, unavailable.svg);
    assert.notEqual(unavailable.svg, sumare.svg);
  }
});

test('desenhos com a mesma chave são iguais', () => {
  const seen = new Map();
  for (const city of ['Sumaré', 'Hortolândia']) for (const status of STATUSES) for (const propertyType of ['Casa', 'Apartamento', 'Lote', 'Comercial', 'Chácara']) for (const isFavorite of [true, false]) for (const price of [null, 250000, 1300000]) for (const tier of TIERS) for (const state of [{}, { hovered: true }, { selected: true }]) {
    const { key, svg } = markerDrawing(home(0, 0, { city, status, propertyType, isFavorite, price }), { tier, ...state });
    if (seen.has(key)) assert.equal(seen.get(key), svg, key);
    seen.set(key, svg);
    assert.doesNotMatch(svg, /NaN|undefined/, key);
  }
});

test('o nome do pin diz o status quando não está disponível', () => {
  assert.equal(markerTitle(home(0, 0, { title: 'Vila Flora' })), 'Vila Flora');
  assert.equal(markerTitle(home(0, 0, { title: 'Vila Flora', status: 'Em negociação', isFavorite: true })), 'Vila Flora (em negociação, favorito)');
});

test('grupos juntam só imóveis próximos da mesma cidade e não perdem nenhum', () => {
  const properties = [...spread(12, -22.82, -47.27, 0.0005), ...spread(5, -22.82, -47.27, 0.0005, { city: 'Hortolândia' }), home(-22.70, -47.10)];
  const groups = groupProperties(properties, 11);
  assert.deepEqual(groups.map(group => [group.city, group.items.length]).sort(), [['Hortolândia', 5], ['Sumaré', 1], ['Sumaré', 12]].sort());
  assert.equal(groups.flatMap(group => group.items).length, properties.length);
  assert.equal(groupProperties(properties, 20).length, properties.length, 'De perto, cada um fica no seu lugar');
  assert.deepEqual(groupProperties([], 11), []);
});

test('grupos de cidades vizinhas não ficam um em cima do outro', () => {
  const zoom = 11;
  const groups = groupProperties([...spread(12, -22.82, -47.27, 0.0005), ...spread(9, -22.822, -47.268, 0.0005, { city: 'Hortolândia' }), ...spread(4, -22.82, -47.27, 0.0005, { city: 'Nova Odessa' })], zoom);
  const spots = groups.map(({ position }) => pixelInMap({ latitude: position.lat, longitude: position.lng }, { lat: -22.82, lng: -47.27 }, zoom, { width: 0, height: 0 }));
  assert.equal(spots.length, 3);
  spots.forEach((first, index) => spots.slice(index + 1).forEach(second => assert.ok(Math.hypot(first.x - second.x, first.y - second.y) >= 36, 'O número de cada grupo fica visível')));
  spots.forEach(spot => assert.ok(Math.hypot(spot.x, spot.y) < 60, 'Sem sair do lugar deles'));
});

test('o desenho do grupo mostra a quantidade e marca favorito', () => {
  const small = groupDrawing({ city: 'Sumaré', items: spread(3, 0, 0, 0) });
  const large = groupDrawing({ city: 'Sumaré', items: spread(120, 0, 0, 0) });
  assert.match(small.svg, />3</);
  assert.match(large.svg, />120</);
  assert.ok(large.width > small.width);
  assert.notEqual(groupDrawing({ city: 'Sumaré', items: [...spread(2, 0, 0, 0), home(0, 0, { isFavorite: true })] }).key, small.key);
});

test('clicar no grupo sempre aproxima e para no zoom 16', () => {
  const size = { width: 900, height: 600 };
  const near = groupView(spread(12, -22.82, -47.27, 0.004), size, 11);
  assert.ok(near.zoom > 11 && near.zoom <= 16);
  assert.equal(groupView([home(-22.82, -47.27), home(-22.82, -47.27)], size, 11).zoom, 16, 'Mesmo ponto');
  assert.equal(groupView([home(-22.0, -47.9), home(-23.6, -46.6)], size, 12).zoom, 13, 'Grupo maior que a tela');
});

test('a abertura fica onde 97% dos imóveis cabem', () => {
  const size = { width: 976, height: 649 };
  const crowd = spread(200, -22.82, -47.27, 0.003);
  const isolated = [home(-22.94, -47.05, { city: 'Campinas' }), home(-23.2, -47.6, { city: 'Monte Mor' })];
  const view = openingView([...crowd, ...isolated], size);
  assert.equal(view.leftOut, 2);
  assert.ok(view.zoom > openingView([...crowd, ...isolated], size, 1).zoom, 'Fica mais perto do que mostrar todos');
  assert.ok(Math.abs(view.center.lat + 22.8065) < 0.01 && Math.abs(view.center.lng + 47.2415) < 0.01);
});

test('com poucos imóveis a abertura não deixa nenhum de fora', () => {
  const few = [home(-22.80, -47.27), home(-22.82, -47.25), home(-23.5, -46.6)];
  assert.equal(openingView(few, { width: 976, height: 649 }).leftOut, 0);
  assert.equal(openingView([], { width: 976, height: 649 }), null);
  assert.equal(openingView(few, { width: 800, height: 0 }), null, 'Sem tamanho na tela não dá para calcular');
});

test('o mapa só anda quando a ficha cobre o pin, e o mínimo', () => {
  const map = { left: 450, top: 238, width: 977, height: 649 };
  const card = { left: 1034, top: 148, right: 1424, bottom: 888 };
  assert.equal(uncoverShift({ x: 300, y: 200 }, map, card), null, 'Pin livre');
  const shift = uncoverShift({ x: 681, y: 463 }, map, card);
  assert.equal(shift.y, 0);
  assert.ok(681 - shift.x + map.left < card.left, 'O pin sai de trás da ficha');
  assert.ok(681 - shift.x > 0, 'E continua no mapa');
  const phone = { left: 0, top: 178, width: 390, height: 666 };
  const sheet = { left: 0, top: 560, right: 390, bottom: 844 };
  const up = uncoverShift({ x: 200, y: 500 }, phone, sheet);
  assert.equal(up.x, 0);
  assert.ok(500 - up.y + phone.top < sheet.top);
  assert.equal(uncoverShift({ x: 200, y: 200 }, phone, { left: 0, top: 0, right: 390, bottom: 844 }), null, 'Ficha cobrindo tudo: não há para onde ir');
});
