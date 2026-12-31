// A lista de opções do sistema dentro de um painel (filtros): abre por cima dele, sem ser cortada, e fecha sozinha.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

const dom = new JSDOM('<!doctype html><html><body><button id="anchor">Filtros</button><div id="root"></div></body></html>', { url: 'http://localhost:5173/clients', pretendToBeVisual: true });
const { window } = dom;
for (const [name, value] of Object.entries({ window, document: window.document, navigator: window.navigator, HTMLElement: window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true })) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}
Object.assign(window, { innerWidth: 1000, innerHeight: 800 });
window.HTMLElement.prototype.scrollIntoView = () => {};
// Medidas: o campo fica onde o teste disser; a lista tem 300 × 500.
let field = { left: 100, top: 200, width: 200, height: 40 };
window.HTMLElement.prototype.getBoundingClientRect = function getRect() {
  const { left, top, width, height } = this.getAttribute('role') === 'listbox' ? { left: 0, top: 0, width: 300, height: 500 } : field;
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top };
};
// O painel tem 480 de largura, mas aparece menor (as medidas acima) enquanto a animação de abertura não termina.
Object.defineProperty(window.HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return this.hasAttribute('data-popover') ? 480 : 0; } });

const frontend = fileURLToPath(new URL('../', import.meta.url));
const bundlePath = fileURLToPath(new URL(`../.verify-fancy-select-${randomUUID()}.mjs`, import.meta.url));
const result = await build({ absWorkingDir: frontend, stdin: { contents: "export { default as FancySelect } from './src/components/FancySelect'; export { default as Popover } from './src/components/ui/Popover';", resolveDir: frontend, loader: 'js' }, bundle: true, write: false, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic' });
await writeFile(bundlePath, result.outputFiles[0].text);
const { FancySelect, Popover } = await import(pathToFileURL(bundlePath).href);
await unlink(bundlePath);
const { createRoot } = await import('react-dom/client');

const OPTIONS = [{ value: '', label: 'Qualquer', muted: true }, { value: 'a', label: 'Aprovado', group: 'Cadastro' }, { value: 'b', label: 'Baixando FGTS', group: 'FGTS e fichas' }, { value: 'f', label: 'Finalizando', group: 'FGTS e fichas' }];
let root;
let closed;
const open = async (at = field) => {
  if (root) await act(async () => root.unmount());
  field = at;
  closed = 0;
  const anchorRef = { current: document.getElementById('anchor') };
  function Panel() {
    const [value, setValue] = React.useState('');
    return React.createElement(Popover, { anchorRef, label: 'Filtros', onClose: () => { closed += 1; } }, React.createElement(FancySelect, { floating: true, ariaLabel: 'Etapa', options: OPTIONS, value, onChange: setValue }));
  }
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(React.createElement(Panel)));
  await act(async () => trigger().click());
};
const trigger = () => document.querySelector('.ui-select-trigger');
const list = () => document.querySelector('[role="listbox"]');
const option = label => [...document.querySelectorAll('[role="option"]')].find(item => item.textContent === label);
const fire = (target, event) => act(async () => { target.dispatchEvent(event); });
const key = name => new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
after(async () => { await act(async () => root?.unmount()); window.close(); });

test('abre embaixo do campo, presa à tela, com as opções separadas por grupo', async () => {
  await open();
  assert.deepEqual([list().style.position, list().style.left, list().style.top, list().style.minWidth], ['fixed', '100px', '246px', '200px']);
  assert.deepEqual([...list().querySelectorAll('[role="group"]')].map(group => [group.getAttribute('aria-label'), group.querySelectorAll('[role="option"]').length]), [['Cadastro', 1], ['FGTS e fichas', 2]]);
  assert.equal(option('Qualquer').closest('[role="group"]'), null);
});

test('sem espaço embaixo, abre para cima; perto da borda, não passa da tela', async () => {
  await open({ left: 780, top: 600, width: 200, height: 40 });
  assert.deepEqual([list().style.left, list().style.bottom, list().style.top], ['692px', '206px', '']);
});

test('o painel é posto na tela pelo tamanho final, não pelo do começo da animação', async () => {
  await open({ left: 780, top: 200, width: 200, height: 40 });
  assert.equal(document.querySelector('[data-popover]').style.left, '512px');
});

test('escolher fecha só a lista e devolve o foco ao campo', async () => {
  await open();
  option('Baixando FGTS').focus();
  await act(async () => option('Baixando FGTS').click());
  assert.equal(list(), null);
  assert.equal(trigger().textContent, 'Baixando FGTS');
  assert.ok(document.activeElement === trigger());
  assert.equal(closed, 0);
});

test('Esc fecha primeiro a lista e depois o painel', async () => {
  await open();
  option('Aprovado').focus();
  await fire(option('Aprovado'), key('Escape'));
  assert.deepEqual([Boolean(list()), closed, document.activeElement === trigger()], [false, 0, true]);
  await fire(trigger(), key('Escape'));
  assert.equal(closed, 1);
});

test('rolar as opções mantém a lista; rolar o painel a fecha', async () => {
  await open();
  await fire(list().firstElementChild, new window.Event('scroll'));
  assert.ok(list());
  await fire(document.querySelector('[data-popover]'), new window.Event('scroll'));
  assert.deepEqual([Boolean(list()), closed], [false, 0]);
});
