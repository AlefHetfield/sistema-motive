// Página de Imóveis: fotos, régua de preços, mapa ao lado, ficha, separados para o cliente, filtros guardados e busca única.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { after, afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { historyTools, pageRouter } from './page-router.mjs';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:5173/properties-map', pretendToBeVisual: true });
const { window } = dom;
const server = {};
const world = { mobile: false, copied: '', opened: [], mapsLoaded: 0, map: null, userId: 1, observers: [], markers: [], pans: [], mapHeight: 0, card: null };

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
  AuthContext: 'export const useAuth = () => ({ user: { id: globalThis.__mapWorld.userId, role: globalThis.__mapWorld.role } });',
  ThemeContext: 'export const useTheme = () => ({ resolvedTheme: "light" });',
  googleMaps: 'export const googleMapsIsConfigured = true; export const loadGoogleMaps = async () => { globalThis.__mapWorld.mapsLoaded += 1; return globalThis.window.google.maps; };',
  PropertyFormModal: `export default function Form({ property, onSave, onClose, onUnsaved }) { return <div role="dialog" aria-modal="true" aria-label={property ? 'Editar' : 'Cadastrar'}><button onClick={() => onUnsaved(true)}>Digitar no formulário de teste</button><button onClick={() => onSave({})}>Salvar imóvel de teste</button><button onClick={onClose}>Fechar formulário de teste</button></div>; }`,
  RefreshListingsModal: 'export default function Refresh() { return null; }',
  usePropertyListingRefresh: 'export default function useRefresh() { return { job: null, error: "" }; }',
  usePropertyPhotos: 'export const downloadProgressLabel = () => ""; export default function usePhotos() { return { gallery: globalThis.__mapWorld.gallery || [], driveGallery: [] }; }',
  PropertyEngineeringSummary: 'export default function Summary() { return null; }',
  api: `const server = globalThis.__mapServer;
    export const fetchLeads = async () => ({ leads: [], owners: [] });
    export const fetchProperties = async () => { if (server.down) throw new Error('Servidor fora do ar.'); return server.properties; };
    export const fetchPropertyDrivePhotos = async id => { server.driveCalls.push(id); return { files: server.drive[id] || [], selection: null }; };
    export const propertyDriveThumbUrl = id => 'thumb:' + id;
    export const createProperty = async () => server.created;
    export const updateProperty = async id => ({ ...server.properties.find(item => item.id === id), ...server.updated });
    export const deleteProperty = async id => { server.deleted.push(id); };
    export const geocodePropertyPlace = async () => server.geocoded;
    export const setPropertyFavorite = async (id, isFavorite) => ({ ...server.properties.find(item => item.id === id), isFavorite });
    export const propertyDriveImageUrl = id => id;`,
};
const output = await build({
  absWorkingDir: frontend, bundle: true, write: false, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' },
  stdin: { resolveDir: frontend, loader: 'jsx', contents: `import { useState } from 'react';
    import PropertiesCatalog from './src/pages/PropertiesCatalog.jsx';
    import DiscardPrompt from './src/components/ui/DiscardPrompt.jsx';
    import useLayers from './src/hooks/useLayers.js';
    export function Page() { const [target, setTarget] = useState(null); const layers = useLayers(); return <><div ref={setTarget} /><PropertiesCatalog layers={layers} toolbarTarget={target} /><DiscardPrompt asking={layers.asking} /></>; }
    export * from './src/utils/propertyMapView.js';` },
  plugins: [{ name: 'fixtures', setup(builder) {
    builder.onResolve({ filter: /^react(?:\/.*)?$/ }, args => ({ path: args.path, external: true }));
    builder.onResolve({ filter: new RegExp(`/(${Object.keys(fixtures).join('|')})$`) }, args => ({ path: args.path.split('/').at(-1), namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: fixtures[args.path], loader: 'jsx' }));
  } }],
});
await writeFile(bundlePath, output.outputFiles[0].text);
const { Page, matchesPropertySearch, sortProperties } = await import(pathToFileURL(bundlePath).href);
const { createRoot } = await import('react-dom/client');

const home = (id, title, city, latitude, longitude, data = {}) => ({
  id, title, city, latitude, longitude, code: `CA${id}`, neighborhood: title, propertyType: 'Casa', status: 'Disponível', bedrooms: 2, photoUrl: `https://imgs.exemplo.com/${id}.jpg`, price: 200000 + id, isFavorite: false, createdAt: `2026-11-${String(id).padStart(2, '0')}T12:00:00Z`, ...data,
});
let root;
let visit;
const mount = async (url = '/properties-map', before = []) => {
  if (root) await act(async () => root.unmount());
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root'));
  const { router, app } = await pageRouter({ element: React.createElement(Page), path: '/properties-map', url, before });
  visit = historyTools(router, action => act(async () => { await action(); }));
  await act(async () => { root.render(app); });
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
const sheet = () => document.querySelector('section[role="dialog"]');
const openCard = async id => { await act(async () => { document.querySelector(`[data-property-id="${id}"] button`).click(); }); };
const clickMarker = async title => { await act(async () => { world.markers.find(item => item.options.title.startsWith(title)).listeners.click(); }); };
const press = async key => { await act(async () => { (document.activeElement || document.body).dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); }); };
const pick = async id => { await act(async () => { document.querySelector(`[data-property-id="${id}"] [aria-label^="Separar"]`).click(); }); };
Object.defineProperty(window.navigator, 'clipboard', { configurable: true, value: { writeText: async value => { world.copied = value; } } });
const choose = async (label, option) => {
  await act(async () => { document.querySelector(`[aria-label="${label}"], [aria-label^="${label}"]`).click(); });
  const node = [...document.querySelectorAll('[role="option"]')].find(item => item.textContent.includes(option));
  assert.ok(node, `Opção "${option}" não encontrada`);
  await act(async () => { node.click(); });
};

beforeEach(() => {
  window.sessionStorage.clear();
  Object.assign(server, { down: false, drive: {}, driveCalls: [], deleted: [] });
  Object.assign(world, { mobile: false, copied: '', mapsLoaded: 0, role: 'ADM', userId: 1, map: null, observers: [], markers: [], pans: [], mapHeight: 0, card: null, gallery: [] });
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
  await click('Fotos');
  assert.deepEqual(listed(), [1], 'Só com fotos, a área escolhida no mapa continua valendo');
  await click('Fotos e mapa');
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
  assert.deepEqual(listed(), [3, 4]);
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
  await click('2 ou mais dormitórios');
  assert.equal(world.map.fits, fits);
  await click('3 ou mais dormitórios');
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

test('abrir um imóvel por link mostra o imóvel mesmo com filtro guardado', async () => {
  await mount();
  await type('vila');
  await mount('/properties-map?property=3');
  await settle();
  assert.equal(document.querySelector('input[role="combobox"]').value, '');
  assert.ok(listed().includes(3));
  assert.match(sheet().textContent, /Parque Hortênsias/, 'O link abre a ficha');
});

test('link do Dashboard: só os disponíveis para confirmar, no lugar do filtro guardado', async () => {
  const [first, second, third, fourth] = server.properties;
  server.properties = [{ ...first, lastAvailabilityCheck: new Date().toISOString() }, second, { ...third, status: 'Indisponível' }, fourth];
  await mount();
  await type('aurora');
  await mount('/properties-map?situacao=Dispon%C3%ADvel&pendencia=disponibilidade');
  await settle();
  assert.deepEqual(listed().sort(), [2, 4]);
  assert.equal(document.querySelector('input[role="combobox"]').value, '');
  assert.match(text(), /Confirmar disponibilidade|para confirmar/);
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
  await act(async () => { [...document.querySelectorAll('button')].find(node => /CA2 · Vila Flora/.test(node.textContent)).click(); });
  assert.deepEqual(world.map.center, { lat: -22.82, lng: -47.25 });
  assert.ok(world.map.zoom >= 16);
  assert.match(sheet().textContent, /Vila Flora/);
});

test('celular: um botão alterna mapa e fotos, e filtrar com o mapa escondido não esvazia a lista', async () => {
  world.mobile = true;
  await mount();
  assert.equal(world.mapsLoaded, 0, 'Quem só vê as fotos não carrega o Google Maps');
  assert.equal(listed().length, 4);
  await click('Ver mapa');
  await lookAt(-22.80, -47.27);
  await click('Ver fotos');
  assert.deepEqual(listed(), [1]);
  const { fits } = world.map;
  await type('hortensias');
  assert.deepEqual(listed(), [3]);
  assert.equal(world.map.fits, fits, 'Com o mapa escondido, o enquadramento espera');
  await click('Ver mapa');
  await act(async () => { world.observers.forEach(item => item.callback([{ contentRect: { width: 390, height: 600 } }])); });
  assert.deepEqual(world.map.center, { lat: -22.86, lng: -47.22 });
});

test('clicar no ponto do mapa abre o resumo e dele a ficha; fechar volta por onde veio', async () => {
  world.mobile = true;
  await mount();
  await click('Ver mapa');
  await settle();
  await act(async () => { world.markers.find(item => item.options.title === 'Parque Hortênsias').listeners.click(); });
  const peek = document.querySelector('[data-map-panel]');
  assert.match(peek.textContent, /R\$\s150\.000[\s\S]*Parque Hortênsias[\s\S]*3 dorm\./);
  assert.equal(sheet(), null);
  await click('Ver ficha');
  assert.match(sheet().textContent, /Parque Hortênsias/);
  await click('Fechar ficha do imóvel');
  assert.equal(sheet(), null);
  assert.ok(document.querySelector('[data-map-panel]'), 'A ficha aberta pelo mapa volta para o resumo');
  await press('Escape');
  assert.equal(document.querySelector('[data-map-panel]'), null);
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
  assert.equal(listed().length, 62, 'Antes de alguém mexer no mapa, as fotos mostram todos');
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
  await openCard(5);
  assert.ok(visibleMarkers().some(item => item.options.title === 'Sumaré 5'), 'O imóvel aberto aparece mesmo dentro do grupo');
  await act(async () => { groups[0].listeners.click(); });
  assert.ok(world.map.zoom > 11);
  await zoomTo(16);
  assert.equal(visibleMarkers().length, 61);
});

test('o resumo que cobre o pin faz o mapa andar uma vez; com o pin livre ele fica parado', async () => {
  world.mapHeight = 600;
  await mount();
  await lookAt(-22.82, -47.25);
  world.card = { left: 600, top: 0, width: 200, height: 600 };
  await clickMarker('Vila Flora');
  assert.deepEqual(world.pans, [], 'No meio do mapa, longe do resumo');
  await click('Fechar resumo');
  world.card = { left: 380, top: 0, width: 420, height: 600 };
  await clickMarker('Vila Flora');
  assert.equal(world.pans.length, 1);
  assert.ok(world.pans[0].x > 0 && world.pans[0].y === 0);
  await settle();
  assert.equal(world.pans.length, 1, 'Não fica andando a cada parada do mapa');
});

test('o total de imóveis aparece em um lugar só, em qualquer jeito de ver', async () => {
  await mount();
  for (const view of ['Fotos', 'Mapa', 'Fotos e mapa']) {
    await act(async () => { [...document.querySelectorAll('[aria-label="Como ver os imóveis"] button')].find(node => node.textContent === view).click(); });
    const bars = [...document.querySelectorAll('[aria-live="polite"]')].filter(node => !node.closest('.hidden') && /4 imóveis, 1 sem localização/.test(node.textContent));
    assert.equal(bars.length, 1, view);
  }
});

test('a régua filtra por uma ou mais faixas e conta com os outros filtros', async () => {
  await mount();
  const band = label => [...document.querySelectorAll('[aria-label="Faixas de preço"] button')].find(node => node.getAttribute('aria-label').startsWith(label));
  const press = async label => { await act(async () => { band(label).click(); }); await settle(); };
  assert.equal(band('200 a 250').getAttribute('aria-label'), '200 a 250 mil: 1 imóvel');
  await press('até 200');
  assert.deepEqual(listed(), [3]);
  await press('400 a 600');
  assert.deepEqual(listed().sort(), [2, 3]);
  assert.equal(band('200 a 250').getAttribute('aria-label'), '200 a 250 mil: 1 imóvel', 'A escolha não zera as outras faixas');
  await click('3 ou mais dormitórios');
  await settle();
  assert.equal(band('400 a 600').getAttribute('aria-label'), '400 a 600 mil: 0 imóveis');
  assert.deepEqual(listed(), [3]);
  await click('Remover filtro Até R$ 200 mil ou R$ 400 a 600 mil');
  assert.equal(band('até 200').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(listed(), [3], 'Os dormitórios continuam');
});

test('separar imóveis e montar uma mensagem só', async () => {
  server.properties[2].status = 'Em negociação';
  await mount();
  await pick(3); await pick(1); await pick(2);
  assert.match(text(), /3 imóveis separados/);
  await click('Enviar ao cliente');
  await click('Tirar Jardim Aurora dos separados');
  assert.match(sheet().textContent, /Em negociação/, 'Avisa quando o imóvel não está disponível');
  await click('Copiar mensagem');
  assert.match(world.copied, /^Olá! Separei estes 2 imóveis para você:\n\n🏡 \*Parque Hortênsias\*[\s\S]+🏡 \*Vila Flora\*/, 'Na ordem em que foram separados');
  assert.doesNotMatch(world.copied, /Aurora/);
  const link = [...document.querySelectorAll('a')].find(node => /Abrir no WhatsApp/.test(node.textContent));
  assert.equal(new URL(link.href).searchParams.get('text'), world.copied);
  await press('Escape');
  await mount();
  assert.match(text(), /2 imóveis separados/, 'Continuam depois de recarregar');
  await click('Enviar ao cliente');
  await click('Tirar Vila Flora'); await click('Tirar Parque Hortênsias');
  assert.equal(sheet(), null);
  await pick(1);
  assert.equal(sheet(), null, 'Separar outro não reabre a janela sozinha');
});

test('pendências: mostra só os incompletos e diz o que falta', async () => {
  server.properties[0].photoUrl = null;
  await mount();
  await click('com cadastro incompleto');
  await settle();
  assert.deepEqual(listed().sort(), [1, 4]);
  assert.match(document.querySelector('[data-property-id="1"]').textContent, /Revisar: foto/);
  assert.match(document.querySelector('[data-property-id="4"]').textContent, /Valor não informado[\s\S]*Revisar: valor/);
  assert.match(text(), /4\spara confirmar disponibilidade/, 'A outra pendência conta todos');
});

test('foto que o Google não deixa mostrar: a capa vem da pasta do Drive', async () => {
  server.properties[0] = { ...server.properties[0], photoUrl: 'https://mymaps.usercontent.google.com/hostedimage/m/x', driveFolderUrl: 'https://drive.google.com/drive/folders/abc' };
  server.drive = { 1: [{ id: 'capa' }, { id: 'sala' }] };
  await mount();
  assert.equal(document.querySelector('[data-property-id="1"] img').getAttribute('src'), 'thumb:capa');
  assert.deepEqual(server.driveCalls, [1], 'Só consulta a pasta de quem precisa');
});

test('ficha: Esc fecha uma janela de cada vez, e excluir tira o imóvel de tudo', async () => {
  await mount();
  await pick(1);
  await openCard(1);
  await click('Editar imóvel');
  assert.equal(sheet(), null, 'A ficha espera a edição');
  await click('Fechar formulário de teste');
  assert.match(sheet().textContent, /Jardim Aurora/);
  await click('Excluir imóvel');
  await press('Escape');
  assert.equal(document.querySelector('[role="alertdialog"]'), null);
  assert.ok(sheet(), 'Cancelar volta para a ficha');
  await click('Excluir imóvel');
  await act(async () => { [...document.querySelectorAll('[role="alertdialog"] button')].at(-1).click(); });
  assert.deepEqual(server.deleted, [1]);
  assert.equal(sheet(), null);
  assert.deepEqual(listed().sort(), [2, 3, 4]);
  assert.doesNotMatch(text(), /1 imóvel separado/);
});

const testForm = () => document.querySelector('[role="dialog"][aria-label]');
const peeking = () => document.querySelector('[data-map-panel]');

test('voltar: a janela, depois a ficha, depois a página de antes', async () => {
  await mount('/properties-map', ['/dashboard']);
  await openCard(1);
  assert.equal(visit.place(), '/properties-map?property=1');
  await click('Editar imóvel');
  await visit.back();
  assert.equal(testForm(), null, 'sem nada digitado, fecha direto');
  assert.match(sheet().textContent, /Jardim Aurora/);
  await visit.back();
  assert.equal(sheet(), null);
  assert.equal(visit.place(), '/properties-map');
  await visit.forward();
  assert.match(sheet().textContent, /Jardim Aurora/, 'avançar reabre a ficha');
  await click('Fechar ficha do imóvel');
  await visit.back();
  assert.equal(visit.place(), '/dashboard');
});

test('fechar, avançar e fechar de novo funciona sempre', async () => {
  await mount();
  await openCard(1);
  for (let round = 0; round < 2; round += 1) {
    await click('Fechar ficha do imóvel');
    assert.ok(!sheet(), 'o X fecha');
    await visit.forward();
    assert.match(sheet().textContent, /Jardim Aurora/);
  }
});

test('voltar com algo digitado pergunta antes; o X fecha direto', async () => {
  await mount('/properties-map', ['/dashboard']);
  await click('Cadastrar imóvel');
  await click('Digitar no formulário de teste');
  await visit.back();
  assert.match(text(), /Descartar o que você digitou\?/);
  await click('Continuar preenchendo');
  assert.ok(testForm());
  await visit.back();
  await click('Descartar');
  assert.equal(testForm(), null);
  assert.equal(visit.place(), '/properties-map');
  await click('Cadastrar imóvel');
  await click('Digitar no formulário de teste');
  await click('Fechar formulário de teste');
  assert.equal(testForm(), null);
  assert.doesNotMatch(text(), /Descartar o que você digitou/);
});

test('sair da página com a ficha aberta e voltar encontra a mesma ficha', async () => {
  await mount();
  await openCard(2);
  await visit.go('/agenda?action=new');
  assert.equal(text(), 'Outra tela');
  await visit.back();
  assert.match(sheet().textContent, /Vila Flora/);
  await visit.back();
  assert.equal(sheet(), null);
});

test('ficha aberta por link de outra tela: o X fica em Imóveis, voltar leva a quem chamou', async () => {
  await mount('/properties-map?property=3', ['/tasks?task=8']);
  assert.match(sheet().textContent, /Parque Hortênsias/);
  await click('Fechar ficha do imóvel');
  assert.equal(sheet(), null);
  assert.equal(visit.place(), '/properties-map');
  await mount('/properties-map?property=3', ['/tasks?task=8']);
  await visit.back();
  assert.equal(visit.place(), '/tasks?task=8');
});

test('link de um imóvel que não existe mais só abre a página', async () => {
  await mount('/properties-map?property=77');
  assert.equal(sheet(), null);
  assert.equal(visit.place(), '/properties-map');
});

test('mapa: voltar vai da ficha para o resumo, do resumo para o mapa; outro ponto troca o resumo', async () => {
  await mount('/properties-map', ['/dashboard']);
  await clickMarker('Jardim Aurora');
  await clickMarker('Vila Flora');
  assert.match(peeking().textContent, /Vila Flora/);
  await click('Ver ficha');
  await visit.back();
  assert.equal(sheet(), null);
  assert.match(peeking().textContent, /Vila Flora/);
  await click('Ver ficha');
  await click('Ver no mapa');
  assert.equal(sheet(), null);
  assert.match(peeking().textContent, /Vila Flora/);
  await visit.back();
  assert.equal(peeking(), null, 'os dois pontos contam como uma camada só');
  await visit.back();
  assert.equal(visit.place(), '/dashboard');
});

test('mapa em tela cheia: voltar fecha o resumo e depois a tela cheia', async () => {
  await mount('/properties-map', ['/dashboard']);
  const expanded = () => document.querySelector('[aria-label="Mapa dos imóveis"]').className.includes('fixed');
  await act(async () => { document.querySelector('[aria-label="Mapa dos imóveis"] button[aria-pressed]').click(); });
  assert.equal(expanded(), true);
  await clickMarker('Vila Flora');
  await visit.back();
  assert.equal(peeking(), null);
  assert.equal(expanded(), true);
  await visit.back();
  assert.equal(expanded(), false);
  // O navegador saiu da tela cheia com o resumo aberto: ele continua, e a página da tela cheia é pulada.
  await act(async () => { document.querySelector('[aria-label="Mapa dos imóveis"] button[aria-pressed]').click(); });
  await clickMarker('Vila Flora');
  await act(async () => { document.dispatchEvent(new window.Event('fullscreenchange')); });
  assert.equal(expanded(), false);
  assert.match(peeking().textContent, /Vila Flora/);
  await visit.back();
  assert.equal(peeking(), null);
  await visit.back();
  assert.equal(visit.place(), '/dashboard');
});

test('depois de cadastrar, voltar não reabre o formulário', async () => {
  await mount('/properties-map', ['/dashboard']);
  await click('Fotos');
  await click('Cadastrar imóvel');
  await click('Digitar no formulário de teste');
  await click('Salvar imóvel de teste');
  assert.match(sheet().textContent, /Imóvel novo/);
  assert.equal(visit.place(), '/properties-map?property=9');
  await visit.back();
  assert.equal(sheet(), null);
  assert.equal(testForm(), null);
  await visit.back();
  assert.equal(visit.place(), '/dashboard');
});

test('depois de excluir, nem voltar nem avançar mostram o imóvel', async () => {
  await mount('/properties-map', ['/dashboard']);
  await clickMarker('Jardim Aurora');
  await click('Ver ficha');
  await click('Excluir imóvel');
  await act(async () => { [...document.querySelectorAll('[role="alertdialog"] button')].at(-1).click(); });
  assert.deepEqual(server.deleted, [1]);
  assert.equal(sheet(), null);
  assert.equal(peeking(), null);
  assert.equal(visit.place(), '/properties-map');
  await visit.forward();
  assert.equal(peeking(), null);
  assert.equal(sheet(), null);
});

test('as fotos ampliadas e a mensagem ao cliente também fecham com voltar', async () => {
  world.gallery = [{ id: 'a', url: 'https://imgs.exemplo.com/a.jpg' }, { id: 'b', url: 'https://imgs.exemplo.com/b.jpg' }];
  await mount('/properties-map', ['/dashboard']);
  await pick(1);
  await openCard(1);
  await click('Ampliar foto 2 de 2');
  assert.ok(button('Fechar galeria de fotos'));
  await visit.back();
  assert.equal(button('Fechar galeria de fotos'), undefined);
  assert.ok(sheet());
  await visit.back();
  await click('Enviar ao cliente');
  assert.match(sheet().textContent, /Copiar mensagem/);
  await visit.back();
  assert.equal(sheet(), null);
  assert.equal(visit.place(), '/properties-map');
});

test('celular: dos filtros para o cadastro, voltar cai na lista, não nos filtros', async () => {
  world.mobile = true;
  await mount('/properties-map', ['/dashboard']);
  await click('Filtros');
  await visit.back();
  assert.equal(visit.place(), '/properties-map');
  await click('Filtros');
  await click('Cadastrar imóvel');
  assert.ok(testForm());
  await visit.back();
  assert.equal(testForm(), null);
  assert.equal(document.querySelector('[role="dialog"]'), null);
  await visit.back();
  assert.equal(visit.place(), '/dashboard');
});

test('ficha: "Ver no mapa" abre o mapa no imóvel, mesmo para quem estava só com as fotos', async () => {
  await mount();
  await click('Fotos');
  await openCard(2);
  await click('Ver no mapa');
  assert.equal(sheet(), null);
  assert.deepEqual(world.map.center, { lat: -22.82, lng: -47.25 });
  assert.match(document.querySelector('[data-map-panel]').textContent, /Vila Flora/);
});

test('corretor não agenda visita, mas separa e copia', async () => {
  world.role = 'CORRETOR';
  await mount();
  await openCard(2);
  assert.doesNotMatch(sheet().textContent, /Agendar visita/);
  await click('Copiar resumo');
  assert.match(world.copied, /^🏡 \*Vila Flora\*/);
});

test('falha ao carregar: diz que falhou e tenta de novo', async () => {
  server.down = true;
  await mount();
  assert.match(text(), /Os imóveis não carregaram[\s\S]*Servidor fora do ar/);
  assert.doesNotMatch(text(), /Nenhum imóvel/);
  server.down = false;
  await click('Tentar de novo');
  await settle();
  assert.equal(listed().length, 4);
});
