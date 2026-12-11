import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import { createPropertyRouter } from '../api/propertyRoutes.js';
import { sanitizePostCoverSettings } from '../api/postCoverSettings.js';

test('configuração da capa é conferida e limitada', () => {
  assert.equal(sanitizePostCoverSettings(null), null);
  assert.equal(sanitizePostCoverSettings([]), null);
  const settings = sanitizePostCoverSettings({
    layoutId: 'xx',
    values: { entrada: '71.900', bairro: 'x'.repeat(500), extra: 'ignorado', cidade: 12 },
    showEntrada: false,
    tags: { preco: true, doc: 'sim' },
    photos: ['abc_DEF-1', '../etc/passwd', null, 'quarto'],
    frames: { sq: [{ z: 9, x: 99999, y: 'NaN' }], vt: [{ z: 2, x: -10, y: 5 }] },
    caption: 'y'.repeat(3000),
    propertyPrice: '430000',
  });
  assert.equal(settings.layoutId, 'sq');
  assert.deepEqual(Object.keys(settings.values), ['entrada', 'parcelas', 'cidade', 'bairro', 'preco', 'botao']);
  assert.equal(settings.values.entrada, '71.900');
  assert.equal(settings.values.bairro.length, 120);
  assert.equal(settings.values.cidade, '');
  assert.equal(settings.showEntrada, false);
  assert.equal(settings.showParcelas, true);
  assert.deepEqual(settings.tags, { preco: true, doc: false });
  assert.deepEqual(settings.photos, ['abc_DEF-1', null, null], 'só IDs de Drive válidos, no máximo 3');
  assert.deepEqual(settings.frames.sq, [{ z: 3, x: 5000, y: 0 }]);
  assert.deepEqual(settings.frames.vt, [{ z: 2, x: -10, y: 5 }, { z: 1, x: 0, y: 0 }, { z: 1, x: 0, y: 0 }]);
  assert.equal(settings.caption.length, 2200);
  assert.equal(settings.propertyPrice, 430000);
  assert.equal(sanitizePostCoverSettings({ propertyPrice: null }).propertyPrice, null);
  assert.equal(sanitizePostCoverSettings({}).caption, null, 'sem legenda editada, a legenda é a automática');
  assert.equal(sanitizePostCoverSettings({ enhance: true }).enhance, true);
  assert.equal(sanitizePostCoverSettings({ enhance: 'sim' }).enhance, false);
  assert.equal(sanitizePostCoverSettings({}).enhance, false, 'capa guardada antes do realce volta sem realce');
});

test('capa do imóvel é guardada e lida pela API', async () => {
  const covers = new Map();
  const prisma = {
    property: { findUnique: async ({ where }) => (where.id === 7 ? { id: 7 } : null) },
    propertyPostCover: {
      findUnique: async ({ where }) => covers.get(where.propertyId) || null,
      upsert: async ({ where, create, update }) => {
        const record = { ...(covers.get(where.propertyId) || create), ...(covers.has(where.propertyId) ? update : {}), updatedAt: new Date('2026-12-08T12:00:00Z') };
        covers.set(where.propertyId, record);
        return record;
      },
    },
    propertyListingRefresh: { upsert: async () => ({}), findUnique: async () => null, update: async () => ({}) },
  };
  const requireAuth = (req, res, next) => { req.user = { id: 3, nome: 'Ana Corretora', role: 'CORRETOR' }; next(); };
  const app = express();
  app.use(express.json());
  app.use('/api/properties', createPropertyRouter(prisma, requireAuth));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api/properties`;
  try {
    assert.deepEqual(await (await fetch(`${base}/7/post-cover`)).json(), { cover: null });
    assert.equal((await fetch(`${base}/abc/post-cover`)).status, 400);

    const save = (id, body) => fetch(`${base}/${id}/post-cover`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await save(7, { settings: 'nada' })).status, 400);
    assert.equal((await save(99, { settings: { layoutId: 'vt' } })).status, 404);

    const saved = await save(7, { settings: { layoutId: 'vt', values: { entrada: '71.900', preco: '430 Mil' }, tags: { doc: true }, photos: ['f1', 'f2', 'f3'], propertyPrice: 430000 } });
    assert.equal(saved.status, 200);
    const { cover } = await saved.json();
    assert.equal(cover.updatedByName, 'Ana Corretora');
    assert.equal(cover.settings.layoutId, 'vt');
    assert.deepEqual(cover.settings.photos, ['f1', 'f2', 'f3']);
    assert.equal(covers.get(7).updatedById, 3);

    const read = await (await fetch(`${base}/7/post-cover`)).json();
    assert.equal(read.cover.settings.values.entrada, '71.900');
    assert.equal(read.cover.settings.tags.doc, true);
  } finally {
    server.close();
  }
});
