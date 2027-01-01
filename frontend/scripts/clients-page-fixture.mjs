// Abre a página Clientes em um navegador simulado, sem servidor: os clientes são os de `clients`, e o que a página grava
// fica só em `writes`.
import { randomUUID } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const RealDate = Date;
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

const API = {
  fetchClients: '()=>page().list()',
  saveClient: 'payload=>page().save(payload)',
  deleteClient: 'id=>page().remove(id)',
  restoreClient: 'async id=>page().restore(id)',
  fetchProperties: 'async()=>page().properties',
  fetchPropertyDetails: 'async id=>page().properties.find(item=>item.id===id)',
  fetchClientActivities: 'async id=>page().activities[id]||[]',
  fetchClientContracts: 'async id=>page().contracts[id]||[]',
  fetchClientSimulations: 'async id=>page().simulations[id]||[]',
  taskApi: 'async()=>[]',
};
const STUBS = {
  FancySelect: 'import React from "react";export default function Select({options=[],value,onChange,ariaLabel}){return React.createElement("select",{value,onChange:event=>onChange(event.target.value),"aria-label":ariaLabel},[{value:"",label:""},...options].map(item=>React.createElement("option",{key:item.value,value:item.value},item.label)));}',
  AuthContext: 'export const useAuth=()=>({user:globalThis.__clientsFixture.user});',
  useMobileLayout: 'export default()=>globalThis.__clientsFixture.mobile;',
  usePropertyCover: 'export default()=>({ref:null,url:"",onError(){}});',
  PropertyDetailsModal: 'export default()=>null;',
  sonner: 'const add=type=>(message,options={})=>{globalThis.__clientsFixture.toasts.push({type,message,action:options.action});};export const toast=Object.assign(add("message"),{success:add("success"),error:add("error"),info:add("info")});',
};

// As outras funções do servidor existem, mas nenhuma delas pode ser chamada nestes testes.
async function apiStub() {
  const source = await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8');
  const names = [...source.matchAll(/^export (?:async function|function|const) (\w+)/gm)].map(match => match[1]);
  return `const page=()=>globalThis.__clientsFixture;${names.map(name => `export const ${name}=${API[name] || `()=>{throw Error("Fora do teste: ${name}")}`};`).join('')}`;
}

let bundle;
const pageBundle = () => {
  bundle ??= apiStub().then(api => build({
    absWorkingDir: frontend, entryPoints: ['src/pages/Clients.jsx'], bundle: true, write: false,
    platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' },
    plugins: [{ name: 'clients-page-fixtures', setup(builder) {
      const stubs = { ...STUBS, 'services/api': api };
      builder.onResolve({ filter: new RegExp(`(?:^|/)(?:${Object.keys(stubs).join('|')})$`) }, args => ({ path: Object.keys(stubs).find(name => args.path.endsWith(name)), namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: stubs[path], resolveDir: frontend }));
    } }],
  })).then(output => output.outputFiles[0].text);
  return bundle;
};

const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top });

/**
 * `now`: a hora do relógio da página. `state`: o que a página anterior mandou. `held`: as gravações esperam por `release()`.
 * `before`: as telas por onde a pessoa passou antes (as que não são /clients mostram só "Outra tela"). `saved`: o que ficou
 * guardado nesta janela do navegador.
 */
export async function openClients({ clients = [], url = '/clients', state = null, now, mobile = false, role = 'ADM', properties = [], activities = {}, contracts = {}, simulations = {}, failure = '', view = '', before = [], saved = {} }) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: `http://localhost:5173${url}`, pretendToBeVisual: true });
  const descriptors = new Map();
  const define = (name, value) => {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  };
  let clock = now.getTime();
  const page = {
    user: { id: 1, name: 'Pessoa de teste', role }, mobile, properties, activities, contracts, simulations, failure, refusal: '',
    toasts: [], trash: [], database: structuredClone(clients), writes: [], removed: [], requests: 0, held: false, waiting: [], location: null,
    async list() {
      page.requests += 1;
      if (page.failure) throw new Error(page.failure);
      return structuredClone(page.database);
    },
    async save(sent) {
      // Como na rede: o que vai `undefined` não chega ao servidor.
      const payload = JSON.parse(JSON.stringify(sent));
      page.writes.push(structuredClone(payload));
      if (page.held) await new Promise(resolve => { page.waiting.push(resolve); });
      if (page.refusal) throw new Error(page.refusal);
      const at = new RealDate(clock).toISOString();
      const before = page.database.find(client => client.id === payload.id);
      const saved = { ...(before || { id: 900 + page.database.length, createdAt: at, statusSince: at }), ...payload, ultimaAtualizacao: at };
      if (before && payload.status && payload.status !== before.status) saved.statusSince = at;
      if ('etapaPosAssinatura' in payload) saved.etapaPosAssinaturaEm = payload.etapaPosAssinatura ? at : null;
      page.database = before ? page.database.map(client => (client.id === saved.id ? saved : client)) : [saved, ...page.database];
      return structuredClone(saved);
    },
    async remove(id) { page.removed.push(id); page.trash = [...page.trash, ...page.database.filter(client => client.id === id)]; page.database = page.database.filter(client => client.id !== id); },
    async restore(id) { page.database = [...page.database, ...page.trash.filter(client => client.id === id)]; },
  };
  for (const [name, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element, Node: dom.window.Node, Event: dom.window.Event, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window), requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
    IS_REACT_ACT_ENVIRONMENT: true, __clientsFixture: page,
    Date: class extends RealDate { constructor(...args) { super(...(args.length ? args : [clock])); } static now() { return clock; } },
    fetch: () => { throw Error('Nenhuma API real é permitida neste teste'); },
  })) define(name, value);
  if (view) localStorage.setItem('motive-clients-view', view);
  Object.entries(saved).forEach(([key, value]) => sessionStorage.setItem(key, value));
  window.HTMLElement.prototype.scrollIntoView = () => {};
  // Como no navegador de verdade: o que está invisível não recebe o foco.
  const { focus } = window.HTMLElement.prototype;
  window.HTMLElement.prototype.focus = function focusVisible(options) { if (getComputedStyle(this).visibility !== 'hidden') focus.call(this, options); };
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  // Medidas de mentira para arrastar: cada etapa da barra tem 100 px de largura; no quadro, cada etapa tem 100 px de altura.
  window.Element.prototype.getBoundingClientRect = function measure() {
    if (this.classList.contains('lane')) return rect(0, 0, Number(this.style.getPropertyValue('--units')) * 100, 40);
    const stage = this.closest('[data-stage]');
    if (stage) return rect(100, all('[data-stage]').indexOf(stage) * 100, 300, 90);
    return rect(0, 0, 0, 0);
  };

  const perform = async action => act(async () => { await action(); await flush(); await flush(); await flush(); });
  const bundlePath = fileURLToPath(new URL(`../.verify-clients-${randomUUID()}.mjs`, import.meta.url));
  let root, router;
  const close = async () => {
    if (root) await act(async () => root.unmount());
    await unlink(bundlePath).catch(() => {});
    dom.window.close();
    for (const [name, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name];
    }
  };
  try {
    await writeFile(bundlePath, await pageBundle());
    const { default: Clients } = await import(pathToFileURL(bundlePath).href);
    const { createRoot } = await import('react-dom/client');
    const { createMemoryRouter, RouterProvider } = await import('react-router-dom');
    const target = { pathname: url.split('?')[0], search: url.includes('?') ? url.slice(url.indexOf('?')) : '', state };
    router = createMemoryRouter([{ path: '/clients', element: React.createElement(Clients) }, { path: '*', element: 'Outra tela' }], { initialEntries: [...before, target] });
    page.router = router;
    page.location = router.state.location;
    router.subscribe(current => { page.location = current.location; });
    root = createRoot(document.getElementById('root'));
    await perform(() => root.render(React.createElement(RouterProvider, { router })));
  } catch (problem) { await close(); throw problem; }

  const missing = what => { throw new Error(`Não encontrei na tela: ${what}`); };
  const button = (text, within = document) => all('button', within).filter(element => element.textContent.trim() === text).at(-1);
  const labelled = label => all('[aria-label]').find(element => element.getAttribute('aria-label') === label);
  const click = (target, name = target) => perform(() => { (typeof target === 'string' ? button(target) || labelled(target) || missing(target) : target || missing(name)).click(); });
  const mouse = (target, type, x, y) => perform(() => { target.dispatchEvent(new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })); });
  const row = name => all('[data-client-list] [data-client], [data-stage] [data-client]').find(element => element.textContent.includes(name));
  const tip = name => row(name).querySelector('button.lane-tip');
  return {
    page, all, perform, close, button, labelled, click, row, tip,
    toasts: page.toasts, writes: page.writes,
    place: () => `${page.location.pathname}${page.location.search}`,
    // O "voltar" do celular, e a ida para outra tela pelo menu.
    back: () => perform(() => { router.navigate(-1); }),
    forward: () => perform(() => { router.navigate(1); }),
    go: path => perform(() => { router.navigate(path); }),
    names: () => all('[data-client-list] [data-client]').map(element => element.querySelector('button').textContent),
    lane: name => row(name).querySelector('.lane'),
    stage: name => row(name).querySelector('.lane-label button, .lane-label span').textContent,
    // Os números da régua, de fase em fase.
    phases: () => all('[data-head] button').map(element => element.getAttribute('aria-label')),
    phase: label => all('[data-head] button').find(element => element.getAttribute('aria-label').startsWith(`${label}:`)),
    quick: label => all('[aria-label="Atalhos"] button').find(element => element.textContent.startsWith(label)),
    tab: label => all('[role="tab"]').find(element => element.textContent.startsWith(label)),
    drawer: id => document.querySelector(`[data-drawer="${id}"]`),
    dialog: () => all('[role="dialog"], [role="alertdialog"]').at(-1),
    totals: () => labelled('Soma da lista')?.textContent,
    advance: milliseconds => { clock += milliseconds; },
    focus: () => perform(() => { window.dispatchEvent(new Event('focus')); }),
    hold: () => { page.held = true; },
    // Solta as gravações que esperavam, uma de cada vez, na ordem em que chegaram.
    release: () => perform(async () => { page.held = false; while (page.waiting.length) { page.waiting.shift()(); await flush(); } }),
    key: name => perform(() => { (document.activeElement || document.body).dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); }),
    type: (input, value) => perform(() => {
      const prototype = { TEXTAREA: window.HTMLTextAreaElement, SELECT: window.HTMLSelectElement }[input.tagName] || window.HTMLInputElement;
      Object.getOwnPropertyDescriptor(prototype.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    }),
    leave: input => perform(() => { input.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true })); }),
    submit: form => perform(() => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }),
    // Puxa a ponta da barra até a casa `step` (0 é a primeira etapa). `drop: false` não solta.
    pull: async (name, step, { drop = true } = {}) => {
      const element = tip(name) || missing(`a ponta de ${name}`);
      await mouse(element, 'pointerdown', 5, 10);
      await mouse(element, 'pointermove', 50, 10);
      await mouse(element, 'pointermove', step * 100 + 50, 10);
      if (!drop) return;
      await mouse(element, 'pointerup', step * 100 + 50, 10);
      await mouse(element, 'click', step * 100 + 50, 10);
    },
    // Leva um cartão do quadro até a etapa `stage` (um seletor, porque as etapas vazias só aparecem durante o arrasto).
    carry: async (name, stage, { drop = true } = {}) => {
      const element = row(name);
      const from = element.getBoundingClientRect();
      const [x, y] = [from.left + 20, from.top + 20];
      await mouse(element, 'mousedown', x, y);
      await mouse(document, 'mousemove', x + 10, y);
      const target = all('[data-stage]').find(item => item.dataset.stage === stage) || missing(`a etapa ${stage}`);
      const to = target.getBoundingClientRect();
      await mouse(document, 'mousemove', to.left + 30, to.top + 30);
      await mouse(document, 'mousemove', to.left + 32, to.top + 32);
      if (!drop) return;
      await mouse(document, 'mouseup', to.left + 32, to.top + 32);
      await perform(() => {});
    },
  };
}
