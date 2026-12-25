// Corte, perspectiva e áreas borradas: contas em frações da foto (a prévia e o arquivo final dão o mesmo resultado),
// sem canto vazio, e com o borrado preso à foto original, para nenhum outro ajuste descobrir a área.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CROP_RATIOS, applyMatrix, blurFromView, blurPixels, cropRect, geometryMatrix, invertMatrix, moveBox, photoTransform, ratioCrop, renderSourceSide,
  resizeCrop, sanitizeBlurs, sanitizeCrop, warpPixels,
} from '../src/utils/photoGeometry.js';
import {
  ANALYSIS_VERSION, analyzePixels, copySettings, defaultSettings, estimatePerspective, isAutomatic, isDefaultSettings, resetToAutomatic, sanitizeAnalysis,
  sanitizeSettings, toggleStep,
} from '../src/utils/photoEnhance.js';

const near = (actual, expected, tolerance = 1e-6, message = '') => assert.ok(Math.abs(actual - expected) <= tolerance, `${message} ${actual} ≠ ${expected}`);
const picture = (width, height, paint) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set([...paint(x, y), 255], (y * width + x) * 4);
  return { data, width, height };
};

test('corte: formato certo, dentro da foto, e o que vem de fora é conferido', () => {
  const crop = ratioCrop('1:1', 4 / 3);
  near((crop.w * 4) / (crop.h * 3), 1);
  near(crop.h, 1);
  near(crop.x, (1 - crop.w) / 2, 1e-6, 'no centro');
  assert.equal(ratioCrop('free', 4 / 3).w, 1);
  CROP_RATIOS.filter(item => item.value).forEach(({ id, value }) => {
    const rect = cropRect(4000, 3000, ratioCrop(id, 4 / 3));
    near(rect.width / rect.height, value, 0.002, id);
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= 4000 && rect.y + rect.height <= 3000);
  });
  assert.equal(sanitizeCrop(null), null);
  assert.equal(sanitizeCrop({ x: 0, y: 0, w: 'x', h: 1 }), null);
  assert.equal(sanitizeCrop({ x: 0, y: 0, w: 1, h: 1, ratio: 'free' }), null, 'a foto inteira é o mesmo que não cortar');
  const fixed = sanitizeCrop({ x: 0.9, y: -1, w: 0.5, h: 0.5, ratio: 'hack' });
  assert.deepEqual(fixed, { x: 0.5, y: 0, w: 0.5, h: 0.5, ratio: 'free' });
  assert.deepEqual(cropRect(100, 50, null), { x: 0, y: 0, width: 100, height: 50 });
});

test('corte: mover e redimensionar não saem da foto nem mudam o formato', () => {
  const crop = { x: 0.2, y: 0.2, w: 0.5, h: 0.5, ratio: 'free' };
  const moved = moveBox(crop, 0.9, -0.9);
  assert.deepEqual([moved.x, moved.y, moved.w, moved.h], [0.5, 0, 0.5, 0.5]);
  const wide = resizeCrop(crop, 'e', 0.9, 0, 4 / 3);
  near(wide.x + wide.w, 1);
  near(wide.h, 0.5);
  const small = resizeCrop(crop, 'nw', 0.9, 0.9, 4 / 3);
  assert.ok(small.w >= 0.05 && small.h >= 0.05, 'não some');
  near(small.x + small.w, 0.7, 1e-6, 'o canto oposto fica parado');
  const square = ratioCrop('1:1', 4 / 3);
  for (const [handle, dx, dy] of [['se', -0.2, -0.1], ['nw', 0.3, 0.1], ['ne', 0.5, 0.5], ['sw', -0.9, 0.9]]) {
    const next = resizeCrop(square, handle, dx, dy, 4 / 3);
    near((next.w * 4) / (next.h * 3), 1, 1e-6, handle);
    assert.ok(next.x >= -1e-9 && next.y >= -1e-9 && next.x + next.w <= 1 + 1e-9 && next.y + next.h <= 1 + 1e-9, handle);
  }
});

test('o arquivo cortado sai no tamanho pedido, se a foto original tiver tamanho para isso', () => {
  assert.equal(renderSourceSide(4000, 3000, null, 1920), 1920);
  const half = { x: 0, y: 0, w: 0.5, h: 0.5, ratio: 'free' };
  assert.equal(renderSourceSide(4000, 3000, half, 1920), 3840);
  assert.equal(renderSourceSide(2000, 1500, half, 1920), 2000, 'não inventa resolução');
  assert.ok(renderSourceSide(12000, 9000, { ...half, w: 0.1, h: 0.1 }, 4096) <= 5120, 'limite de memória');
});

test('perspectiva e giro cobrem o quadro inteiro, sem canto vazio, e a conta tem volta', () => {
  for (const rot of [-10, 0, 3.5, 10]) {
    for (const persp of [-1, -0.4, 0, 0.6, 1]) {
      const matrix = geometryMatrix(1600, 1200, { rot, persp });
      const inverse = invertMatrix(matrix);
      for (const [x, y] of [[0, 0], [1600, 0], [0, 1200], [1600, 1200], [800, 0], [0, 600], [700, 500]]) {
        const [sx, sy] = applyMatrix(matrix, x, y);
        assert.ok(sx > -0.01 && sy > -0.01 && sx < 1600.01 && sy < 1200.01, `${rot}° ${persp}: ${sx}, ${sy}`);
        const [bx, by] = applyMatrix(inverse, sx, sy);
        near(bx, x, 1e-6);
        near(by, y, 1e-6);
      }
    }
  }
  const { data } = warpPixels(picture(40, 30, () => [90, 120, 150]), geometryMatrix(40, 30, { rot: 4, persp: 0.8 }));
  for (let i = 0; i < data.length; i += 4) assert.deepEqual([...data.slice(i, i + 4)], [90, 120, 150, 255]);
});

// Cômodo com paredes e batentes na vertical, visto com a câmera inclinada.
const walls = (persp, rot = 0) => warpPixels(
  picture(400, 300, x => (Math.floor(x / 25) % 2 ? [225, 222, 215] : [70, 80, 95])),
  invertMatrix(geometryMatrix(400, 300, { rot, persp })),
);

test('a análise acha as paredes que fecham e o valor que as deixa retas', () => {
  for (const persp of [0.5, -0.5, 0.25]) {
    const found = estimatePerspective(walls(persp));
    near(found.keystone, persp, 0.08, 'perspectiva');
    near(found.rotation, 0, 0.4, 'giro');
  }
  const both = estimatePerspective(walls(0.4, 2));
  near(both.keystone, 0.4, 0.1);
  near(both.rotation, 2, 0.6);
  assert.equal(estimatePerspective(walls(0)).keystone, 0, 'parede já reta');
  assert.equal(estimatePerspective(picture(200, 150, () => [180, 180, 180])).keystone, 0, 'sem bordas');
  assert.equal(estimatePerspective(picture(400, 300, (x, y) => ((x + y) % 37 < 18 ? [200, 200, 200] : [60, 60, 60]))).keystone, 0, 'sem linhas verticais');
});

test('o borrado prende na foto original: girar, corrigir a perspectiva e cortar não mudam a área', () => {
  const base = { width: 1600, height: 1200 };
  const looks = [{ rot: 0, persp: 0, crop: null }, { rot: 6, persp: -0.7, crop: { x: 0.1, y: 0.2, w: 0.6, h: 0.5, ratio: 'free' } }];
  const drawn = photoTransform({ ...base, ...looks[1] });
  const area = blurFromView(drawn, { x: 0.3, y: 0.4, w: 0.2, h: 0.1 });
  // Todo ponto do retângulo desenhado cai dentro da área guardada.
  for (const [vx, vy] of [[0.3, 0.4], [0.5, 0.4], [0.5, 0.5], [0.3, 0.5], [0.4, 0.45]]) {
    const [sx, sy] = drawn.toSource(vx, vy);
    assert.ok(sx >= area.x - 1e-9 && sx <= area.x + area.w + 1e-9 && sy >= area.y - 1e-9 && sy <= area.y + area.h + 1e-9);
    const [bx, by] = drawn.toView(sx, sy);
    near(bx, vx, 1e-6);
    near(by, vy, 1e-6);
  }
  const plain = photoTransform({ ...base, ...looks[0] });
  assert.deepEqual(plain.toSource(0.25, 0.75).map(value => Math.round(value * 1e6) / 1e6), [0.25, 0.75]);
});

test('a área borrada não deixa ler o que havia nela, e o resto da foto não muda', () => {
  const stripes = picture(300, 200, x => (x % 8 < 4 ? [250, 250, 250] : [5, 5, 5])); // "letras" finas
  const before = new Uint8ClampedArray(stripes.data);
  const area = { x: 0.2, y: 0.25, w: 0.4, h: 0.2 };
  blurPixels(stripes, [area]);
  for (let y = 0; y < 200; y += 1) {
    for (let x = 0; x < 300; x += 1) {
      const i = (y * 300 + x) * 4;
      if (x >= 60 && x < 180 && y >= 50 && y < 90) assert.ok(stripes.data[i] > 90 && stripes.data[i] < 165, `ainda dá para ver em ${x},${y}: ${stripes.data[i]}`);
      else if (x < 59 || x > 180 || y < 49 || y > 90) assert.equal(stripes.data[i], before[i]);
    }
  }
  assert.deepEqual(sanitizeBlurs('x'), []);
  assert.deepEqual(sanitizeBlurs([{ x: 0.9, y: 0.9, w: 0.5, h: 0.5 }, { x: 0, y: 0, w: 0, h: 1 }, null]), [{ x: 0.9, y: 0.9, w: 0.1, h: 0.1 }], 'área que passa da borda é aparada, não deslocada');
  assert.equal(sanitizeBlurs(Array.from({ length: 50 }, () => area)).length, 20);
});

const ANALYSIS = sanitizeAnalysis({
  blackPoint: 0.02, whitePoint: 0.9, gamma: 0.8, gains: [1, 1.05, 1.2], highlightRecovery: 0.3, shadowLift: 0.1, rotation: 1.5, brightness: 0.45,
  hotRatio: 0.01, skyFound: false, version: ANALYSIS_VERSION, keystone: 0.4, keystoneRotation: 0.5,
});
const CROP = { x: 0.1, y: 0.1, w: 0.5, h: 0.5, ratio: 'free' };
const BLUR = { x: 0.2, y: 0.2, w: 0.1, h: 0.1 };

test('ajustes: a perspectiva começa desligada e leva o giro que combina com ela', () => {
  const base = defaultSettings(ANALYSIS);
  assert.equal(base.steps.persp, false);
  assert.equal(base.adjust.persp, 0);
  assert.equal(base.adjust.rot, 1.5);
  const on = toggleStep(base, ANALYSIS, 'persp');
  assert.equal(on.adjust.persp, 0.4);
  assert.equal(on.adjust.rot, 0.5);
  assert.equal(isDefaultSettings(on, ANALYSIS), false);
  assert.ok(isDefaultSettings(toggleStep(on, ANALYSIS, 'persp'), ANALYSIS));
  const manual = toggleStep({ ...base, adjust: { ...base.adjust, rot: 3 } }, ANALYSIS, 'persp');
  assert.equal(manual.adjust.rot, 3, 'giro feito à mão fica');
  assert.equal(toggleStep(base, { ...ANALYSIS, keystone: 0 }, 'persp'), base, 'sem parede fechando, não há o que ligar');
  assert.equal(analyzePixels(walls(0.5)).keystone > 0.3, true);
});

test('ajustes: corte e borrado são guardados, não vão para as outras fotos e sobrevivem ao "Voltar ao automático"', () => {
  const base = defaultSettings(ANALYSIS);
  assert.equal(base.crop, null);
  assert.deepEqual(base.blurs, []);
  const edited = { ...base, adjust: { ...base.adjust, exp: 0.5 }, crop: CROP, blurs: [BLUR] };
  assert.equal(isDefaultSettings({ ...base, crop: CROP }, ANALYSIS), false);
  assert.equal(isDefaultSettings({ ...base, blurs: [BLUR] }, ANALYSIS), false);
  const saved = sanitizeSettings(JSON.parse(JSON.stringify(edited)), ANALYSIS);
  assert.deepEqual(saved.crop, CROP);
  assert.deepEqual(saved.blurs, [BLUR]);
  const old = sanitizeSettings({ steps: { bright: false }, adjust: {} }, ANALYSIS);
  assert.equal(old.crop, null, 'ajuste guardado antes do corte existir');
  assert.deepEqual(old.blurs, []);
  const other = { ...base, blurs: [{ ...BLUR, x: 0.7 }] };
  const copied = copySettings(edited, ANALYSIS, other, ANALYSIS);
  assert.equal(copied.adjust.exp, 0.5);
  assert.equal(copied.crop, null);
  assert.equal(copied.blurs[0].x, 0.7, 'a outra foto mantém as áreas dela');
  assert.equal(isAutomatic(edited, ANALYSIS), false);
  const reset = resetToAutomatic(edited, ANALYSIS);
  assert.equal(reset.adjust.exp, 0);
  assert.deepEqual([reset.crop, reset.blurs], [CROP, [BLUR]]);
  assert.ok(isAutomatic(reset, ANALYSIS));
});
