// Campo de município do Simulador, com os toques do celular: o campo perde o foco ao fechar o teclado ou ao tocar na lista,
// e mesmo assim a cidade tem de ser escolhida.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const dom = new JSDOM('<!doctype html><div id="root"></div><button id="fora">Fora</button>', { url: 'http://localhost/' });
const { window } = dom;
for (const name of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent']) globalThis[name] = name === 'window' ? window : window[name];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { default: React, act } = await import('react');
const { createRoot } = await import('react-dom/client');

const output = await build({
  absWorkingDir: frontend, bundle: true, write: false, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic',
  stdin: { contents: 'export { default } from "./src/components/simulator/CityField.jsx"; export { MUNICIPAL_LIMITS } from "./src/data/municipalLimits.js";', resolveDir: frontend },
});
const file = `${frontend}.verify-city-${randomUUID()}.mjs`;
await writeFile(file, output.outputFiles[0].text);
let CityField, MUNICIPAL_LIMITS;
try { ({ default: CityField, MUNICIPAL_LIMITS } = await import(pathToFileURL(file))); } finally { await unlink(file); }

const scene = (name, run) => test(name, async () => {
  const root = createRoot(window.document.getElementById('root'));
  const changes = [];
  function Page() {
    const [form, setForm] = React.useState({ uf: '', municipality: '' });
    const limit = MUNICIPAL_LIMITS[form.uf]?.find(([city]) => city === form.municipality)?.[1];
    return React.createElement(CityField, { id: 'cidade', city: form.municipality ? { uf: form.uf, name: form.municipality, limit } : null, onChange: change => { changes.push(change); setForm(change); } });
  }
  await act(async () => root.render(React.createElement(Page)));
  const input = window.document.getElementById('cidade'), outside = window.document.getElementById('fora');
  const fire = (target, type, init = {}) => act(async () => { target.dispatchEvent(Object.assign(new window.MouseEvent(type, { bubbles: true, cancelable: true }), init)); });
  const view = {
    input, outside, changes,
    options: () => [...window.document.querySelectorAll('[role="option"]')].map(item => item.firstChild.textContent),
    isOpen: () => input.getAttribute('aria-expanded') === 'true',
    // Toque em um elemento que recebe foco, como o campo.
    tap: async target => { await fire(target, 'pointerdown', { pointerType: 'touch' }); await act(async () => target.focus()); await fire(target, 'click'); },
    // Na lista. `blurFirst`: o campo sai de foco antes do clique.
    choose: async (text, { blurFirst = false } = {}) => {
      const item = [...window.document.querySelectorAll('[role="option"]')].find(option => option.textContent.startsWith(text));
      assert.ok(item, `"${text}" na lista`);
      await fire(item, 'pointerdown', { pointerType: 'touch' });
      if (blurFirst) await view.closeKeyboard();
      assert.ok(item.isConnected, 'a lista continua aberta até o clique');
      await fire(item, 'click');
    },
    closeKeyboard: () => act(async () => input.blur()),
    type: text => act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, text);
      input.dispatchEvent(new window.Event('input', { bubbles: true }));
    }),
    key: key => act(async () => { input.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); }),
  };
  try { await run(view); } finally { await act(async () => root.unmount()); }
});

scene('tocar e escolher: a cidade entra, a lista fecha e o teclado também', async view => {
  await view.tap(view.input);
  assert.equal(view.options()[0], 'Sumaré, SP', 'a região primeiro');
  await view.choose('Nova Odessa');
  assert.deepEqual(view.changes, [{ uf: 'SP', municipality: 'Nova Odessa' }]);
  assert.equal(view.input.value, 'Nova Odessa, SP');
  assert.equal(view.isOpen(), false);
  assert.notEqual(window.document.activeElement, view.input);
});

scene('o campo perde o foco antes do clique na lista', async view => {
  await view.tap(view.input);
  await view.type('horto');
  await view.choose('Hortolândia', { blurFirst: true });
  assert.equal(view.input.value, 'Hortolândia, SP');
});

scene('fechar o teclado deixa a lista aberta; tocar fora fecha', async view => {
  await view.tap(view.input);
  await view.type('camp');
  await view.closeKeyboard();
  assert.ok(view.isOpen());
  await view.choose('Campinas');
  assert.equal(view.input.value, 'Campinas, SP');

  await view.tap(view.input);
  await view.closeKeyboard();
  await act(async () => { view.outside.dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true })); });
  assert.equal(view.isOpen(), false);
  assert.equal(view.input.value, 'Campinas, SP', 'sair sem escolher mantém a cidade');
});

scene('trocar a cidade: o campo abre vazio, com a atual como dica', async view => {
  await view.tap(view.input);
  await view.choose('Sumaré');
  await view.tap(view.input);
  assert.equal(view.input.value, '');
  assert.equal(view.input.placeholder, 'Sumaré, SP');
  await view.type('paul');
  await view.choose('Paulínia');
  assert.deepEqual(view.changes.at(-1), { uf: 'SP', municipality: 'Paulínia' });
});

scene('teclado: setas e Enter escolhem, Esc mantém, tocar de novo reabre, apagar tira e Tab fecha', async view => {
  await act(async () => view.input.focus());
  await view.key('ArrowDown');
  await view.key('Enter');
  const second = view.input.value;
  assert.deepEqual(view.changes.length, 1);
  assert.equal(window.document.activeElement, view.input, 'com o teclado o foco fica');
  assert.deepEqual([view.input.selectionStart, view.input.selectionEnd], [0, second.length], 'digitar de novo troca o nome');

  await view.tap(view.input);
  assert.ok(view.isOpen(), 'já em foco, o toque reabre');
  await view.key('Escape');
  assert.equal(view.isOpen(), false);
  assert.equal(view.input.value, second);

  await view.key('ArrowDown');
  await view.type('xyz');
  await view.key('Backspace');
  assert.equal(view.changes.length, 1, 'apagar a busca não tira a cidade');
  await view.type('');
  await view.key('Backspace');
  assert.deepEqual(view.changes.at(-1), { uf: '', municipality: '' });

  await act(async () => view.outside.focus());
  assert.equal(view.isOpen(), false);
});
