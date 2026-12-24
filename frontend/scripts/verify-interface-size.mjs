// Tamanho da interface: automático (compacto em telas pequenas), compacto ou confortável.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import config from '../tailwind.config.js';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:5173/', runScripts: 'outside-only' });
const { window } = dom;
let viewport = { width: 1920, height: 950 };
const listeners = new Set();
// Entende só o que a regra usa: listas de (min/max-width/height) separadas por vírgula.
const matches = query => query.split(',').some(part => [...part.matchAll(/\((min|max)-(width|height): *([\d.]+)px\)/g)]
  .every(([, bound, side, value]) => bound === 'min' ? viewport[side] >= Number(value) : viewport[side] <= Number(value)));
window.matchMedia = query => ({ get matches() { return matches(query); }, addEventListener: (_, listener) => listeners.add(listener), removeEventListener: (_, listener) => listeners.delete(listener) });
Object.assign(globalThis, { window, document: window.document });
const { INTERFACE_SIZE_KEY, getInterfaceSize, setInterfaceSize, startInterfaceSize, subscribeInterfaceSize } = await import('../src/utils/interfaceSize.js');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const bootstrap = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]).find(code => code.includes(INTERFACE_SIZE_KEY));
const density = () => document.documentElement.dataset.density;
const resize = (width, height) => { viewport = { width, height }; listeners.forEach(listener => listener()); };

beforeEach(() => { window.localStorage.clear(); resize(1920, 950); setInterfaceSize('auto'); });

test('automático: compacto em notebook, normal em monitor grande, e nunca no celular', () => {
  startInterfaceSize();
  for (const [width, height, expected] of [[1280, 600, 'compact'], [1366, 640, 'compact'], [1536, 730, 'compact'], [1920, 950, 'comfortable'], [1440, 790, 'comfortable'], [390, 844, 'comfortable'], [844, 390, 'comfortable']]) {
    resize(width, height);
    assert.equal(density(), expected, `${width}x${height}`);
  }
});

test('a escolha da pessoa vale acima do automático e fica guardada', () => {
  startInterfaceSize();
  let notices = 0;
  const stop = subscribeInterfaceSize(() => { notices += 1; });
  setInterfaceSize('compact');
  assert.deepEqual([density(), window.localStorage.getItem(INTERFACE_SIZE_KEY), getInterfaceSize()], ['compact', 'compact', 'compact']);
  assert.ok(notices > 0);
  stop();
  resize(1280, 600);
  setInterfaceSize('comfortable');
  assert.equal(density(), 'comfortable');
});

test('antes do React a página já abre no tamanho certo, igual ao resto do sistema', () => {
  assert.ok(bootstrap, 'O index.html aplica o tamanho antes de desenhar');
  startInterfaceSize();
  for (const [width, height] of [[1280, 600], [1536, 730], [1920, 950], [390, 844]]) for (const saved of [null, 'compact', 'comfortable', 'estragado']) {
    if (saved) window.localStorage.setItem(INTERFACE_SIZE_KEY, saved); else window.localStorage.removeItem(INTERFACE_SIZE_KEY);
    viewport = { width, height };
    delete document.documentElement.dataset.density;
    window.eval(bootstrap);
    const early = density();
    setInterfaceSize(saved);
    assert.equal(early, density(), `${width}x${height} ${saved}`);
  }
});

test('compacto reduz a base só no computador, e a letra pequena não passa de 11 px', async () => {
  const css = (await postcss([tailwindcss({ ...config, content: [{ raw: '<p class="text-xs compact:hidden lg:h-[76px] compact:h-[52px]">' }] })])
    .process(await readFile(new URL('../src/index.css', import.meta.url), 'utf8'), { from: fileURLToPath(new URL('../src/index.css', import.meta.url)) })).css.replace(/\s+/g, ' ');
  assert.match(css, /@media \(min-width: 1024px\) \{ html\[data-density="compact"\] \{ font-size: 87\.5%/);
  assert.match(css, /html\[data-density="compact"\] :is\(\.text-\\\[9px\\\], \.text-\\\[10px\\\]\) \{ font-size: 11px/, 'medidas fixas de 9 e 10 px também sobem para 11');
  assert.match(css, /\.text-xs \{ font-size: max\(11px, 0\.75rem\)/);
  assert.match(css, /@media \(min-width: 1024px\) \{[^@]*html\[data-density="compact"\] \.compact\\:h-\\\[52px\\\]/);
});
