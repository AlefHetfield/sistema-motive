// Abre a página Agenda em um navegador simulado, sem servidor e sem Google: os compromissos são os de `events`, e o que
// a página grava fica só em `writes`.
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { historyTools, pageRouter } from './page-router.mjs';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const RealDate = Date;
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

const STUBS = {
  'services/api': [
    'const page=()=>globalThis.__agendaFixture;',
    'export const fetchCalendarStatus=async()=>({configured:page().configured});',
    'export const fetchCalendarBrokers=async()=>page().team;',
    'export const fetchProperties=async()=>page().properties;',
    'export const fetchWeather=async()=>page().weather;',
    'export const fetchCalendarEvents=(from,to)=>page().list(from,to);',
    'export const createCalendarEvent=payload=>page().write("create","novo",payload);',
    'export const updateCalendarEvent=(id,payload)=>page().write("update",id,payload);',
    'export const deleteCalendarEvent=id=>page().write("delete",id);',
  ].join(''),
  FancySelect: 'import React from "react";export default function Select({options=[],value,onChange,ariaLabel}){return React.createElement("select",{value,onChange:event=>onChange(event.target.value),"aria-label":ariaLabel},options.map(item=>React.createElement("option",{key:item.value,value:item.value},item.label)));}',
  AuthContext: 'export const useAuth=()=>({user:{id:1,role:"ADM"}});',
  useMobileLayout: 'export default()=>globalThis.__agendaFixture.mobile;',
  usePropertyCover: 'export default()=>({ref:null,url:"",onError(){}});',
  sonner: 'const add=type=>(message,options={})=>{globalThis.__agendaFixture.toasts.push({type,message,description:options.description,action:options.action});};export const toast={success:add("success"),error:add("error")};',
};

let bundle;
const pageBundle = () => {
  bundle ??= build({
    absWorkingDir: frontend, entryPoints: ['src/pages/Calendar.jsx'], bundle: true, write: false,
    platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' },
    plugins: [{ name: 'agenda-page-fixtures', setup(builder) {
      builder.onResolve({ filter: new RegExp(`(?:^|/)(?:${Object.keys(STUBS).join('|')})$`) }, args => ({ path: Object.keys(STUBS).find(name => args.path.endsWith(name)), namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: STUBS[path], resolveDir: frontend }));
    } }],
  }).then(output => output.outputFiles[0].text);
  return bundle;
};

const startOf = event => (event.start.dateTime ? new RealDate(event.start.dateTime) : new RealDate(`${event.start.date}T00:00`));
const endOf = event => (event.end.dateTime ? new RealDate(event.end.dateTime) : new RealDate(`${event.end.date}T00:00`));
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top });

/** `now`: a hora do relógio da página. `held`: as buscas esperam por `release()`. `prepare`: mexe na janela antes de abrir. */
export async function openAgenda({ events = [], url = '/agenda', now, mobile = false, team = [], properties = [], weather = null, configured = true, held = false, prepare, before }) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: `http://localhost:5173${url}`, pretendToBeVisual: true });
  const descriptors = new Map();
  const define = (name, value) => {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  };
  let clock = now.getTime();
  const page = {
    configured, team, properties, weather, mobile, toasts: [], database: structuredClone(events), writes: [], waiting: [], requests: 0, held, failure: '', refusal: '',
    list(from, to) {
      page.requests += 1;
      const answer = () => {
        if (page.failure) throw new Error(page.failure);
        return { events: structuredClone(page.database.filter(event => endOf(event) > new RealDate(from) && startOf(event) < new RealDate(to))) };
      };
      if (!page.held) return Promise.resolve().then(answer);
      return new Promise((resolve, reject) => { page.waiting.push(() => { try { resolve(answer()); } catch (failure) { reject(failure); } }); });
    },
    async write(kind, id, payload) {
      page.writes.push({ kind, id, payload });
      if (page.refusal) throw new Error(page.refusal);
      if (kind === 'delete') { page.database = page.database.filter(event => event.id !== id); return {}; }
      const { allDay, start, end, ...rest } = payload;
      const saved = { id, ...rest, start: allDay ? { date: start } : { dateTime: start }, end: allDay ? { date: end } : { dateTime: end } };
      page.database = [...page.database.filter(event => event.id !== id), saved];
      return structuredClone(saved);
    },
  };
  for (const [name, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element, Node: dom.window.Node, Event: dom.window.Event, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window), requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
    IS_REACT_ACT_ENVIRONMENT: true, __agendaFixture: page,
    Date: class extends RealDate { constructor(...args) { super(...(args.length ? args : [clock])); } static now() { return clock; } },
    fetch: () => { throw Error('Nenhuma API real é permitida neste teste'); },
  })) define(name, value);
  const copied = [];
  Object.defineProperty(window.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied.push(text); } } });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  // Medidas de mentira para arrastar: cada rua tem 100 px de altura e 100 px por hora (das 8h às 21h); cada dia do mês, 200 x 120.
  window.Element.prototype.getBoundingClientRect = function measure() {
    if (this.classList.contains('street-ground')) return rect(100, 100 + all('.street-ground').indexOf(this) * 100, 1300, 90);
    if (this.matches('[data-day]')) { const index = all('[data-day]').indexOf(this); return rect(100 + (index % 7) * 200, 100 + Math.floor(index / 7) * 120, 200, 110); }
    if (this.matches('[data-lot]')) {
      const home = this.closest('.street-ground, [data-day]')?.getBoundingClientRect();
      if (home) return rect(home.left + (parseFloat(this.style.getPropertyValue('--left')) || 0) * 13, home.top + 10, 180, 40);
    }
    return rect(0, 0, 0, 0);
  };
  prepare?.(window);

  const perform = async action => act(async () => { await action(); await flush(); await flush(); await flush(); });
  const bundlePath = fileURLToPath(new URL(`../.verify-agenda-${randomUUID()}.mjs`, import.meta.url));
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
    const { default: Calendar } = await import(pathToFileURL(bundlePath).href);
    const { createRoot } = await import('react-dom/client');
    const mounted = await pageRouter({ element: React.createElement(Calendar), path: '/agenda', url, before });
    router = mounted.router;
    root = createRoot(document.getElementById('root'));
    await perform(() => root.render(mounted.app));
  } catch (failure) { await close(); throw failure; }

  const missing = what => { throw new Error(`Não encontrei na tela: ${what}`); };
  const button = (text, within = document) => all('button', within).filter(element => element.textContent.trim() === text).at(-1);
  const labelled = label => all('[aria-label]').find(element => element.getAttribute('aria-label') === label);
  const click = (target, name = target) => perform(() => { (typeof target === 'string' ? button(target) || labelled(target) || missing(target) : target || missing(name)).click(); });
  const mouse = (target, type, x, y) => perform(() => { target.dispatchEvent(new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })); });
  return {
    page, all, perform, close, button, labelled, click, copied,
    toasts: page.toasts, writes: page.writes,
    last: () => page.writes.at(-1),
    ...historyTools(router, perform),
    period: () => document.querySelector('[data-period]').textContent,
    count: () => document.querySelector('[data-period-count]').textContent,
    streets: () => all('[data-street]'),
    lots: () => all('[data-agenda] [data-lot]'),
    lot: text => all('[data-agenda] [data-lot], [data-agenda] [data-all-day]').find(element => element.title.includes(text)),
    drawer: () => document.querySelector('[data-drawer]'),
    filter: text => all('[aria-label="Filtros da agenda"] button').find(element => element.textContent.startsWith(text)),
    loading: () => all('[role="status"]').some(element => /Carregando a agenda/.test(element.textContent)),
    setNow: date => { clock = date.getTime(); },
    advance: milliseconds => { clock += milliseconds; },
    focus: () => perform(() => { window.dispatchEvent(new Event('focus')); }),
    hold: () => { page.held = true; },
    release: () => perform(() => { page.held = false; page.waiting.splice(0).forEach(answer => answer()); }),
    key: name => perform(() => { document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); }),
    type: (input, value) => perform(() => {
      const prototype = { TEXTAREA: window.HTMLTextAreaElement, SELECT: window.HTMLSelectElement }[input.tagName] || window.HTMLInputElement;
      Object.getOwnPropertyDescriptor(prototype.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    }),
    // Segura o compromisso, anda até o ponto e solta.
    drag: async (element, to) => {
      const from = element.getBoundingClientRect();
      const [x, y] = [from.left + 20, from.top + 20];
      await mouse(element, 'mousedown', x, y);
      await mouse(document, 'mousemove', x + 10, y);
      await mouse(document, 'mousemove', x + to.x, to.y);
      await mouse(document, 'mousemove', x + to.x, to.y);
      await mouse(document, 'mouseup', x + to.x, to.y);
      await perform(() => {});
    },
  };
}
