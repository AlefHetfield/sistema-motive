// Abre a página de Recibos em um navegador simulado, sem servidor: empresas inventadas, e o PDF fica só em `page.saved`.
import { randomUUID } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const RealDate = Date;
const DRAFT = 'motive.receipt-draft.v1.1';
const flush = async () => { for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve)); await new Promise(resolve => setTimeout(resolve, 0)); };

const STUBS = {
  AuthContext: 'export const useAuth=()=>({user:globalThis.__receiptsFixture.user});',
  // Só o que a página usa do PDF: guarda os textos e o nome do arquivo.
  jspdf: 'export class jsPDF{constructor(){const page=globalThis.__receiptsFixture;if(page.pdfFails)throw Error("sem memória");this.texts=[];this.internal={pageSize:{getWidth:()=>210}};for(const name of ["setFont","setFontSize","setDrawColor","setLineWidth","setFillColor","setTextColor","line","rect"])this[name]=()=>this;}splitTextToSize(text){return [text];}text(text){this.texts.push(String(text));}save(name){globalThis.__receiptsFixture.saved.push({name,texts:this.texts});}}',
  sonner: 'const add=type=>(message,options={})=>{globalThis.__receiptsFixture.toasts.push({type,message,action:options.action});};export const toast=Object.assign(add("message"),{success:add("success"),error:add("error"),info:add("info"),dismiss(){}});',
};

let bundle;
const pageBundle = () => {
  bundle ??= (async () => {
    const source = await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8');
    const names = [...source.matchAll(/^export (?:async function|function|const) (\w+)/gm)].map(match => match[1]);
    const api = names.map(name => `export const ${name}=${name === 'fetchReceiptCompany' ? 'cnpj=>globalThis.__receiptsFixture.company(cnpj)' : `()=>{throw Error("Fora do teste: ${name}")}`};`).join('');
    const output = await build({
      absWorkingDir: frontend, entryPoints: ['src/pages/ReceiptGenerator.jsx'], bundle: true, write: false,
      platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' },
      plugins: [{ name: 'receipts-page-fixtures', setup(builder) {
        const stubs = { ...STUBS, 'services/api': api };
        builder.onResolve({ filter: new RegExp(`(?:^|/)(?:${Object.keys(stubs).join('|')})$`) }, args => ({ path: Object.keys(stubs).find(name => args.path.endsWith(name)), namespace: 'fixture' }));
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: stubs[path], resolveDir: frontend }));
      } }],
    });
    return output.outputFiles[0].text;
  })();
  return bundle;
};

export const COMPANIES = {
  '11.222.333/0001-81': { nome: 'EMPRESA DE TESTE LTDA', endereco: 'Rua Um, 10 - Centro', cidade: 'Sumaré / SP', cep: '13170-000' },
  '12.ABC.345/01DE-35': { nome: 'OUTRA EMPRESA SA', endereco: 'Rua Dois, 20', cidade: 'Campinas / SP', cep: '13010-000' },
};
export const full = (more = {}) => { const { nome, ...place } = COMPANIES['11.222.333/0001-81']; return { cnpj: '11.222.333/0001-81', empresa: nome, ...place, socio: 'Sócio de Teste', funcao: 'Sócio Administrador', bruto: 1743, mes: '2027-01', ...more }; };

/** `draft`: o recibo já guardado neste navegador (`savedAt` opcional). `storage: false`: o navegador recusa guardar. */
export async function openReceipts({ draft = null, savedAt, raw, storage = true, now = new RealDate(2027, 0, 1, 10) } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:5173/receipt-generator', pretendToBeVisual: true });
  const descriptors = new Map();
  const define = (name, value) => {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  };
  // `held`: consultas de CNPJ que o teste responde quando quiser.
  const page = {
    user: { id: 1, nome: 'Pessoa de teste', role: 'ADM' }, toasts: [], saved: [], lookups: [], held: null, refusal: '', pdfFails: false,
    async company(cnpj) {
      page.lookups.push(cnpj);
      if (page.held) await new Promise(resolve => { page.held[cnpj] = resolve; });
      if (page.refusal) throw new Error(page.refusal);
      return { ...COMPANIES[cnpj] };
    },
  };
  for (const [name, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element, Node: dom.window.Node, Event: dom.window.Event, localStorage: dom.window.localStorage,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window), requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
    IS_REACT_ACT_ENVIRONMENT: true, __receiptsFixture: page,
    Date: class extends RealDate { constructor(...args) { super(...(args.length ? args : [now.getTime()])); } static now() { return now.getTime(); } },
    fetch: () => { throw Error('Nenhuma API real é permitida neste teste'); },
  })) define(name, value);
  window.HTMLElement.prototype.scrollIntoView = () => {};
  if (raw) localStorage.setItem(DRAFT, raw);
  if (draft) localStorage.setItem(DRAFT, JSON.stringify({ version: 1, savedAt: (savedAt || now).toISOString(), receipt: draft }));
  if (!storage) for (const name of ['getItem', 'setItem', 'removeItem']) window.Storage.prototype[name] = () => { throw new Error('bloqueado'); };

  const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
  const perform = async action => act(async () => { await action(); await flush(); await flush(); });
  const bundlePath = fileURLToPath(new URL(`../.verify-receipts-${randomUUID()}.mjs`, import.meta.url));
  let root;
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
    const { default: Receipts } = await import(pathToFileURL(bundlePath).href);
    const { createRoot } = await import('react-dom/client');
    root = createRoot(document.getElementById('root'));
    await perform(() => root.render(React.createElement(Receipts)));
  } catch (problem) { await close(); throw problem; }

  const all = (selector, within = document) => [...within.querySelectorAll(selector)];
  const missing = what => { throw new Error(`Não encontrei na tela: ${what}`); };
  const button = text => all('button').filter(element => element.textContent.trim() === text || element.getAttribute('aria-label') === text).at(-1);
  const box = field => document.querySelector(`[data-field="${field}"]`);
  const input = field => box(field)?.querySelector('input') || missing(field);
  const setValue = (element, value) => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  };
  return {
    page, all, perform, close, button, box,
    click: target => perform(() => { (typeof target === 'string' ? button(target) || missing(target) : target || missing('o botão')).click(); }),
    type: (field, value) => perform(() => { const element = input(field); element.focus(); setValue(element, value); }),
    leave: () => perform(() => document.activeElement.blur()),
    value: field => input(field).value,
    slip: () => document.querySelector('[aria-label="Recibo"]').textContent,
    blanks: () => all('[aria-label="Recibo"] [data-slot][data-state="missing"]').map(element => element.textContent),
    slot: field => document.querySelector(`[aria-label="Recibo"] [data-slot="${field}"]`),
    status: () => document.querySelector('[aria-label="Situação do recibo"] [role="status"]').textContent,
    focused: () => document.activeElement.closest('[data-field]')?.dataset.field,
    month: () => document.querySelector('[aria-label="Mês do recibo"] [aria-pressed="true"]')?.getAttribute('aria-label'),
    torn: () => Boolean(document.querySelector('.receipt-book[data-torn]')),
    draft: async () => { await perform(() => wait(520)); return JSON.parse(localStorage.getItem(DRAFT) || 'null'); },
  };
}
