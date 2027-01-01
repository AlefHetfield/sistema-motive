// Abre o Buscador de Matrículas em um navegador simulado, com a busca de verdade da API sobre registros inventados.
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createMatriculaSearch } from '../../api/matriculaSearch.js';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
const PAGE = 'const page=()=>globalThis.__matriculaFixture;';
const STUBS = {
  AuthContext: `${PAGE}export const useAuth=()=>({user:page().user});`,
  sonner: `${PAGE}const add=type=>message=>{page().toasts.push({type,message});};export const toast=Object.assign(add("message"),{success:add("success"),error:add("error")});`,
  'hooks/useMobileLayout': `${PAGE}export default ()=>page().mobile;`,
  'services/api': `${PAGE}export const fetchMatriculaMetadata=signal=>page().metadata(signal);export const fetchMatriculaPlan=(filters,signal)=>page().plan(filters,signal);`,
};

let bundle;
const pageBundle = () => {
  bundle ??= build({
    absWorkingDir: frontend, entryPoints: ['src/pages/MatriculaSearch.jsx'], bundle: true, write: false,
    platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' },
    plugins: [{ name: 'matricula-page-fixtures', setup(builder) {
      builder.onResolve({ filter: new RegExp(`(?:^|/)(?:${Object.keys(STUBS).join('|')})(?:\\.js)?$`) }, args => ({ path: Object.keys(STUBS).find(name => args.path.replace(/\.js$/, '').endsWith(name)), namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: STUBS[path], resolveDir: frontend }));
    } }],
  }).then(output => output.outputFiles[0].text);
  return bundle;
};

export const COLUMNS = ['matricula', 'indicadorFiscal', 'tipoImovel', 'endereco', 'numero', 'lote', 'quadra', 'bairro', 'cidade', 'imovel'];
const record = (matricula, endereco, numero, lote, quadra, bairro = 'JARDIM EXEMPLO', cidade = 'Sumaré') => [matricula, '', 'Urbano', endereco, numero, lote, quadra, bairro, cidade, 'Lote'];
// Quadra 1: de um lado a Rua Modelo, com lotes ainda no nome de planta (Rua 07); do outro, a Avenida Fictícia.
export const RECORDS = [
  record('1001', 'Rua Modelo', '100', '01', '1'), record('1002', 'Rua 07', '', '02', '1'), record('1003', 'Rua Modelo', '120', '03', '1'), record('1004', 'Rua 07', '', '04', '1'),
  record('1005', 'Rua Modelo', '140', '05', '1'), record('0', 'Rua Modelo', '', '06', '1'), record('1007', 'Rua Modelo', '', '07', '1'), record('91007', 'Rua Modelo', '', '07', '1'),
  ...Array.from({ length: 6 }, (_, index) => record(`11${10 + index}`, 'Avenida Fictícia', index ? '' : '55', String(8 + index).padStart(2, '0'), '1')),
  record('2001', 'RUA RUA DOS TACHOS', '12', '01', 'A', 'VILA INVENTADA'), record('2002', 'Rua dos Tachos', '12', '02', 'A', 'VILA INVENTADA'),
  // Um bairro com quadras demais para desenhar, e um homônimo na outra cidade.
  ...Array.from({ length: 14 }, (_, index) => record(`30${10 + index}`, 'Rua das Peras', '', '01', index < 12 ? String(index + 1) : ['B', 'AA'][index - 12], 'PARQUE INVENTADO')),
  ...Array.from({ length: 4 }, (_, index) => record(`40${10 + index}`, 'Rua das Peras', '', String(index + 1), 'Z', 'PARQUE INVENTADO', 'Hortolândia')),
  record('5001', 'Estrada Sem Quadra', '9', '', '', '', 'Sumaré'),
];

export async function openMatriculas({ url = '/matriculas', mobile = false, user = { id: 1, role: 'CORRETOR' }, storage = {}, session = {}, metadataFails = false } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:5173/matriculas', pretendToBeVisual: true });
  const descriptors = new Map();
  const define = (name, value) => {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  };
  const service = createMatriculaSearch({ source: 'inventada.xlsx', columns: COLUMNS, records: RECORDS });
  const page = {
    user, mobile, toasts: [], asked: [], copied: null, metadataFails, failure: '', hold: null,
    async metadata() { if (page.metadataFails) throw new Error('fora do ar'); return structuredClone(service.metadata); },
    async plan(filters) {
      page.asked.push(filters);
      if (page.failure) throw new Error(page.failure);
      const answer = structuredClone(service.plan(filters));
      if (page.hold) await page.hold;
      return answer;
    },
  };
  Object.defineProperty(dom.window.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { if (page.copyFails) throw new Error('negado'); page.copied = text; } } });
  for (const [name, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, FormData: dom.window.FormData,
    Element: dom.window.Element, Node: dom.window.Node, Event: dom.window.Event, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window), requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
    IS_REACT_ACT_ENVIRONMENT: true, __matriculaFixture: page,
  })) define(name, value);
  Object.entries(storage).forEach(([key, value]) => localStorage.setItem(key, value));
  Object.entries(session).forEach(([key, value]) => sessionStorage.setItem(key, value));

  const perform = async action => act(async () => { await action(); for (let i = 0; i < 6; i += 1) await flush(); });
  const bundlePath = fileURLToPath(new URL(`../.verify-matriculas-${randomUUID()}.mjs`, import.meta.url));
  let root, navigate, location;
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
    const { default: MatriculaSearch } = await import(pathToFileURL(bundlePath).href);
    const { MemoryRouter, useLocation, useNavigate } = await import('react-router-dom');
    const { createRoot } = await import('react-dom/client');
    const Spy = () => { navigate = useNavigate(); location = useLocation(); return null; };
    await perform(() => { root = createRoot(document.getElementById('root')); root.render(React.createElement(MemoryRouter, { initialEntries: [url] }, React.createElement(Spy), React.createElement(MatriculaSearch))); });
  } catch (problem) { await close(); throw problem; }

  const all = (selector, within = document) => [...within.querySelectorAll(selector)];
  const clean = text => text.replaceAll('\u00a0', ' ').replace(/\s+/g, ' ').trim();
  const button = label => all('button').filter(element => clean(element.textContent) === label || element.getAttribute('aria-label') === label).at(-1);
  const input = () => document.querySelector('[role="combobox"]');
  const key = value => perform(() => { input().dispatchEvent(new window.KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true })); });
  const type = text => perform(() => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input(), text);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
  const click = target => perform(() => {
    const element = typeof target === 'string' ? button(target) : target;
    if (!element) throw new Error(`Não encontrei na tela: ${target}`);
    element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  const submit = () => perform(() => { document.querySelector('form[role="search"]').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  const lots = (selector = '.lot') => all(`button${selector}`);
  return {
    page, all, click, type, key, submit, perform, close, button, toasts: page.toasts,
    text: () => clean(document.body.textContent),
    heading: () => clean(document.querySelector('h2')?.textContent || ''),
    url: () => decodeURIComponent(location.search.replaceAll('+', ' ')),
    back: () => perform(() => navigate(-1)),
    go: to => perform(() => navigate(to)),
    search: async text => { await type(text); await submit(); },
    options: () => all('[role="option"]').map(element => clean(element.textContent)),
    chips: () => all('button[title="Tirar da busca"]').map(element => clean(element.textContent)),
    lots: selector => lots(selector).map(element => element.querySelector('b').textContent),
    openLot: label => click(lots().find(element => element.querySelector('b').textContent === label)),
    /** A ficha aberta: { title, text }, ou nulo. */
    card: () => { const title = document.querySelector('#matricula-title'); return title && { title: clean(title.textContent), text: clean(title.closest('aside, [role="dialog"]').textContent), drawer: Boolean(title.closest('[role="dialog"]')) }; },
  };
}
