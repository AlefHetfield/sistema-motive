// Quais fotos vão para o anúncio e em que ordem: sem nada salvo, a ordem da pasta; foto nova entra no fim; foto
// apagada da pasta some sem deixar buraco; e a gravação leva só o último estado, sem perder o que mudou no caminho.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrangePhotos, hidePhoto, movePhoto, sanitizePhotoSelection, selectionOf, showPhoto } from '../src/utils/photoSelection.js';
import { createLatestSaver } from '../src/utils/latestSaver.js';

const files = ['a', 'b', 'c', 'd'].map(id => ({ id, name: `${id}.jpg` }));
const ids = list => list.map(item => item.id ?? item.key);

test('sem nada salvo, vale a ordem da pasta', () => {
  const { listed, hidden, fresh } = arrangePhotos(files, null);
  assert.deepEqual(ids(listed), ['a', 'b', 'c', 'd']);
  assert.deepEqual(hidden, []);
  assert.equal(fresh.size, 0);
});

test('ordem salva, fotos fora do anúncio, foto nova no fim e foto apagada sem buraco', () => {
  const { listed, hidden, fresh } = arrangePhotos(files, { order: ['c', 'apagada', 'a'], hidden: ['b', 'outra'] });
  assert.deepEqual(ids(listed), ['c', 'a', 'd'], 'a foto nova (d) entra no fim');
  assert.deepEqual(ids(hidden), ['b']);
  assert.deepEqual([...fresh], ['d']);
});

test('o que vem de fora é conferido', () => {
  assert.equal(sanitizePhotoSelection(null), null);
  assert.equal(sanitizePhotoSelection([]), null);
  assert.equal(sanitizePhotoSelection({ order: 'a' }), null);
  assert.equal(sanitizePhotoSelection({ order: [], hidden: [] }), null, 'vazia é o mesmo que não ter');
  assert.deepEqual(sanitizePhotoSelection({ order: ['a', 'a', '../x', 3, 'b'], hidden: ['b', 'c'] }), { order: ['a', 'b'], hidden: ['c'] },
    'sem repetir, sem ID inválido, e a mesma foto não fica nos dois lados');
  assert.equal(sanitizePhotoSelection({ order: Array.from({ length: 1500 }, (_, i) => `f${i}`), hidden: [] }).order.length, 1000);
});

const photo = (key, extra = {}) => ({ key, source: 'drive', driveId: key, hidden: false, ...extra });
const strip = [photo('a'), photo('b'), photo('c'), photo('x', { source: 'local', driveId: undefined }), photo('d', { hidden: true })];

test('mover, tirar e devolver uma foto', () => {
  assert.deepEqual(ids(movePhoto(strip, 'c', 'a')), ['c', 'a', 'b', 'x', 'd']);
  assert.deepEqual(ids(movePhoto(strip, 'a', 'c')), ['b', 'c', 'a', 'x', 'd']);
  assert.equal(movePhoto(strip, 'a', 'a'), strip);
  assert.equal(movePhoto(strip, 'a', 'd'), strip, 'foto fora do anúncio não tem lugar na ordem');
  assert.equal(movePhoto(strip, 'd', 'a'), strip);
  assert.equal(movePhoto(strip, 'a', 'nada'), strip);
  const without = hidePhoto(strip, 'a');
  assert.deepEqual(ids(without), ['b', 'c', 'x', 'a', 'd'], 'fora do anúncio vai para depois das que ficam');
  assert.equal(without.find(item => item.key === 'a').hidden, true);
  const back = showPhoto(without, 'd');
  assert.deepEqual(ids(back), ['b', 'c', 'x', 'd', 'a'], 'volta no fim das que estão no anúncio');
  assert.equal(back.find(item => item.key === 'd').hidden, false);
});

test('o que se grava: só fotos do imóvel, e nada quando está na ordem da pasta', () => {
  const folder = ['a', 'b', 'c', 'd'];
  assert.deepEqual(selectionOf(strip, folder), { order: ['a', 'b', 'c'], hidden: ['d'] });
  assert.equal(selectionOf(strip.map(item => ({ ...item, hidden: false })), folder), null);
  assert.deepEqual(selectionOf(movePhoto(strip, 'c', 'a'), folder), { order: ['c', 'a', 'b'], hidden: ['d'] });
});

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('gravação: junta mudanças seguidas e leva só a última de cada imóvel', async () => {
  const sent = [];
  const states = [];
  const saver = createLatestSaver(async (id, value) => { sent.push([id, value]); }, { delay: 10, onState: state => states.push(state) });
  saver.queue('7', 1);
  saver.queue('7', 2);
  await wait(40);
  assert.deepEqual(sent, [['7', 2]]);
  assert.deepEqual(states, ['saving', 'saved']);
  saver.queue('7', 3);
  saver.queue('8', 4);
  await saver.flush();
  assert.deepEqual(sent.slice(1), [['7', 3], ['8', 4]], 'trocar de imóvel não perde a mudança do anterior');
  await saver.flush();
  assert.equal(sent.length, 3, 'nada pendente, nada enviado');
});

test('gravação: o que muda durante o envio vai depois, e o que falhou fica para tentar de novo', async () => {
  const sent = [];
  const states = [];
  let release;
  let fail = false;
  const saver = createLatestSaver((id, value) => {
    sent.push(value);
    if (fail) return Promise.reject(new Error('sem conexão'));
    return new Promise(resolve => { release = resolve; });
  }, { delay: 5, onState: state => states.push(state) });
  saver.queue('7', 'a');
  const first = saver.flush();
  saver.queue('7', 'b');
  release();
  await wait(20);
  release();
  await first;
  assert.deepEqual(sent, ['a', 'b']);
  assert.equal(states.at(-1), 'saved');
  fail = true;
  saver.queue('7', 'c');
  await saver.flush();
  assert.equal(states.at(-1), 'error');
  fail = false;
  const retry = saver.flush();
  release();
  await retry;
  assert.deepEqual(sent, ['a', 'b', 'c', 'c']);
});
