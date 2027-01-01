// Ordem e escolha das fotos do anúncio, guardadas no imóvel: a API confere o que chega, devolve junto com a lista
// de fotos, e "ordem da pasta" apaga o registro.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import { createPropertyRouter } from '../api/propertyRoutes.js';

test('API guarda, devolve e apaga a ordem das fotos', async () => {
  const rows = new Map();
  const prisma = {
    property: { findUnique: async ({ where }) => (where.id === 7 ? { id: 7, driveFolderUrl: null } : null) },
    propertyPhotoSelection: {
      findUnique: async ({ where }) => rows.get(where.propertyId) || null,
      upsert: async ({ where, create, update }) => {
        const record = { ...(rows.has(where.propertyId) ? { ...rows.get(where.propertyId), ...update } : create), updatedAt: new Date('2026-12-25T12:00:00Z') };
        rows.set(where.propertyId, record);
        return record;
      },
      deleteMany: async ({ where }) => ({ count: rows.delete(where.propertyId) ? 1 : 0 }),
    },
    propertyListingRefresh: { upsert: async () => ({}), findUnique: async () => null, update: async () => ({}) },
  };
  const requireAuth = (req, res, next) => { req.user = { id: 3, nome: 'Ana Corretora', role: 'CORRETOR' }; next(); };
  const app = express();
  app.use(express.json());
  app.use('/api/properties', createPropertyRouter(prisma, requireAuth));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api/properties`;
  const save = (id, body) => fetch(`${base}/${id}/photo-selection`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    assert.equal((await save('abc', { selection: null })).status, 400);
    assert.equal((await save(7, {})).status, 400, 'sem o campo, não apaga nada');
    assert.equal((await save(7, { selection: { order: 'x' } })).status, 400);
    assert.equal((await save(99, { selection: { order: ['a'], hidden: [] } })).status, 404);

    const response = await save(7, { selection: { order: ['b', 'a'], hidden: ['c'] } });
    assert.equal(response.status, 200);
    const { selection } = await response.json();
    assert.deepEqual(selection, { order: ['b', 'a'], hidden: ['c'], updatedAt: '2026-12-25T12:00:00.000Z', updatedByName: 'Ana Corretora' });
    assert.equal(rows.get(7).updatedById, 3);

    const list = await (await fetch(`${base}/7/drive-photos`)).json();
    assert.deepEqual(list.selection.order, ['b', 'a'], 'a lista de fotos já traz a ordem');

    // Cômodos: ficam com a ordem; tela antiga (sem `rooms`) não os apaga, e mandar vazio apaga.
    const rooms = async selection => (await (await save(7, { selection })).json()).selection.rooms;
    assert.deepEqual(await rooms({ order: ['a', 'b'], hidden: [], rooms: { a: 'Sala', b: '' } }), { a: 'Sala' });
    assert.deepEqual(await rooms({ order: ['b', 'a'], hidden: [] }), { a: 'Sala' });
    assert.equal(await rooms({ order: ['b', 'a'], hidden: [], rooms: {} }), undefined);

    assert.deepEqual(await (await save(7, { selection: null })).json(), { selection: null });
    assert.equal(rows.size, 0, 'ordem da pasta: não guarda nada');
    assert.equal((await (await fetch(`${base}/7/drive-photos`)).json()).selection, null);
  } finally {
    server.close();
  }
});
