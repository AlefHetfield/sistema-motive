// As fotos da capa: baixar, tratar e, principalmente, nunca exportar uma foto com área borrada sem o borrado.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCoverPhotos } from '../src/utils/coverPhotos.js';

const tick = async () => { for (let i = 0; i < 8; i += 1) await new Promise(resolve => setImmediate(resolve)); };
const blur = { analysis: { n: 1 }, settings: { blurs: [{ x: 1 }] } };

function setup({ broken = new Set(), failTreat = () => false } = {}) {
  const log = { fetched: [], treated: [], open: 0, closed: 0, stopped: 0 };
  const library = createCoverPhotos({
    fetchPhoto: async id => { log.fetched.push(id); if (broken.has(id)) throw new Error('fora do ar'); return { blob: `foto ${id}`, name: `${id}.jpg` }; },
    openImage: async blob => { if (blob === 'estragada') throw new Error('não abre'); log.open += 1; return { image: blob, close: () => { log.closed += 1; } }; },
    treat: async ({ blob, edit, enhance }) => { log.treated.push({ blob, enhance }); if (failTreat()) throw new Error('falhou'); return `${blob}${enhance ? ' realçada' : ''}${edit?.settings?.blurs ? ' borrada' : ''}`; },
    editFor: entry => entry || null,
    wasEdited: edit => Boolean(edit),
    closeTreat: () => { log.stopped += 1; },
  });
  return { library, log };
}

test('as fotos da capa são baixadas uma vez e ficam à mão para desfazer', async () => {
  const { library, log } = setup();
  library.want(['a', 'b']);
  assert.equal(library.snapshot().a.image, null);
  await tick();
  assert.equal(library.snapshot().a.image, 'foto a');
  library.want(['b']);
  library.want(['a', 'b']);
  await tick();
  assert.deepEqual(log.fetched, ['a', 'b']);
  for (const key of 'cdefghijk') library.want([key]);
  await tick();
  assert.ok(Object.keys(library.snapshot()).length <= 8, 'as que saíram há mais tempo são soltas');
});

test('realçar e voltar: a tela usa a versão certa sem refazer à toa', async () => {
  const { library, log } = setup();
  library.want(['a']);
  library.setEnhance(true);
  await tick();
  assert.equal(library.snapshot().a.image, 'foto a realçada');
  library.setEnhance(false);
  assert.equal(library.snapshot().a.image, 'foto a');
  library.setEnhance(true);
  await tick();
  assert.equal(library.snapshot().a.image, 'foto a realçada');
  assert.equal(log.treated.length, 1);
});

test('área borrada vale mesmo sem realce e chega ao vivo do editor', async () => {
  const { library } = setup();
  library.want(['a']);
  await tick();
  assert.equal(library.snapshot().a.image, 'foto a');
  library.mergeEdits(new Map([['a', blur]]));
  assert.equal(library.snapshot().a.hides, true);
  assert.deepEqual(await library.ready(['a']), { a: 'foto a borrada' }, 'a exportação espera o borrado');
  assert.equal(library.snapshot().a.image, 'foto a borrada');
  library.mergeEdits(new Map([['a', { analysis: { n: 1 }, settings: {} }]]));
  await tick();
  assert.deepEqual(await library.ready(['a']), { a: 'foto a' }, 'tirou o borrado no editor');
});

test('se o borrado falhar, nada é exportado; se só o realce falhar, a foto entra como está', async () => {
  let fail = true;
  const { library } = setup({ failTreat: () => fail });
  library.setEdits(new Map([['a', blur]]));
  library.want(['a', 'b']);
  await assert.rejects(library.ready(['a'], () => 'A foto 1'), /A foto 1 tem uma área borrada que não pôde ser aplicada/);
  library.setEnhance(true);
  await assert.rejects(library.ready(['a']), /área borrada/);
  assert.deepEqual(await library.ready(['b']), { b: 'foto b' });
  assert.equal(library.snapshot().b.failed, true);
  fail = false;
  assert.deepEqual(await library.ready(['a']), { a: 'foto a realçada borrada' }, 'na segunda vez dá certo');
});

test('o borrado feito depois de começar a exportar não deixa sair a versão antiga', async () => {
  const { library } = setup();
  library.want(['a']);
  library.setEnhance(true);
  const first = library.ready(['a']);
  library.mergeEdits(new Map([['a', blur]]));
  const result = await first.catch(error => error);
  assert.ok(result instanceof Error ? /borrada/.test(result.message) : result.a === 'foto a realçada borrada', String(result?.a || result));
});

test('foto que não baixa avisa e pode ser tentada de novo', async () => {
  const broken = new Set(['a']);
  const { library } = setup({ broken });
  library.want(['a', 'b']);
  await tick();
  assert.equal(library.snapshot().a.status, 'error');
  assert.equal(library.snapshot().b.status, 'ready', 'uma com problema não segura as outras');
  await assert.rejects(library.ready(['a'], () => 'A foto 2'), /A foto 2 não carregou/);
  broken.clear();
  library.retry('a');
  assert.deepEqual(await library.ready(['a']), { a: 'foto a' });
});

test('foto do computador entra com os ajustes que vieram do editor', async () => {
  const { library } = setup();
  const { key, opened } = library.addLocal('do computador', 'casa.jpg', blur);
  assert.equal(await opened, true);
  library.want([key]);
  assert.deepEqual(await library.ready([key]), { [key]: 'do computador borrada' });
  assert.equal(await library.addLocal('estragada', 'x.heic').opened, false);
});

test('ao sair, tudo é fechado; a montagem dupla do desenvolvimento não fecha nada', async () => {
  const { library, log } = setup();
  library.want(['a', 'b']);
  await tick();
  library.release();
  library.keep();
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(log.closed, 0);
  library.release();
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual([log.closed, log.stopped], [log.open, 1]);
});
