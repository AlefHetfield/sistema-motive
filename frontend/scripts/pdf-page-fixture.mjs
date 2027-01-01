// Abre o Editor de PDF em um navegador simulado. Os documentos são inventados por `doc` e o PDF gerado é só um tamanho:
// abrir e gerar de verdade é com verify-pdf-build.mjs.
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
const PAGE = 'const page=()=>globalThis.__pdfFixture;';
const STUBS = {
  FancySelect: 'import React from "react";export default function Select({options=[],value,onChange,ariaLabel}){return React.createElement("select",{value,onChange:event=>onChange(options.find(item=>String(item.value)===event.target.value).value),"aria-label":ariaLabel},options.map(item=>React.createElement("option",{key:item.value,value:item.value},item.label)));}',
  AuthContext: `${PAGE}export const useAuth=()=>({user:page().user});`,
  sonner: `${PAGE}const add=type=>(message,options={})=>{page().toasts.push({type,message,...options});};export const toast=Object.assign(add("message"),{success:add("success"),error:add("error"),warning:add("warning"),dismiss(){}});`,
  'utils/pdfEngine': 'export const pdfEngine={};',
  'utils/pdfImages': `${PAGE}export const pageImage=async(source,number)=>{if(source.broken)throw Error("sem prévia");return source.id+"-"+number;};export const releaseImages=id=>{page().released.push(id);};`,
  'utils/pdfSource': `${PAGE}export const openSource=(file,tools)=>page().open(file,tools);`,
  'utils/pdfBuild': `${PAGE}export const buildPdf=(pages,sources,options)=>page().build(pages,sources,options);`,
  'utils/photoDownload': `${PAGE}export const createZip=entries=>{page().zipped=entries.map(entry=>entry.name);return new Blob([]);};export const saveBlob=(blob,name)=>{page().saved.push(name);};`,
};

let bundle;
const pageBundle = () => {
  bundle ??= build({
    absWorkingDir: frontend, entryPoints: ['src/pages/PdfEditor.jsx'], bundle: true, write: false,
    platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' },
    plugins: [{ name: 'pdf-page-fixtures', setup(builder) {
      builder.onResolve({ filter: new RegExp(`(?:^|/)(?:${Object.keys(STUBS).join('|')})(?:\\.js)?$`) }, args => ({ path: Object.keys(STUBS).find(name => args.path.replace(/\.js$/, '').endsWith(name)), namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: STUBS[path], resolveDir: frontend }));
    } }],
  }).then(output => output.outputFiles[0].text);
  return bundle;
};

/** Um arquivo escolhido pela pessoa. `failure`: a mensagem de quem não abre; `password`: a senha que abre. */
export const doc = (name, pages = 1, more = {}) => ({ name, pages, size: pages * 100 * 1024, ...more });

export async function openPdfEditor({ user = { id: 1, role: 'ADM' } } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:5173/pdf-editor', pretendToBeVisual: true });
  const descriptors = new Map();
  const define = (name, value) => {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  };
  let count = 0;
  const page = {
    user, toasts: [], saved: [], zipped: null, released: [], closed: [], builds: [], result: {},
    async open(file, { askPassword }) {
      if (file.failure) throw Object.assign(new Error(file.failure), { friendly: true });
      if (file.surprise) throw new Error(file.surprise);
      for (let wrong = false, answer; file.password && answer !== file.password; wrong = true) {
        answer = await askPassword({ name: file.name, wrong });
        if (answer === null) return null;
      }
      count += 1;
      const id = `doc${count}`;
      return { id, kind: 'pdf', name: file.name, size: file.size, locked: Boolean(file.password), signed: Boolean(file.signed), broken: file.broken, sizes: Array.from({ length: file.pages }, () => ({ width: 595, height: 842 })), close: () => page.closed.push(id) };
    },
    async build(pages, sources, { title, limit }) {
      page.builds.push({ title, limit, pages: pages.map(item => `${sources[item.source].name} ${item.number}${item.turn ? ` girada ${item.turn}` : ''}`) });
      if (page.result.failure) throw new Error(page.result.failure);
      return { bytes: new Uint8Array(page.result.size || 2048), asImage: 0, reduced: 0, fits: true, ...page.result };
    },
  };
  for (const [name, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element, Node: dom.window.Node, Event: dom.window.Event, localStorage: dom.window.localStorage,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window), requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
    IS_REACT_ACT_ENVIRONMENT: true, __pdfFixture: page,
    fetch: () => { throw Error('O Editor de PDF não pode mandar nada para fora'); },
  })) define(name, value);

  const perform = async action => act(async () => { await action(); for (let i = 0; i < 6; i += 1) await flush(); });
  const bundlePath = fileURLToPath(new URL(`../.verify-pdf-${randomUUID()}.mjs`, import.meta.url));
  let root, Editor, createRoot;
  const enter = () => perform(() => { root = createRoot(document.getElementById('root')); root.render(React.createElement(Editor)); });
  const exit = async () => { if (root) await act(async () => root.unmount()); root = null; };
  const close = async () => {
    await exit();
    await unlink(bundlePath).catch(() => {});
    dom.window.close();
    for (const [name, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name];
    }
  };
  try {
    await writeFile(bundlePath, await pageBundle());
    ({ default: Editor } = await import(pathToFileURL(bundlePath).href));
    ({ createRoot } = await import('react-dom/client'));
    await enter();
  } catch (problem) { await close(); throw problem; }

  const all = (selector, within = document) => [...within.querySelectorAll(selector)];
  const top = () => all('[role="dialog"]').at(-1) || document;
  const button = (text, within = top()) => all('button', within).filter(element => element.textContent.trim() === text || element.getAttribute('aria-label') === text).at(-1);
  const write = (input, value) => {
    const prototype = input.tagName === 'SELECT' ? window.HTMLSelectElement : window.HTMLInputElement;
    Object.getOwnPropertyDescriptor(prototype.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  };
  const names = () => all('[data-file]').map(section => section.getAttribute('aria-label'));
  return {
    page, all, top, button, close, enter, exit, perform, names, toasts: page.toasts,
    text: () => document.body.textContent.replaceAll('\u00a0', ' '),
    /** Cada arquivo da mesa: [nome, ...folhas]. */
    desk: () => all('[data-file]').map((section, index) => [names()[index], ...all('.pdf-open', section).map(element => element.title.replace('.pdf, página', ''))]),
    add: (...files) => perform(() => {
      const input = document.querySelector('input[type="file"]');
      Object.defineProperty(input, 'files', { configurable: true, value: files });
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }),
    click: (label, options = {}) => perform(() => {
      const target = typeof label === 'string' ? button(label) : label;
      if (!target) throw new Error(`Não encontrei na tela: ${label}`);
      target.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, ...options }));
    }),
    press: (key, options = {}) => perform(() => { document.body.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })); }),
    rename: (index, value) => perform(() => { const input = all('input[aria-label="Nome do arquivo"]')[index]; input.focus(); write(input, value); }).then(() => perform(() => { document.activeElement.blur(); })),
    choose: value => perform(() => write(document.querySelector('select[aria-label="Tamanho por arquivo"]'), String(value))),
    answer: async value => { await perform(() => write(top().querySelector('input'), value)); await perform(() => { top().dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); },
    leaveTab: () => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; },
  };
}
