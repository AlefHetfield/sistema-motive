// Abre o Editor de fotos em um navegador simulado, sem servidor: imóveis e fotos inventados, e um worker de mentira que só
// anota o que foi pedido (`page.jobs`). O que a página grava fica em `page.edited` e `page.ordered`, e o que baixa, em `page.downloads`.
import { randomUUID } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const realTimeout = setTimeout;
// As esperas da página são encurtadas (ver setTimeout abaixo): 40 ms bastam para tudo o que ela agenda.
const flush = () => new Promise(resolve => realTimeout(resolve, 40));

const API = {
  fetchProperties: 'async()=>page().properties',
  fetchPhotoDesks: 'async()=>{if(page().refusal)throw Error(page().refusal);return page().desks;}',
  fetchPropertyDetails: 'async id=>{if(page().refusal)throw Error(page().refusal);return page().properties.find(item=>String(item.id)===String(id));}',
  fetchPropertyDrivePhotos: 'async()=>({files:page().files,selection:page().selection,folder:"ok"})',
  fetchPropertyPhotoEdits: 'async()=>page().edits',
  savePropertyPhotoEdits: 'async(id,list)=>{if(page().saveFails)throw Error("sem resposta");page().edited.push(structuredClone(list));return list.map(item=>({settings:null,...item,updatedAt:"2026-12-31T15:00:00Z",updatedByName:"Pessoa de teste"}));}',
  savePropertyPhotoSelection: 'async(id,selection)=>{page().ordered.push(structuredClone(selection));return selection;}',
  propertyDriveImageUrl: 'id=>"foto:"+id',
  propertyDriveThumbUrl: '(id,{large=false}={})=>(large?"previa:":"miniatura:")+id',
};
const STUBS = {
  AuthContext: 'export const useAuth=()=>({user:globalThis.__photosFixture.user});',
  photoEnhanceClient: `export const photoEditorSupported=()=>!globalThis.__photosFixture.oldBrowser;
    export const createPhotoWorker=()=>{const page=globalThis.__photosFixture;let closed=false;return {call:async(type,job={})=>{if(closed)throw Object.assign(Error("Editor fechado."),{code:"closed"});const source=job.blob?await job.blob.text():"";page.jobs.push({type,source,...job});return page.work(type,job,source);},terminate(){closed=true;}};};`,
  sonner: 'const add=type=>(message,options={})=>{globalThis.__photosFixture.toasts.push({type,message,...options});};export const toast=Object.assign(add("message"),{success:add("success"),error:add("error"),info:add("info"),warning:add("warning")});',
};

let bundle;
const pageBundle = () => {
  bundle ??= (async () => {
    const source = await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8');
    const names = [...source.matchAll(/^export (?:async function|function|const) (\w+)/gm)].map(match => match[1]);
    const api = `const page=()=>globalThis.__photosFixture;${names.map(name => `export const ${name}=${API[name] || `()=>{throw Error("Fora do teste: ${name}")}`};`).join('')}`;
    const stubs = { ...STUBS, 'services/api': api };
    const output = await build({
      absWorkingDir: frontend, entryPoints: ['src/pages/PhotoEditor.jsx'], bundle: true, write: false,
      platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty', '.png': 'dataurl', '.webp': 'dataurl' },
      plugins: [{ name: 'photo-page-fixtures', setup(builder) {
        builder.onResolve({ filter: new RegExp(`(?:^|/)(?:${Object.keys(stubs).join('|')})$`) }, args => ({ path: Object.keys(stubs).find(name => args.path.endsWith(name)), namespace: 'fixture' }));
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: stubs[path], resolveDir: frontend }));
      } }],
    });
    return output.outputFiles[0].text;
  })();
  return bundle;
};

export const home = (id, more = {}) => ({ id, code: `CA0${id}`, title: `Casa ${id}`, neighborhood: `Bairro ${id}`, city: 'Sumaré', propertyType: 'Casa', status: 'Disponível', bedrooms: 2, suites: 0, bathrooms: 1, parkingSpaces: 0, driveFolderUrl: 'https://drive.google.com/x', createdAt: '2026-10-01', ...more });
export const photoFiles = (count, names = {}) => Array.from({ length: count }, (_, index) => ({ id: `f${index + 1}`, name: names[index + 1] || `IMG-${index + 1}.jpg`, mimeType: 'image/jpeg', imageMediaMetadata: { width: 1600, height: 1200 } }));
export const ANALYSIS = { version: 4, blackPoint: 0, whitePoint: 1, gamma: 0.9, gains: [1, 1, 1], cast: 0, highlightRecovery: 0, shadowLift: 0, vibrance: 0.2, clarity: 0.3, rotation: 0.5, keystone: 0, keystoneRotation: 0, brightness: 0.55, hotRatio: 0, skyFound: false, aspect: 1.333, longSide: 1600 };

const bitmap = (label = '') => ({ width: 1600, height: 1200, label, close() {} });
// O resumo de cada foto fica bem diferente do das outras, a não ser que o teste diga que duas são iguais (`twins`).
const signatureOf = (id, twins) => {
  const seed = Number(String(twins[id] || id).replace(/\D/g, '')) || 1;
  return { bits: Array.from({ length: 128 }, (_, index) => ((index * 7919 + seed * 104729 * (index + 1)) % 97 > 48 ? '1' : '0')).join(''), colors: Array.from({ length: 48 }, (_, index) => (seed * 83 + index * seed * 37) % 256), wide: true };
};

export async function openPhotos(url = '/editor-fotos', { properties = [home(1)], desks = [], files = photoFiles(4), selection = null, edits = [], mobile = false, analyses = {}, twins = {}, storage = {}, ...rest } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: `http://localhost:5173${url}`, pretendToBeVisual: true });
  const { window } = dom;
  const descriptors = new Map();
  const define = (name, value) => { descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value }); };
  const page = {
    user: { id: 9, nome: 'Pessoa de teste', role: 'CORRETOR' }, properties, desks, files, selection, edits, jobs: [], edited: [], ordered: [], downloads: [], toasts: [], location: null,
    work(type, job, source) {
      const id = source.split(':').at(-1);
      if (type === 'analyze') { if (page.broken?.includes(id)) throw Error('Arquivo estragado.'); return { analysis: { ...ANALYSIS, ...analyses[id] }, thumb: job.thumbnail ? new Blob([`miniatura:${id}`]) : null, width: 1600, height: 1200 }; }
      if (type === 'open') return { before: bitmap(), original: { width: 1600, height: 1200 } };
      if (type === 'render') return { after: bitmap() };
      if (type === 'thumb') return { blob: new Blob(['pronta']), signature: signatureOf(id, twins) };
      if (type === 'styles') return { pictures: job.options.map(() => bitmap()) };
      if (type === 'healSource') return { sx: 0.1, sy: 0.2 };
      return type === 'export' ? { blob: new Blob([`saida:${id}`]), width: 1600, height: 1200 } : null;
    },
    ...rest,
  };
  const blobs = new Map();
  for (const [name, value] of Object.entries({
    window, document: window.document, navigator: window.navigator, HTMLElement: window.HTMLElement, Element: window.Element, Node: window.Node, Event: window.Event, localStorage: window.localStorage,
    getComputedStyle: window.getComputedStyle.bind(window), requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
    IS_REACT_ACT_ENVIRONMENT: true, __photosFixture: page, BroadcastChannel: undefined,
    setTimeout: (run, delay = 0, ...values) => { const timer = realTimeout(run, delay >= 10_000 ? delay : Math.min(delay, 4), ...values); if (delay >= 10_000) timer.unref(); return timer; },
    fetch: async address => { if (!/^(foto|miniatura|previa):/.test(address)) throw Error('Nenhuma API real é permitida neste teste'); return { ok: true, blob: async () => new Blob([String(address)]) }; },
  })) define(name, value);
  window.matchMedia = () => ({ matches: mobile, addEventListener() {}, removeEventListener() {} });
  let count = 0;
  const { createObjectURL, revokeObjectURL } = URL;
  URL.createObjectURL = blob => { const address = `blob:${count += 1}`; blobs.set(address, blob); return address; };
  URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function click() { if (this.download) page.downloads.push({ name: this.download, blob: blobs.get(this.href) }); else this.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })); };
  window.HTMLElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, x: 0, y: 0, width: 1000, height: 750, right: 1000, bottom: 750 });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.Element.prototype.setPointerCapture = () => {};
  window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
  for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, JSON.stringify(value));

  const perform = async action => { await act(async () => { await action(); await flush(); }); await act(flush); };
  const bundlePath = fileURLToPath(new URL(`../.verify-photos-${randomUUID()}.mjs`, import.meta.url));
  let root;
  const close = async () => {
    if (root) await act(async () => root.unmount());
    await flush();
    await unlink(bundlePath).catch(() => {});
    window.close();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    for (const [name, descriptor] of descriptors) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; }
  };
  try {
    await writeFile(bundlePath, await pageBundle());
    const { default: PhotoEditor } = await import(pathToFileURL(bundlePath).href);
    const { createRoot } = await import('react-dom/client');
    const { MemoryRouter, useLocation } = await import('react-router-dom');
    const Where = () => { const at = useLocation(); page.location = at.pathname + at.search; return null; };
    root = createRoot(document.getElementById('root'));
    await perform(() => root.render(React.createElement(MemoryRouter, { initialEntries: [url] }, React.createElement(PhotoEditor), React.createElement(Where))));
    await perform(() => {});
  } catch (problem) { await close(); throw problem; }

  const all = (selector, within = document) => [...within.querySelectorAll(selector)];
  const missing = what => { throw new Error(`Não encontrei na tela: ${what}`); };
  const named = element => element.getAttribute('aria-label') || element.textContent.trim();
  const button = text => all('button, a').filter(element => element.textContent.trim() === text || element.getAttribute('aria-label') === text || named(element).startsWith(`${text} `)).at(-1);
  const setValue = (element, value) => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const field = label => all('label').find(element => element.textContent.trim() === label)?.control || all('input').find(element => element.getAttribute('aria-label') === label) || missing(label);
  const slides = () => all('.slides:not(.slides-before)')[0]?.children || [];
  const pointer = (type, target, x, y) => { const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }); Object.defineProperty(event, 'pointerId', { value: 1 }); target.dispatchEvent(event); };
  return {
    page, all, perform, close, button, field, window, text: () => document.body.textContent,
    order: () => [...slides()].map(slide => slide.dataset.key.replace('drive:', '')),
    slide: number => slides()[number - 1].querySelector('.slide-photo'),
    pick: (number, options = {}) => perform(() => { slides()[number - 1].querySelector('.slide-check').dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, ...options })); }),
    click: target => perform(() => { (typeof target === 'string' ? button(target) || missing(target) : target || missing('o elemento')).click(); }),
    type: (label, value) => perform(() => { const element = field(label); element.focus(); setValue(element, String(value)); }),
    key: (name, options = {}, target = document.body) => perform(() => { target.focus?.(); target.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...options })); }),
    drag: (selector, from, to) => perform(() => { const target = document.querySelector(selector) || missing(selector); pointer('pointerdown', target, ...from); return Promise.resolve().then(() => act(async () => pointer('pointermove', target, ...to))).then(() => pointer('pointerup', target, ...to)); }),
    addFiles: (label, files) => perform(() => { const input = field(label); Object.defineProperty(input, 'files', { configurable: true, value: files }); input.dispatchEvent(new Event('change', { bubbles: true })); }),
    lastToast: () => page.toasts.at(-1), saved: id => page.edited.flat().filter(item => item.driveId === id).at(-1), jobs: type => page.jobs.filter(job => job.type === type),
  };
}
