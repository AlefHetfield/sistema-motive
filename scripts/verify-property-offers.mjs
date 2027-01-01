// Imóveis para cruzar com interessados: a queda de preço que fica guardada e a lista enxuta que a tela usa.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import express from 'express';
import { priceDrop } from '../api/propertyPriceDrop.js';
import { createPropertyRouter } from '../api/propertyRoutes.js';

test('só a queda de preço fica guardada', () => {
  const now = new Date('2027-01-05T12:00:00Z');
  assert.deepEqual(priceDrop(350000, 330000, now), { previousPrice: 350000, priceDroppedAt: now });
  for (const same of [undefined, 350000]) assert.deepEqual(priceDrop(350000, same, now), {}, 'sem mudança de preço, o que já estava guardado fica');
  assert.deepEqual(priceDrop(null, null, now), {});
  const cleared = { previousPrice: null, priceDroppedAt: null };
  assert.deepEqual(priceDrop(330000, 350000, now), cleared, 'subiu: não está mais mais barato');
  assert.deepEqual(priceDrop(null, 350000, now), cleared, 'ganhou preço, não baixou');
  assert.deepEqual(priceDrop(350000, null, now), cleared);
  assert.deepEqual(priceDrop(3500000, 350000, now), cleared, 'um zero a mais corrigido não é desconto');
});

// Cria e apaga só os próprios registros, e recusa banco remoto.
test('API com PostgreSQL: o preço que cai fica guardado, na edição e pelo site, e a lista para cruzar não leva o proprietário', { timeout: 60_000 }, async () => {
  const database = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(database.hostname), 'Este teste só pode usar banco local.');
  const prisma = new PrismaClient();
  const code = `T-${randomUUID().slice(0, 8)}`;
  const coordinatorId = -randomInt(1000000, 2000000000);
  let server, id, sitePrice;
  // A atualização pelo site só enxerga o imóvel deste teste, e o anúncio é simulado.
  const scoped = new Proxy(prisma, { get: (target, key) => (key !== '$transaction' ? target[key] : operation => target.$transaction(tx => operation(new Proxy(tx, { get: (inner, name) => (name !== 'property' ? inner[name] : { ...Object.fromEntries(['findUnique', 'update'].map(method => [method, args => { assert.equal(args.where.id, id); return inner.property[method](args); }])), findMany: args => inner.property.findMany({ ...args, where: { id } }) }) })))) });
  const listingRefreshOptions = { coordinatorId, preview: async sourceUrl => ({ sourceUrl, property: { price: sitePrice } }) };
  try {
    const app = express();
    app.use(express.json());
    app.use('/properties', createPropertyRouter(scoped, (req, _res, next) => { req.user = { id: null, nome: 'Teste', role: 'ADM' }; next(); }, { listingRefreshOptions }));
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => { server.once('listening', resolve); });
    const call = async (method, path, body) => (await fetch(`http://127.0.0.1:${server.address().port}/properties${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })).json();
    const fields = { code, title: 'Imóvel de teste', address: 'Rua Um, 1', city: 'Sumaré', propertyType: 'Casa', status: 'Disponível', price: 350000, ownerName: 'Dona Teste', ownerWhatsapp: '19999990000', latitude: -22.8, longitude: -47.2 };
    ({ id } = await prisma.property.create({ data: fields }));
    const saved = async more => { const row = await call('PUT', `/${id}`, { ...fields, ...more }); return [row.price, row.previousPrice, Boolean(row.priceDroppedAt)]; };
    assert.deepEqual(await saved({ price: 330000, previousPrice: 1, priceDroppedAt: '2020-01-01' }), [330000, 350000, true]);
    assert.deepEqual(await saved({ price: 330000, title: 'Outro título' }), [330000, 350000, true], 'salvar outra coisa não apaga a queda');
    assert.deepEqual(await saved({ price: 340000 }), [340000, null, false]);

    await prisma.property.update({ where: { id }, data: { sourceUrl: `https://www.motiveimoveis.com/imovel/${code}` } });
    sitePrice = 325000;
    const { job } = await call('POST', '/refresh-listings', { action: 'start' });
    assert.equal(job.total, 1);
    const [updated] = (await call('POST', '/refresh-listings', { action: 'step', jobId: job.id })).updated;
    assert.deepEqual([updated.price, updated.previousPrice, Boolean(updated.priceDroppedAt)], [325000, 340000, true], 'baixou no anúncio do site');

    const listed = (await call('GET', '/?view=offers')).find(item => item.id === id);
    assert.equal(listed.price, 325000);
    for (const key of ['status', 'propertyType', 'city', 'bedrooms', 'createdAt', 'previousPrice', 'priceDroppedAt', 'photoUrl', 'driveFolderUrl']) assert.ok(key in listed, key);
    for (const key of ['ownerName', 'ownerWhatsapp', 'address', 'captador', 'description']) assert.ok(!(key in listed), key);
  } finally {
    if (id) await prisma.property.delete({ where: { id } });
    await prisma.propertyListingRefresh.deleteMany({ where: { id: coordinatorId } });
    server?.close();
    await prisma.$disconnect();
  }
});
