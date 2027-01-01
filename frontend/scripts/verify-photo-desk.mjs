// A mesa de luz: cômodos, ordem do anúncio, o que falta fotografar, fotos parecidas, estilos e os grupos de imóveis.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deskFilters, guessRoom, missingRooms, photoSignature, plumbTurn, roomCounts, rangeBetween, similarPhotos, sortByRoom } from '../src/utils/photoDesk.js';
import { deskGroups } from '../src/utils/photoMural.js';
import { PHOTO_STYLES, applyStyle, styleOf } from '../src/utils/photoStyles.js';
import { arrangePhotos, sanitizePhotoSelection, selectionOf } from '../src/utils/photoSelection.js';
import { defaultSettings, enhancedPhotoName } from '../src/utils/photoEnhance.js';

const photo = (key, more = {}) => ({ key, driveId: key, source: 'drive', hidden: false, name: `${key}.jpg`, room: '', ...more });
const keys = list => list.map(item => item.key);

test('o cômodo é sugerido pelo nome do arquivo, sem chutar', () => {
  for (const [name, room] of [['Cozinha 2.jpg', 'Cozinha'], ['suite_master.JPG', 'Suíte'], ['área gourmet.png', 'Área gourmet'], ['03-quartos.jpg', 'Quarto'], ['BANHEIRO SOCIAL.jpg', 'Banheiro'], ['fachada-noite.jpg', 'Fachada'],
    ['dormitorio 1.jpg', 'Quarto'], ['lavabo.jpg', 'Banheiro'], ['garagem.jpg', 'Garagem']]) assert.equal(guessRoom(name), room, name);
  for (const name of ['IMG-20240604-WA0075.jpg', 'salao.jpg', 'DSC_0012.JPG', '', 'salada.jpg']) assert.equal(guessRoom(name), '', name);
});

test('ordenar por cômodo: fachada primeiro, sem nome no fim, e a ordem dentro do cômodo fica', () => {
  const list = [photo('a', { room: 'Banheiro' }), photo('b'), photo('c', { room: 'Sala' }), photo('d', { room: 'Fachada' }), photo('e', { room: 'Sala' }), photo('h', { room: 'Fachada', hidden: true })];
  assert.deepEqual(keys(sortByRoom(list)), ['d', 'c', 'e', 'a', 'b', 'h']);
  const sorted = sortByRoom(list);
  assert.equal(sortByRoom(sorted), sorted, 'já em ordem: nada a fazer');
});

test('o que falta fotografar sai do cadastro do imóvel', () => {
  const home = { propertyType: 'Casa', bedrooms: 3, suites: 1, bathrooms: 2, parkingSpaces: 1 };
  const list = ['Fachada', 'Sala', 'Quarto', 'Suíte', 'Banheiro'].map((room, index) => photo(String(index), { room }));
  assert.deepEqual(missingRooms(home, list), [{ room: 'Cozinha', count: 1 }, { room: 'Quarto', count: 1 }, { room: 'Garagem', count: 1 }]);
  assert.deepEqual(missingRooms(home, [photo('x')]), [], 'sem nenhum cômodo marcado, não dá para dizer o que falta');
  assert.deepEqual(missingRooms({ propertyType: 'Terreno' }, list), [], 'terreno não tem cômodos');
  assert.deepEqual(missingRooms({ propertyType: 'Apartamento', bedrooms: 1, parkingSpaces: 1 }, list).map(item => item.room), ['Cozinha']);
  assert.deepEqual(roomCounts([...list, photo('y', { room: 'Sala' }), photo('z', { room: 'Porão' })]).map(item => `${item.room} ${item.count}`), ['Fachada 1', 'Sala 2', 'Suíte 1', 'Quarto 1', 'Banheiro 1', 'Porão 1']);
});

test('os cômodos ficam guardados com a ordem, e foto que saiu da pasta leva o dela', () => {
  assert.deepEqual(sanitizePhotoSelection({ order: ['a', 'b'], hidden: [], rooms: { a: ' Sala  de estar ', b: 5, '../x': 'Sala', c: 'x'.repeat(80) } }), { order: ['a', 'b'], hidden: [], rooms: { a: 'Sala de estar', c: 'x'.repeat(40) } });
  assert.deepEqual(sanitizePhotoSelection({ order: ['a'], hidden: [] }), { order: ['a'], hidden: [] }, 'sem cômodos, como sempre foi');
  const files = [{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }];
  const { listed, hidden } = arrangePhotos(files, { order: ['b'], hidden: ['a'], rooms: { b: 'Sala', z: 'Quarto' } });
  assert.deepEqual([listed[0].room, hidden[0].room], ['Sala', undefined]);
  assert.equal(arrangePhotos(files, null).listed[0], files[0]);
  const strip = [photo('a', { room: 'Sala' }), photo('b')];
  assert.deepEqual(selectionOf(strip, ['a', 'b']), { order: ['a', 'b'], hidden: [], rooms: { a: 'Sala' } }, 'só os cômodos já bastam para guardar');
  assert.equal(selectionOf([photo('a'), photo('b')], ['a', 'b']), null);
});

test('o arquivo sai com o nome do cômodo', () => {
  assert.equal(enhancedPhotoName({ index: 2, name: 'IMG-1.jpg', code: 'AP-123', room: 'Área gourmet' }), 'AP-123 - 03 - Area gourmet.jpg');
  assert.equal(enhancedPhotoName({ index: 2, name: 'sala.jpg', code: 'AP-123' }), 'AP-123 - 03 - sala.jpg');
});

const scene = (seed, shift = 0, light = 0) => {
  const width = 64, height = 48, data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const u = x + shift, v = Math.sin(u * .11 * seed) * 60 + Math.cos(y * .17 * seed + u * .05) * 50 + 120 + light;
    data.set([v, v * (.7 + seed * .08), v * .9, 255], (y * width + x) * 4);
  }
  return photoSignature({ data, width, height });
};
test('fotos parecidas: a mesma cena com pouca diferença entra no grupo; outra cena, não', () => {
  const list = [photo('a'), photo('b'), photo('c'), photo('d', { hidden: true })];
  const signatures = { a: scene(1), b: scene(3), c: scene(1, 1, 6), d: scene(1) };
  const similar = similarPhotos(list, signatures);
  assert.equal(similar.get('c'), 'a', 'aponta para a primeira do grupo');
  assert.equal(similar.get('a'), 'a');
  assert.equal(similar.has('b'), false);
  assert.equal(similar.has('d'), false, 'foto fora do anúncio não conta');
  assert.equal(similarPhotos(list, {}).size, 0);
});

test('filtros da mesa: só aparecem os que têm foto', () => {
  const analysis = { brightness: .5, hotRatio: 0, gains: [1, 1, 1], rotation: 0, longSide: 700 };
  const list = [photo('a', { analysis, settings: null }), photo('b', { room: 'Sala' }), photo('c', { hidden: true })];
  const filters = deskFilters(list, { similar: new Map([['a', 'a'], ['b', 'a']]), edited: () => false });
  assert.deepEqual(filters.map(filter => [filter.id, filter.keys.size]), [['redo', 1], ['similar', 2], ['unnamed', 1]]);
  assert.deepEqual(deskFilters([photo('a')], { similar: new Map(), edited: () => false }), [], 'sem nenhum cômodo marcado, "sem cômodo" não vira cobrança');
});

test('marcar com Shift pega tudo entre as duas fotos', () => {
  const list = ['a', 'b', 'c', 'd'].map(key => photo(key));
  assert.deepEqual(rangeBetween(list, 'd', 'b'), ['b', 'c', 'd']);
  assert.deepEqual(rangeBetween(list, 'x', 'b'), ['b']);
});

test('prumo: o risco vira vertical ou horizontal, o que estiver mais perto', () => {
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < .05, `${actual} ≠ ${expected}`);
  near(plumbTurn({ x: 100, y: 0 }, { x: 110, y: 200 }), 2.86); // topo para a esquerda: gira no sentido do relógio
  near(plumbTurn({ x: 110, y: 200 }, { x: 100, y: 0 }), 2.86);
  near(plumbTurn({ x: 0, y: 0 }, { x: 200, y: 10 }), -2.86);
  assert.equal(plumbTurn({ x: 5, y: 5 }, { x: 8, y: 9 }), null, 'risco curto demais não diz nada');
});

const analysis = { rotation: 1.5, vibrance: .2, clarity: .3, skyFound: false };
test('estilos: partem do automático da foto e não mexem em giro, corte nem retoques', () => {
  const base = { ...defaultSettings(analysis), crop: { x: 0, y: 0, w: .5, h: .5, ratio: 'free' }, blurs: [{ x: 0, y: 0, w: .1, h: .1 }] };
  assert.equal(styleOf(base, analysis), 'natural');
  for (const { id } of PHOTO_STYLES) {
    const styled = applyStyle({ ...base, adjust: { ...base.adjust, rot: 4, exp: 1 } }, analysis, id);
    assert.equal(styleOf(styled, analysis), id, id);
    assert.equal(styled.adjust.rot, 4);
    assert.equal(styled.crop, base.crop);
    assert.equal(styled.blurs, base.blurs);
  }
  assert.equal(styleOf({ ...base, adjust: { ...base.adjust, exp: .7 } }, analysis), '', 'ajuste à mão não é estilo');
  assert.equal(new Set(PHOTO_STYLES.map(({ id }) => JSON.stringify(applyStyle(base, analysis, id).adjust))).size, PHOTO_STYLES.length);
});

test('imóveis: os ajustados por alguém, os com foto para refazer, os sem tratar e os sem pasta', () => {
  const home = (id, more = {}) => ({ id, code: `CA0${id}`, title: `Casa ${id}`, status: 'Disponível', driveFolderUrl: 'x', createdAt: `2026-10-0${id}`, ...more });
  const desk = (propertyId, more = {}) => ({ propertyId, ok: 5, fix: 3, redo: 0, edited: 0, updatedAt: '2026-12-01T10:00:00Z', ...more });
  const groups = deskGroups([home(1), home(2), home(3), home(4), home(5, { driveFolderUrl: null }), home(6, { status: 'Vendido' }), home(7), home(8, { status: 'Vendido' })], [
    desk(1, { edited: 2, redo: 3 }), desk(2, { redo: 2 }), desk(4, { edited: 1, updatedAt: '2026-12-20T10:00:00Z' }), desk(7), desk(8, { redo: 4 }),
  ]);
  const ids = group => groups[group].map(item => item.property.id);
  assert.deepEqual(ids('redo'), [2]);
  assert.deepEqual(ids('edited'), [4, 1], 'o mais recente primeiro');
  assert.deepEqual(ids('fresh'), [3]);
  assert.deepEqual(ids('automatic'), [7]);
  assert.deepEqual(ids('folderless'), [5]);
  assert.deepEqual(deskGroups([home(1), home(8, { status: 'Vendido' })], [desk(8)], 'casa 8').automatic.map(item => item.property.id), [8], 'a busca acha até o vendido');
});
