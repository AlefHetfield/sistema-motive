// O "voltar" do celular em Engenharias e Captação, dentro da página de Imóveis de verdade: as abas dividem um histórico só.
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
const world = { role: 'ADM', requests: [], engineerings: [] };
Object.assign(globalThis, { __workspace: world, window, document: window.document, sessionStorage: window.sessionStorage, HTMLElement: window.HTMLElement, Event: window.Event, IS_REACT_ACT_ENVIRONMENT: true });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: window.navigator });
window.HTMLElement.prototype.scrollIntoView = () => {};
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);

const house = { id: 43, code: 'CA0043', title: 'Casa de teste', city: 'Sumaré', price: 200000 };
const engineering = (id, imovel, more = {}) => ({ id, imovel, cidade: 'Sumaré', matricula: null, descricao: null, dataPedido: '2026-12-10', valorImovel: '200000.00', valorAvaliado: null, valorEntradaManual: null, propertyId: null, property: null, archivedAt: null, ...more });
globalThis.fetch = async (url, { method = 'GET', body, signal } = {}) => {
  if (signal?.aborted) throw Object.assign(new Error('Cancelado'), { name: 'AbortError' });
  const { pathname, searchParams } = new URL(url);
  world.requests.push({ method, path: pathname, search: searchParams, body: body && JSON.parse(body) });
  const json = (data, status = 200) => ({ ok: status < 300, status, json: async () => data });
  if (!pathname.startsWith('/api/engineerings')) throw new Error(`Requisição inesperada: ${pathname}`);
  const id = Number(pathname.split('/')[3]);
  if (pathname.endsWith('/properties')) return json([house]);
  if (pathname.endsWith('/archive')) { world.engineerings = world.engineerings.filter(item => item.id !== id); return json({ id }); }
  if (method === 'POST') { const item = engineering(90, 'Cadastrada'); world.engineerings.push(item); return json(item); }
  if (method === 'PATCH') return json({ ...world.engineerings.find(item => item.id === id), ...JSON.parse(body) });
  if (id) { const item = world.engineerings.find(entry => entry.id === id); return item ? json(item) : json({ error: 'Engenharia não encontrada.' }, 404); }
  return json({ items: world.engineerings, total: world.engineerings.length, page: 1, pageSize: 20, cidades: ['Sumaré'], tabs: { all: world.engineerings.length } });
};

const frontend = fileURLToPath(new URL('../', import.meta.url));
const bundlePath = fileURLToPath(new URL(`../.verify-workspace-back-${randomUUID()}.mjs`, import.meta.url));
const fixtures = {
  api: "export const API_BASE_URL = 'http://localhost:3000'; export const propertyDriveImageUrl = id => id; export const fetchPropertyDetails = async () => null;",
  LoadingAnimation: "export default function Loading() { return <p>Carregando…</p>; }",
  PropertyDetailsModal: 'export default function Details() { return null; }',
  AuthContext: 'export const useAuth = () => ({ user: { id: 1, role: globalThis.__workspace.role } });',
  PrivateRoute: 'export default function Guard({ children }) { return children; }',
  TaskPropertyPicker: 'export default function Picker() { return null; }',
  PropertyProspects: 'export default function Prospects() { return null; }',
  // A ficha do imóvel, no lugar do catálogo: o que interessa aqui é ir dela para a engenharia e voltar.
  PropertiesCatalog: `export default function Catalog({ active, layers, onOpenEngineering, onCreateEngineering }) {
    if (!active || layers.params.get('property') !== '43') return <p>Parede de fotos</p>;
    return <div><h2>Ficha do imóvel</h2><button onClick={() => onOpenEngineering({ id: 71 })}>Abrir a engenharia do imóvel</button><button onClick={() => onCreateEngineering({ id: 43 })}>Cadastrar a engenharia do imóvel</button></div>;
  }`,
};
const output = await build({
  absWorkingDir: frontend, bundle: true, write: false, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty', '.png': 'empty' }, define: { 'import.meta.env': '{}' },
  stdin: { resolveDir: frontend, loader: 'jsx', contents: "export { default } from './src/pages/PropertiesWorkspace.jsx';" },
  plugins: [{ name: 'fixtures', setup(builder) {
    builder.onResolve({ filter: /^react(?:\/.*)?$/ }, args => ({ path: args.path, external: true }));
    builder.onResolve({ filter: new RegExp(`/(${Object.keys(fixtures).join('|')})$`) }, args => ({ path: args.path.split('/').at(-1), namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: fixtures[args.path], loader: 'jsx' }));
  } }],
});
await writeFile(bundlePath, output.outputFiles[0].text);
const { default: Workspace } = await import(pathToFileURL(bundlePath).href);
const { createRoot } = await import('react-dom/client');

let root;
const wait = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 15)); });
const mount = async (url = '/properties-map?tab=engineerings', before = ['/dashboard']) => {
  if (root) await act(async () => root.unmount());
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root'));
  const { router, app } = await pageRouter({ element: React.createElement(Workspace), path: '/properties-map', url, before });
  await act(async () => root.render(app));
  await wait(); await wait();
  return historyTools(router, async action => { await act(async () => { await action(); }); await wait(); });
};
const text = () => document.body.textContent;
const form = () => document.querySelector('section[role="dialog"]');
const click = async label => {
  const node = [...document.querySelectorAll('button')].find(item => `${item.getAttribute('aria-label') || ''}|${item.textContent.trim()}`.split('|').includes(label));
  assert.ok(node, `Botão "${label}" não encontrado`);
  await act(async () => node.click()); await wait();
};
const fill = async (selector, value) => {
  const input = document.querySelector(selector);
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
};

beforeEach(() => { window.sessionStorage.clear(); Object.assign(world, { role: 'ADM', requests: [], engineerings: [engineering(71, 'Casa Alfa'), engineering(72, 'Casa Beta')] }); });
afterEach(async () => { if (root) await act(async () => root.unmount()); root = null; });
after(async () => { await unlink(bundlePath).catch(() => {}); window.close(); });

test('voltar fecha a engenharia e fica na aba; com algo digitado, pergunta', async () => {
  const visit = await mount();
  await click('Editar engenharia Casa Alfa');
  assert.match(form().textContent, /Editar engenharia/);
  await visit.back();
  assert.equal(form(), null);
  assert.equal(visit.place(), '/properties-map?tab=engineerings');
  await click('Editar engenharia Casa Alfa');
  await fill('[id$="-imovel"]', 'Casa Alfa nova');
  await visit.back();
  assert.match(text(), /Descartar o que você digitou\?/);
  await click('Continuar preenchendo');
  assert.equal(document.querySelector('[id$="-imovel"]').value, 'Casa Alfa nova');
  await visit.back();
  await click('Descartar');
  assert.equal(form(), null);
  await visit.back();
  assert.equal(visit.place(), '/dashboard');
});

test('salvar fecha a engenharia, e voltar não a reabre', async () => {
  const visit = await mount();
  await click('Nova engenharia');
  await fill('[id$="-imovel"]', 'Cadastrada');
  await act(async () => { form().querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
  await wait(); await wait();
  assert.equal(world.requests.filter(item => item.method === 'POST').length, 1);
  assert.equal(form(), null);
  assert.match(text(), /Cadastrada/);
  await visit.back();
  assert.equal(visit.place(), '/dashboard');
});

test('arquivar: voltar cancela; confirmar arquiva e fecha a pergunta', async () => {
  const visit = await mount();
  await click('Arquivar engenharia Casa Beta');
  assert.match(text(), /Arquivar engenharia\?/);
  await visit.back();
  assert.doesNotMatch(text(), /Arquivar engenharia\?/);
  assert.equal(visit.place(), '/properties-map?tab=engineerings');
  await click('Arquivar engenharia Casa Beta');
  await click('Arquivar engenharia');
  assert.equal(world.requests.filter(item => item.path.endsWith('/72/archive')).length, 1);
  assert.doesNotMatch(text(), /Arquivar engenharia\?|Casa Beta/);
  await visit.back();
  assert.equal(visit.place(), '/dashboard');
});

test('da ficha do imóvel para a engenharia: voltar devolve à ficha, o X fica na lista', async () => {
  let visit = await mount('/properties-map?property=43');
  await click('Abrir a engenharia do imóvel');
  assert.match(form().textContent, /Editar engenharia/);
  assert.equal(visit.place(), '/properties-map?tab=engineerings', 'o pedido sai do endereço');
  await visit.back();
  assert.equal(form(), null);
  assert.match(text(), /Ficha do imóvel/);

  visit = await mount('/properties-map?property=43');
  await click('Cadastrar a engenharia do imóvel');
  assert.match(form().textContent, /Nova engenharia[\s\S]*Casa de teste/);
  await click('Fechar engenharia');
  assert.equal(form(), null);
  assert.equal(visit.place(), '/properties-map?tab=engineerings');
  await visit.back();
  assert.match(text(), /Ficha do imóvel/);
});

test('link de uma engenharia que não existe mais fica na lista', async () => {
  const visit = await mount('/properties-map?tab=engineerings&engineering=500');
  assert.equal(form(), null);
  assert.equal(visit.place(), '/properties-map?tab=engineerings');
  assert.match(text(), /Casa Alfa/);
});

test('sair e voltar encontra a mesma busca e a mesma aba', async () => {
  const visit = await mount();
  await click('Avaliadas');
  await fill('#engineering-search', 'Alfa');
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
  await visit.go('/agenda');
  assert.equal(text(), 'Outra tela');
  world.requests = [];
  await visit.back(); await wait();
  assert.equal(document.querySelector('#engineering-search').value, 'Alfa');
  assert.equal(document.querySelector('[role="tab"][aria-selected="true"]').textContent, 'Avaliadas');
  assert.equal(world.requests[0].search.get('q'), 'Alfa');
});
