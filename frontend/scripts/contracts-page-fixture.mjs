// Abre a página de Contratos em um navegador simulado, sem servidor: pessoas e imóveis inventados, e o que a página grava
// fica só em `calls`.
import { randomUUID } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const RealDate = Date;
const DRAFT = 'motive.contract-draft.v1.1';
// setImmediate não espera o relógio do Windows (uns 15 ms por volta); o setTimeout final solta o que a página adiou.
const flush = async () => { for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve)); await new Promise(resolve => setTimeout(resolve, 0)); };

const API = {
  fetchClients: '()=>page().list("clients")',
  fetchProperties: '()=>page().list("properties")',
  fetchClientSimulations: 'async id=>page().simulations[id]||[]',
  fetchClientContracts: 'async id=>page().contracts[id]||[]',
  fetchContracts: '()=>page().list("made")',
  fetchContract: 'id=>page().call("open",id)',
  createClientContract: '(id,data)=>page().call("client",id,data)',
  createStandaloneContract: 'data=>page().call("standalone",data)',
  createContractWithNewClient: 'data=>page().call("register",data)',
  downloadContractDocx: 'async id=>{await page().call("download",id);return {blob:{},fileName:"Contrato.docx"};}',
  deleteClientContract: 'id=>page().call("delete",id)',
  previewContract: 'data=>page().preview(data)',
};
const STUBS = {
  FancySelect: 'import React from "react";export default function Select({options=[],value,onChange,ariaLabel,disabled}){return React.createElement("select",{value,disabled,onChange:event=>onChange(event.target.value),"aria-label":ariaLabel},options.map(item=>React.createElement("option",{key:item.value,value:item.value},item.label)));}',
  AuthContext: 'export const useAuth=()=>{const {user}=globalThis.__contractsFixture;return {user,canAccessClients:()=>user.role!=="CORRETOR"};};',
  'pdfjs-dist': 'export const GlobalWorkerOptions={};export const getDocument=()=>({promise:Promise.resolve({numPages:3,getPage:async()=>({getViewport:({scale})=>({width:100*scale,height:141*scale}),render:()=>({promise:Promise.resolve(),cancel(){}})})}),destroy(){}});',
  'pdf.worker.min.mjs?url': 'export default "worker";',
  sonner: 'const add=type=>(message,options={})=>{globalThis.__contractsFixture.toasts.push({type,message,id:options.id,action:options.action});};export const toast=Object.assign(add("message"),{success:add("success"),error:add("error"),info:add("info"),dismiss(){}});',
};

let bundle;
const pageBundle = () => {
  bundle ??= (async () => {
    const source = await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8');
    const names = [...source.matchAll(/^export (?:async function|function|const) (\w+)/gm)].map(match => match[1]);
    const api = `const page=()=>globalThis.__contractsFixture;${names.map(name => `export const ${name}=${API[name] || `()=>{throw Error("Fora do teste: ${name}")}`};`).join('')}`;
    const output = await build({
      absWorkingDir: frontend, entryPoints: ['src/pages/Contracts.jsx'], bundle: true, write: false,
      platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' },
      plugins: [{ name: 'contracts-page-fixtures', setup(builder) {
        const stubs = { ...STUBS, 'services/api': api };
        const escape = name => name.replace(/[.?]/g, '\\$&');
        builder.onResolve({ filter: new RegExp(`(?:^|/)(?:${Object.keys(stubs).map(escape).join('|')})$`) }, args => ({ path: Object.keys(stubs).find(name => args.path.endsWith(name)), namespace: 'fixture' }));
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: stubs[path], resolveDir: frontend }));
      } }],
    });
    return output.outputFiles[0].text;
  })();
  return bundle;
};

export const person = (nome, more = {}) => ({ nome, cpf: '529.982.247-25', rg: '12.345-6', orgaoEmissor: 'SSP', ufRg: 'SP', estadoCivil: 'casada', genero: 'F', endereco: 'Rua Um, 1', ...more });
export const full = (change = () => {}) => {
  const data = {
    vendedores: [person('Vera Vendedora', { cpf: '111.444.777-35' })], compradores: [person('Caio Comprador', { genero: 'M', estadoCivil: 'solteiro' })],
    imovel: { categoria: 'casa', matricula: '45.101', cartorio: 'Cartório Um', endereco: 'Rua do Imóvel, 3', descricao: '' },
    valores: { valorImovel: 240000, sinal: 0, fgts: 0, recursosProprios: 50000, financiamento: 190000, reservaDocumentacao: 0, banco: 'Caixa Econômica Federal', prazoDias: 120 },
    contrato: { cidade: 'Sumaré', data: '2026-12-31' },
  };
  change(data);
  return data;
};
export const clients = [
  { id: 1, nome: 'Ana Cliente', cpf: '52998224725', imovel: 'CA0412 - Jardim', propertyId: 71, matricula: '45.101', cidade: 'Hortolândia', valorFinanciado: '180000' },
  { id: 2, nome: 'Beto Cliente', cpf: '11144477735', imovel: 'AP0031 - Aurora', valorFinanciado: '150000' },
];
export const properties = [{ id: 71, code: 'CA0412', title: 'Casa', propertyType: 'Casa', neighborhood: 'Jardim', address: 'Rua das Flores, 38', ownerName: 'Otávio Proprietário', price: 240000 }];
export const simulations = { 1: [{ financed: 190000, propertyValue: 240000, bank: 'CAIXA' }] };
export const contracts = { 1: [{ contractData: { compradores: [person('Ana Cliente', { estadoCivil: 'divorciada' })] } }] };
export const made = [
  { id: 11, clientId: 1, client: { id: 1, nome: 'Ana Cliente' }, buyers: 'Ana Cliente', sellers: 'Otávio Proprietário', address: 'Rua das Flores, 38', registry: 'Cartório Um', propertyValue: '240000', createdAt: '2026-12-20T12:00:00Z', createdById: 1, createdByName: 'Pessoa de teste', contractData: full() },
  { id: 12, clientId: null, client: null, buyers: 'Zoé Avulsa', sellers: 'Hélio', address: 'Avenida Dois, 20', registry: 'Cartório Dois', propertyValue: '99000', createdAt: '2026-11-02T12:00:00Z', createdById: 5, createdByName: 'Outra pessoa', contractData: full(data => { data.compradores[0].nome = 'Zoé Avulsa'; }) },
];

/** `state`: o que a ficha do cliente manda ao abrir a página. `draft`: o rascunho já guardado neste navegador. */
export async function openContracts({ clients: people = clients, properties: homes = properties, simulations: simulated = simulations, contracts: signed = contracts, made: ready = made, role = 'ADM', url = '/contract-generator', state = null, draft = null, failure = [], now = new RealDate(2026, 11, 31, 10) } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: `http://localhost:5173${url}`, pretendToBeVisual: true });
  const descriptors = new Map();
  const define = (name, value) => {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  };
  const page = {
    user: { id: 1, nome: 'Pessoa de teste', role }, clients: people, properties: homes, made: ready, simulations: simulated, contracts: signed, toasts: [], calls: [], location: null, refusal: '', previews: [],
    async list(name) { if (failure.includes(name)) throw new Error('Sem resposta'); return structuredClone(page[name]); },
    async call(name, ...values) {
      page.calls.push([name, ...structuredClone(values)]);
      if (page.refusal && !['download', 'open'].includes(name)) throw new Error(page.refusal);
      if (name === 'open') return structuredClone(page.made.find(item => item.id === values[0]));
      if (name === 'register') return { contract: { id: 700 }, client: { id: 99, nome: values[0].compradores[0].nome, cpf: values[0].compradores[0].cpf } };
      return { id: 700 };
    },
    async preview() {
      const answer = page.previews.shift();
      if (answer) throw Object.assign(new Error(answer.message), { status: answer.status });
      return { arrayBuffer: async () => new ArrayBuffer(8) };
    },
  };
  for (const [name, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element, Node: dom.window.Node, Event: dom.window.Event, localStorage: dom.window.localStorage,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window), requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
    IS_REACT_ACT_ENVIRONMENT: true, __contractsFixture: page,
    Date: class extends RealDate { constructor(...args) { super(...(args.length ? args : [now.getTime()])); } static now() { return now.getTime(); } },
    fetch: () => { throw Error('Nenhuma API real é permitida neste teste'); },
  })) define(name, value);
  URL.createObjectURL = () => 'blob:teste';
  URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function click() { if (this.download) page.saved = this.download; else this.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })); };
  window.HTMLCanvasElement.prototype.getContext = () => ({});
  window.HTMLElement.prototype.scrollIntoView = () => {};
  const copied = [];
  Object.defineProperty(window.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied.push(text); } } });
  if (draft) localStorage.setItem(DRAFT, JSON.stringify({ version: 1, ...draft }));

  const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
  const perform = async action => act(async () => { await action(); await flush(); await flush(); });
  const bundlePath = fileURLToPath(new URL(`../.verify-contracts-${randomUUID()}.mjs`, import.meta.url));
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
    const { default: Contracts } = await import(pathToFileURL(bundlePath).href);
    const { createRoot } = await import('react-dom/client');
    const { MemoryRouter, useLocation } = await import('react-router-dom');
    const Where = () => { page.location = useLocation(); return null; };
    const [pathname, search = ''] = url.split('?');
    root = createRoot(document.getElementById('root'));
    await perform(() => root.render(React.createElement(MemoryRouter, { initialEntries: [{ pathname, search: search && `?${search}`, state }] }, React.createElement(Contracts), React.createElement(Where))));
  } catch (problem) { await close(); throw problem; }

  const all = (selector, within = document) => [...within.querySelectorAll(selector)];
  const missing = what => { throw new Error(`Não encontrei na tela: ${what}`); };
  const button = (text, within = document) => all('button, a', within).filter(element => element.textContent.trim() === text || element.getAttribute('aria-label') === text).at(-1);
  const box = field => document.querySelector(`[data-field="${field}"]`) || missing(field);
  const input = field => box(field).querySelector('input, textarea, select');
  const setValue = (element, value) => {
    const prototype = { TEXTAREA: window.HTMLTextAreaElement, SELECT: window.HTMLSelectElement }[element.tagName] || window.HTMLInputElement;
    Object.getOwnPropertyDescriptor(prototype.prototype, 'value').set.call(element, value);
    element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  };
  return {
    page, all, perform, close, button, box, input, copied, toasts: page.toasts, calls: page.calls,
    click: (target, within) => perform(() => { (typeof target === 'string' ? button(target, within) || missing(target) : target || missing('o botão')).click(); }),
    // Entra no campo, escreve e continua nele; `leave` sai.
    type: (field, value) => perform(() => { const element = typeof field === 'string' ? input(field) : field; element.focus(); setValue(element, value); }),
    leave: () => perform(() => document.activeElement.blur()),
    choose: (label, value) => perform(() => setValue(all('select').find(element => element.getAttribute('aria-label') === label) || missing(label), value)),
    select: label => all('select').find(element => element.getAttribute('aria-label') === label),
    key: name => perform(() => { document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); }),
    value: field => input(field).value,
    // O texto de uma parte na folha e os espaços em branco dela.
    sheet: part => document.querySelector(`#parte-${part} .deed-text`).textContent,
    blanks: part => all(`#parte-${part} [data-slot][data-state="missing"]`).map(element => element.textContent),
    rail: () => all('nav[aria-label="Partes do contrato"] button').map(element => (element.querySelector('[aria-label="completo"]') ? '✓' : element.querySelector('.rail-missing').textContent)),
    status: () => all('section[aria-label="Situação do contrato"], section[aria-label="Contrato gerado"]')[0].querySelector('[role="status"]').textContent,
    focused: () => document.activeElement.closest('[data-field]')?.dataset.field,
    lastToast: () => page.toasts.at(-1),
    draft: async () => { await perform(() => wait(520)); return JSON.parse(localStorage.getItem(DRAFT) || 'null'); },
    pause: milliseconds => perform(() => wait(milliseconds)),
  };
}
