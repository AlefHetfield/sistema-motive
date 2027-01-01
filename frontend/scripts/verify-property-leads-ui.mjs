// Quem procura um imóvel assim, na página de Imóveis de verdade: a ficha e o aviso ao salvar. Mapa, formulário e servidor são simulados.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { after, afterEach, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { historyTools, pageRouter } from './page-router.mjs';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:5173/properties-map', pretendToBeVisual: true });
const { window } = dom;
const world = {};
Object.assign(globalThis, { __catalog: world, window, document: window.document, sessionStorage: window.sessionStorage, localStorage: window.localStorage, HTMLElement: window.HTMLElement, Element: window.Element, Node: window.Node, Event: window.Event, IS_REACT_ACT_ENVIRONMENT: true });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: window.navigator });
globalThis.getComputedStyle = window.getComputedStyle.bind(window);
window.HTMLElement.prototype.scrollIntoView = () => {};
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
globalThis.fetch = () => { throw Error('Nenhuma API real é permitida neste teste'); };

const frontend = fileURLToPath(new URL('../', import.meta.url));
const bundlePath = fileURLToPath(new URL(`../.verify-property-leads-${randomUUID()}.mjs`, import.meta.url));
const API = {
  API_BASE_URL: '"http://localhost:3000"',
  fetchProperties: 'async()=>structuredClone(page().properties)',
  fetchLeads: 'async()=>{page().asked+=1;if(page().leadsFail)throw Error("Sem interessados");return {leads:structuredClone(page().leads),owners:[]};}',
  createProperty: 'async form=>({...form,id:90,createdAt:new Date().toISOString()})',
  updateProperty: 'async(id,form)=>({...page().properties.find(item=>item.id===id),...form})',
  fetchPropertyListingRefresh: 'async()=>({job:null,updated:[]})',
};
const names = [...(await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8')).matchAll(/^export (?:async function|function|const) (\w+)/gm)].map(match => match[1]);
const fixtures = {
  'services/api': `const page=()=>globalThis.__catalog;${names.map(name => `export const ${name}=${API[name] || `()=>{throw Error("Fora do teste: ${name}")}`};`).join('')}`,
  LoadingAnimation: 'export default function Loading() { return <p>Carregando…</p>; }',
  AuthContext: 'export const useAuth = () => ({ user: { id: 1, role: globalThis.__catalog.role } });',
  PrivateRoute: 'export default function Guard({ children }) { return children; }',
  PropertyMap: 'export default function Map() { return null; }',
  PropertyEngineeringSummary: 'export default function Summary() { return null; }',
  Engineerings: 'export default function Engineerings() { return null; }',
  PropertyProspects: 'export default function Prospects() { return null; }',
  usePropertyListingRefresh: 'export default function useRefresh() { return { job: null, error: "", refresh() {} }; }',
  PropertyFormModal: 'export default function Form({ onSave }) { return <section role="dialog"><button onClick={() => onSave(globalThis.__catalog.form)}>Salvar imóvel de teste</button></section>; }',
  sonner: 'const add=(message,options={})=>{globalThis.__catalog.toasts.push({message,action:options.action});};export const toast=Object.assign(add,{success:add,error:add});',
};
const output = await build({
  absWorkingDir: frontend, bundle: true, write: false, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty', '.png': 'empty' }, define: { 'import.meta.env': '{}' },
  stdin: { resolveDir: frontend, loader: 'jsx', contents: "export { default } from './src/pages/PropertiesWorkspace.jsx';" },
  plugins: [{ name: 'fixtures', setup(builder) {
    builder.onResolve({ filter: /^react(?:\/.*)?$/ }, args => ({ path: args.path, external: true }));
    builder.onResolve({ filter: new RegExp(`(?:^|/)(${Object.keys(fixtures).join('|')})$`) }, args => ({ path: Object.keys(fixtures).find(name => args.path.endsWith(name)), namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: fixtures[args.path], loader: 'jsx', resolveDir: frontend }));
  } }],
});
await writeFile(bundlePath, output.outputFiles[0].text);
const { default: Workspace } = await import(pathToFileURL(bundlePath).href);
const { createRoot } = await import('react-dom/client');

const house = (more = {}) => ({ id: 43, code: 'CA-43', title: 'Casa de exemplo', address: 'Rua Secreta, 9', neighborhood: 'Jardim Exemplo', city: 'Sumaré', propertyType: 'Casa', bedrooms: 3, price: 340000, status: 'Disponível', createdAt: '2026-12-01T12:00:00Z', previousPrice: null, priceDroppedAt: null, ...more });
const person = (id, name, more = {}) => ({ id, name, ownerId: 7, ownerName: 'Bia Modelo', phone: `1999999000${id}`, propertyTypes: ['Casa'], cities: ['Sumaré'], bedrooms: 3, maxPrice: 350000, propertyId: null, property: null, stage: 'TALKING', createdAt: '2026-12-01T12:00:00Z', lastContactAt: null, ...more });
const people = [person(1, 'Ana Exemplo'), person(2, 'Bento Exemplo', { bedrooms: 4 }), person(3, 'Caio Exemplo', { propertyTypes: [], cities: [], bedrooms: null, maxPrice: null, propertyId: 43, phone: null }), person(4, 'Dora Exemplo', { cities: ['Campinas'] }), person(5, 'Eva Exemplo', { stage: 'LOST' })];

let root;
const wait = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 15)); });
async function mount({ url = '/properties-map?property=43', ...more } = {}) {
  window.sessionStorage.clear();
  Object.assign(world, { role: 'ADM', properties: [house()], leads: people, leadsFail: false, toasts: [], form: {}, asked: 0, ...more });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root'));
  const { router, app } = await pageRouter({ element: React.createElement(Workspace), path: '/properties-map', url, before: ['/dashboard'] });
  await act(async () => root.render(app));
  await wait(); await wait();
  return historyTools(router, async action => { await act(async () => { await action(); }); await wait(); });
}
afterEach(async () => { if (root) await act(async () => root.unmount()); root = null; });
after(async () => { await unlink(bundlePath).catch(() => {}); window.close(); });
const plain = element => element?.textContent.replaceAll('\u00a0', ' ');
const section = () => document.querySelector('[aria-label="Interessados neste imóvel"]');
const rows = () => [...section().querySelectorAll('li')].map(plain);
const find = label => [...document.querySelectorAll('button, a')].find(item => item.getAttribute('aria-label') === label || item.textContent.trim() === label);
const click = async label => { const node = find(label); assert.ok(node, `"${label}" não encontrado`); await act(async () => node.click()); await wait(); };

test('a ficha mostra quem já perguntou, quem procura um assim e quem quase', async () => {
  await mount();
  assert.match(plain(section().querySelector('summary')), /Interessados.*3 pessoas/);
  const shown = rows();
  assert.equal(shown.length, 3);
  assert.match(shown[0], /Caio Exemplo.*Já perguntou por este imóvel/);
  assert.match(shown[1], /Ana Exemplo.*Com Bia Modelo.*Casa com 3 quartos ou mais em Sumaré, até R\$ 350 mil/);
  assert.match(shown[2], /Bento Exemplo.*1 quarto a menos/);
  assert.equal(find('Ana Exemplo').getAttribute('href'), '/interessados?lead=1');
  const message = decodeURIComponent(find('Mandar este imóvel para Ana Exemplo no WhatsApp').href);
  assert.match(message, /^https:\/\/wa\.me\/5519999990001\?text=Olá, Ana! Este imóvel combina com o que você procura:/);
  assert.doesNotMatch(message, /Secreta/);
  assert.equal(find('Mandar este imóvel para Caio Exemplo no WhatsApp'), undefined, 'sem número, sem botão');
});

test('corretor não lê o nome de quem atende', async () => {
  await mount({ role: 'CORRETOR', leads: [person(1, 'Ana Exemplo')] });
  assert.match(rows()[0], /Ana Exemplo/);
  assert.doesNotMatch(plain(section()), /Bia Modelo/);
});

test('fora de oferta só aparece quem perguntou, e a mensagem não oferece o imóvel', async () => {
  await mount({ properties: [house({ status: 'Indisponível' })], leads: people.map(item => ({ ...item, phone: '19999990009' })) });
  assert.equal(rows().length, 1);
  assert.equal(find('Abrir o WhatsApp de Caio Exemplo').href, 'https://wa.me/5519999990009');
});

test('ninguém procura, ou a lista não carregou', async () => {
  await mount({ leads: [] });
  assert.match(plain(section()), /Ninguém procura um assim agora/);
  await act(async () => root.unmount());
  await mount({ leadsFail: true });
  assert.match(plain(section()), /Os interessados não carregaram/);
  world.leadsFail = false;
  await click('Tentar de novo');
  assert.equal(rows().length, 3);
});

test('cadastrar um imóvel avisa quantos procuram um assim', async () => {
  await mount({ url: '/properties-map', form: house({ id: undefined, code: 'CA-90', title: 'Casa nova' }) });
  await click('Mapa');
  await click('Cadastrar imóvel');
  await click('Salvar imóvel de teste');
  assert.deepEqual(world.toasts.map(item => item.message), ['Imóvel cadastrado.', '1 interessado procura um imóvel assim.']);
  assert.equal(section(), null, 'com o mapa aberto aparece só o resumo');
  await act(async () => world.toasts.at(-1).action.onClick()); await wait();
  assert.equal(rows().length, 2);

  await act(async () => root.unmount());
  await mount({ url: '/properties-map', form: house({ id: undefined, code: 'CA-90', title: 'Casa nova' }) });
  await click('Fotos');
  await click('Cadastrar imóvel');
  await click('Salvar imóvel de teste');
  assert.equal(world.toasts.at(-1).message, '1 interessado procura um imóvel assim. Veja na ficha.');
  assert.equal(rows().length, 2);
});

test('editar só avisa quando o preço baixou ou o imóvel voltou a ser oferecido', async () => {
  const edit = async (before, form) => {
    await mount({ properties: [house(before)], form });
    await click('Editar imóvel');
    await click('Salvar imóvel de teste');
    const { toasts } = world;
    await act(async () => root.unmount());
    return toasts.map(item => item.message).slice(1);
  };
  const told = ['2 interessados procuram um imóvel assim. Veja na ficha.'];
  assert.deepEqual(await edit({}, { title: 'Outro nome' }), []);
  assert.deepEqual(await edit({ price: 330000 }, { price: 340000 }), [], 'subiu');
  assert.deepEqual(await edit({ price: 349000 }, { price: 340000 }), told);
  assert.deepEqual(await edit({ status: 'Em negociação' }, { status: 'Disponível' }), told);
  assert.deepEqual(await edit({ price: 349000 }, { price: 340000, status: 'Indisponível' }), []);
  root = null;
});

test('sem os interessados, o imóvel é salvo do mesmo jeito', async () => {
  await mount({ properties: [house({ price: 349000 })], form: { price: 340000 }, leadsFail: true });
  await click('Editar imóvel');
  await click('Salvar imóvel de teste');
  assert.deepEqual(world.toasts.map(item => item.message), ['Imóvel atualizado.']);
});
