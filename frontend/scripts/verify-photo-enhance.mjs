// Editor de fotos: a análise acha foto escura, amarelada, torta e com céu; a correção clareia, equilibra a cor
// e pinta o céu só quando pedido; os ajustes copiados respeitam a inclinação e o céu de cada foto.
// As imagens são geradas aqui mesmo (sem canvas), no formato do ImageData.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  analyzePixels, applyClarity, changeAdjustment, copySettings, defaultSettings, downscalePixels, enhancePixels, enhancedPhotoName, enhancedZipName,
  estimateTilt, fitSize, isDefaultSettings, photoIssues, rotationFill, skyMaskPixels, toggleStep,
} from '../src/utils/photoEnhance.js';

const image = (width, height, paint) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = paint(x, y);
      const i = (y * width + x) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  }
  return { data, width, height };
};
const copy = pixels => ({ ...pixels, data: new Uint8ClampedArray(pixels.data) });
const average = (pixels, channel, rows = [0, pixels.height]) => {
  let sum = 0, count = 0;
  for (let y = rows[0]; y < rows[1]; y += 1) for (let x = 0; x < pixels.width; x += 1) { sum += pixels.data[(y * pixels.width + x) * 4 + channel]; count += 1; }
  return sum / count;
};
const luminance = pixels => 0.2126 * average(pixels, 0) + 0.7152 * average(pixels, 1) + 0.0722 * average(pixels, 2);

// Cômodo escuro e amarelado: parede, piso com degradê e uma janela clara.
const darkYellowRoom = () => image(320, 240, (x, y) => {
  const base = y < 160 ? 96 : 70 - (y - 160) * 0.2;
  const window = x > 200 && x < 280 && y > 30 && y < 130;
  const noise = ((x * 31 + y * 17) % 7) - 3;
  return window ? [255, 255, 250] : [base * 1.12 + noise, base * 0.98 + noise, base * 0.66 + noise];
});

// Listras verticais suaves giradas `degrees` no sentido do canvas (positivo = horário na tela).
const tiltedStripes = (degrees, width = 400, height = 300) => {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(-angle), sin = Math.sin(-angle);
  return image(width, height, (x, y) => {
    const dx = x - width / 2, dy = y - height / 2;
    const sourceX = dx * cos - dy * sin;
    const value = 130 + 90 * Math.sin((2 * Math.PI * sourceX) / 24);
    return [value, value, value];
  });
};

test('foto escura e amarelada: a análise aponta e a correção clareia e neutraliza a cor', () => {
  const room = darkYellowRoom();
  const analysis = analyzePixels(room);
  const issues = photoIssues(analysis).map(issue => issue.id);
  assert.ok(issues.includes('dark'), `Foto escura detectada (${issues})`);
  assert.ok(issues.includes('color'), `Cor desequilibrada detectada (${issues})`);
  assert.ok(analysis.gains[2] > analysis.gains[0], 'O azul ganha mais que o vermelho para tirar o amarelo');
  assert.equal(analysis.skyFound, false, 'Parede escura não é céu');

  const result = enhancePixels(copy(room), analysis, defaultSettings(analysis));
  const wall = [0, 25]; // faixa da parede acima da janela
  const wallLight = pixels => 0.2126 * average(pixels, 0, wall) + 0.7152 * average(pixels, 1, wall) + 0.0722 * average(pixels, 2, wall);
  assert.ok(wallLight(result) > wallLight(room) + 20, `A parede fica mais clara (${wallLight(room).toFixed(1)} → ${wallLight(result).toFixed(1)})`);
  assert.ok(luminance(result) > luminance(room) + 10, 'A foto como um todo fica mais clara');
  const warmBefore = average(room, 0, wall) - average(room, 2, wall);
  const warmAfter = average(result, 0, wall) - average(result, 2, wall);
  assert.ok(Math.abs(warmAfter) < warmBefore / 2, `O amarelo da parede cai pela metade ou mais (${warmBefore.toFixed(1)} → ${warmAfter.toFixed(1)})`);
});

test('com tudo desligado e ajustes neutros, a foto sai igual', () => {
  const room = darkYellowRoom();
  const analysis = analyzePixels(room);
  const neutral = {
    steps: { bright: false, win: false, wb: false, straight: false, sky: false },
    adjust: { exp: 0, con: 0, sh: 0, hl: 0, temp: 0, tint: 0, vib: 0, sharp: 0, rot: 0, skyAmt: 0.85 },
  };
  const result = enhancePixels(copy(room), analysis, neutral);
  let maxDelta = 0;
  for (let i = 0; i < room.data.length; i += 1) maxDelta = Math.max(maxDelta, Math.abs(room.data[i] - result.data[i]));
  assert.ok(maxDelta <= 1, `Diferença máxima de ${maxDelta}`);
});

// Quintal num dia nublado: céu cinza-claro, muro cinza e muita grama (a grama deixava a foto roxa).
const grassyYard = () => image(320, 240, (x, y) => {
  const noise = ((x * 13 + y * 7) % 9) - 4;
  if (y < 80) return [205 + noise, 208 + noise, 212 + noise];
  if (y < 130) return [150 + noise, 150 + noise, 152 + noise];
  return [72 + noise, 112 + noise, 38 + noise];
});

// Sala clara e de cor certa: parede branca, piso claro, um móvel escuro e uma janela.
const brightRoom = () => image(320, 240, (x, y) => {
  const noise = ((x * 31 + y * 17) % 7) - 3;
  if (x > 230 && x < 254 && y > 40 && y < 88) return [252, 252, 250];
  if (x > 40 && x < 100 && y > 150) return [42 + noise, 38 + noise, 36 + noise];
  return y < 150 ? [186 + noise, 185 + noise, 183 + noise] : [166 + noise, 160 + noise, 152 + noise];
});

// Fachada ao sol (a foto que o realce piorava): céu azul forte em cima, muros brancos quentes de sol, porta
// escura e piso claro.
const sunnyFacade = () => image(240, 320, (x, y) => {
  const noise = ((x * 11 + y * 5) % 7) - 3;
  if (x > 100 && x < 140 && y > 150 && y < 220) return [38 + noise, 36 + noise, 35 + noise];
  if (y < 110) return [96 + noise, 156 + noise, 228 + noise];
  if (y < 220) return [240 + noise, 234 + noise, 222 + noise];
  return [206 + noise, 196 + noise, 182 + noise];
});

const meanDelta = (a, b) => {
  let sum = 0;
  for (let i = 0; i < a.data.length; i += 4) for (let c = 0; c < 3; c += 1) sum += Math.abs(a.data[i + c] - b.data[i + c]);
  return sum / (a.data.length / 4) / 3;
};

// Diferença de cor (vermelho menos azul) de uma faixa da foto: mostra se a parede ficou amarelada ou azulada.
const warmth = (pixels, rows) => average(pixels, 0, rows) - average(pixels, 2, rows);

test('foto que já estava boa ganha um realce visível, sem escurecer nem amarelar as paredes', () => {
  for (const [name, photo, wall] of [['sala clara', brightRoom(), [0, 30]], ['fachada ao sol', sunnyFacade(), [120, 140]]]) {
    const analysis = analyzePixels(photo);
    assert.equal(analysis.highlightRecovery, 0, `${name}: os claros não são puxados`);
    const result = enhancePixels(copy(photo), analysis, defaultSettings(analysis));
    assert.ok(luminance(result) >= luminance(photo), `${name}: não escurece (${luminance(photo).toFixed(1)} → ${luminance(result).toFixed(1)})`);
    const delta = meanDelta(photo, result);
    assert.ok(delta > 2 && delta < 16, `${name}: muda de um jeito que se vê, sem exagero (diferença média ${delta.toFixed(1)})`);
    // Parede pode ficar um pouco mais branca, nunca mais amarelada nem azulada.
    assert.ok(warmth(result, wall) <= warmth(photo, wall) + 3 && warmth(result, wall) >= -3, `${name}: a parede não amarela nem azula (${warmth(photo, wall).toFixed(1)} → ${warmth(result, wall).toFixed(1)})`);
  }
  const facade = sunnyFacade();
  const analysis = analyzePixels(facade);
  const result = enhancePixels(copy(facade), analysis, defaultSettings(analysis));
  const sky = [0, 100];
  assert.ok(-warmth(result, sky) > -warmth(facade, sky) + 3, `O céu azul fica mais vivo (${-warmth(facade, sky).toFixed(0)} → ${-warmth(result, sky).toFixed(0)})`);
});

test('definição: realça a textura nos meios-tons, sem mexer na foto lisa', () => {
  const flat = image(200, 150, () => [128, 128, 128]);
  assert.deepEqual([...applyClarity(copy(flat), 1).data.slice(0, 8)], [128, 128, 128, 255, 128, 128, 128, 255], 'Foto lisa não muda');
  const texture = image(200, 150, x => { const v = x % 6 < 3 ? 118 : 138; return [v, v, v]; });
  const result = applyClarity(copy(texture), 0.5);
  const spread = pixels => pixels.data[(75 * 200 + 100) * 4] - pixels.data[(75 * 200 + 97) * 4];
  assert.ok(spread(result) > spread(texture) + 4, `As listras ficam mais marcadas (${spread(texture)} → ${spread(result)})`);
  assert.ok(Math.abs(average(result, 0) - average(texture, 0)) < 1.5, 'O brilho médio fica o mesmo');
});

test('balanço de branco: grama e céu não enganam, e luz amarelada forte é corrigida', () => {
  const yard = grassyYard();
  const analysis = analyzePixels(yard);
  assert.ok(Math.max(...analysis.gains) - Math.min(...analysis.gains) < 0.03, `Quintal com grama: a cor fica (ganhos ${analysis.gains.map(g => g.toFixed(2))})`);
  const result = enhancePixels(copy(yard), analysis, defaultSettings(analysis));
  const wall = [85, 125];
  assert.ok(Math.abs(average(result, 2, wall) - average(result, 0, wall)) < 6, 'O muro cinza continua cinza (não fica roxo)');

  const room = analyzePixels(darkYellowRoom());
  assert.ok(room.gains[2] / room.gains[0] > 1.25, `Luz amarelada forte: o azul sobe bem mais que o vermelho (${room.gains.map(g => g.toFixed(2))})`);
});

test('a correção de cor não tinge o quase branco (céu branco, lâmpada)', () => {
  const analysis = { ...analyzePixels(brightRoom()), gains: [0.92, 1, 1.15] };
  const white = image(10, 10, () => [246, 246, 246]);
  const steps = { bright: false, win: false, wb: true, straight: false, sky: false };
  const result = enhancePixels(copy(white), analysis, { steps, adjust: { ...defaultSettings(analysis).adjust, con: 0, vib: 0, sharp: 0 } });
  assert.ok(Math.abs(result.data[0] - result.data[2]) <= 3, `O branco continua branco (${result.data[0]}, ${result.data[1]}, ${result.data[2]})`);
});

test('intensidade do realce: em 0 a foto volta a ser a original; no meio, o realce fica no meio', () => {
  const room = darkYellowRoom();
  const analysis = analyzePixels(room);
  const settings = { ...defaultSettings(analysis), steps: { ...defaultSettings(analysis).steps, straight: false } };
  assert.equal(settings.adjust.amt, 1, 'Começa em 100%');
  const zero = enhancePixels(copy(room), analysis, { ...settings, adjust: { ...settings.adjust, amt: 0, rot: 0 } });
  let maxDelta = 0;
  for (let i = 0; i < room.data.length; i += 1) maxDelta = Math.max(maxDelta, Math.abs(room.data[i] - zero.data[i]));
  assert.ok(maxDelta <= 1, `Em 0%, igual à original (diferença máxima ${maxDelta})`);
  const manual = enhancePixels(copy(room), analysis, { ...settings, adjust: { ...settings.adjust, amt: 0, rot: 0, exp: 0.5 } });
  assert.ok(luminance(manual) > luminance(zero) + 10, 'O que a pessoa mexeu à mão continua valendo em 0%');
  const full = luminance(enhancePixels(copy(room), analysis, settings));
  const half = luminance(enhancePixels(copy(room), analysis, changeAdjustment(settings, 'amt', 0.5)));
  assert.ok(half > luminance(zero) + 3 && half < full - 3, `Em 50%, o brilho fica entre os dois (${luminance(zero).toFixed(0)} < ${half.toFixed(0)} < ${full.toFixed(0)})`);
  assert.equal(isDefaultSettings(changeAdjustment(settings, 'amt', 0.5), analysis), false, 'Mudar a intensidade é um ajuste da foto');
});

test('inclinação: acha o ângulo e devolve a rotação que endireita', () => {
  for (const degrees of [3, -4.5, 7]) {
    const tilt = estimateTilt(tiltedStripes(degrees));
    assert.ok(Math.abs(tilt + degrees) <= 0.3, `Foto girada ${degrees}° pede rotação de ${-degrees}° (veio ${tilt}°)`);
  }
  assert.equal(estimateTilt(tiltedStripes(0)), 0, 'Foto reta não gira');
  assert.equal(estimateTilt(image(200, 150, () => [128, 128, 128])), 0, 'Sem bordas, não gira');
  assert.ok(photoIssues({ ...analyzePixels(tiltedStripes(3)) }).some(issue => issue.id === 'tilt' && issue.label.includes('3,0°')));
});

test('céu: encontrado na fachada, pintado só com o passo ligado e nunca nas fotos sem céu', () => {
  // Fachada: céu branco-azulado em cima, casa mais escura embaixo.
  const facade = image(300, 200, (x, y) => (y < 70 ? [228, 232, 238] : [120 + (x % 9), 96, 80]));
  const analysis = analyzePixels(facade);
  assert.equal(analysis.skyFound, true);
  const mask = skyMaskPixels(downscalePixels(facade, 180));
  assert.ok(mask && mask.horizon > 0.3 && mask.horizon < 0.42, `Horizonte perto de 35% da altura (${mask?.horizon})`);

  const settings = defaultSettings(analysis);
  assert.equal(settings.steps.sky, false, 'O céu começa desligado: teto branco também parece céu');
  const withoutSky = enhancePixels(copy(facade), analysis, settings, mask);
  assert.deepEqual(withoutSky.data, enhancePixels(copy(facade), analysis, settings, null).data, 'Sem o passo, a máscara do céu é ignorada');
  const blueness = pixels => average(pixels, 2, [0, 40]) - average(pixels, 0, [0, 40]);

  const skySettings = toggleStep(settings, analysis, 'sky');
  assert.equal(skySettings.steps.sky, true);
  const withSky = enhancePixels(copy(facade), analysis, skySettings, mask);
  assert.ok(blueness(withSky) > blueness(withoutSky) + 50, `Com o passo, o céu fica azul (${blueness(withoutSky).toFixed(0)} → ${blueness(withSky).toFixed(0)})`);
  const house = [120, 200];
  assert.ok(Math.abs(average(withSky, 2, house) - average(withoutSky, 2, house)) < 2, 'A casa não muda de cor');

  const room = analyzePixels(darkYellowRoom());
  assert.equal(toggleStep(defaultSettings(room), room, 'sky').steps.sky, false, 'Sem céu na foto, o passo não liga');
});

test('endireitar desligado zera a rotação e religado volta ao automático', () => {
  const analysis = { ...analyzePixels(tiltedStripes(3)), skyFound: false };
  const settings = defaultSettings(analysis);
  assert.equal(settings.adjust.rot, -3);
  const off = toggleStep(settings, analysis, 'straight');
  assert.equal(off.adjust.rot, 0);
  assert.equal(toggleStep(off, analysis, 'straight').adjust.rot, -3);
  assert.equal(isDefaultSettings(settings, analysis), true);
  assert.equal(isDefaultSettings(changeAdjustment(settings, 'exp', 0.5), analysis), false);
});

test('ajustes copiados para outra foto mantêm a inclinação, o céu e o automático dela', () => {
  const facade = { rotation: 1.5, skyFound: true, vibrance: 0.3, clarity: 0.4 };
  const room = { rotation: -2, skyFound: false, vibrance: 0.15, clarity: 0.3 };
  let source = toggleStep(defaultSettings(facade), facade, 'sky');
  source = changeAdjustment(changeAdjustment(source, 'exp', 0.4), 'rot', 4);
  const copied = copySettings(source, facade, defaultSettings(room), room);
  assert.equal(copied.adjust.exp, 0.4, 'A exposição vai junto');
  assert.equal(copied.adjust.rot, -2, 'A inclinação é a da própria foto');
  assert.equal(copied.steps.sky, false, 'O céu da fachada não vai para a foto interna');
  assert.equal(copied.adjust.vib, 0.15, 'A vibração automática é a da própria foto');
  assert.equal(copied.adjust.clar, 0.3, 'A definição automática é a da própria foto');
  const noStraight = copySettings(toggleStep(source, facade, 'straight'), facade, defaultSettings(room), room);
  assert.equal(noStraight.adjust.rot, 0, 'Endireitar desligado vale para todas');

  // O que mudou vai como diferença: mais 0,2 de definição na fachada é mais 0,2 na sala; no limite, para no máximo.
  const stronger = changeAdjustment(changeAdjustment(defaultSettings(facade), 'clar', 0.6), 'vib', 1);
  const relative = copySettings(stronger, facade, defaultSettings(room), room);
  assert.equal(relative.adjust.clar, 0.5);
  assert.equal(relative.adjust.vib, 0.85);
  assert.equal(copySettings(changeAdjustment(defaultSettings(facade), 'amt', 0.4), facade, defaultSettings(room), room).adjust.amt, 0.4, 'A intensidade vai junto');
  // Foto no automático copiada para outra: a outra volta ao automático dela.
  const back = copySettings(defaultSettings(facade), facade, changeAdjustment(defaultSettings(room), 'exp', 0.7), room);
  assert.equal(isDefaultSettings(back, room), true);
});

test('tamanhos, zoom da rotação, redução e nomes dos arquivos', () => {
  assert.deepEqual(fitSize(4000, 3000, 1920), { width: 1920, height: 1440 });
  assert.deepEqual(fitSize(800, 600, 1920), { width: 800, height: 600 }, 'Não aumenta foto pequena');
  assert.equal(rotationFill(400, 300, 0), 1);
  assert.ok(rotationFill(400, 300, 5) > 1.08 && rotationFill(400, 300, 5) < 1.12);

  const checker = image(4, 2, x => (x < 2 ? [0, 0, 0] : [200, 100, 50]));
  const small = downscalePixels(checker, 2);
  assert.deepEqual([...small.data], [0, 0, 0, 255, 200, 100, 50, 255]);

  assert.equal(enhancedPhotoName({ index: 2, name: 'Sala de estar.JPG', code: 'AP-123' }), 'AP-123 - 03 - Sala de estar.jpg');
  assert.equal(enhancedPhotoName({ index: 0, name: 'Cozinha: área/gourmet.heic' }), '01 - Cozinha area gourmet.jpg');
  assert.equal(enhancedPhotoName({ index: 9, name: '' }), '10 - foto.jpg');
  assert.equal(enhancedZipName({ code: 'AP-123', title: 'Apartamento no Jardim Picerno' }), 'AP-123 - Apartamento no Jardim Picerno - fotos editadas.zip');
  assert.equal(enhancedZipName(null), 'Fotos - fotos editadas.zip');
});
