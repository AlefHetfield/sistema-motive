// Marca d'água: o logo cai no lugar escolhido, no tamanho certo para foto deitada e em pé, nunca passa da foto,
// e o jeito de cada pessoa fica guardado separado. O padrão é o modelo da Motive: no centro, médio e suave.
// Também a escolha de como as fotos saem do editor (realçadas ou originais), guardada do mesmo jeito.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enhancedZipName } from '../src/utils/photoEnhance.js';
import { PHOTO_OUTPUT_STORAGE, readUserSetting, sanitizePhotoOutput, saveUserSetting, userSettingKey } from '../src/utils/userSettings.js';
import {
  WATERMARK_DEFAULTS, WATERMARK_POSITIONS, WATERMARK_STORAGE, isDefaultWatermarkStyle, sanitizeWatermark, watermarkJob, watermarkRect,
} from '../src/utils/watermark.js';

const LOGO = { width: 2000, height: 1375 };
const memoryStorage = () => {
  const data = new Map();
  return { getItem: key => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, String(value)), data };
};
const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-6, `${message}: ${actual} ≠ ${expected}`);

test('o padrão é o modelo da Motive: desligada, no centro, 41% do lado menor e 15% de opacidade', () => {
  assert.deepEqual(sanitizeWatermark(null), { enabled: false, position: 'center', size: 0.41, opacity: 0.15 });
  assert.deepEqual({ ...WATERMARK_DEFAULTS }, sanitizeWatermark(undefined));
  assert.ok(isDefaultWatermarkStyle(sanitizeWatermark({ enabled: true })), 'Ligar não muda o jeito');
  assert.ok(!isDefaultWatermarkStyle(sanitizeWatermark({ position: 'bottom-right' })));
});

test('no centro de uma foto em pé, o logo ocupa 41% da largura, como na foto modelo', () => {
  const rect = watermarkRect(3024, 4032, LOGO.width, LOGO.height, { position: 'center', size: 0.41 });
  close(rect.width, 3024 * 0.41, 'largura');
  close(rect.height, rect.width * (LOGO.height / LOGO.width), 'altura na proporção do logo');
  close(rect.x + rect.width / 2, 3024 / 2, 'centro horizontal');
  close(rect.y + rect.height / 2, 4032 / 2, 'centro vertical');
});

test('foto deitada e em pé recebem o logo do mesmo tamanho (conta pelo lado menor)', () => {
  const standing = watermarkRect(3000, 4000, LOGO.width, LOGO.height, WATERMARK_DEFAULTS);
  const lying = watermarkRect(4000, 3000, LOGO.width, LOGO.height, WATERMARK_DEFAULTS);
  close(standing.width, lying.width, 'mesma largura');
  close(standing.height, lying.height, 'mesma altura');
});

test('as nove posições ficam nos cantos, nas bordas e no meio, com a mesma margem', () => {
  const [width, height] = [4000, 3000];
  const margin = 3000 * 0.04;
  for (const place of WATERMARK_POSITIONS) {
    const rect = watermarkRect(width, height, LOGO.width, LOGO.height, { position: place.id, size: 0.3 });
    const expectedX = [margin, (width - rect.width) / 2, width - margin - rect.width][place.column];
    const expectedY = [margin, (height - rect.height) / 2, height - margin - rect.height][place.row];
    close(rect.x, expectedX, `${place.id}: x`);
    close(rect.y, expectedY, `${place.id}: y`);
  }
});

test('o logo nunca passa da foto, nem numa foto bem comprida', () => {
  for (const [width, height] of [[6000, 900], [900, 6000], [1000, 1000], [120, 80]]) {
    for (const place of WATERMARK_POSITIONS) {
      const rect = watermarkRect(width, height, LOGO.width, LOGO.height, { position: place.id, size: 0.8 });
      assert.ok(rect.x >= -1e-6 && rect.y >= -1e-6, `${width}×${height} ${place.id}: dentro pelo começo`);
      assert.ok(rect.x + rect.width <= width + 1e-6 && rect.y + rect.height <= height + 1e-6, `${width}×${height} ${place.id}: dentro pelo fim`);
      close(rect.height / rect.width, LOGO.height / LOGO.width, `${width}×${height}: sem deformar`);
    }
  }
});

test('valores estranhos voltam para os limites ou o padrão', () => {
  assert.deepEqual(sanitizeWatermark({ enabled: 'sim', position: 'meio', size: 5, opacity: -1 }), { enabled: false, position: 'center', size: 0.8, opacity: 0.05 });
  assert.deepEqual(sanitizeWatermark({ enabled: true, position: 'top-left', size: 0.333333, opacity: Number.NaN }), { enabled: true, position: 'top-left', size: 0.33, opacity: 0.15 });
  assert.deepEqual(sanitizeWatermark('lixo'), sanitizeWatermark(null));
});

test('cada pessoa tem o seu jeito guardado, e o guardado com defeito volta ao padrão', () => {
  const storage = memoryStorage();
  const key = userId => userSettingKey(WATERMARK_STORAGE, userId);
  assert.equal(key(7), 'motive:marca-dagua:v1:7', 'A mesma chave de antes: quem já escolheu não perde');
  assert.ok(saveUserSetting(key(7), { enabled: true, position: 'bottom-right', size: 0.3, opacity: 0.5 }, storage));
  assert.deepEqual(readUserSetting(key(7), sanitizeWatermark, storage), { enabled: true, position: 'bottom-right', size: 0.3, opacity: 0.5 });
  assert.deepEqual(readUserSetting(key(8), sanitizeWatermark, storage), sanitizeWatermark(null), 'Outra pessoa continua no padrão');
  storage.setItem(key(9), '{quebrado');
  assert.deepEqual(readUserSetting(key(9), sanitizeWatermark, storage), sanitizeWatermark(null));
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.equal(saveUserSetting(key(7), WATERMARK_DEFAULTS, full), false, 'Sem espaço: não quebra');
});

test('as fotos saem realçadas, a não ser que a pessoa escolha as originais', () => {
  const storage = memoryStorage();
  const key = userSettingKey(PHOTO_OUTPUT_STORAGE, 3);
  assert.equal(readUserSetting(key, sanitizePhotoOutput, storage), 'enhanced');
  saveUserSetting(key, 'original', storage);
  assert.equal(readUserSetting(key, sanitizePhotoOutput, storage), 'original');
  assert.equal(readUserSetting(userSettingKey(PHOTO_OUTPUT_STORAGE, 4), sanitizePhotoOutput, storage), 'enhanced', 'Outra pessoa continua com as realçadas');
  for (const strange of ['ORIGINAL', 1, null, { value: 'original' }]) assert.equal(sanitizePhotoOutput(strange), 'enhanced');
});

test('o pedido para o worker só sai com a marca ligada e o logo à mão', () => {
  assert.equal(watermarkJob(WATERMARK_DEFAULTS, 'http://x/logo.png'), null);
  assert.equal(watermarkJob({ ...WATERMARK_DEFAULTS, enabled: true }, ''), null);
  assert.deepEqual(watermarkJob({ enabled: true, position: 'top', size: 0.5, opacity: 0.2 }, 'http://x/logo.png'), { url: 'http://x/logo.png', position: 'top', size: 0.5, opacity: 0.2 });
});

test('o .zip com marca d\'água tem nome próprio', () => {
  const property = { code: 'CA0123', title: 'Casa no Centro' };
  assert.equal(enhancedZipName(property), 'CA0123 - Casa no Centro - fotos editadas.zip');
  assert.equal(enhancedZipName(property, { watermark: true }), "CA0123 - Casa no Centro - fotos com marca d'água.zip");
  assert.equal(enhancedZipName(null, { watermark: true }), "Fotos - fotos com marca d'água.zip");
  assert.equal(enhancedZipName(property, { original: true }), 'CA0123 - Casa no Centro - fotos originais.zip');
  assert.equal(enhancedZipName(property, { original: true, watermark: true }), "CA0123 - Casa no Centro - fotos com marca d'água.zip");
});
