// As regras da mesa do Editor de PDF: cortar, juntar, mover, girar, nomes e tamanhos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as desk from '../src/utils/pdfDesk.js';

const sheet = { width: 595, height: 842 };
const sources = {
  a: { id: 'a', name: 'Extrato.pdf', size: 300 * 1024, sizes: [sheet, sheet, sheet] },
  b: { id: 'b', name: 'RG frente.jpg', size: 2 * 1024 * 1024, sizes: [{ width: 842, height: 595 }] },
};
// "a1 a2|b1": dois arquivos, com as folhas pelo documento e pelo número.
const make = text => text.split('|').map((group, index) => ({ id: `f${index}`, name: '', pages: group.split(' ').map(id => ({ id, source: id[0], number: Number(id[1]), turn: 0 })) }));
const show = files => files.map(file => file.pages.map(page => page.id).join(' ')).join('|');

test('cortar e juntar são o mesmo caminho, de ida e de volta', () => {
  const files = make('a1 a2 a3 b1');
  const cut = desk.cutBefore(files, 'a3');
  assert.equal(show(cut), 'a1 a2|a3 b1');
  assert.equal(cut[0].id, 'f0', 'o arquivo de cima continua o mesmo');
  assert.equal(show(desk.joinUp(cut, cut[1].id)), 'a1 a2 a3 b1');
  assert.equal(show(desk.cutBefore(files, 'a1')), 'a1 a2 a3 b1', 'antes da primeira não há o que cortar');
  assert.equal(desk.joinUp(files, 'f0'), files);
  assert.equal(show(desk.joinAll(make('a1|a2|b1'))), 'a1 a2 b1');
  assert.equal(show(desk.splitBySource(make('a1 b1 a2|a3'))), 'a1 a2 a3|b1');
});

test('mover leva uma ou várias folhas, dentro do arquivo, para outro ou para um novo', () => {
  const files = make('a1 a2 a3|b1');
  assert.equal(show(desk.movePages(files, ['a3'], { before: 'a1' })), 'a3 a1 a2|b1');
  assert.equal(show(desk.movePages(files, ['a1'], { fileId: 'f0' })), 'a2 a3 a1|b1');
  assert.equal(show(desk.movePages(files, ['a1', 'a3'], { before: 'b1' })), 'a2|a1 a3 b1');
  assert.equal(show(desk.movePages(files, ['a1', 'a2'], { before: 'a1' })), 'a1 a2 a3|b1', 'soltar sobre as próprias folhas não muda nada');
  assert.equal(desk.movePages(files, ['a1'], { before: 'a2' }), files, 'sem mudança, sem passo no desfazer');
  assert.equal(show(desk.movePages(files, ['a2'])), 'a1 a3|b1|a2');
  assert.equal(show(desk.movePages(files, ['b1'], { before: 'a2' })), 'a1 b1 a2 a3', 'arquivo que ficou sem folhas some');
});

test('a folha entra do lado em que foi solta', () => {
  const files = make('a1 a2|b1'), rect = { left: 100, width: 100 };
  const at = (over, x) => desk.dropTarget(files, over, x);
  assert.deepEqual(at({ type: 'page', pageId: 'a2', rect }, 120), { before: 'a2' });
  assert.deepEqual(at({ type: 'page', pageId: 'a1', rect }, 180), { before: 'a2' });
  assert.deepEqual(at({ type: 'page', pageId: 'a2', rect }, 180), { fileId: 'f0' });
  assert.deepEqual(at({ type: 'end', fileId: 'f1' }, 0), { fileId: 'f1' });
  assert.deepEqual(at({ type: 'new' }, 0), {});
  assert.equal(at(null, 0), null);
});

test('tirar e girar', () => {
  assert.equal(show(desk.removePages(make('a1 a2|b1'), ['b1', 'a1'])), 'a2');
  const [file] = desk.turnPages(make('a1 b1'), ['b1'], -1);
  assert.deepEqual(file.pages.map(page => page.turn), [0, -1]);
  assert.deepEqual([-1, 0, 3, 4, 5].map(desk.quarterTurns), [3, 0, 3, 0, 1]);
  assert.deepEqual(desk.sheetSize(file.pages[1], sources.b), { width: 595, height: 842 }, 'deitada, girada, fica em pé');
});

test('as folhas novas entram no arquivo escolhido ou no último', () => {
  assert.equal(show(desk.addPages([], make('a1')[0].pages)), 'a1');
  assert.equal(show(desk.addPages(make('a1|a2'), make('b1')[0].pages)), 'a1|a2 b1');
  assert.equal(show(desk.addPages(make('a1|a2'), make('b1')[0].pages, 'f0')), 'a1 b1|a2');
  assert.deepEqual(desk.sheetsOf(sources.a).map(page => [page.source, page.number]), [['a', 1], ['a', 2], ['a', 3]]);
});

test('o nome vem do documento, muda quando mistura e não se repete', () => {
  assert.deepEqual(desk.fileNames(make('a1|a2|a3 b1|b1'), sources), ['Extrato', 'Extrato 2', 'Documentos', 'RG frente']);
  assert.deepEqual(desk.fileNames([{ ...make('a1')[0], name: ' extrato ' }, make('a2')[0]], sources), ['extrato', 'Extrato 2']);
  assert.equal(desk.pdfFileName('Certidão: 12/2026.pdf'), 'Certidão 12 2026.pdf');
  assert.equal(desk.pdfFileName(' ..'), 'Documentos.pdf');
});

test('tamanhos como se fala', () => {
  assert.deepEqual([10, 840 * 1024, 2.34 * 1024 * 1024].map(desk.formatSize), ['1 KB', '840 KB', '2,3 MB']);
  assert.equal(desk.formatSize(desk.roughSize(make('a1 b1')[0].pages, sources)), '2,1 MB');
});

test('foto sai em folha A4, em pé ou deitada, e a pequena não é esticada', () => {
  const tall = desk.placeImage(3000, 4000), wide = desk.placeImage(4000, 3000), small = desk.placeImage(200, 100);
  assert.deepEqual([Math.round(tall.sheet.width), Math.round(wide.sheet.width)], [595, 842]);
  for (const { sheet: paper, box } of [tall, wide]) assert.ok(box.x >= 23.9 && box.y >= 23.9 && box.x + box.width <= paper.width - 23.9 && box.y + box.height <= paper.height - 23.9);
  assert.equal(small.box.width, 150);
});
