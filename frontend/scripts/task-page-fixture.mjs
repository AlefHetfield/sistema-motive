// Abre a página Tarefas em um navegador simulado, sem servidor: quem testa responde a cada pedido em `api`.
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const select = `import React from "react";
export default function Select({options=[],value,onChange,ariaLabel}){return React.createElement("select",{value,onChange:event=>onChange(event.target.value),"aria-label":ariaLabel},options.map(item=>React.createElement("option",{key:item.value,value:item.value},item.label)));}`;
const toasts = 'export const toast={success(message,options){globalThis.__taskFixture.toasts.push({type:"success",message,action:options?.action});},error(message){globalThis.__taskFixture.toasts.push({type:"error",message});}};';

export async function openTasks({ api, url = '/tasks', role = 'ADM', now = '2026-12-03T12:00:00.000Z', stubEditor = false }) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: `http://localhost:5173${url}`, pretendToBeVisual: true });
  const descriptors = new Map();
  const define = (name, value) => {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  };
  const fixture = { api, role, toasts: [], location: null };
  for (const [name, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element, Node: dom.window.Node, Event: dom.window.Event, localStorage: dom.window.localStorage,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window), requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
    IS_REACT_ACT_ENVIRONMENT: true, __taskFixture: fixture,
    fetch: () => { throw Error('Nenhuma API real é permitida neste teste'); },
  })) define(name, value);
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  const realNow = Date.now;
  const RealDate = Date;
  let clock = RealDate.parse(now);
  // A página pergunta a hora de dois jeitos: Date.now() e new Date().
  define('Date', class extends RealDate { constructor(...args) { super(...(args.length ? args : [clock])); } static now() { return clock; } });

  const flush = () => new Promise(resolve => setTimeout(resolve, 0));
  const perform = async action => act(async () => { await action(); await flush(); await flush(); });
  const bundlePath = fileURLToPath(new URL(`../.verify-tasks-${randomUUID()}.mjs`, import.meta.url));
  let root;
  const close = async () => {
    if (root) await act(async () => root.unmount());
    await unlink(bundlePath).catch(() => {});
    dom.window.close();
    for (const [name, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name];
    }
    if (Date.now !== realNow) throw Error('O relógio de verdade não voltou');
  };

  try {
    const output = await build({
      absWorkingDir: frontend, entryPoints: ['src/pages/Tasks.jsx'], bundle: true, write: false,
      platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' },
      plugins: [{ name: 'task-page-fixtures', setup(builder) {
        const stubs = ['services/api', 'AuthContext', 'TodayAgenda', 'FancySelect', 'PropertyPhoto', 'TaskPropertyLine', 'TaskPropertyPicker', ...(stubEditor ? ['TaskEditor'] : [])];
        builder.onResolve({ filter: new RegExp(`/(?:${stubs.join('|')})$|^sonner$`) }, args => ({ path: args.path, namespace: 'fixture' }));
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => {
          if (path.endsWith('/api')) return { contents: 'export const taskApi=(path="",options={})=>globalThis.__taskFixture.api(path,options);export default {};', resolveDir: frontend };
          if (path.endsWith('/AuthContext')) return { contents: 'export const useAuth=()=>({user:{id:1,role:globalThis.__taskFixture.role}});' };
          if (path === 'sonner') return { contents: toasts };
          if (path.endsWith('/FancySelect')) return { contents: select, resolveDir: frontend };
          return { contents: 'export default()=>null;' };
        });
      } }],
    });
    await writeFile(bundlePath, output.outputFiles[0].text);
    const { default: Tasks } = await import(pathToFileURL(bundlePath).href);
    const { createRoot } = await import('react-dom/client');
    const { MemoryRouter, useLocation } = await import('react-router-dom');
    const Where = () => { fixture.location = useLocation(); return null; };
    root = createRoot(document.getElementById('root'));
    await perform(() => root.render(React.createElement(MemoryRouter, { initialEntries: [url] }, React.createElement(Tasks), React.createElement(Where))));
  } catch (failure) { await close(); throw failure; }

  const all = selector => [...document.querySelectorAll(selector)];
  return {
    all, perform, close,
    toasts: fixture.toasts,
    place: () => `${fixture.location.pathname}${fixture.location.search}`,
    cards: () => all('article'),
    titles: () => all('article').map(card => card.querySelector('button.min-w-0 span').childNodes[0].textContent),
    button: text => all('button').find(element => element.textContent.trim() === text),
    labelled: label => all('[aria-label]').find(element => element.getAttribute('aria-label') === label),
    loading: () => document.body.textContent.includes('Carregando tarefas…'),
    focus: () => perform(() => { window.dispatchEvent(new Event('focus')); }),
    advance: milliseconds => { clock += milliseconds; },
    wait: milliseconds => act(async () => { await new Promise(resolve => setTimeout(resolve, milliseconds)); }),
    type: (input, value) => perform(() => {
      const prototype = input.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : input.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    }),
  };
}
