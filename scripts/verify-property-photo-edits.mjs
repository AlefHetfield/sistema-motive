// Ajustes das fotos guardados no imóvel: o que vem do navegador é conferido com as regras do editor, a análise
// sozinha não apaga o ajuste de ninguém (mas troca a análise antiga pela nova), voltar ao automático limpa o
// ajuste e a saúde das fotos sai certa.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import { Prisma } from '@prisma/client';
import { createPropertyRouter } from '../api/propertyRoutes.js';
import { photoEditResponse, photoEditRow, photoHealthRow } from '../api/propertyPhotoEdits.js';
import { ANALYSIS_VERSION } from '../frontend/src/utils/photoEnhance.js';

const ANALYSIS = Object.freeze({
  blackPoint: 0.02, whitePoint: 0.9, gamma: 0.8, gains: [1, 1.05, 1.2], highlightRecovery: 0.3,
  shadowLift: 0.1, rotation: 1.5, brightness: 0.45, hotRatio: 0.01, skyFound: false, version: ANALYSIS_VERSION, cast: 0.12, vibrance: 0.08, clarity: 0.4,
  aspect: 1.333, longSide: 4000,
});
const EDITED = { steps: { bright: false, win: true, wb: true, straight: true, sky: true }, adjust: { exp: 0.5, rot: 1.5 } };

test('cada foto que chega é conferida e ganha a nota de saúde', () => {
  assert.equal(photoEditRow(null), null);
  assert.equal(photoEditRow({ driveId: '../x', analysis: ANALYSIS }), null, 'ID de Drive inválido');
  assert.equal(photoEditRow({ driveId: 'f1', analysis: { ...ANALYSIS, gamma: 'x' } }), null);
  assert.equal(photoEditRow({ driveId: 'f1', analysis: ANALYSIS, settings: 'nada' }), null);

  const analysisOnly = photoEditRow({ driveId: 'f1', analysis: ANALYSIS });
  assert.equal(Object.hasOwn(analysisOnly, 'settings'), false, 'sem settings: os ajustes guardados não mudam');
  assert.equal(analysisOnly.grade, 'fix', 'inclinada e com cor: o realce resolve');
  assert.deepEqual(analysisOnly.reasons, []);

  const edited = photoEditRow({ driveId: 'f1', analysis: ANALYSIS, settings: EDITED });
  assert.equal(edited.settings.steps.bright, false);
  assert.equal(edited.settings.steps.sky, false, 'foto sem céu não liga o céu azul');
  assert.equal(edited.settings.adjust.exp, 0.5);
  assert.equal(photoEditRow({ driveId: 'f1', analysis: ANALYSIS, settings: { steps: {}, adjust: {} } }).settings, null, 'igual ao automático: guarda nulo');
  assert.equal(photoEditRow({ driveId: 'f1', analysis: ANALYSIS, settings: null }).settings, null);

  const portrait = photoEditRow({ driveId: 'f2', analysis: { ...ANALYSIS, aspect: 0.75, longSide: 900 } });
  assert.equal(portrait.grade, 'redo');
  assert.deepEqual(portrait.reasons, ['lowres'], 'foto em pé não é motivo para refazer');
  assert.equal(photoEditRow({ driveId: 'f3', analysis: { ...ANALYSIS, rotation: 0, gains: [1, 1, 1] } }).grade, 'ok');
});

test('a resposta só diz quem ajustou quando há ajuste', () => {
  const at = new Date('2026-12-11T12:00:00Z');
  assert.equal(photoEditResponse({ driveFileId: 'f1', analysis: { bad: true } }), null);
  assert.deepEqual(photoEditResponse({ driveFileId: 'f1', analysis: ANALYSIS, settings: null, updatedAt: at, updatedByName: 'Ana' }),
    { driveId: 'f1', analysis: ANALYSIS, settings: null, updatedAt: null, updatedByName: '' });
  const withSettings = photoEditResponse({ driveFileId: 'f1', analysis: ANALYSIS, settings: EDITED, updatedAt: at, updatedByName: 'Ana' });
  assert.equal(withSettings.updatedByName, 'Ana');
  assert.equal(withSettings.settings.adjust.exp, 0.5);
});

test('resumo de saúde por imóvel, com as regras de agora', () => {
  const good = { ...ANALYSIS, rotation: 0, gains: [1, 1, 1] };
  const row = photoHealthRow({ id: 4, code: 'CA-1', title: 'Casa', photoEdits: [
    { analysis: { ...ANALYSIS, longSide: 900 } }, { analysis: { ...ANALYSIS, longSide: 900, brightness: 0.12 } }, { analysis: ANALYSIS }, { analysis: good },
    // Verificada quando foto em pé pedia foto nova: hoje está boa.
    { analysis: { ...good, aspect: 0.75 }, grade: 'redo', reasons: ['vertical'] },
    { analysis: { bad: true } },
  ] });
  assert.deepEqual({ checked: row.checked, ok: row.ok, fix: row.fix, redo: row.redo, reasons: row.reasons }, { checked: 5, ok: 2, fix: 1, redo: 2, reasons: { lowres: 2, verydark: 1 } });
});

test('API guarda, lê e resume os ajustes das fotos', async () => {
  const rows = new Map();
  const key = where => `${where.propertyId_driveFileId.propertyId}|${where.propertyId_driveFileId.driveFileId}`;
  const stored = data => ({ ...data, settings: data.settings === Prisma.DbNull ? null : data.settings ?? null });
  const prisma = {
    property: {
      findUnique: async ({ where }) => (where.id === 7 ? { id: 7 } : null),
      findMany: async () => [
        { id: 7, code: 'CA-007', title: 'Casa', neighborhood: 'Centro', city: 'Sumaré', photoEdits: [...rows.values()].filter(row => row.propertyId === 7) },
        { id: 8, code: 'AP-008', title: 'Apto', neighborhood: '', city: '', photoEdits: [] },
      ],
    },
    propertyPhotoEdit: {
      findMany: async ({ where }) => [...rows.values()].filter(row => row.propertyId === where.propertyId),
      upsert: async ({ where, create, update }) => {
        const current = rows.get(key(where));
        const record = { ...(current ? { ...current, ...stored({ ...current, ...update }) } : stored(create)), updatedAt: new Date('2026-12-11T12:00:00Z') };
        rows.set(key(where), record);
        return record;
      },
      deleteMany: async () => ({ count: 0 }),
    },
    $transaction: operations => Promise.all(operations),
    propertyListingRefresh: { upsert: async () => ({}), findUnique: async () => null, update: async () => ({}) },
  };
  const requireAuth = (req, res, next) => { req.user = { id: 3, nome: 'Ana Corretora', role: 'CORRETOR' }; next(); };
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/properties', createPropertyRouter(prisma, requireAuth));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api/properties`;
  const save = (id, edits) => fetch(`${base}/${id}/photo-edits`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ edits }) });
  try {
    assert.deepEqual(await (await fetch(`${base}/7/photo-edits`)).json(), { edits: [] });
    assert.equal((await fetch(`${base}/abc/photo-edits`)).status, 400);
    assert.equal((await save(7, [])).status, 400);
    assert.equal((await save(7, [{ driveId: 'f1', analysis: { bad: 1 } }])).status, 400);
    assert.equal((await save(99, [{ driveId: 'f1', analysis: ANALYSIS }])).status, 404);

    // A análise entra sozinha (quem só abriu as fotos), sem autor.
    let response = await save(7, [{ driveId: 'f1', analysis: ANALYSIS }, { driveId: 'f2', analysis: { ...ANALYSIS, longSide: 900 } }]);
    assert.equal(response.status, 200);
    let { edits } = await response.json();
    assert.equal(edits.length, 2);
    assert.equal(rows.get('7|f1').updatedById ?? null, null);
    assert.equal(rows.get('7|f2').grade, 'redo');

    // Ajuste da Ana na foto 1.
    ({ edits } = await (await save(7, [{ driveId: 'f1', analysis: ANALYSIS, settings: EDITED }])).json());
    const f1 = edits.find(edit => edit.driveId === 'f1');
    assert.equal(f1.settings.steps.bright, false);
    assert.equal(f1.updatedByName, 'Ana Corretora');
    assert.equal(rows.get('7|f1').updatedById, 3);

    // Outra tela que só analisou a foto 1 (de novo, com contas novas) troca a análise e não apaga o ajuste.
    await save(7, [{ driveId: 'f1', analysis: { ...ANALYSIS, gamma: 0.7 } }]);
    assert.equal(rows.get('7|f1').settings.steps.bright, false);
    assert.equal(rows.get('7|f1').analysis.gamma, 0.7, 'a análise nova entra');
    assert.equal(rows.get('7|f1').updatedByName, 'Ana Corretora', 'quem ajustou continua sendo a Ana');

    // Tela aberta antes de uma atualização do sistema (contas antigas): a análise dela não passa por cima da nova;
    // o ajuste, se vier, entra do mesmo jeito.
    const stale = { ...ANALYSIS, longSide: 900, version: ANALYSIS_VERSION - 1, gamma: 0.6 };
    await save(7, [{ driveId: 'f2', analysis: stale }]);
    assert.equal(rows.get('7|f2').analysis.gamma, 0.8, 'a análise mais nova fica');
    await save(7, [{ driveId: 'f2', analysis: stale, settings: EDITED }]);
    assert.equal(rows.get('7|f2').analysis.gamma, 0.8);
    assert.equal(rows.get('7|f2').settings.adjust.exp, 0.5, 'o ajuste entra');

    // Voltar ao automático limpa o ajuste.
    await save(7, [{ driveId: 'f1', analysis: ANALYSIS, settings: null }]);
    assert.equal(rows.get('7|f1').settings, null);

    const health = await (await fetch(`${base}/photo-health`)).json();
    assert.deepEqual(health.unchecked, [{ id: 8, code: 'AP-008', title: 'Apto' }]);
    assert.equal(health.properties.length, 1);
    assert.deepEqual({ checked: health.properties[0].checked, redo: health.properties[0].redo, reasons: health.properties[0].reasons }, { checked: 2, redo: 1, reasons: { lowres: 1 } });
  } finally {
    server.close();
  }
});
