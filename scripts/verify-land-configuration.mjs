import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import { landConfigurationFromArea, withLandConfiguration } from '../api/landConfiguration.js';
import { createPropertyRouter } from '../api/propertyRoutes.js';
import * as screen from '../frontend/src/utils/landConfiguration.js';

const copy = value => structuredClone(value);

test('metragem do terreno define a configuração: até 125 Meio, abaixo de 250 Intermediário, 250 ou mais Inteiro', () => {
  const cases = [
    [null, null], [undefined, null], ['', null], [0, null], [-10, null], ['abc', null],
    [1, 'Meio'], [125, 'Meio'], ['125', 'Meio'],
    [125.01, 'Intermediário'], [126, 'Intermediário'], ['180', 'Intermediário'], [249, 'Intermediário'], [249.99, 'Intermediário'],
    [250, 'Inteiro'], ['250', 'Inteiro'], [250.01, 'Inteiro'], [353, 'Inteiro'],
  ];
  for (const [area, expected] of cases) {
    assert.equal(landConfigurationFromArea(area), expected, `API: ${area}`);
    assert.equal(screen.landConfigurationFromArea(area), expected, `Tela: ${area}`);
  }
});

test('só casa e sobrado recebem configuração; sem metragem vale a escolha manual', () => {
  const save = data => withLandConfiguration({ ...data }).landConfiguration;
  assert.equal(save({ propertyType: 'Casa', landArea: 200, landConfiguration: 'Inteiro' }), 'Intermediário');
  assert.equal(save({ propertyType: 'Sobrado', landArea: 300, landConfiguration: null }), 'Inteiro');
  assert.equal(save({ propertyType: 'Casa', landArea: null, landConfiguration: 'Meio' }), 'Meio');
  assert.equal(save({ propertyType: 'Casa', landArea: null, landConfiguration: null }), null);
  assert.equal(save({ propertyType: 'Lote', landArea: 300, landConfiguration: 'Meio' }), null);

  const show = screen.propertyLandConfiguration;
  assert.equal(show({ propertyType: 'Casa', landArea: 200, landConfiguration: 'Inteiro' }), 'Intermediário');
  assert.equal(show({ propertyType: 'Casa', landArea: null, landConfiguration: 'Meio' }), 'Meio');
  assert.equal(show({ propertyType: 'Apartamento', landArea: 300, landConfiguration: null }), null);
  assert.equal(show(null), null);
  assert.equal(screen.landConfigurationOptionLabel('Meio'), 'Meio · até 125 m²');
});

// Banco falso: só o que as rotas de imóveis usam aqui.
function fakePrisma(initial) {
  const properties = new Map(initial.map(property => [property.id, { landArea: null, landConfiguration: null, propertyType: null, ...property }]));
  let refreshRow = null;
  let clock = Date.parse('2026-12-03T12:00:00Z');
  const tx = {
    propertyListingRefresh: {
      upsert: async ({ create }) => {
        refreshRow ??= { id: create.id, runId: null, status: 'idle', total: 0, pendingIds: [], updatedIds: [], failed: [], retryAttempt: 0, nextAttemptAt: null, leaseToken: null, leaseUntil: null, message: '' };
        return copy(refreshRow);
      },
      findUnique: async () => copy(refreshRow),
      update: async ({ data }) => { refreshRow = { ...refreshRow, ...copy(data) }; return copy(refreshRow); },
    },
    $queryRaw: async () => [],
    property: {
      findMany: async () => [...properties.values()].map(({ id }) => ({ id })),
      findUnique: async ({ where }) => copy(properties.get(where.id) || null),
      create: async ({ data }) => { const property = { id: properties.size + 1, ...copy(data) }; properties.set(property.id, property); return copy(property); },
      update: async ({ where, data }) => { const property = { ...properties.get(where.id), ...copy(data) }; properties.set(where.id, property); return copy(property); },
    },
  };
  return {
    prisma: { ...tx, $transaction: operation => operation(tx) },
    property: id => copy(properties.get(id)),
    now: () => clock,
    advance: ms => { clock += ms; },
  };
}

// Página de anúncio simulada, no formato que o site publica (nada externo é acessado).
const listingPage = fields => `<html><head><meta property="og:title" content="Anúncio"></head><body><script>${JSON.stringify(fields)}</script></body></html>`;

async function withApp(db, pages, run) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const target = new URL(String(url));
    if (target.hostname === '127.0.0.1') return realFetch(url, options);
    assert.equal(target.hostname, 'www.motiveimoveis.com', 'Nenhum serviço externo deve ser acessado.');
    const html = pages[target.pathname];
    if (!html) return { ok: false, status: 404, url: String(url), headers: new Headers() };
    return { ok: true, status: 200, url: String(url), headers: new Headers({ 'Content-Type': 'text/html' }), text: async () => html };
  };
  let server;
  try {
    const app = express();
    app.use(express.json());
    app.use('/properties', createPropertyRouter(db.prisma, (req, res, next) => {
      req.user = { id: 1, nome: 'Teste', role: 'ADM' }; next();
    }, { listingRefreshOptions: { now: db.now, intervalMs: 2000, backoffMs: 30000 } }));
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const base = `http://127.0.0.1:${server.address().port}/properties`;
    const send = async (method, path, body) => {
      const response = await realFetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return { status: response.status, body: await response.json() };
    };
    await run(send);
  } finally {
    globalThis.fetch = realFetch;
    if (server) await new Promise(resolve => server.close(resolve));
  }
}

test('atualizar anúncios puxa a metragem do site e classifica casas e sobrados', async () => {
  const db = fakePrisma([
    { id: 1, code: 'CA1', title: 'Casa 1', sourceUrl: 'https://www.motiveimoveis.com/imovel/CA1' },
    { id: 2, code: 'SO2', title: 'Sobrado 2', propertyType: 'Sobrado', landArea: 120, landConfiguration: 'Inteiro', sourceUrl: 'https://www.motiveimoveis.com/imovel/SO2' },
    { id: 3, code: 'AP3', title: 'Apto 3', sourceUrl: 'https://www.motiveimoveis.com/imovel/AP3' },
  ]);
  const pages = {
    '/imovel/CA1': listingPage({ property_type: 'HOUSE', gross_floor_area: [300, 300], usable_floor_area: [140, 140] }),
    '/imovel/SO2': listingPage({ property_type: 'TWO_STORY_HOUSE', usable_floor_area: [90, 90] }),
    '/imovel/AP3': listingPage({ property_type: 'APARTMENT', gross_floor_area: [300, 300] }),
  };
  await withApp(db, pages, async send => {
    let { body } = await send('POST', '/refresh-listings', { action: 'start' });
    const jobId = body.job.id;
    for (let attempt = 0; attempt < 10 && body.job.status !== 'completed'; attempt++) {
      ({ body } = await send('POST', '/refresh-listings', { action: 'step', jobId }));
      db.advance(2000);
    }
    assert.equal(body.job.status, 'completed');
  });
  assert.equal(db.property(1).landArea, 300);
  assert.equal(db.property(1).propertyType, 'Casa');
  assert.equal(db.property(1).landConfiguration, 'Inteiro');
  assert.equal(db.property(2).landConfiguration, 'Meio', 'metragem já salva vale mais que a escolha manual');
  assert.equal(db.property(3).landConfiguration, null, 'apartamento não tem configuração do terreno');
});

test('cadastro e edição classificam pela metragem, inclusive a que vem do link do site', async () => {
  const db = fakePrisma([{ id: 1, code: 'LT1', title: 'Lote 1', address: 'Rua A', propertyType: 'Lote', landConfiguration: 'Meio' }]);
  const pages = { '/imovel/CA9': listingPage({ property_type: 'HOUSE', gross_floor_area: [110, 110] }) };
  const base = { address: 'Rua B, 10', latitude: -23.5, longitude: -46.6, price: 500000 };
  await withApp(db, pages, async send => {
    const manual = await send('POST', '/', { ...base, code: 'CA8', title: 'Casa 8', propertyType: 'Casa', landArea: '180', landConfiguration: 'Meio' });
    assert.equal(manual.status, 201);
    assert.equal(manual.body.landConfiguration, 'Intermediário');

    const fromSite = await send('POST', '/', { ...base, title: 'Casa 9', propertyType: 'Casa', sourceUrl: 'https://www.motiveimoveis.com/imovel/CA9' });
    assert.equal(fromSite.status, 201);
    assert.equal(fromSite.body.landArea, 110);
    assert.equal(fromSite.body.landConfiguration, 'Meio');

    const noArea = await send('POST', '/', { ...base, code: 'CA10', title: 'Casa 10', propertyType: 'Casa', landConfiguration: 'Inteiro' });
    assert.equal(noArea.body.landConfiguration, 'Inteiro', 'sem metragem, a escolha manual é mantida');

    const lot = await send('PUT', '/1', { code: 'LT1', title: 'Lote 1', address: 'Rua A', propertyType: 'Lote', landArea: 300, landConfiguration: 'Meio' });
    assert.equal(lot.status, 200);
    assert.equal(lot.body.landConfiguration, null);
  });
});
