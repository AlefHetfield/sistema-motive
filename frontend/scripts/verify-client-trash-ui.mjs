import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { after, afterEach, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:5173/clients', pretendToBeVisual: true });
const server = {};
const toasts = [];
for (const [name, value] of Object.entries({
  window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement,
  IS_REACT_ACT_ENVIRONMENT: true, __trashServer: server, __trashToasts: toasts,
})) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });

const frontend = fileURLToPath(new URL('../', import.meta.url));
const bundlePath = fileURLToPath(new URL(`../.verify-client-trash-${randomUUID()}.mjs`, import.meta.url));
const output = await build({
  absWorkingDir: frontend, bundle: true, write: false, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic',
  stdin: { resolveDir: frontend, loader: 'jsx', contents: "export { default as ClientTrashModal } from './src/components/ClientTrashModal.jsx'; export { moveClientToTrash } from './src/utils/clientTrash.js';" },
  plugins: [{ name: 'fixtures', setup(builder) {
    builder.onResolve({ filter: /\/services\/api$/ }, () => ({ path: 'api', namespace: 'fixture' }));
    builder.onResolve({ filter: /^sonner$/ }, () => ({ path: 'sonner', namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: path === 'api'
      ? ['fetchTrashedClients', 'restoreClient', 'deleteClient', 'purgeClient'].map(name => `export const ${name} = (...args) => globalThis.__trashServer.${name}(...args);`).join('\n')
      : "const add = type => (message, options = {}) => globalThis.__trashToasts.push({ type, message, ...options }); export const toast = { success: add('success'), error: add('error') };" }));
  } }],
});
await writeFile(bundlePath, output.outputFiles[0].text);
const { ClientTrashModal, moveClientToTrash } = await import(pathToFileURL(bundlePath).href);
const { createRoot } = await import('react-dom/client');

const marina = { id: 7, nome: 'Marina Alves', status: 'Aprovado', corretor: 'Paulo', imovel: 'Casa 18', excluidoEm: new Date(Date.now() - 2 * 86400000).toISOString(), excluidoPor: 'Ana', apagaEm: new Date(Date.now() + 88 * 86400000 - 60000).toISOString(), contratos: 2, simulacoes: 1 };
const rafael = { id: 8, nome: 'Rafael Costa', status: 'Inconforme', corretor: null, imovel: null, excluidoEm: new Date().toISOString(), excluidoPor: 'Beto', apagaEm: new Date(Date.now() - 60000).toISOString(), contratos: 0, simulacoes: 0 };
let root;
let changes;
const open = async (props = {}) => {
  changes = 0;
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => { root.render(React.createElement(ClientTrashModal, { onClose() {}, onChange: () => { changes += 1; }, ...props })); });
};
const text = () => document.body.textContent;
const click = async label => {
  const button = [...document.querySelectorAll('button')].find(item => (item.getAttribute('aria-label') || item.textContent).includes(label));
  assert.ok(button, `Botão "${label}" não encontrado`);
  await act(async () => { button.click(); });
};
afterEach(async () => { if (root) await act(async () => root.unmount()); root = null; document.body.innerHTML = ''; toasts.length = 0; });
after(async () => { await unlink(bundlePath).catch(() => {}); dom.window.close(); });

test('mostra quem excluiu, quando e o que volta junto', async () => {
  server.fetchTrashedClients = async () => [rafael, marina];
  await open();
  assert.match(text(), /Marina Alves/);
  assert.match(text(), /Excluído por Ana há 2 dias/);
  assert.match(text(), /2 contratos/);
  assert.match(text(), /1 simulação/);
  assert.match(text(), /Excluído por Beto agora/);
  assert.match(text(), /Será apagado em 88 dias/);
  assert.match(text(), /Será apagado na próxima madrugada/);
});

test('restaurar tira da lixeira e atualiza a lista de clientes', async () => {
  const restored = [];
  server.fetchTrashedClients = async () => [marina, rafael];
  server.restoreClient = async id => { restored.push(id); };
  await open();
  await click('Restaurar Marina Alves');
  assert.deepEqual(restored, [7]);
  assert.doesNotMatch(text(), /Marina Alves/);
  assert.match(text(), /Rafael Costa/);
  assert.equal(changes, 1);
  assert.equal(toasts[0].type, 'success');
});

test('falha ao restaurar mantém o cliente e avisa', async () => {
  server.fetchTrashedClients = async () => [marina];
  server.restoreClient = async () => { throw new Error('Sem conexão.'); };
  await open();
  await click('Restaurar Marina Alves');
  assert.match(text(), /Marina Alves/);
  assert.equal(changes, 0);
  assert.equal(toasts[0].type, 'error');
});

test('lixeira vazia e falha ao abrir são explicadas, com nova tentativa', async () => {
  server.fetchTrashedClients = async () => { throw new Error('Sem conexão.'); };
  await open();
  assert.match(text(), /Não foi possível abrir a lixeira/);
  server.fetchTrashedClients = async () => [];
  await click('Tentar novamente');
  assert.match(text(), /A lixeira está vazia/);
});

test('excluir oferece Desfazer, que restaura o cliente', async () => {
  const calls = [];
  server.deleteClient = async id => { calls.push(['excluir', id]); };
  server.restoreClient = async id => { calls.push(['restaurar', id]); };
  let updates = 0;
  await moveClientToTrash(marina, () => { updates += 1; });
  assert.deepEqual(calls, [['excluir', 7]]);
  assert.equal(updates, 1);
  assert.match(toasts[0].message, /Marina Alves foi para a lixeira/);
  assert.equal(toasts[0].action.label, 'Desfazer');
  await toasts[0].action.onClick();
  assert.deepEqual(calls[1], ['restaurar', 7]);
  assert.equal(updates, 2);
});

test('falha ao excluir avisa e não atualiza a lista', async () => {
  server.deleteClient = async () => { throw new Error('Sem conexão.'); };
  let updates = 0;
  await moveClientToTrash(marina, () => { updates += 1; });
  assert.equal(updates, 0);
  assert.equal(toasts[0].type, 'error');
});

const hasButton = label => [...document.querySelectorAll('button')].some(item => (item.getAttribute('aria-label') || item.textContent).includes(label));

test('apagar de vez pede confirmação, avisa que não tem volta e tira da lista', async () => {
  const purged = [];
  server.fetchTrashedClients = async () => [marina, rafael];
  server.purgeClient = async id => { purged.push(id); };
  await open({ canPurge: true });
  await click('Apagar Marina Alves de vez');
  assert.deepEqual(purged, []);
  assert.match(text(), /2 contratos e 1 simulação/);
  assert.match(text(), /não pode ser desfeita/);
  await click('Apagar de vez');
  assert.deepEqual(purged, [7]);
  assert.equal(hasButton('Restaurar Marina Alves'), false);
  assert.equal(hasButton('Restaurar Rafael Costa'), true);
  assert.equal(toasts[0].type, 'success');
});

test('falha ao apagar de vez mantém o cliente e avisa', async () => {
  server.fetchTrashedClients = async () => [marina];
  server.purgeClient = async () => { throw new Error('Sem conexão.'); };
  await open({ canPurge: true });
  await click('Apagar Marina Alves de vez');
  await click('Apagar de vez');
  assert.equal(hasButton('Restaurar Marina Alves'), true);
  assert.equal(toasts[0].type, 'error');
});

test('quem não é administrador só restaura', async () => {
  server.fetchTrashedClients = async () => [marina];
  await open();
  assert.equal(hasButton('Restaurar Marina Alves'), true);
  assert.equal(hasButton('Apagar'), false);
});
