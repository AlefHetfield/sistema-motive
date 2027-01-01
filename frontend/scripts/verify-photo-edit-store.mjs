// Ajustes das fotos guardados no imóvel e a saúde das fotos: o que volta da API é conferido, o aviso entre abas
// chega com as fotos que mudaram, o pedido "criar capa com esta foto" vale uma vez, e o que é "refazer" sai certo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ANALYSIS_VERSION, analyzePixels, defaultSettings, photoHealth, photoHealthSummary, redoReasonsText, sanitizeAnalysis, sanitizeSettings,
} from '../src/utils/photoEnhance.js';

// Aviso entre abas sem navegador: todas as instâncias com o mesmo nome se falam, menos a que mandou.
const channels = new Set();
globalThis.BroadcastChannel = class {
  constructor(name) { this.name = name; this.onmessage = null; channels.add(this); }
  postMessage(data) { channels.forEach(channel => channel !== this && channel.name === this.name && channel.onmessage?.({ data: structuredClone(data) })); }
  close() { channels.delete(this); }
};
const { announcePhotoEdits, driveAspect, driveLongSide, editFor, handPhotoToCover, needsAnalysis, onPhotoEditsChange, photoEditMap, takeCoverHandoff } = await import('../src/utils/photoEditStore.js');

const ANALYSIS = Object.freeze({
  blackPoint: 0.02, whitePoint: 0.9, gamma: 0.8, gains: [1, 1.05, 1.2], highlightRecovery: 0.3,
  shadowLift: 0.1, rotation: 1.5, brightness: 0.45, hotRatio: 0.01, skyFound: false, version: ANALYSIS_VERSION, cast: 0.1, vibrance: 0.08, clarity: 0.4,
  aspect: 1.333, longSide: 4000, keystone: 0, keystoneRotation: 0,
});
// Análise da primeira versão das contas (sem versão, sem cast, vibração e definição).
const { version: _v, cast: _c, vibrance: _vib, clarity: _clar, ...OLD_ANALYSIS } = ANALYSIS;
const EDITED = { steps: { bright: false, win: true, wb: true, straight: true, sky: false }, adjust: { ...defaultSettings(ANALYSIS).adjust, exp: 0.4 } };

test('análise guardada só volta se fizer sentido, e dentro dos limites', () => {
  assert.equal(sanitizeAnalysis(null), null);
  assert.equal(sanitizeAnalysis([1]), null);
  assert.equal(sanitizeAnalysis({ ...ANALYSIS, gamma: 'x' }), null);
  assert.equal(sanitizeAnalysis({ ...ANALYSIS, gains: [1, 1] }), null);
  assert.equal(sanitizeAnalysis({ ...ANALYSIS, whitePoint: 0.01, blackPoint: 0.05 }), null);
  const clamped = sanitizeAnalysis({ ...ANALYSIS, rotation: 80, gains: [9, 0, 1], skyFound: 'sim', aspect: 99, longSide: 1234.6 });
  assert.equal(clamped.rotation, 10);
  assert.deepEqual(clamped.gains, [1.45, 0.7, 1]);
  assert.equal(clamped.skyFound, false);
  assert.equal(clamped.aspect, 5);
  assert.equal(clamped.longSide, 1235);
  assert.deepEqual(sanitizeAnalysis(ANALYSIS), ANALYSIS);
  const old = sanitizeAnalysis({ ...ANALYSIS, aspect: undefined, longSide: 'x' });
  assert.equal(old.aspect, null, 'análise sem o formato continua valendo');
  assert.equal(old.longSide, null);
  const first = sanitizeAnalysis(OLD_ANALYSIS);
  assert.equal(first.version, 1, 'análise sem versão é da primeira versão');
  assert.equal(first.cast, 0);
  assert.equal(sanitizeAnalysis({ ...ANALYSIS, version: 2.5 }).version, 1);
  assert.equal(sanitizeAnalysis({ ...ANALYSIS, vibrance: 9 }).vibrance, 0.5);
});

test('a análise anota o formato da foto (largura ÷ altura)', () => {
  const pixels = (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4).fill(128) });
  assert.equal(analyzePixels(pixels(40, 30)).aspect, 1.333);
  assert.equal(analyzePixels(pixels(30, 40)).aspect, 0.75);
});

test('ajustes guardados: passos desconhecidos saem, céu só se a foto tem céu, valores limitados', () => {
  assert.equal(sanitizeSettings('nada', ANALYSIS), null);
  assert.equal(sanitizeSettings([], ANALYSIS), null);
  const settings = sanitizeSettings({ steps: { bright: false, sky: true, hack: true }, adjust: { exp: 99, tint: 'x', foo: 1 } }, ANALYSIS);
  const base = defaultSettings(ANALYSIS);
  assert.deepEqual(Object.keys(settings.steps).sort(), Object.keys(base.steps).sort());
  assert.equal(settings.steps.sky, false, 'foto sem céu não liga o céu azul');
  assert.equal(sanitizeSettings({ steps: { sky: true } }, { ...ANALYSIS, skyFound: true }).steps.sky, true);
  assert.equal(settings.adjust.exp, 1.5, 'exposição limitada ao máximo do controle');
  assert.equal(settings.adjust.tint, base.adjust.tint);
});

test('saúde da foto: o que o realce resolve e o que pede foto nova', () => {
  assert.equal(photoHealth(null), null);
  assert.deepEqual(photoHealth({ ...ANALYSIS, rotation: 0, gains: [1, 1, 1] }), { grade: 'ok', redo: [], fix: [] });
  assert.deepEqual(photoHealth(ANALYSIS), { grade: 'fix', redo: [], fix: ['color', 'tilt'] });
  assert.deepEqual(photoHealth({ ...ANALYSIS, aspect: 0.75 }).redo, [], 'foto em pé não pede foto nova (nas redes sociais fica melhor)');
  assert.deepEqual(photoHealth({ ...ANALYSIS, longSide: 680 }).redo, ['lowres']);
  assert.deepEqual(photoHealth({ ...ANALYSIS, longSide: 1024 }).redo, [], '1024 px ainda serve');
  const dark = photoHealth({ ...ANALYSIS, brightness: 0.12 });
  assert.deepEqual(dark.redo, ['verydark']);
  assert.equal(dark.fix.includes('dark'), false, 'muito escura não aparece também como "escura"');
  const blown = photoHealth({ ...ANALYSIS, hotRatio: 0.39 });
  assert.deepEqual(blown.redo, ['blown']);
  assert.equal(blown.fix.includes('windows'), false);
  assert.deepEqual(photoHealth({ ...ANALYSIS, aspect: null, longSide: null }).redo, [], 'sem tamanho conhecido, não acusa');
});

test('resumo das fotos do imóvel', () => {
  const summary = photoHealthSummary([ANALYSIS, { ...ANALYSIS, longSide: 900 }, { ...ANALYSIS, aspect: 0.75, longSide: 900, brightness: 0.12 }, null]);
  assert.deepEqual(summary, { total: 4, checked: 3, ok: 0, fix: 1, redo: 2, reasons: { lowres: 2, verydark: 1 }, fewPhotos: true });
  assert.equal(photoHealthSummary(Array(8).fill(ANALYSIS)).fewPhotos, false);
  assert.equal(photoHealthSummary([]).fewPhotos, false);
  assert.equal(redoReasonsText({ lowres: 3, verydark: 1 }), '3 com resolução baixa, 1 muito escura');
  assert.equal(redoReasonsText({ vertical: 3, lowres: 1 }), '1 com resolução baixa', 'motivo que deixou de valer (em pé) não aparece');
  assert.equal(redoReasonsText({ verydark: 2, blown: 1 }), '2 muito escuras, 1 muito estourada');
});

test('lista da API vira o mapa de ajustes, conferido', () => {
  const map = photoEditMap([
    { driveId: 'f1', analysis: ANALYSIS, settings: EDITED, updatedAt: '2026-12-11T12:00:00Z', updatedByName: 'Ana' },
    { driveId: 'f2', analysis: ANALYSIS, settings: null },
    { driveId: 'f3', analysis: { bad: true } },
    { driveId: '', analysis: ANALYSIS },
  ]);
  assert.deepEqual([...map.keys()], ['f1', 'f2']);
  assert.equal(map.get('f1').settings.adjust.exp, 0.4);
  assert.equal(map.get('f1').updatedByName, 'Ana');
  assert.equal(map.get('f2').settings, null);
  assert.equal(photoEditMap('nada').size, 0);
  assert.deepEqual(editFor(map.get('f2')), { analysis: ANALYSIS, settings: defaultSettings(ANALYSIS) }, 'sem ajuste: automático sobre a análise guardada');
  assert.equal(editFor(map.get('f1')).settings.steps.bright, false);
  assert.equal(editFor(undefined), null);
  assert.equal(needsAnalysis(undefined), true);
  assert.equal(needsAnalysis(map.get('f1')), false);
});

test('análise de uma versão anterior das contas é refeita, e o ajuste de quem editou continua', () => {
  const map = photoEditMap([
    { driveId: 'old-auto', analysis: OLD_ANALYSIS, settings: null },
    { driveId: 'old-edited', analysis: OLD_ANALYSIS, settings: EDITED, updatedByName: 'Ana' },
  ]);
  assert.equal(map.size, 2, 'a análise antiga continua no mapa (a saúde da foto usa)');
  assert.equal(needsAnalysis(map.get('old-auto')), true);
  assert.equal(needsAnalysis(map.get('old-edited')), true);
  assert.equal(editFor(map.get('old-auto')), null, 'sem ajuste: a foto é analisada de novo, como se fosse nova');
  const edited = editFor(map.get('old-edited'));
  assert.equal(edited.analysis, null, 'a análise antiga não é usada');
  assert.equal(edited.settings.adjust.exp, 0.4, 'o ajuste de quem editou continua');
});

test('lado maior da foto pelo que a pasta do Drive informa', () => {
  assert.equal(driveLongSide({ imageMediaMetadata: { width: 960, height: 1280 } }), 1280);
  assert.equal(driveLongSide({ imageMediaMetadata: {} }), null);
  assert.equal(driveLongSide({}), null);
});

test('a capa em outra aba recebe na hora as fotos que mudaram no editor', () => {
  const received = [];
  const stop = onPhotoEditsChange((propertyId, changes) => received.push({ propertyId, changes }));
  announcePhotoEdits(13, [{ driveId: 'f1', analysis: ANALYSIS, settings: EDITED }]);
  announcePhotoEdits(13, []);
  assert.equal(received.length, 1, 'lista vazia não avisa');
  assert.equal(received[0].propertyId, '13');
  assert.equal(received[0].changes.get('f1').settings.adjust.exp, 0.4);
  stop();
  announcePhotoEdits(13, [{ driveId: 'f1', analysis: ANALYSIS, settings: null }]);
  assert.equal(received.length, 1, 'depois de parar de ouvir, nada chega');
});

test('"Criar capa com esta foto" vale uma vez e só para o mesmo imóvel', () => {
  handPhotoToCover({ propertyId: 13, edits: [{ driveId: 'f1', analysis: ANALYSIS, settings: null }], lead: { kind: 'drive', driveId: 'f1' } });
  const handoff = takeCoverHandoff('13');
  assert.deepEqual(handoff.lead, { kind: 'drive', driveId: 'f1' });
  assert.equal(photoEditMap(handoff.edits).size, 1, 'o estado das fotos do editor vai junto');
  assert.equal(takeCoverHandoff('13'), null, 'consumido na primeira leitura');

  handPhotoToCover({ propertyId: 13, lead: { kind: 'drive', driveId: 'f1' } });
  assert.equal(takeCoverHandoff('14'), null);
  assert.equal(takeCoverHandoff('13'), null, 'pedido de outro imóvel não reaparece depois');

  handPhotoToCover({ propertyId: '', lead: { kind: 'local', name: 'sala.jpg' } });
  assert.equal(takeCoverHandoff(null).lead.name, 'sala.jpg', 'sem imóvel nos dois lados');
});

test('a foto entra na mesa já na proporção certa, com o giro que o Drive informa', () => {
  const size = (width, height, rotation) => driveAspect({ imageMediaMetadata: { width, height, rotation } });
  assert.equal(size(4000, 2000), 2);
  assert.equal(size(4000, 2000, 1), 0.5, 'foto em pé guardada deitada');
  assert.equal(size(4000, 2000, 2), 2, 'de cabeça para baixo continua deitada');
  assert.equal(size(0, 2000), null);
  assert.equal(driveAspect({}), null);
  assert.equal(driveAspect(undefined), null);
});
