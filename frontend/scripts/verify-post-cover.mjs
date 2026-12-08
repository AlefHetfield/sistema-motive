import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COVER_LAYOUTS, buildCoverCaption, clampFrame, coverFileName, coverZipName, drawPostCover, emptyFrame, formatCoverPrice,
  missingPhotoSlots, missingPhotosMessage, photoPlacement, planCoverPhotos, propertyCoverValues, slotAt,
  formatMoneyInput, moneyCaret, normalizeCoverPrice, tidyMoneyValue,
} from '../src/utils/postCover.js';

// Contexto de canvas falso: guarda os textos escritos e as imagens desenhadas; o resto não faz nada.
function fakeContext() {
  const texts = [];
  const images = [];
  const transforms = [];
  const state = { font: '10px sans-serif' };
  const methods = {
    setTransform: (...matrix) => transforms.push(matrix),
    fillText: (text, x, y) => texts.push({ text, x, y, font: state.font }),
    drawImage: (image, x, y, w, h) => images.push({ image, x, y, w, h }),
    measureText: text => ({ width: String(text).length * Number(/(\d+(?:\.\d+)?)px/.exec(state.font)?.[1] || 10) * 0.6 }),
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  const ctx = new Proxy(state, {
    get: (target, key) => (key in methods ? methods[key] : key in target ? target[key] : () => {}),
    set: (target, key, value) => { target[key] = value; return true; },
  });
  return { ctx, texts, images, transforms };
}

const baseCover = {
  values: { entrada: '71.900', parcelas: '2.059', cidade: 'Sumaré', bairro: 'Jardim Maria Antônia', preco: '360 Mil', botao: 'Saiba mais' },
  showEntrada: true, showParcelas: true, tags: { preco: false, doc: false }, tagImages: {}, photos: [], frames: [],
};

test('valor do imóvel no formato das capas', () => {
  assert.equal(formatCoverPrice(360000), '360 Mil');
  assert.equal(formatCoverPrice(215500), '215,5 Mil');
  assert.equal(formatCoverPrice(1200000), '1,2 Milhão');
  assert.equal(formatCoverPrice(2350000), '2,35 Milhões');
  assert.equal(formatCoverPrice(null), '');
  assert.equal(formatCoverPrice(0), '');
});

test('dados do imóvel preenchem cidade, bairro e valor', () => {
  assert.deepEqual(propertyCoverValues({ city: ' Sumaré ', neighborhood: 'Parque das Flores', price: 215000 }), { cidade: 'Sumaré', bairro: 'Parque das Flores', preco: '215 Mil' });
  assert.deepEqual(propertyCoverValues({}), { cidade: '', bairro: '', preco: '' });
});

test('nome do arquivo sem acentos nem espaços', () => {
  assert.equal(coverFileName(COVER_LAYOUTS.vt, 'Jardim Maria Antônia'), 'capa-vertical-jardim-maria-antonia.png');
  assert.equal(coverFileName(COVER_LAYOUTS.sq, '  '), 'capa-quadrada-imovel.png');
  assert.equal(coverZipName('Jardim Maria Antônia'), 'capas-jardim-maria-antonia.zip');
  assert.equal(coverZipName(''), 'capas-imovel.zip');
});

test('a foto sempre cobre o espaço: zoom e deslocamento ficam no limite', () => {
  const slot = COVER_LAYOUTS.sq.slots[0];
  const image = { width: 4000, height: 3000 };
  const centered = photoPlacement(slot, image, emptyFrame());
  assert.ok(centered.w >= slot.w && centered.h >= slot.h);
  const pushed = clampFrame(slot, image, { z: 9, x: 99999, y: -99999 });
  assert.equal(pushed.z, 3);
  const placed = photoPlacement(slot, image, pushed);
  assert.ok(placed.dx <= slot.x && placed.dy <= slot.y, 'sem borda vazia em cima e à esquerda');
  assert.ok(placed.dx + placed.w >= slot.x + slot.w && placed.dy + placed.h >= slot.y + slot.h, 'sem borda vazia embaixo e à direita');
  assert.deepEqual(clampFrame(slot, null, { z: 2, x: 5, y: 5 }), emptyFrame());
});

test('clique na capa encontra o espaço da foto', () => {
  const vertical = COVER_LAYOUTS.vt;
  assert.equal(slotAt(vertical, { x: 400, y: 300 }), 0);
  assert.equal(slotAt(vertical, { x: 100, y: 900 }), 1);
  assert.equal(slotAt(vertical, { x: 600, y: 900 }), 2);
  assert.equal(slotAt(vertical, { x: 400, y: 1300 }), -1);
});

test('capa quadrada escreve condições e textos do imóvel', () => {
  const { ctx, texts } = fakeContext();
  drawPostCover(ctx, { ...baseCover, layout: 'sq' });
  const written = texts.map(item => item.text);
  for (const expected of ['ENTRADA ', 'R$ 71.900', 'PARCELAS ', 'R$ 2.059', 'Sumaré', 'JARDIM MARIA ANTÔNIA', 'R$ 360 Mil', 'SAIBA MAIS']) {
    assert.ok(written.includes(expected), `falta "${expected}" em ${JSON.stringify(written)}`);
  }
  assert.ok(written.includes('Foto 1'), 'sem foto, o espaço mostra o convite para escolher');
});

test('entrada e parcelas desligadas ou vazias não aparecem', () => {
  const { ctx, texts } = fakeContext();
  drawPostCover(ctx, { ...baseCover, layout: 'vt', showEntrada: false, values: { ...baseCover.values, parcelas: '  ' } });
  const written = texts.map(item => item.text);
  assert.ok(!written.includes('ENTRADA '));
  assert.ok(!written.includes('PARCELAS '));
  assert.deepEqual(written.filter(text => text.startsWith('Foto ')), ['Foto 1', 'Foto 2', 'Foto 3']);
});

test('fotos e selos ligados são desenhados', () => {
  const { ctx, images, texts } = fakeContext();
  const photo = { width: 1600, height: 1200 };
  const seal = { naturalWidth: 420, naturalHeight: 403 };
  drawPostCover(ctx, { ...baseCover, layout: 'sq', photos: [photo], frames: [emptyFrame()], tags: { preco: true, doc: false }, tagImages: { preco: seal, doc: seal } });
  assert.deepEqual(images.map(item => item.image), [photo, seal]);
  assert.ok(!texts.some(item => item.text === 'Foto 1'));
});

test('miniatura desenha a mesma capa em escala menor', () => {
  const full = fakeContext();
  drawPostCover(full.ctx, { ...baseCover, layout: 'vt' });
  const thumb = fakeContext();
  drawPostCover(thumb.ctx, { ...baseCover, layout: 'vt' }, { scale: 0.2 });
  const k = COVER_LAYOUTS.vt.outW / COVER_LAYOUTS.vt.U;
  assert.ok(Math.abs(full.transforms[0][0] - k) < 1e-9);
  assert.ok(Math.abs(thumb.transforms[0][0] - k * 0.2) < 1e-9);
  assert.deepEqual(thumb.transforms.at(-1), [1, 0, 0, 1, 0, 0], 'volta ao normal no fim');
  assert.deepEqual(thumb.texts.map(item => item.text), full.texts.map(item => item.text));
});

test('aviso de fotos faltando para exportar', () => {
  const photo = { width: 10, height: 10 };
  assert.deepEqual(missingPhotoSlots('sq', [photo, null, null]), []);
  assert.deepEqual(missingPhotoSlots('vt', [photo, null, null]), [1, 2]);
  assert.deepEqual(missingPhotoSlots('vt', []), [0, 1, 2]);
  assert.equal(missingPhotosMessage('vt', [1, 2]), 'A capa vertical está sem as fotos 2 e 3.');
  assert.equal(missingPhotosMessage('vt', [0, 1, 2]), 'A capa vertical está sem as fotos 1, 2 e 3.');
  assert.equal(missingPhotosMessage('vt', [2]), 'A capa vertical está sem a foto 3.');
  assert.equal(missingPhotosMessage('sq', [0]), 'A capa quadrada está sem foto.');
  assert.equal(missingPhotosMessage('sq', []), '');
});

test('capa guardada: cada foto do Drive volta ao seu espaço e o resto é completado em ordem', () => {
  const files = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id }));
  const ids = plan => plan.map(item => item && `${item.file.id}${item.saved ? '*' : ''}`);
  assert.deepEqual(ids(planCoverPhotos(files)), ['a', 'b', 'c']);
  assert.deepEqual(ids(planCoverPhotos(files, ['d', null, 'b'])), ['d*', 'a', 'b*']);
  assert.deepEqual(ids(planCoverPhotos(files, ['x', 'e', 'y'])), ['a', 'e*', 'b'], 'foto apagada do Drive é substituída');
  assert.deepEqual(ids(planCoverPhotos(files.slice(0, 1), ['z', 'z', 'z'])), ['a', null, null]);
  assert.deepEqual(ids(planCoverPhotos([], ['a'])), [null, null, null]);
});

test('legenda do Instagram com condições, características e hashtags', () => {
  const property = { propertyType: 'Casa', code: 'CA0152', bedrooms: 3, suites: 1, bathrooms: 2, parkingSpaces: 2, area: 120, landArea: 250 };
  const caption = buildCoverCaption({ ...baseCover, tags: { preco: true, doc: true }, property });
  assert.equal(caption, [
    '🏡 Casa à venda em Jardim Maria Antônia, Sumaré\n⬇️ BAIXOU O PREÇO!',
    '💰 R$ 360 Mil\n✅ Entrada de R$ 71.900\n✅ Parcelas de R$ 2.059\n📄 Documentação inclusa',
    '📐 3 dormitórios · 1 suíte · 2 banheiros · 2 vagas · 120 m² · terreno de 250 m²',
    '📲 Chame no direct ou no WhatsApp e agende sua visita!\nCódigo: CA0152',
    '#imoveis #imovelavenda #casaavenda #sumare #jardimmariaantonia',
  ].join('\n\n'));
});

test('legenda sem imóvel, sem condições escondidas e de terreno', () => {
  const plain = buildCoverCaption({ ...baseCover, showEntrada: false, showParcelas: false });
  assert.ok(plain.startsWith('🏡 Imóvel à venda em Jardim Maria Antônia, Sumaré\n\n💰 R$ 360 Mil\n\n📲'), plain);
  assert.ok(!plain.includes('Entrada') && !plain.includes('Parcelas') && !plain.includes('📐') && !plain.includes('Código'));
  assert.ok(plain.endsWith('\n#imoveis #imovelavenda #sumare #jardimmariaantonia'), 'sem hashtag repetida');
  const land = buildCoverCaption({ values: { cidade: 'Hortolândia', preco: '180 Mil' }, property: { propertyType: 'Terreno', landArea: 300, bedrooms: 0 } });
  assert.ok(land.includes('🏡 Terreno à venda em Hortolândia\n'), land);
  assert.ok(land.includes('📐 300 m²\n'), land);
  assert.ok(land.includes('#terrenoavenda #hortolandia'), land);
  assert.equal(buildCoverCaption({ property: { propertyType: 'Comercial' } }).split('\n')[0], '🏡 Imóvel comercial à venda');
});

test('entrada e parcelas ganham ponto de milhar enquanto se digita', () => {
  assert.equal(formatMoneyInput('20000'), '20.000');
  assert.equal(formatMoneyInput('2000'), '2.000');
  assert.equal(formatMoneyInput('71.900'), '71.900');
  assert.equal(formatMoneyInput('1234567'), '1.234.567');
  assert.equal(formatMoneyInput('2059,9'), '2.059,9');
  assert.equal(formatMoneyInput('2.059,987'), '2.059,98');
  assert.equal(formatMoneyInput('R$ 300'), '300');
  assert.equal(formatMoneyInput('007'), '7');
  assert.equal(formatMoneyInput(','), '0,');
  assert.equal(formatMoneyInput(''), '');
  assert.equal(formatMoneyInput('abc'), '');
});

test('o cursor continua no mesmo algarismo depois de formatar', () => {
  // Digitou o 5º zero no fim: "2000|0" → "20.000|"
  assert.equal(moneyCaret('20000', 5, '20.000'), 6);
  // Digitou "1" no meio: "2.0|1|00" (cursor depois do 1) → "20.100" com o cursor depois do 1
  assert.equal(moneyCaret('2.0100', 4, '20.100'), 4);
  // Apagou o ponto: o cursor fica depois do mesmo algarismo
  assert.equal(moneyCaret('20000', 2, '20.000'), 2);
  assert.equal(moneyCaret('', 0, ''), 0);
});

test('valores antigos sem ponto são arrumados; textos ficam como estão', () => {
  assert.equal(tidyMoneyValue('20000'), '20.000');
  assert.equal(tidyMoneyValue('2.059,90'), '2.059,90');
  assert.equal(tidyMoneyValue('A combinar'), 'A combinar');
  assert.equal(tidyMoneyValue(undefined), '');
});

test('valor do imóvel só com números vira o formato da capa', () => {
  assert.equal(normalizeCoverPrice('335000'), '335 Mil');
  assert.equal(normalizeCoverPrice('335.000'), '335 Mil');
  assert.equal(normalizeCoverPrice('1.250.000,00'), '1,25 Milhão');
  assert.equal(normalizeCoverPrice(' 215500 '), '215,5 Mil');
  assert.equal(normalizeCoverPrice('335 Mil'), '335 Mil');
  assert.equal(normalizeCoverPrice('350'), '350');
  assert.equal(normalizeCoverPrice(''), '');
});
