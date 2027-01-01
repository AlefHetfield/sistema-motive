// Abre a página de Capas de post em um navegador simulado, sem servidor: imóveis e fotos inventados. O que a página grava
// fica em `page.saves`, o que ela baixa em `page.downloads`, e cada arte desenhada guarda os textos escritos nela.
import { randomUUID } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const flush = async () => { for (let i = 0; i < 12; i += 1) await new Promise(resolve => setImmediate(resolve)); await new Promise(resolve => setTimeout(resolve, 0)); };

const API = {
  fetchProperties: 'async()=>page().properties',
  fetchPostCovers: 'async()=>{if(page().refusal)throw Error(page().refusal);return page().covers;}',
  fetchPropertyDetails: 'async id=>{const found=page().properties.find(item=>String(item.id)===String(id));if(!found)throw Error("Imóvel não encontrado.");return found;}',
  fetchPropertyDrivePhotos: 'async()=>{if(page().driveDown)throw Error("fora do ar");return {files:page().files,selection:page().selection,folder:"ok"};}',
  fetchPropertyPostCover: 'async id=>page().covers.find(item=>String(item.propertyId)===String(id))||null',
  fetchPropertyPhotoEdits: 'async()=>page().edits',
  savePropertyPostCover: 'async(id,settings)=>{if(page().refusal)throw Error(page().refusal);page().saves.push({id,settings:structuredClone(settings)});return {settings,updatedAt:"2026-12-31T15:00:00Z",updatedByName:"Pessoa de teste"};}',
  propertyDriveImageUrl: 'id=>"foto:"+id',
  propertyDriveThumbUrl: 'id=>"miniatura:"+id',
};
const STUBS = {
  AuthContext: 'export const useAuth=()=>({user:globalThis.__coversFixture.user});',
  photoEnhanceClient: 'export const photoEditorSupported=()=>true;export const createPhotoWorker=()=>({call:async(_,job)=>{const page=globalThis.__coversFixture;page.treated.push(job);if(page.treatFails)throw Error("falhou");return {blob:new Blob(["tratada"])};},terminate(){}});',
  sonner: 'const add=type=>(message,options={})=>{globalThis.__coversFixture.toasts.push({type,message,...options});};export const toast=Object.assign(add("message"),{success:add("success"),error:add("error"),info:add("info"),warning:add("warning")});',
};

let bundle;
const pageBundle = () => {
  bundle ??= (async () => {
    const source = await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8');
    const names = [...source.matchAll(/^export (?:async function|function|const) (\w+)/gm)].map(match => match[1]);
    const api = `const page=()=>globalThis.__coversFixture;${names.map(name => `export const ${name}=${API[name] || `()=>{throw Error("Fora do teste: ${name}")}`};`).join('')}`;
    const stubs = { ...STUBS, 'services/api': api };
    const output = await build({
      absWorkingDir: frontend, entryPoints: ['src/pages/PostCovers.jsx'], bundle: true, write: false,
      platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty', '.webp': 'dataurl', '.png': 'dataurl' },
      plugins: [{ name: 'covers-page-fixtures', setup(builder) {
        builder.onResolve({ filter: new RegExp(`(?:^|/)(?:${Object.keys(stubs).join('|')})$`) }, args => ({ path: Object.keys(stubs).find(name => args.path.endsWith(name)), namespace: 'fixture' }));
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: stubs[path], resolveDir: frontend }));
      } }],
    });
    return output.outputFiles[0].text;
  })();
  return bundle;
};

export const home = (id, more = {}) => ({ id, code: `CA0${id}`, title: `Casa ${id}`, neighborhood: `Bairro ${id}`, city: 'Sumaré', propertyType: 'Casa', status: 'Disponível', price: 300000, bedrooms: 3, driveFolderUrl: 'https://drive.google.com/x', createdAt: '2026-10-01', ...more });
export const savedCover = (propertyId, more = {}, settings = {}) => ({
  propertyId, updatedAt: '2026-12-10T12:00:00Z', updatedByName: 'Ana Teste', ...more,
  settings: {
    layoutId: 'sq', values: { entrada: '20.000', parcelas: '1.500', cidade: 'Sumaré', bairro: 'Vila Guardada', preco: '300 Mil', botao: 'Saiba mais' }, showEntrada: true, showParcelas: true,
    tags: {}, photos: ['f2', null, null], frames: { sq: [{ z: 1.5, x: 0, y: 0 }], pt: [{ z: 1, x: 0, y: 0 }], vt: [{ z: 1, x: 0, y: 0 }, { z: 1, x: 0, y: 0 }, { z: 1, x: 0, y: 0 }] },
    enhance: false, caption: null, captionStyle: 'completa', carousel: { pages: null, closing: true }, propertyPrice: 300000, ...settings,
  },
});
export const photoFiles = count => Array.from({ length: count }, (_, index) => ({ id: `f${index + 1}`, name: `foto-${index + 1}.jpg` }));

function fakeCanvas(window) {
  const contexts = new WeakMap();
  window.HTMLCanvasElement.prototype.getContext = function getContext() {
    if (contexts.has(this)) return contexts.get(this);
    const canvas = this;
    const state = { font: '10px sans-serif' };
    const methods = {
      // Cada arte começa aplicando a escala: daí em diante é um desenho novo.
      setTransform: k => { if (k !== 1) { canvas.texts = []; canvas.pictures = []; } },
      fillText: text => canvas.texts.push(text),
      drawImage: image => canvas.pictures.push(image.src),
      measureText: text => ({ width: String(text).length * Number(/(\d+(?:\.\d+)?)px/.exec(state.font)?.[1] || 10) * .6 }),
      createLinearGradient: () => ({ addColorStop() {} }),
    };
    const ctx = new Proxy(state, { get: (target, key) => (key in methods ? methods[key] : key in target ? target[key] : () => {}), set: (target, key, value) => { target[key] = value; return true; } });
    contexts.set(this, ctx);
    return ctx;
  };
  window.HTMLCanvasElement.prototype.toBlob = function toBlob(done, type) { done(new Blob([JSON.stringify({ size: [this.width, this.height], texts: this.texts, pictures: this.pictures })], { type })); };
}

export async function openCovers(url = '/capa-post', { properties = [home(1)], covers = [], files = photoFiles(8), selection = null, edits = [], mobile = false, storage = {}, ...rest } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: `http://localhost:5173${url}`, pretendToBeVisual: true });
  const { window } = dom;
  const descriptors = new Map();
  const define = (name, value) => { descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value }); };
  const page = { user: { id: 9, nome: 'Pessoa de teste', role: 'CORRETOR' }, properties, covers, files, selection, edits, saves: [], downloads: [], treated: [], toasts: [], copied: [], location: null, ...rest };
  const blobs = new Map();
  const realTimeout = setTimeout;
  class FakeImage { width = 1600; height = 1200; naturalWidth = 1600; naturalHeight = 1200; set src(value) { this.address = value; setTimeout(() => (page.badImages?.(value) ? this.onerror?.() : this.onload?.()), 0); } get src() { return this.address; } }
  for (const [name, value] of Object.entries({
    window, document: window.document, navigator: window.navigator, HTMLElement: window.HTMLElement, Element: window.Element, Node: window.Node, Event: window.Event, localStorage: window.localStorage,
    getComputedStyle: window.getComputedStyle.bind(window), requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout, Image: FakeImage,
    IS_REACT_ACT_ENVIRONMENT: true, __coversFixture: page,
    // Esperas longas (soltar o arquivo baixado um minuto depois) não seguram o fim do teste.
    setTimeout: (run, delay, ...values) => { const timer = realTimeout(run, delay, ...values); if (delay >= 10_000) timer.unref(); return timer; },
    fetch: async address => { if (!String(address).startsWith('foto:')) throw Error('Nenhuma API real é permitida neste teste'); return { ok: !page.lostPhotos?.includes(String(address).slice(5)), blob: async () => new Blob([String(address)]) }; },
  })) define(name, value);
  window.matchMedia = () => ({ matches: mobile, addEventListener() {}, removeEventListener() {} });
  let count = 0;
  const { createObjectURL, revokeObjectURL } = URL;
  URL.createObjectURL = blob => { const address = `blob:${count += 1}`; blobs.set(address, blob); return address; };
  URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function click() { if (this.download) page.downloads.push({ name: this.download, blob: blobs.get(this.href) }); else this.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })); };
  window.HTMLElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 902, height: 902, right: 902, bottom: 902 }); // uma unidade da arte quadrada = um pixel
  fakeCanvas(window);
  Object.defineProperty(window.document, 'fonts', { configurable: true, value: { load: async () => [{}] } });
  const append = window.document.head.appendChild.bind(window.document.head);
  window.document.head.appendChild = element => { const added = append(element); setTimeout(() => added.dispatchEvent(new window.Event('load')), 0); return added; };
  Object.defineProperty(window.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { page.copied.push(text); } } });
  for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, JSON.stringify(value));

  const perform = async action => { await act(async () => { await action(); await flush(); }); await act(flush); };
  const bundlePath = fileURLToPath(new URL(`../.verify-covers-${randomUUID()}.mjs`, import.meta.url));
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
    const { default: PostCovers } = await import(pathToFileURL(bundlePath).href);
    const { createRoot } = await import('react-dom/client');
    const { MemoryRouter, useLocation } = await import('react-router-dom');
    const Where = () => { const at = useLocation(); page.location = at.pathname + at.search; return null; };
    root = createRoot(document.getElementById('root'));
    await perform(() => root.render(React.createElement(MemoryRouter, { initialEntries: [url] }, React.createElement(PostCovers), React.createElement(Where))));
  } catch (problem) { await close(); throw problem; }

  const all = (selector, within = document) => [...within.querySelectorAll(selector)];
  const missing = what => { throw new Error(`Não encontrei na tela: ${what}`); };
  const button = text => all('button, a').filter(element => element.textContent.trim() === text || element.getAttribute('aria-label') === text).at(-1);
  const field = label => all('label').find(element => element.textContent.trim() === label)?.control || all('input, textarea').find(element => element.getAttribute('aria-label') === label) || missing(label);
  const setValue = (element, value) => {
    const prototype = element.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement : window.HTMLInputElement;
    Object.getOwnPropertyDescriptor(prototype.prototype, 'value').set.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const stage = () => document.querySelector('.stage-canvas');
  return {
    page, all, perform, close, button, field, stage, window,
    art: () => stage().texts, pictures: () => stage().pictures, text: () => document.body.textContent,
    click: target => perform(() => { (typeof target === 'string' ? button(target) || missing(target) : target || missing('o elemento')).click(); }),
    check: label => perform(() => field(label).click()),
    type: (label, value) => perform(() => { const element = typeof label === 'string' ? field(label) : label; element.focus(); setValue(element, value); }),
    key: (name, options = {}, target = document.activeElement) => perform(() => { target.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...options })); }),
    format: name => perform(() => all('.format-pick').find(element => element.querySelector('b').textContent === name).click()),
    photos: () => all('.strip-photo'), pages: () => all('.page-pick'), lastToast: () => page.toasts.at(-1),
  };
}
