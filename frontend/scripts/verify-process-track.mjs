// Faixa das etapas: largura conforme o número de clientes e a parte parada de cada etapa.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trackSegments } from '../src/utils/processTrack.js';
import { stalledCount } from '../src/utils/clientStatusAge.js';

test('cada etapa cresce na proporção dos seus clientes', () => {
  const segments = trackSegments([{ count: 1 }, { count: 0 }, { count: 2 }, { count: 3 }, { count: 0 }]);
  assert.deepEqual(segments.map(segment => segment.grow), [1, 0, 2, 3, 0]);
});

test('sem nenhum cliente as etapas dividem a faixa por igual', () => {
  assert.deepEqual(trackSegments([{ count: 0 }, { count: 0 }]).map(segment => segment.grow), [1, 1]);
  assert.deepEqual(trackSegments([]), []);
});

test('a parte parada vai de zero a um', () => {
  const share = step => trackSegments([step])[0].alertShare;
  assert.equal(share({ count: 4, alertCount: 1 }), 0.25);
  assert.equal(share({ count: 3, alertCount: 3 }), 1);
  assert.equal(share({ count: 0, alertCount: 0 }), 0);
  assert.equal(share({ count: 2 }), 0);
  assert.equal(share({ count: 2, alertCount: 5 }), 1);
});

test('conta só quem está parado, sem quem está em espera ou já assinou', () => {
  const now = new Date('2026-12-31T15:00:00Z');
  const since = '2026-12-01T15:00:00Z';
  assert.equal(stalledCount([
    { status: 'Aprovado', statusSince: since },
    { status: 'Aprovado', statusSince: since, emEspera: true },
    { status: 'Assinado', statusSince: since },
    { status: 'Aprovado', statusSince: '2026-12-30T15:00:00Z' },
    { status: 'Aprovado' },
  ], now), 1);
  assert.equal(stalledCount([], now), 0);
});
