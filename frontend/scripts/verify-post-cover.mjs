import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COVER_LAYOUTS, COVER_TAGS, MAX_COVER_TAGS, clampFrame, coverFileName, coverZipName, drawPostCover, emptyFrame, formatCoverPrice,
  missingPhotoSlots, missingPhotosMessage, photoPlacement, planCoverPhotos, propertyCoverValues, slotAt,
  formatMoneyInput, moneyCaret, normalizeCoverPrice, tidyMoneyValue, toggleCoverTag,
} from '../src/utils/postCover.js';
import { buildCoverCaption } from '../src/utils/postCoverCaption.js';
import { MAX_CAROUSEL_PHOTOS, carouselFileName, drawClosingPage, drawPhotoPage } from '../src/utils/postCoverCarousel.js';
import { suggestedConditions, suggestionForm } from '../src/utils/postCoverConditions.js';
import {
  designForProperty, designFromDraft, emptyDesign, framePage, frameSlot, instagramGuides, movePage, putPhoto, settingsOf, startCarousel, togglePage,
} from '../src/utils/postCoverDesign.js';
import { coverGroups, muralArt } from '../src/utils/postCoverMural.js';
import { simulate } from '../src/utils/simulatorForm.js';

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

// ===== Formato retrato, selos e textos clicáveis =====

const draw = (cover, options) => { const fake = fakeContext(); drawPostCover(fake.ctx, { ...baseCover, ...cover }, options); return { ...fake, written: fake.texts.map(item => item.text) }; };

test('retrato é a quadrada com a foto mais alta', () => {
  const square = draw({ layout: 'sq' }), portrait = draw({ layout: 'pt' });
  assert.deepEqual(portrait.written, square.written);
  const { U, H, outW, outH } = COVER_LAYOUTS.pt;
  assert.deepEqual([outW, outH], [1080, 1350]);
  assert.ok(Math.abs(H / U - outH / outW) < 1e-9);
  assert.equal(coverFileName(COVER_LAYOUTS.pt, 'Vila Azul'), 'capa-retrato-vila-azul.png');
});

test('selos desenhados, no máximo três, e a faixa de vendido no lugar das condições', () => {
  assert.ok(draw({ layout: 'sq', tags: { fgts: true, mcmv: true } }).written.join(' ').includes('ACEITA FGTS MINHA CASA MINHA VIDA'));
  let tags = {};
  for (const { id } of COVER_TAGS) tags = toggleCoverTag(tags, id);
  assert.equal(Object.values(tags).filter(Boolean).length, MAX_COVER_TAGS);
  assert.equal(toggleCoverTag(tags, COVER_TAGS[0].id)[COVER_TAGS[0].id], false, 'desligar sempre pode');
  const { written } = draw({ layout: 'vt', tags: { vendido: true, fgts: true } });
  assert.ok(written.includes('VENDIDO') && written.includes('Vendido'));
  for (const gone of ['ENTRADA ', 'PARCELAS ', 'R$ 360 Mil', 'FGTS']) assert.ok(!written.includes(gone), gone);
});

test('cada texto da arte diz onde ficou, dentro do formato; o vazio também', () => {
  for (const layout of ['sq', 'pt', 'vt']) {
    const boxes = {};
    const { U, H } = COVER_LAYOUTS[layout];
    draw({ layout, values: { ...baseCover.values, bairro: '' } }, { onBox: (field, box) => { boxes[field] = box; } });
    assert.deepEqual(Object.keys(boxes).sort(), ['bairro', 'botao', 'cidade', 'entrada', 'parcelas', 'preco'], layout);
    assert.equal(boxes.bairro.empty, true);
    for (const [field, box] of Object.entries(boxes)) assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= U + .01 && box.y + box.h <= H, `${layout} ${field}`);
    assert.ok(boxes.cidade.y < boxes.bairro.y && boxes.bairro.y < boxes.preco.y && boxes.preco.y < boxes.botao.y, layout);
  }
});

// ===== Legenda =====

test('legenda curta, de WhatsApp, assinada e de vendido', () => {
  const property = { propertyType: 'Casa', code: 'CA0152', bedrooms: 3, sourceUrl: 'https://exemplo.com/ca0152' };
  const made = (more = {}) => buildCoverCaption({ ...baseCover, property, ...more });
  const short = made({ style: 'curta' });
  assert.ok(short.length < made().length && short.includes('R$ 360 Mil, entrada de R$ 71.900, parcelas de R$ 2.059'), short);
  const whats = made({ style: 'whatsapp', tags: { fgts: true } });
  assert.ok(whats.startsWith('*Casa à venda em Jardim Maria Antônia, Sumaré*') && whats.includes('• Aceita FGTS') && whats.includes('https://exemplo.com/ca0152') && !whats.includes('#'), whats);
  assert.ok(!made().includes('CRECI'));
  const signed = made({ contact: { phone: '(19) 90000-0000' } });
  assert.ok(signed.includes('(19) 90000-0000') && signed.includes('CRECI'));
  for (const style of ['completa', 'curta', 'whatsapp']) {
    const sold = made({ style, tags: { vendido: true } });
    assert.ok(/vendido/i.test(sold) && !sold.includes('à venda') && !sold.includes('360 Mil') && !sold.includes('#imovelavenda'), sold);
  }
  assert.ok(!buildCoverCaption({ property: { sourceUrl: 'javascript:alert(1)' }, style: 'whatsapp' }).includes('javascript'));
});

// ===== Carrossel =====

test('página de foto com e sem nome, e fechamento com contato', () => {
  const page = fakeContext();
  const image = { width: 1600, height: 1000 };
  drawPhotoPage(page.ctx, { image, frame: emptyFrame(), label: ' Cozinha ' });
  assert.deepEqual(page.texts.map(item => item.text), ['COZINHA']);
  const [{ x, y, w, h }] = page.images;
  assert.ok(x <= 0 && y <= 0 && x + w >= COVER_LAYOUTS.pt.U && y + h >= COVER_LAYOUTS.pt.H - .01, 'a foto cobre a página');
  const end = (more = {}) => { const fake = fakeContext(); drawClosingPage(fake.ctx, { ...baseCover, property: { propertyType: 'Casa', bedrooms: 3, area: 90 }, phone: '(19) 90000-0000', ...more }); return fake.texts.map(item => item.text); };
  for (const expected of ['Casa em Sumaré', 'JARDIM MARIA ANTÔNIA', '3 dormitórios, 90 m²', 'R$ 360 Mil', 'R$ 71.900', '(19) 90000-0000']) assert.ok(end().includes(expected), expected);
  assert.ok(!end({ showEntrada: false }).includes('R$ 71.900'));
  assert.ok(!end({ tags: { vendido: true } }).includes('R$ 360 Mil'));
  assert.equal(carouselFileName(8, 'Vila Azul'), 'carrossel-vila-azul-09.jpg');
});

// ===== A capa enquanto é montada =====

const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map(id => ({ id }));
const house = { id: 7, city: 'Sumaré', neighborhood: 'Vila Azul', price: 400000 };
const savedSettings = {
  layoutId: 'vt', values: { entrada: '20000', parcelas: '', cidade: 'Sumaré', bairro: 'Vila Azul', preco: '450 Mil', botao: 'Ver' }, showEntrada: true, showParcelas: false,
  tags: { doc: true }, photos: ['b', 'x', 'd'], frames: { sq: [{ z: 2, x: 1, y: 2 }], vt: [{ z: 2, x: 0, y: 0 }, { z: 3, x: 0, y: 0 }, { z: 1.5, x: 0, y: 0 }] },
  enhance: true, caption: 'Por R$ 450 Mil!', propertyPrice: 450000,
};

test('capa nova vem do cadastro; capa guardada volta como estava, com o valor de agora', () => {
  const fresh = designForProperty({ property: house, files });
  assert.deepEqual(fresh.design.slots, ['a', 'b', 'c']);
  assert.equal(fresh.design.values.preco, '400 Mil');
  assert.equal(fresh.design.values.entrada, '');
  assert.equal(fresh.price, null);
  const { design, price } = designForProperty({ property: house, files, settings: savedSettings });
  assert.deepEqual(design.slots, ['b', 'a', 'd'], 'a foto apagada dá lugar à próxima');
  assert.deepEqual(design.frames.vt.map(frame => frame.z), [2, 1, 1.5], 'o enquadramento só volta para a mesma foto');
  assert.deepEqual(design.frames.pt, [emptyFrame()], 'capa de antes do retrato');
  assert.equal(design.values.entrada, '20.000');
  assert.equal(design.caption, 'Por R$ 400 Mil!');
  assert.deepEqual(price, { from: '450 Mil', to: '400 Mil', dropped: true, captionOutdated: false });
  assert.equal(design.pages, null);
});

test('sem conseguir listar as fotos, as guardadas não são trocadas nem perdidas', () => {
  const settings = { ...savedSettings, carousel: { pages: [{ id: 'e', label: 'Sala', frame: emptyFrame() }], closing: false } };
  const { design } = designForProperty({ property: house, files: [], photosFailed: true, settings });
  assert.deepEqual(design.slots, ['b', 'x', 'd']);
  const again = settingsOf(design, house);
  assert.deepEqual(again.photos, savedSettings.photos);
  assert.deepEqual(again.carousel, settings.carousel);
});

test('foto mandada pelo editor de fotos entra como principal', () => {
  assert.deepEqual(designForProperty({ property: house, files, settings: savedSettings, lead: 'd' }).design.slots, ['d', 'b', 'a']);
  const { design } = designForProperty({ property: house, files, lead: 'local:1' });
  assert.deepEqual(design.slots, ['local:1', 'a', 'b']);
  assert.deepEqual(settingsOf(design, house).photos, [null, 'a', 'b'], 'foto do computador não é gravada');
});

test('trocar fotos, enquadrar e montar o carrossel', () => {
  const start = { ...emptyDesign(), slots: ['a', 'b', 'c'], frames: { sq: [{ z: 2, x: 0, y: 0 }], pt: [emptyFrame()], vt: [{ z: 2, x: 0, y: 0 }, emptyFrame(), { z: 3, x: 0, y: 0 }] } };
  const swapped = putPhoto(start, 0, 'b');
  assert.deepEqual(swapped.slots, ['b', 'a', 'c'], 'a foto que já estava na capa troca de lugar');
  assert.deepEqual(swapped.frames.vt.map(frame => frame.z), [1, 1, 3]);
  assert.equal(putPhoto(start, 1, 'b'), start);
  const image = { width: 4000, height: 3000 };
  assert.equal(frameSlot(start, 0, image, frame => ({ ...frame, z: 9 })).frames.sq[0].z, 3);
  assert.deepEqual(frameSlot({ ...start, format: 'ca' }, 0, image, () => ({ z: 2, x: 0, y: 0 })).frames.pt[0], { z: 2, x: 0, y: 0 }, 'a capa do carrossel é a retrato');

  let design = startCarousel({ ...start, format: 'ca' }, files);
  assert.deepEqual(design.pages.map(page => page.key), ['b', 'c', 'd', 'e', 'f']);
  assert.equal(startCarousel({ ...design, pages: [] }, files).pages.length, 0, 'esvaziado de propósito');
  for (const key of ['g', 'h', 'i', 'j']) design = togglePage(design, key);
  assert.equal(design.pages.length, MAX_CAROUSEL_PHOTOS);
  design = movePage(movePage(design, 'd', -1), 'b', -1);
  assert.deepEqual(design.pages.slice(0, 3).map(page => page.key), ['b', 'd', 'c']);
  assert.equal(framePage(design, 'd', image, frame => ({ ...frame, z: 2 })).pages[1].frame.z, 2);
  assert.ok(!togglePage(design, 'd').pages.some(page => page.key === 'd'));

  const named = startCarousel({ ...start, format: 'ca' }, files.map(file => (file.id === 'c' ? { ...file, room: 'Cozinha' } : file)));
  assert.deepEqual(named.pages.slice(0, 3).map(page => page.label), ['', 'Cozinha', ''], 'o cômodo marcado no editor de fotos já vem na página');
  assert.equal(togglePage(named, 'g', 'Sala').pages.at(-1).label, 'Sala');
});

test('capa avulsa volta com os textos deste navegador; rascunho estragado não atrapalha', () => {
  const design = designFromDraft({ layoutId: 'vt', values: { bairro: 'Centro', entrada: '20000', outro: 1 }, showEntrada: false, tags: { doc: true, preco: 'sim' } });
  assert.equal(design.format, 'vt');
  assert.equal(design.values.entrada, '20.000');
  assert.equal(design.values.botao, 'Saiba mais');
  assert.deepEqual([design.showEntrada, design.tags], [false, { doc: true }]);
  for (const broken of [null, 'x', { layoutId: 'zz', values: 3, tags: null }]) assert.equal(designFromDraft(broken).format, 'sq');
});

test('o que o Instagram corta: laterais na grade do perfil, topo e rodapé nos stories', () => {
  assert.deepEqual(instagramGuides('sq').map(guide => guide.width), [12.5, 12.5]);
  assert.ok(instagramGuides('pt')[0].width > 3 && instagramGuides('pt')[0].width < 3.5);
  assert.equal(instagramGuides('vt').length, 2);
});

// ===== Mural =====

test('mural: o que mudou de preço primeiro, sem capa só o que está à venda', () => {
  const at = (id, more = {}) => ({ id, code: `C${id}`, neighborhood: `Bairro ${id}`, city: 'Sumaré', price: 300000, status: 'Disponível', createdAt: `2026-01-0${id}`, ...more });
  const cover = (propertyId, price, updatedAt) => ({ propertyId, updatedAt, settings: { ...savedSettings, propertyPrice: price } });
  const properties = [at(1), at(2), at(3, { status: 'Indisponível' }), at(4), at(5, { driveFolderUrl: 'x' }), at(6, { status: 'Indisponível' }), at(7, { neighborhood: 'São José' })];
  const covers = [cover(1, 300000, '2026-02-01'), cover(2, 350000, '2026-02-02'), cover(3, 350000, '2026-02-03')];
  const ids = groups => Object.fromEntries(Object.entries(groups).map(([name, list]) => [name, list.map(item => item.property.id)]));
  assert.deepEqual(ids(coverGroups(properties, covers)), { outdated: [2], missing: [5, 7, 4], ready: [3, 1] });
  assert.deepEqual(ids(coverGroups(properties, covers, 'sao jose sumare')).missing, [7]);
  assert.equal(muralArt(properties[1], covers[1], null).values.preco, '300 Mil', 'a arte já mostra o valor de agora');
  assert.equal(muralArt(properties[0], covers[0], null).values.preco, '450 Mil', 'sem mudança, o texto guardado');
  assert.equal(muralArt(properties[3], null, null).showEntrada, false);
});

// ===== Entrada e parcela pelo simulador =====

test('condições sugeridas saem do simulador, arredondadas para cima', () => {
  const profile = { income: '5.000,00', age: '30', modality: 'MCMV' };
  const property = { price: 230000, city: 'SUMARE' };
  const { form, error } = suggestionForm(property, profile, new Date(2026, 1, 28));
  assert.equal(error, undefined);
  assert.equal(form.municipality, 'Sumaré');
  assert.equal(form.birthDate, '28/02/1996');
  const result = simulate(form);
  const { entrada, parcelas } = suggestedConditions(result);
  const number = text => Number(text.replaceAll('.', ''));
  assert.ok(number(entrada) >= result.requiredEntry && number(entrada) - result.requiredEntry < 100, `${entrada} ${result.requiredEntry}`);
  assert.ok(number(parcelas) >= result.installment.total && number(parcelas) - result.installment.total < 10, `${parcelas} ${result.installment.total}`);
  assert.deepEqual(suggestedConditions({ requiredEntry: 46000, installment: { total: 1450 } }), { entrada: '46.000', parcelas: '1.450' });
  assert.match(suggestionForm({ price: 0 }, profile).error, /sem valor/);
  assert.match(suggestionForm(property, { ...profile, income: '' }).error, /renda/);
  assert.match(suggestionForm(property, { ...profile, age: '9' }).error, /idade/);
  assert.match(suggestionForm({ price: 1, city: 'Cidade que não existe' }, profile).error, /cidade/);
  assert.equal(suggestionForm({ price: 1, city: 'Cidade que não existe' }, { ...profile, modality: 'SBPE' }).error, undefined);
});
