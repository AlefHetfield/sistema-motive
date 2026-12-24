// Mapa de imóveis: câmera, lista conforme a área visível, favoritos, ordenação, filtros guardados e busca única.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { after, afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { MemoryRouter } from 'react-router-dom';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:5173/properties-map', pretendToBeVisual: true });
const { window } = dom;
const server = {};
const world = { mobile: false, map: null, userId: 1, observers: [], markers: [], pans: [], mapHeight: 0, card: null };

// Google Maps falso: guarda a área visível e avisa quando ela muda.
class LatLngBounds {
  constructor() { this.area = { north: -90, south: 90, east: -180, west: 180 }; }
  extend({ lat, lng }) { const a = this.area; a.north = Math.max(a.north, lat); a.south = Math.min(a.south, lat); a.east = Math.max(a.east, lng); a.west = Math.min(a.west, lng); return this; }
}
class FakeMap {
  constructor(_node, options) { this.listeners = {}; this.zoom = options.zoom; this.center = options.center; this.fits = 0; this.span = 0.2; world.map = this; }
  addListener(name, callback) { (this.listeners[name] ||= []).push(callback); }
  fire(name) { (this.listeners[name] || []).forEach(callback => callback({})); }
  setOptions() {}
  getZoom() { return this.zoom; }
  setZoom(zoom) { this.zoom = zoom; }
  getCenter() { const { lat, lng } = this.center; return { lat: () => lat, lng: () => lng }; }
  setCenter({ lat, lng }) { this.center = typeof lat === 'function' ? { lat: lat(), lng: lng() } : { lat, lng }; }
  panBy(x, y) { world.pans.push({ x, y }); }
  panTo(center) { this.center = center; }
  fitBounds({ area }) { this.fits += 1; this.center = { lat: (area.north + area.south) / 2, lng: (area.east + area.west) / 2 }; this.span = Math.max(area.north - area.south, area.east - area.west) / 2 + 0.01; }
  getBounds() {
    const { lat, lng } = this.center; const at = sign => ({ lat: () => lat + sign * this.span, lng: () => lng + sign * this.span });
    return { getNorthEast: () => at(1), getSouthWest: () => at(-1) };
  }
}
class Marker {
  constructor(options) { this.options = options; this.visible = options.visible !== false; this.listeners = {}; world.markers.push(this); }
  setMap() { world.markers = world.markers.filter(item => item !== this); }
  setIcon() {} setZIndex() {}
  setVisible(visible) { this.visible = visible; }
  addListener(name, callback) { this.listeners[name] = callback; }
}
window.google = { maps: { Map: FakeMap, Marker, LatLngBounds, Size: class {}, Point: class {}, event: { trigger() {} } } };
window.matchMedia = () => ({ matches: world.mobile, addEventListener() {}, removeEventListener() {} });
window.HTMLElement.prototype.scrollIntoView = () => {};
// Só o bloco do mapa importa: ele some quando algum pai está com a classe hidden.
Object.defineProperty(window.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return this.closest('.hidden') ? 0 : 800; } });
Object.defineProperty(window.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return world.mapHeight; } });
window.HTMLElement.prototype.getBoundingClientRect = function rect() {
  const { left, top, width, height } = this.hasAttribute('data-map-panel') && world.card ? world.card : { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight };
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top };
};
class ResizeObserver { constructor(callback) { this.callback = callback; } observe(node) { this.node = node; world.observers.push(this); } disconnect() { world.observers = world.observers.filter(item => item !== this); } }
for (const [name, value] of Object.entries({
  window, document: window.document, navigator: window.navigator, HTMLElement: window.HTMLElement, sessionStorage: window.sessionStorage, ResizeObserver,
  requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
  IS_REACT_ACT_ENVIRONMENT: true, __mapServer: server, __mapWorld: world,
})) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });

const frontend = fileURLToPath(new URL('../', import.meta.url));
const bundlePath = fileURLToPath(new URL(`../.verify-property-map-view-${randomUUID()}.mjs`, import.meta.url));
const fixtures = {
  AuthContext: 'export const useAuth = () => ({ user: { id: globalThis.__mapWorld.userId, role: "ADM" } });',
  ThemeContext: 'export const useTheme = () => ({ resolvedTheme: "light" });',
  googleMaps: 'export const googleMapsIsConfigured = true; export const loadGoogleMaps = async () => globalThis.window.google.maps;',
  PropertyFormModal: `export default function Form({ onSave }) { return <button onClick={() => onSave({})}>Salvar imóvel de teste</button>; }`,
  RefreshListingsModal: 'export default function Refresh() { return null; }',
  usePropertyListingRefresh: 'export default function useRefresh() { return { job: null, error: "" }; }',
  usePropertyPhotos: 'export const downloadProgressLabel = () => ""; export default function usePhotos() { return { gallery: [], driveGallery: [] }; }',
  PropertyEngineeringSummary: 'export default function Summary() { return null; }',
  api: `const server = globalThis.__mapServer;
    export const fetchProperties = async () => server.properties;
    export const createProperty = async () => server.created;
    export const updateProperty = async id => ({ ...server.properties.find(item => item.id === id), ...server.updated });
    export const deleteProperty = async () => {};
    export const geocodePropertyPlace = async () => server.geocoded;
    export const setPropertyFavorite = async (id, isFavorite) => ({ ...server.properties.find(item => item.id === id), isFavorite });
    export const propertyDriveImageUrl = id => id;`,
};
const output = await build({
  absWorkingDir: frontend, bundle: true, write: false, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', define: { 'import.meta.env': '{}' },
  stdin: { resolveDir: frontend, loader: 'jsx', contents: `export { default as PropertiesMap } from './src/pages/PropertiesMap.jsx';
    export * from './src/utils/propertyMapView.js';` },
  plugins: [{ name: 'fixtures', setup(builder) {
    builder.onResolve({ filter: /^react(?:\/.*)?$/ }, args => ({ path: args.path, external: true }));
    builder.onResolve({ filter: new RegExp(`/(${Object.keys(fixtures).join('|')})$`) }, args => ({ path: args.path.split('/').at(-1), namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: fixtures[args.path], loader: 'jsx' }));
  } }],
});
await writeFile(bundlePath, output.outputFiles[0].text);
const { PropertiesMap, matchesPropertySearch, sortProperties, loadMapView } = await import(pathToFileURL(bundlePath).href);
const { createRoot } = await import('react-dom/client');

const home = (id, title, city, latitude, longitude, data = {}) => ({
  id, title, city, latitude, longitude, code: `CA${id}`, neighborhood: title, propertyType: 'Casa', status: 'Disponível', bedrooms: 2, price: 200000 + id, isFavorite: false, createdAt: `2026-11-${String(id).padStart(2, '0')}T12:00:00Z`, ...data,
});
let root;
const mount = async (url = '/properties-map') => {
  if (root) await act(async () => root.unmount());
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(MemoryRouter, { initialEntries: [url] }, React.createElement(PropertiesMap))); });
  await settle();
};
const settle = async () => act(async () => { world.map?.fire('idle'); });
const lookAt = async (lat, lng, span = 0.01) => { Object.assign(world.map, { center: { lat, lng }, span, zoom: 16 }); await settle(); };
const listed = () => [...document.querySelectorAll('[data-property-id]')].map(node => Number(node.dataset.propertyId));
const button = label => [...document.querySelectorAll('button')].find(node => `${node.getAttribute('aria-label') || ''} ${node.textContent}`.includes(label));
const click = async label => { const node = button(label); assert.ok(node, `Botão "${label}" não encontrado`); await act(async () => { node.click(); }); };
const type = async value => {
  const input = document.querySelector('input[role="combobox"]');
  assert.ok(input, 'Campo de busca não encontrado');
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
};
const text = () => document.body.textContent;
const choose = async (label, option) => {
  await act(async () => { document.querySelector(`[aria-label="${label}"], [aria-label^="${label}"]`).click(); });
  const node = [...document.querySelectorAll('[role="option"]')].find(item => item.textContent.includes(option));
  assert.ok(node, `Opção "${option}" não encontrada`);
  await act(async () => { node.click(); });
};

beforeEach(() => {
  window.sessionStorage.clear();
  Object.assign(world, { mobile: false, userId: 1, map: null, observers: [], markers: [], pans: [], mapHeight: 0, card: null });
  server.properties = [
    home(1, 'Jardim Aurora', 'Sumaré', -22.80, -47.27), home(2, 'Vila Flora', 'Sumaré', -22.82, -47.25, { isFavorite: true, price: 500000 }),
    home(3, 'Parque Hortênsias', 'Hortolândia', -22.86, -47.22, { price: 150000, bedrooms: 3 }), home(4, 'Sem localização', 'Hortolândia', null, null, { price: null }),
  ];
  server.created = home(9, 'Imóvel novo', 'Sumaré', -22.79, -47.29);
});
afterEach(async () => { if (root) await act(async () => root.unmount()); root = null; });
after(async () => { await unlink(bundlePath).catch(() => {}); window.close(); });

test('a lista mostra só os imóveis da área visível, e dá para desligar', async () => {
  await mount();
  assert.deepEqual(listed().sort(), [1, 2, 3, 4], 'Com tudo na tela, a lista fica completa, inclusive quem não tem localização');
  await lookAt(-22.80, -47.27);
  assert.deepEqual(listed(), [1]);
  assert.match(text(), /1 de 4 nesta área/);
  await click('Só a área do mapa');
  assert.equal(listed().length, 4);
  await click('Só a área do mapa');
  await lookAt(-23.5, -46.6);
  assert.match(text(), /Nenhum imóvel nesta área/);
  await click('Ver todos no mapa');
  await settle();
  assert.equal(listed().length, 4);
});

test('cadastrar deixa o mapa no imóvel novo, sem afastar', async () => {
  await mount();
  const { fits } = world.map;
  await lookAt(-22.86, -47.22);
  await click('Cadastrar imóvel');
  await click('Salvar imóvel de teste');
  assert.equal(world.map.fits, fits);
  assert.deepEqual(world.map.center, { lat: -22.79, lng: -47.29 });
  assert.ok(world.map.zoom >= 16);
  await settle();
  assert.ok(listed().includes(9));
});

test('cadastrar com filtro que esconderia o imóvel limpa os filtros', async () => {
  await mount();
  await click('Hortolândia2');
  await click('Cadastrar imóvel');
  await click('Salvar imóvel de teste');
  await settle();
  assert.deepEqual(world.map.center, { lat: -22.79, lng: -47.29 });
  assert.ok(listed().includes(9));
});

test('filtro comum não tira o mapa do bairro; cidade e busca enquadram o resultado', async () => {
  await mount();
  await lookAt(-22.80, -47.27);
  const { fits } = world.map;
  await choose('Filtrar por tipo', 'Casa');
  await choose('Filtrar por dormitórios', '2+');
  assert.equal(world.map.fits, fits);
  await choose('Filtrar por dormitórios', '3+');
  assert.deepEqual(world.map.center, { lat: -22.86, lng: -47.22 }, 'Sem resultado no bairro, o mapa vai até eles');
  await click('Limpar todos');
  await type('aurora');
  assert.deepEqual(world.map.center, { lat: -22.80, lng: -47.27 });
  await settle();
  assert.deepEqual(listed(), [1]);
});

test('só favoritos filtra a lista e aparece entre os filtros ativos', async () => {
  await mount();
  await click('Favoritos');
  await settle();
  assert.deepEqual(listed(), [2]);
  await click('Remover filtro Favoritos');
  await settle();
  assert.equal(listed().length, 4);
});

test('ordenação: favoritos, preço e mais recentes; sem preço fica no fim', () => {
  const items = [{ id: 1, price: 300, createdAt: '2026-01-01' }, { id: 2, price: null, createdAt: '2026-03-01' }, { id: 3, price: 900, isFavorite: true, createdAt: '2026-02-01' }, { id: 4, price: 100, createdAt: '2026-01-15' }];
  const ids = sort => sortProperties(items, sort).map(item => item.id);
  assert.deepEqual(ids('favorites'), [3, 4, 1, 2]);
  assert.deepEqual(ids('price-asc'), [4, 1, 3, 2]);
  assert.deepEqual(ids('price-desc'), [3, 1, 4, 2]);
  assert.deepEqual(ids('recent'), [2, 3, 4, 1]);
  assert.deepEqual(items.map(item => item.id), [1, 2, 3, 4], 'Não altera a lista original');
});

test('filtros e ordenação voltam ao reabrir a tela, separados por usuário', async () => {
  await mount();
  await type('vila');
  await choose('Ordenar a lista', 'Maior preço');
  await mount();
  assert.equal(document.querySelector('input[role="combobox"]').value, 'vila');
  assert.deepEqual(listed(), [2]);
  assert.match(text(), /Maior preço/);
  world.userId = 2;
  await mount();
  assert.equal(document.querySelector('input[role="combobox"]').value, '');
  assert.equal(listed().length, 4);
});

test('filtro guardado estragado não quebra a tela', () => {
  for (const raw of ['{', 'null', '[]', '{"filters":{"city":5,"outro":"x"},"sort":"nada","followMap":"sim"}']) {
    const view = loadMapView({ getItem: () => raw }, 1);
    assert.equal(view.filters.city, '');
    assert.equal('outro' in view.filters, false);
    assert.deepEqual([view.sort, view.followMap], ['favorites', true]);
  }
  assert.equal(loadMapView({ getItem() { throw new Error('bloqueado'); } }, 1).sort, 'favorites');
});

test('abrir um imóvel por link mostra o imóvel mesmo com filtro guardado', async () => {
  await mount();
  await type('vila');
  await mount('/properties-map?property=3');
  await settle();
  assert.equal(document.querySelector('input[role="combobox"]').value, '');
  assert.ok(listed().includes(3));
});

test('um campo só: a busca ignora acento e acha por bairro, cidade, código e proprietário', () => {
  const property = { code: 'SO0040', title: 'Sobrado novo', neighborhood: 'Jardim Orquídeas', city: 'Sumaré', ownerName: 'José Lima', ownerWhatsapp: '(19) 98888-0040' };
  for (const query of ['', 'orquideas', 'sumare sobrado', 'so0040', 'jose', '98888']) assert.equal(matchesPropertySearch(property, query), true, query);
  for (const query of ['campinas', 'sobrado campinas', 'AP0040']) assert.equal(matchesPropertySearch(property, query), false, query);
});

test('um campo só: escolher o imóvel sugerido leva o mapa até ele', async () => {
  await mount();
  assert.equal(document.querySelectorAll('input[role="combobox"]').length, 1);
  await type('sumaré');
  await click('Vila Flora');
  assert.deepEqual(world.map.center, { lat: -22.82, lng: -47.25 });
  assert.ok(world.map.zoom >= 16);
});

test('celular: um botão alterna mapa e lista, e filtrar com o mapa escondido não esvazia a lista', async () => {
  world.mobile = true;
  await mount();
  await lookAt(-22.80, -47.27);
  await click('Ver lista');
  assert.deepEqual(listed(), [1]);
  const { fits } = world.map;
  await type('hortensias');
  assert.deepEqual(listed(), [3]);
  assert.equal(world.map.fits, fits, 'Com o mapa escondido, o enquadramento espera');
  await click('Ver mapa');
  await act(async () => { world.observers.forEach(item => item.callback([{ contentRect: { width: 390, height: 600 } }])); });
  assert.deepEqual(world.map.center, { lat: -22.86, lng: -47.22 });
});

test('celular: o resumo do imóvel mostra status e dormitórios', async () => {
  world.mobile = true;
  await mount();
  await act(async () => { document.querySelector('[data-property-id="3"] button').click(); });
  const summary = button('Ver detalhes').closest('aside').textContent;
  assert.match(summary, /Disponível/);
  assert.match(summary, /3 dorm\./);
});

// Sessenta imóveis juntos em Sumaré, um isolado e um sem localização.
const crowdedCity = () => {
  world.mapHeight = 600;
  server.properties = [
    ...Array.from({ length: 60 }, (_, index) => home(index + 1, `Sumaré ${index + 1}`, 'Sumaré', -22.82 + (index % 8) * 0.002, -47.27 + Math.floor(index / 8) * 0.002)),
    home(90, 'Isolado', 'Campinas', -23.2, -46.8), home(91, 'Sem localização', 'Sumaré', null, null),
  ];
};
const visibleMarkers = () => world.markers.filter(item => item.visible);
const zoomTo = async zoom => { await act(async () => { world.map.zoom = zoom; world.map.fire('zoom_changed'); }); await settle(); };

test('abre onde os imóveis se concentram, sem tirar da lista quem não tem localização', async () => {
  crowdedCity();
  await mount();
  assert.equal(world.map.fits, 0);
  assert.ok(world.map.zoom > 12);
  assert.equal(listed().includes(90), false, 'O isolado ficou fora da tela');
  assert.equal(listed().includes(91), true);
  assert.match(text(), /61 de 62 nesta área/);
  await click('Ver todos os imóveis');
  await settle();
  assert.equal(world.map.fits, 1);
  assert.equal(listed().length, 62);
  await lookAt(-22.82, -47.27);
  assert.equal(listed().includes(91), false, 'Depois que alguém mexe no mapa, a lista segue só a área');
});

test('imóvel isolado aberto por link: o mapa mostra todos para o pin aparecer', async () => {
  crowdedCity();
  await mount('/properties-map?property=90');
  await settle();
  assert.equal(world.map.fits, 1);
  assert.ok(listed().includes(90));
});

test('de longe os imóveis viram grupo; o destacado aparece e clicar no grupo aproxima', async () => {
  crowdedCity();
  await mount();
  await zoomTo(11);
  const groups = visibleMarkers().filter(item => /imóveis em Sumaré/.test(item.options.title));
  assert.equal(groups.length, 1);
  assert.equal(groups[0].options.title, '60 imóveis em Sumaré');
  assert.equal(visibleMarkers().length, 2, 'O grupo e o isolado');
  await act(async () => { document.querySelector('[data-property-id="5"] button').click(); });
  assert.ok(visibleMarkers().some(item => item.options.title === 'Sumaré 5'), 'O imóvel aberto aparece mesmo dentro do grupo');
  await act(async () => { groups[0].listeners.click(); });
  assert.ok(world.map.zoom > 11);
  await zoomTo(16);
  assert.equal(visibleMarkers().length, 61);
});

test('a ficha que cobre o pin faz o mapa andar uma vez; com o pin livre ele fica parado', async () => {
  world.mapHeight = 600;
  await mount();
  await lookAt(-22.82, -47.25);
  world.card = { left: 600, top: 0, width: 200, height: 600 };
  await act(async () => { document.querySelector('[data-property-id="2"] button').click(); });
  assert.deepEqual(world.pans, [], 'No meio do mapa, longe da ficha');
  await click('Fechar');
  world.card = { left: 380, top: 0, width: 420, height: 600 };
  await act(async () => { document.querySelector('[data-property-id="2"] button').click(); });
  assert.equal(world.pans.length, 1);
  assert.ok(world.pans[0].x > 0 && world.pans[0].y === 0);
  await settle();
  assert.equal(world.pans.length, 1, 'Não fica andando a cada parada do mapa');
});

test('o total de imóveis aparece em um lugar só', async () => {
  await mount();
  const totals = () => text().match(/4 imóveis/g)?.length;
  assert.equal(totals(), 1);
  assert.match(text(), /4 imóveis · 1 sem localização/);
  await click('Recolher lista de imóveis');
  assert.equal(totals(), 1);
});
