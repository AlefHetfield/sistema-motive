// Retoques da foto: apagar um objeto com um pedaço parecido da própria foto e clarear um canto. As contas são em frações
// da foto, para a prévia e o arquivo final darem o mesmo resultado.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_HEAL_SIDE, MAX_HEALS, MAX_LIGHTS, findHealSource, healPhoto, lightPhoto, sanitizeHeals, sanitizeLights } from '../src/utils/photoRetouch.js';
import { copySettings, defaultSettings, hasFraming, isAutomatic, isDefaultSettings, resetToAutomatic, sanitizeSettings } from '../src/utils/photoEnhance.js';

const picture = (width, height, paint) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set([...paint(x / width, y / height, x, y), 255], (y * width + x) * 4);
  return { data, width, height };
};
const at = ({ data, width, height }, x, y) => { const i = (Math.floor(y * height) * width + Math.floor(x * width)) * 4; return [...data.slice(i, i + 3)]; };
const copy = photo => ({ ...photo, data: new Uint8ClampedArray(photo.data) });
// Parede com a luz caindo para a direita e uma tomada escura no meio.
const wall = (x, y) => [210 - x * 60, 205 - x * 60, 195 - x * 60 + y * 10];
const plug = (x, y) => x > .45 && x < .55 && y > .45 && y < .55;
const wallWithPlug = (w, h) => picture(w, h, (x, y) => (plug(x, y) ? [30, 30, 35] : wall(x, y)));
const BOX = { x: .43, y: .43, w: .14, h: .14 };

test('apagar: a área fica com a cor da parede em volta, sem emenda', () => {
  const photo = wallWithPlug(600, 400);
  const source = findHealSource(photo, BOX);
  const overlap = source.sx < BOX.x + BOX.w && source.sx + BOX.w > BOX.x && source.sy < BOX.y + BOX.h && source.sy + BOX.h > BOX.y;
  assert.equal(overlap, false, 'o pedaço copiado não inclui o objeto');
  healPhoto(photo, [{ ...BOX, ...source }]);
  for (const [x, y] of [[.5, .5], [.46, .46], [.54, .54], [.5, .44]]) {
    const wanted = wall(x, y);
    at(photo, x, y).forEach((value, channel) => assert.ok(Math.abs(value - wanted[channel]) <= 6, `${x},${y}: ${value} ≠ ${wanted[channel]}`));
  }
});

test('apagar: o pedaço vem de um lugar com a mesma textura', () => {
  // Azulejo em cima, parede lisa embaixo: um objeto no azulejo é refeito com azulejo.
  const tile = (_x, _y, px, py) => (py % 16 < 2 || px % 16 < 2 ? [120, 120, 120] : [225, 225, 228]);
  const photo = picture(480, 320, (x, y, px, py) => (x > .4 && x < .48 && y > .2 && y < .3 ? [40, 20, 10] : y < .5 ? tile(x, y, px, py) : [200, 190, 170]));
  const { sy } = findHealSource(photo, { x: .39, y: .18, w: .1, h: .14 });
  assert.ok(sy + .14 <= .52, `a origem ficou no azulejo (${sy})`);
});

test('apagar no canto da foto não estraga a borda, e só a área muda', () => {
  const photo = picture(300, 200, (x, y) => (x < .08 && y > .9 ? [20, 20, 20] : wall(x, y)));
  const before = copy(photo);
  const box = { x: 0, y: .88, w: .1, h: .12 };
  healPhoto(photo, [{ ...box, ...findHealSource(photo, box) }]);
  assert.ok(at(photo, .01, .99)[0] > 180, 'o objeto sumiu até a borda');
  assert.deepEqual(at(photo, .5, .5), at(before, .5, .5));
  assert.deepEqual(at(photo, .11, .95), at(before, .11, .95), 'fora da área nada muda');
});

test('a prévia e o arquivo grande ficam iguais', () => {
  const small = wallWithPlug(400, 300), large = wallWithPlug(1600, 1200);
  const heal = { ...BOX, sx: .2, sy: .6 };
  healPhoto(small, [heal]);
  healPhoto(large, [heal]);
  for (const [x, y] of [[.5, .5], [.45, .52], [.55, .45]]) at(small, x, y).forEach((value, channel) => assert.ok(Math.abs(value - at(large, x, y)[channel]) <= 4));
});

test('clarear um canto: mais no meio da área, nada fora dela, e sem estourar', () => {
  const dark = picture(200, 200, () => [60, 50, 40]);
  lightPhoto(dark, [{ x: .2, y: .2, w: .4, h: .4, a: .6 }]);
  const [center, edge, outside] = [at(dark, .4, .4), at(dark, .24, .4), at(dark, .8, .8)];
  assert.ok(center[0] > 85 && center[0] > edge[0] && edge[0] >= 60, `${center} / ${edge}`);
  assert.deepEqual(outside, [60, 50, 40]);
  const bright = picture(50, 50, () => [250, 250, 250]);
  lightPhoto(bright, [{ x: 0, y: 0, w: 1, h: 1, a: 1 }]);
  assert.ok(at(bright, .5, .5)[0] < 255, 'o quase branco não vira mancha');
  const lowered = picture(50, 50, () => [200, 200, 200]);
  lightPhoto(lowered, [{ x: 0, y: 0, w: 1, h: 1, a: -.6 }]);
  assert.ok(at(lowered, .5, .5)[0] < 150);
});

test('o que vem de fora é conferido', () => {
  assert.deepEqual(sanitizeHeals('x'), []);
  assert.deepEqual(sanitizeHeals([{ x: .1, y: .1, w: .1, h: .1 }]), [], 'sem origem não há o que copiar');
  const [big] = sanitizeHeals([{ x: .1, y: .1, w: .9, h: .2, sx: 5, sy: -3, extra: 1 }]);
  assert.equal(big.w, MAX_HEAL_SIDE);
  assert.ok(big.sx + big.w <= 1 && big.sy === 0);
  assert.deepEqual(Object.keys(big).sort(), ['h', 'sx', 'sy', 'w', 'x', 'y']);
  const [light] = sanitizeLights([{ x: -.2, y: .1, w: .5, h: .3, a: 9 }, { x: 0, y: 0, w: .1, h: .1, a: 'x' }]);
  assert.equal(light.a, 1);
  assert.equal(light.x, 0);
  assert.equal(sanitizeLights(Array(40).fill(light)).length, MAX_LIGHTS);
  assert.equal(sanitizeHeals(Array(40).fill(big)).length, MAX_HEALS);
});

test('nos ajustes: foto antiga continua igual, e o retoque fica ao voltar ao automático e ao copiar de outra foto', () => {
  const analysis = { blackPoint: 0, whitePoint: 1, gamma: 1, gains: [1, 1, 1], highlightRecovery: 0, shadowLift: 0, rotation: 0, brightness: .5, hotRatio: 0, skyFound: false, vibrance: .2, clarity: .3 };
  const old = defaultSettings(analysis);
  delete old.heals; delete old.lights;
  const read = sanitizeSettings(old, analysis);
  assert.deepEqual([read.heals, read.lights], [[], []]);
  assert.equal(isDefaultSettings(read, analysis), true, 'ajuste antigo igual ao automático continua automático');
  const retouched = { ...read, heals: [{ x: .1, y: .1, w: .1, h: .1, sx: .5, sy: .5 }], lights: [{ x: 0, y: 0, w: .3, h: .3, a: .5 }] };
  assert.equal(isAutomatic(retouched, analysis), true);
  assert.equal(hasFraming(retouched), true);
  assert.equal(isDefaultSettings(retouched, analysis), false, 'foto só com retoque também é gravada');
  assert.deepEqual(resetToAutomatic(retouched, analysis).heals, retouched.heals);
  assert.deepEqual(copySettings(read, analysis, retouched, analysis).lights, retouched.lights);
  assert.deepEqual(copySettings(retouched, analysis, read, analysis).heals, [], 'o retoque é de cada foto');
});
