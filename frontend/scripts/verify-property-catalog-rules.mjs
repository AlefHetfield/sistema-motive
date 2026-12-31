// Página de Imóveis: faixas de preço, cadastros incompletos, ordem da lista, o que fica guardado e a mensagem ao cliente.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialFilters, loadCatalogView, PRICE_BANDS, priceBandOf, priceBandsLabel, propertyFilter, propertyGaps, setFilter, sortProperties, togglePriceBand } from '../src/utils/propertyMapView.js';
import { createCoverLookup, showablePhotoUrl } from '../src/utils/propertyCover.js';
import { clientMessage, defaultOpening, listingUrl, photoFolderUrl, propertyFacts, propertyShareText, whatsappLink } from '../src/utils/propertyShare.js';

const home = (id, data = {}) => ({ id, code: `CA${id}`, title: `Vila ${id}`, propertyType: 'Casa', city: 'Sumaré', neighborhood: `Vila ${id}`, status: 'Disponível', price: 300000, bedrooms: 2, photoUrl: 'https://imgs.exemplo.com/foto.jpg', isFavorite: false, ...data });
const filtersWith = data => ({ ...initialFilters, ...data });

test('cada preço cai em uma faixa só, com o valor de cima incluído', () => {
  const band = price => priceBandOf(home(1, { price }));
  assert.deepEqual([1, 200000, 200001, 250000, 300000, 300001, 400000, 600000, 600001, 9000000].map(band),
    ['0-200', '0-200', '200-250', '200-250', '250-300', '300-400', '300-400', '400-600', '600', '600']);
  for (const price of [null, undefined, '', 0, 'x']) assert.equal(band(price), '', `Sem preço (${price}) fica fora da régua`);
  assert.equal(PRICE_BANDS.length, 6);
});

test('escolher faixas soma; faixa e valor digitado não valem juntos', () => {
  let filters = togglePriceBand(filtersWith({ minPrice: '100.000', maxPrice: '900.000', city: 'Sumaré' }), '300-400');
  assert.deepEqual([filters.priceBands, filters.minPrice, filters.maxPrice, filters.city], ['300-400', '', '', 'Sumaré']);
  filters = togglePriceBand(filters, '200-250');
  assert.equal(filters.priceBands, '200-250,300-400', 'Na ordem da régua, não na do clique');
  const kept = [100000, 220000, 280000, 350000, null].filter(price => propertyFilter(filters)(home(1, { price })));
  assert.deepEqual(kept, [220000, 350000]);
  assert.equal(togglePriceBand(togglePriceBand(filters, '200-250'), '300-400').priceBands, '');
  filters = setFilter(filters, 'minPrice', '150.000');
  assert.deepEqual([filters.priceBands, filters.minPrice], ['', '150.000']);
});

test('faixas vizinhas viram um texto só', () => {
  const label = priceBands => priceBandsLabel(filtersWith({ priceBands }));
  assert.equal(label(''), '');
  assert.equal(label('0-200'), 'Até R$ 200 mil');
  assert.equal(label('250-300,300-400'), 'R$ 250 a 400 mil');
  assert.equal(label('400-600,600'), 'Mais de R$ 400 mil');
  assert.equal(label('0-200,200-250'), 'Até R$ 250 mil');
  assert.equal(label('0-200,300-400'), 'Até R$ 200 mil ou R$ 300 a 400 mil');
  assert.equal(label('0-200,200-250,250-300,300-400,400-600,600'), 'Qualquer valor informado');
});

test('o cadastro incompleto diz o que falta', () => {
  assert.deepEqual(propertyGaps(home(1)), []);
  assert.deepEqual(propertyGaps(home(1, { photoUrl: '', driveCoverFileId: 'abc' })), [], 'A capa do Drive também é foto');
  assert.deepEqual(propertyGaps(home(1, { photoUrl: null, price: null, propertyType: '', bedrooms: null })), ['foto', 'valor', 'tipo', 'dormitórios']);
  const myMaps = 'https://mymaps.usercontent.google.com/hostedimage/m/x';
  assert.deepEqual(propertyGaps(home(1, { photoUrl: myMaps })), ['foto'], 'Foto do My Maps não aparece em outro site');
  assert.deepEqual(propertyGaps(home(1, { photoUrl: myMaps, driveFolderUrl: 'https://drive.google.com/drive/folders/abc' })), [], 'Com pasta, a capa vem dela');
  assert.deepEqual(propertyGaps(home(1, { price: 17000 })), ['valor muito baixo']);
  for (const propertyType of ['Terreno', 'Lote', 'Comercial']) assert.deepEqual(propertyGaps(home(1, { propertyType, bedrooms: null })), [], propertyType);
  assert.deepEqual(propertyGaps(home(1, { bedrooms: 0 })), [], 'Zero dormitórios é um dado, não falta');
});

test('incompletos vão para o fim, menos entre os mais recentes; favorito continua na frente', () => {
  const items = [
    home(1, { price: 90000, photoUrl: null, createdAt: '2026-12-30' }), home(2, { price: 400000, createdAt: '2026-01-01' }),
    home(3, { price: 210000, createdAt: '2026-05-01' }), home(4, { price: 500000, isFavorite: true, photoUrl: null, createdAt: '2026-02-01' }),
  ];
  const ids = sort => sortProperties(items, sort).map(item => item.id);
  assert.deepEqual(ids('favorites'), [4, 3, 2, 1]);
  assert.deepEqual(ids('price-asc'), [3, 2, 1, 4]);
  assert.deepEqual(ids('price-desc'), [2, 3, 4, 1]);
  assert.deepEqual(ids('recent'), [1, 3, 4, 2]);
});

test('pendências filtram por disponibilidade a confirmar e por cadastro incompleto', () => {
  const today = new Date().toISOString();
  const old = new Date(Date.now() - 40 * 86400000).toISOString();
  const items = [home(1, { lastAvailabilityCheck: today }), home(2, { lastAvailabilityCheck: old }), home(3, { lastAvailabilityCheck: null }), home(4, { lastAvailabilityCheck: today, photoUrl: null })];
  const ids = pending => items.filter(propertyFilter(filtersWith({ pending }))).map(item => item.id);
  assert.deepEqual(ids('availability'), [2, 3]);
  assert.deepEqual(ids('incomplete'), [4]);
  assert.deepEqual(ids(''), [1, 2, 3, 4]);
});

test('o que ficou guardado volta; o que veio estragado é ignorado', () => {
  const load = raw => loadCatalogView({ getItem: () => (typeof raw === 'string' ? raw : JSON.stringify(raw)) }, 1);
  const saved = load({ filters: { city: 'Sumaré', priceBands: '300-400,xx', pending: 'incomplete' }, sort: 'recent', followMap: false, view: 'map', picked: [3, 'x', 3, 7, null, -1] });
  assert.deepEqual([saved.filters.city, saved.filters.priceBands, saved.filters.pending], ['Sumaré', '300-400', 'incomplete']);
  assert.deepEqual([saved.sort, saved.followMap, saved.view, saved.picked], ['recent', false, 'map', [3, 7]]);
  for (const raw of ['{', 'null', '[]', '{"filters":{"city":5,"pending":"nada","outro":"x"},"sort":"nada","followMap":"sim","view":"lista","picked":"3"}']) {
    const view = load(raw);
    assert.deepEqual(view, { filters: initialFilters, sort: 'favorites', followMap: true, view: 'split', picked: [] });
  }
  assert.equal(loadCatalogView({ getItem() { throw new Error('bloqueado'); } }, 1).view, 'split');
});

test('a mensagem ao cliente não leva endereço, proprietário nem captador', () => {
  const secret = { address: 'Rua das Acácias, 120', ownerName: 'José Lima', ownerWhatsapp: '(19) 98888-0040', captador: 'Fulano', additionalInformation: 'Chave na portaria' };
  const message = clientMessage([home(1, { ...secret, suites: 1, parkingSpaces: 2, area: 72.5, sourceUrl: 'https://exemplo/1' }), home(2, { ...secret, price: null })], 'Olá, Ana!');
  assert.doesNotMatch(message, /Acácias|José|98888|Fulano|portaria/);
  assert.match(message, /^Olá, Ana!\n\n/);
  assert.match(message, /Vila 1\* \(CA1\)[\s\S]*R\$\s300\.000[\s\S]*2 dorm\. · 1 suíte · 2 vagas · 72,5 m²[\s\S]*Vila 1, Sumaré[\s\S]*https:\/\/exemplo\/1\n\n🏡 \*Vila 2/);
  assert.match(message, /Valor sob consulta/);
  const folder = 'https://drive.google.com/drive/folders/abc?usp=sharing';
  assert.doesNotMatch(clientMessage([home(1, { sourceUrl: folder, driveFolderUrl: folder })], ''), /google/, 'Pasta da equipe não vai ao cliente');
  assert.deepEqual([listingUrl(home(1, { sourceUrl: folder })), photoFolderUrl(home(1, { sourceUrl: folder }))], ['', folder]);
  assert.equal(clientMessage([home(1)], '  '), propertyShareText(home(1)), 'Sem abertura, começa direto no imóvel');
});

test('a abertura concorda com a quantidade', () => {
  assert.equal(defaultOpening(1), 'Olá! Separei este imóvel para você:');
  assert.equal(defaultOpening(3), 'Olá! Separei estes 3 imóveis para você:');
});

test('o link do WhatsApp leva o texto inteiro', () => {
  const text = 'Olá!\n\n🏡 *Vila* & cia #1?';
  const url = new URL(whatsappLink(text));
  assert.equal(url.origin + url.pathname, 'https://wa.me/');
  assert.equal(url.searchParams.get('text'), text);
});

test('características só com o que foi informado', () => {
  assert.deepEqual(propertyFacts(home(1, { bedrooms: 3, suites: 0, parkingSpaces: 1, area: 60 })), ['3 dorm.', '1 vaga', '60 m²']);
  assert.deepEqual(propertyFacts(home(1, { bedrooms: null })), []);
  assert.deepEqual(propertyFacts(home(1, { propertyType: 'Terreno', bedrooms: 0, landArea: 250 })), ['terreno de 250 m²']);
});

test('só vira capa o endereço que o navegador consegue mostrar', () => {
  assert.equal(showablePhotoUrl('https://imgs.kenlo.io/abc.jpg'), 'https://imgs.kenlo.io/abc.jpg');
  for (const value of ['https://mymaps.usercontent.google.com/hostedimage/m/x', 'https://drive.google.com/drive/folders/1_2B', 'javascript:alert(1)', 'foto.jpg', '', null, undefined]) assert.equal(showablePhotoUrl(value), '', String(value));
});

test('a capa da pasta é buscada poucas de cada vez, uma vez por imóvel, e uma falha pode ser tentada de novo', async () => {
  let running = 0; let most = 0; const calls = [];
  const lookup = createCoverLookup(async ({ id }) => {
    calls.push(id); running += 1; most = Math.max(most, running);
    await new Promise(resolve => setTimeout(resolve, 2));
    running -= 1;
    if (id === 5 && calls.filter(item => item === 5).length === 1) throw new Error('sem rede');
    return id === 6 ? undefined : `foto-${id}`;
  }, 2);
  const property = id => ({ id, driveFolderUrl: 'pasta' });
  const first = await Promise.all([1, 2, 3, 4, 5, 6, 1].map(id => lookup(property(id))));
  assert.deepEqual(first, ['foto-1', 'foto-2', 'foto-3', 'foto-4', undefined, null, 'foto-1']);
  assert.equal(most, 2);
  assert.equal(await lookup(property(5)), 'foto-5');
  assert.equal(await lookup(property(6)), null);
  assert.deepEqual(calls, [1, 2, 3, 4, 5, 6, 5], 'Pasta vazia não é consultada de novo');
});
