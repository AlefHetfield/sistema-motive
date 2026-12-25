// Desfazer e refazer os ajustes de uma foto, e a divisão das fotos em grupos que o celular aceita compartilhar.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_HISTORY, recordChange, redoChange, undoChange } from '../src/utils/settingsHistory.js';
import { shareBatches, shareLimits } from '../src/utils/photoShare.js';
import { FIT_VIEW, clampView, zoomAt } from '../src/utils/stageZoom.js';

test('desfazer volta passo a passo, e refazer devolve', () => {
  let history = recordChange(EMPTY_HISTORY, 'a', { tag: 'sky', at: 0 });
  history = recordChange(history, 'b', { tag: 'wb', at: 100 });
  let step = undoChange(history, 'c');
  assert.equal(step.settings, 'b');
  step = undoChange(step.history, step.settings);
  assert.equal(step.settings, 'a');
  assert.equal(undoChange(step.history, step.settings), null, 'nada mais para desfazer');
  step = redoChange(step.history, step.settings);
  assert.equal(step.settings, 'b');
  step = redoChange(step.history, step.settings);
  assert.equal(step.settings, 'c');
  assert.equal(redoChange(step.history, step.settings), null);
});

test('arrastar um controle é um passo só; mudar depois de desfazer descarta o que seria refeito', () => {
  let history = recordChange(EMPTY_HISTORY, 0, { tag: 'exp', at: 0 });
  history = recordChange(history, 1, { tag: 'exp', at: 300 });
  history = recordChange(history, 2, { tag: 'exp', at: 900 });
  assert.equal(undoChange(history, 3).settings, 0, 'mudanças seguidas no mesmo controle contam como uma');
  history = recordChange(history, 3, { tag: 'exp', at: 5000 });
  assert.equal(undoChange(history, 4).settings, 3, 'depois de uma pausa, é outro passo');
  const undone = undoChange(history, 4);
  const changed = recordChange(undone.history, undone.settings, { tag: 'exp', at: 5100 });
  assert.equal(undoChange(changed, 9).settings, 3, 'depois de desfazer, a mudança não se junta à de antes');
  assert.equal(redoChange(changed, 9), null);
  let long = EMPTY_HISTORY;
  for (let i = 0; i < 80; i += 1) long = recordChange(long, i, { tag: `t${i}`, at: i });
  assert.equal(long.past.length, 50);
});

test('compartilhar: grupos dentro do limite de quantidade e de tamanho, na ordem', () => {
  const files = Array.from({ length: 23 }, (_, index) => ({ name: index, size: 1 }));
  assert.deepEqual(shareBatches(files, { maxFiles: 10, maxBytes: 100 }).map(batch => batch.length), [10, 10, 3]);
  assert.deepEqual(shareBatches(files, { maxFiles: Infinity, maxBytes: Infinity }).map(batch => batch.length), [23]);
  const heavy = [30, 30, 5, 60, 5].map((size, name) => ({ name, size }));
  assert.deepEqual(shareBatches(heavy, { maxFiles: 10, maxBytes: 50 }).map(batch => batch.map(file => file.name)), [[0], [1, 2], [3], [4]],
    'foto maior que o limite vai sozinha');
  assert.deepEqual(shareBatches([], { maxFiles: 10, maxBytes: 50 }), []);
  assert.equal(shareLimits({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0)' }).maxFiles, Infinity);
  assert.equal(shareLimits({ userAgent: 'Mozilla/5.0 (Macintosh)', maxTouchPoints: 5 }).maxFiles, Infinity, 'iPad se apresenta como Mac');
  assert.equal(shareLimits({ userAgent: 'Mozilla/5.0 (Linux; Android 16)', maxTouchPoints: 5 }).maxFiles, 10);
});

test('zoom: o ponto apontado fica parado, e a foto não se solta das bordas', () => {
  const box = { width: 800, height: 600 };
  const view = zoomAt(FIT_VIEW, 2, { x: 100, y: -50 }, box, 4 / 3);
  assert.deepEqual(view, { zoom: 2, x: -100, y: 50 });
  assert.deepEqual(zoomAt(view, 1, { x: 300, y: 0 }, box, 4 / 3), FIT_VIEW, 'de volta ao tamanho normal, centralizada');
  assert.equal(zoomAt(FIT_VIEW, 99, { x: 0, y: 0 }, box, 4 / 3).zoom, 4);
  assert.deepEqual(clampView({ zoom: 2, x: 9999, y: -9999 }, box, 4 / 3), { zoom: 2, x: 400, y: -300 });
  assert.equal(clampView({ zoom: 1.5, x: 500, y: 0 }, box, 0.5).x, 0, 'foto em pé que ainda cabe na largura não anda de lado');
});
