// Abre a página Interessados em um navegador simulado, sem servidor: os interessados são os de `leads`, e o que a página
// grava fica só em `writes`.
import { randomUUID } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { historyTools, pageRouter } from './page-router.mjs';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const RealDate = Date;
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

const API = {
  fetchLeads: '()=>page().list()',
  fetchLeadEvents: 'async id=>page().events[id]||[]',
  saveLead: '(id,data)=>page().save(id,data)',
  registerLeadContact: '(id,contact)=>page().contact(id,contact)',
  deleteLead: 'id=>page().remove(id)',
  fetchProperties: 'async()=>{const list=page().properties;if(!list)throw Error("Sem imóveis");return list;}',
};
const STUBS = {
  FancySelect: 'import React from "react";export default function Select({options=[],value,onChange,ariaLabel}){return React.createElement("select",{value,onChange:event=>onChange(options.find(item=>String(item.value)===event.target.value).value),"aria-label":ariaLabel},options.map(item=>React.createElement("option",{key:item.value,value:item.value},item.label)));}',
  AuthContext: 'export const useAuth=()=>({user:globalThis.__leadsFixture.user,canAccessClients:()=>globalThis.__leadsFixture.user.role!=="CORRETOR"});',
  useMobileLayout: 'export default()=>globalThis.__leadsFixture.mobile;',
  sonner: 'const add=type=>(message,options={})=>{globalThis.__leadsFixture.toasts.push({type,message,action:options.action});};export const toast=Object.assign(add("message"),{success:add("success"),error:add("error"),info:add("info")});',
};

// As outras funções do servidor existem, mas nenhuma delas pode ser chamada nestes testes.
async function apiStub() {
  const source = await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8');
  const names = [...source.matchAll(/^export (?:async function|function|const) (\w+)/gm)].map(match => match[1]);
  return `const page=()=>globalThis.__leadsFixture;${names.map(name => `export const ${name}=${API[name] || `()=>{throw Error("Fora do teste: ${name}")}`};`).join('')}`;
}

let bundle;
const pageBundle = () => {
  bundle ??= apiStub().then(api => build({
    absWorkingDir: frontend, entryPoints: ['src/pages/Leads.jsx'], bundle: true, write: false,
    platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' },
    plugins: [{ name: 'leads-page-fixtures', setup(builder) {
      const stubs = { ...STUBS, 'services/api': api };
      builder.onResolve({ filter: new RegExp(`(?:^|/)(?:${Object.keys(stubs).join('|')})$`) }, args => ({ path: Object.keys(stubs).find(name => args.path.endsWith(name)), namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: stubs[path], resolveDir: frontend }));
    } }],
  })).then(output => output.outputFiles[0].text);
  return bundle;
};

/** `now`: a hora do relógio da página. `owners`: quem pode atender (só administradores recebem). `refusal`: o servidor recusa as gravações. `properties: null`: os imóveis não carregam. */
export async function openLeads({ leads = [], owners = [], user = { id: 1, role: 'ADM' }, now, mobile = false, properties = [], events = {}, failure = '', refusal = '', url, before, saved = {} }) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:5173/interessados', pretendToBeVisual: true });
  const descriptors = new Map();
  const define = (name, value) => {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  };
  const keep = lead => { page.database = page.database.some(item => item.id === lead.id) ? page.database.map(item => (item.id === lead.id ? lead : item)) : [lead, ...page.database]; return structuredClone(lead); };
  const ownerName = id => owners.find(owner => owner.id === id)?.nome || 'Pessoa de teste';
  const page = {
    user, mobile, properties, events, failure, refusal, toasts: [], writes: [], removed: [], database: structuredClone(leads),
    async list() {
      if (page.failure) throw new Error(page.failure);
      return { leads: structuredClone(page.database), owners: structuredClone(owners) };
    },
    async save(id, data) {
      page.writes.push({ id, ...structuredClone(data) });
      if (page.refusal) throw new Error(page.refusal);
      const before = page.database.find(lead => lead.id === id) || { id: 900, stage: 'NEW', ownerId: user.id, propertyTypes: [], cities: [], property: null, lastContactAt: null, closedAt: null, clientId: null, createdAt: now.toISOString() };
      const lead = { ...before, ...data, updatedAt: now.toISOString() };
      if (data.stage) lead.closedAt = data.stage === 'LOST' ? now.toISOString() : null;
      if ('propertyId' in data) lead.property = properties.find(item => item.id === data.propertyId) || null;
      return keep({ ...lead, ownerName: ownerName(lead.ownerId) });
    },
    async contact(id, data) {
      page.writes.push({ contact: id, ...structuredClone(data) });
      if (page.refusal) throw new Error(page.refusal);
      const { text, ...fields } = data;
      return keep({ ...page.database.find(lead => lead.id === id), ...fields, lastContactAt: now.toISOString(), updatedAt: now.toISOString() });
    },
    async remove(id) { page.removed.push(id); page.database = page.database.filter(lead => lead.id !== id); },
  };
  for (const [name, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element, Node: dom.window.Node, Event: dom.window.Event, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window), requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
    IS_REACT_ACT_ENVIRONMENT: true, __leadsFixture: page,
    Date: class extends RealDate { constructor(...args) { super(...(args.length ? args : [now.getTime()])); } static now() { return now.getTime(); } },
    fetch: () => { throw Error('Nenhuma API real é permitida neste teste'); },
  })) define(name, value);
  window.HTMLElement.prototype.scrollIntoView = () => {};
  Object.entries(saved).forEach(([key, value]) => sessionStorage.setItem(key, value));

  const perform = async action => act(async () => { await action(); await flush(); await flush(); await flush(); });
  const bundlePath = fileURLToPath(new URL(`../.verify-leads-${randomUUID()}.mjs`, import.meta.url));
  let root;
  let router;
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
    const { default: Leads } = await import(pathToFileURL(bundlePath).href);
    const { createRoot } = await import('react-dom/client');
    const mounted = await pageRouter({ element: React.createElement(Leads), path: '/interessados', url, before });
    router = mounted.router;
    root = createRoot(document.getElementById('root'));
    await perform(() => root.render(mounted.app));
  } catch (problem) { await close(); throw problem; }

  const all = (selector, within = document) => [...within.querySelectorAll(selector)];
  const missing = what => { throw new Error(`Não encontrei na tela: ${what}`); };
  const top = () => all('[role="dialog"], [role="alertdialog"]').at(-1) || document;
  const button = (text, within = top()) => all('button, a', within).filter(element => element.textContent.trim() === text || element.getAttribute('aria-label') === text).at(-1);
  const plain = element => element?.textContent.replaceAll('\u00a0', ' ');
  return {
    page, all, perform, close, button, top, plain, ...historyTools(router, perform), toasts: page.toasts, writes: page.writes,
    click: (target, name = target) => perform(() => { (typeof target === 'string' ? button(target) || missing(target) : target || missing(name)).click(); }),
    row: name => all('[data-lead]').find(element => element.querySelector('button').textContent === name),
    groups: () => all('section[aria-label]').filter(section => section.querySelector('[data-lead]')).map(section => [section.getAttribute('aria-label'), ...all('[data-lead]', section).map(row => row.querySelector('button').textContent)]),
    names: () => all('[data-lead]').map(row => row.querySelector('button').textContent),
    tab: label => all('[role="tab"]').find(element => element.textContent.startsWith(label)),
    drawer: id => document.querySelector(`[data-drawer="${id}"]`),
    field: label => { const element = all('label', top()).find(item => item.textContent === label); return element ? document.getElementById(element.htmlFor) : all('[aria-label]', top()).find(item => item.getAttribute('aria-label') === label) || missing(label); },
    type: (input, value) => perform(() => {
      const prototype = { TEXTAREA: window.HTMLTextAreaElement, SELECT: window.HTMLSelectElement }[input.tagName] || window.HTMLInputElement;
      Object.getOwnPropertyDescriptor(prototype.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    }),
    leave: input => perform(() => { input.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true })); }),
    submit: () => perform(() => { (top().matches('form') ? top() : top().querySelector('form')).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }),
  };
}
