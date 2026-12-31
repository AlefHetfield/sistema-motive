// Topo verde das telas de trabalho: abas (botão ou link), contagem e escolha de visualização.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { MemoryRouter } from 'react-router-dom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:5173/tasks' });
for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true })) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}
const frontend = fileURLToPath(new URL('../', import.meta.url));
const bundlePath = fileURLToPath(new URL(`../.verify-band-${randomUUID()}.mjs`, import.meta.url));
const result = await build({ absWorkingDir: frontend, entryPoints: ['src/components/ui/Band.jsx'], bundle: true, write: false, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' } });
await writeFile(bundlePath, result.outputFiles[0].text);
const { default: Band, BandSteps, BandTabs, BandTitle, BandToggle } = await import(pathToFileURL(bundlePath).href);
await unlink(bundlePath);
const { createRoot } = await import('react-dom/client');
let root;
const render = async node => {
  if (root) await act(async () => root.unmount());
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(React.createElement(MemoryRouter, null, React.createElement(Band, null, node))));
};
after(async () => { await act(async () => root?.unmount()); dom.window.close(); });

const tabs = [{ value: 'day', label: 'Meu dia', count: 3 }, { value: 'mine', label: 'Minhas', count: 0 }, { value: 'done', label: 'Concluídas' }];

test('abas de botão dizem qual está aberta e avisam só quando a aba muda', async () => {
  const chosen = [];
  await render(React.createElement(BandTabs, { label: 'Tarefas', tabs, value: 'mine', onChange: value => chosen.push(value) }));
  const buttons = [...document.querySelectorAll('.process-band [role="tablist"][aria-label="Tarefas"] [role="tab"]')];
  assert.deepEqual(buttons.map(button => button.getAttribute('aria-selected')), ['false', 'true', 'false']);
  await act(async () => buttons[1].click());
  await act(async () => buttons[2].click());
  assert.deepEqual(chosen, ['done']);
});

test('a contagem aparece quando existe e some quando não foi informada', async () => {
  await render(React.createElement(BandTabs, { label: 'Tarefas', tabs, value: 'day', onChange() {} }));
  assert.deepEqual([...document.querySelectorAll('[role="tab"]')].map(tab => tab.textContent), ['Meu dia 3', 'Minhas 0', 'Concluídas']);
});

test('abas com endereço são links e a página aberta fica marcada', async () => {
  await render(React.createElement(BandTabs, { label: 'Áreas de imóveis', value: 'map', tabs: [{ value: 'map', label: 'Mapa', to: '/properties-map', id: 'properties-tab-map' }, { value: 'captacao', label: 'Captação', to: '/properties-map?tab=captacao' }] }));
  const links = [...document.querySelectorAll('nav[aria-label="Áreas de imóveis"] a')];
  assert.deepEqual(links.map(link => link.textContent), ['Mapa', 'Captação']);
  assert.deepEqual(links.map(link => link.getAttribute('aria-current')), ['page', null]);
  assert.equal(links[0].id, 'properties-tab-map');
  assert.equal(document.querySelector('[role="tab"]'), null);
});

test('a visualização escolhida fica pressionada e tem nome mesmo quando só o ícone aparece', async () => {
  const chosen = [];
  await render(React.createElement(BandToggle, { label: 'Modo de visualização', value: 'list', shortLabels: true, onChange: value => chosen.push(value), options: [{ value: 'list', label: 'Lista', icon: () => null }, { value: 'grid', label: 'Grade', icon: () => null }] }));
  const buttons = [...document.querySelectorAll('[role="group"][aria-label="Modo de visualização"] button')];
  assert.deepEqual(buttons.map(button => [button.textContent, button.getAttribute('aria-pressed')]), [['Lista', 'true'], ['Grade', 'false']]);
  await act(async () => buttons[1].click());
  assert.deepEqual(chosen, ['grid']);
});

test('o título na faixa é o título da página quando recebe o id, e só visual quando a página já tem o seu', async () => {
  await render(React.createElement(BandTitle, { id: 'page-title', title: 'Recibos', description: 'Gere recibos em PDF.' }));
  assert.equal(document.querySelector('h1#page-title').textContent, 'Recibos');
  assert.match(document.querySelector('.process-band').textContent, /Gere recibos em PDF\./);
  await render(React.createElement(BandTitle, { title: 'Editor de PDF' }));
  assert.equal(document.querySelector('h1'), null);
  assert.equal(document.querySelector('.process-band [aria-hidden="true"]').textContent, 'Editor de PDF');
});

test('aba indisponível explica o motivo e não troca', async () => {
  const chosen = [];
  await render(React.createElement(BandTabs, { label: 'Modalidade', value: 'SBPE', onChange: value => chosen.push(value), tabs: [{ value: 'SBPE', label: 'SBPE' }, { value: 'MCMV', label: 'MCMV', disabled: true, title: 'Disponível só na CAIXA' }] }));
  const blocked = document.querySelectorAll('[role="tab"]')[1];
  assert.equal(blocked.disabled, true);
  assert.equal(blocked.title, 'Disponível só na CAIXA');
  await act(async () => blocked.click());
  assert.deepEqual(chosen, []);
});

test('etapas: a atual fica marcada, as já alcançadas abrem e as futuras ficam bloqueadas', async () => {
  const chosen = [];
  await render(React.createElement(BandSteps, { label: 'Etapas do contrato', steps: ['Origem', 'Partes', 'Imóvel', 'Revisão'], current: 1, furthest: 2, helpId: 'ajuda', onChange: index => chosen.push(index) }));
  const steps = [...document.querySelectorAll('nav[aria-label="Etapas do contrato"] button')];
  assert.deepEqual(steps.map(step => step.getAttribute('aria-current')), [null, 'step', null, null]);
  assert.deepEqual(steps.map(step => step.disabled), [false, false, false, true]);
  assert.equal(steps[3].getAttribute('aria-describedby'), 'ajuda');
  await act(async () => steps[3].click());
  await act(async () => steps[0].click());
  assert.deepEqual(chosen, [0]);
});
