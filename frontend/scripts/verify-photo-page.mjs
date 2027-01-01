// Editor de fotos: a entrada por imóvel, a mesa de luz, a foto aberta, o que é gravado e o que é baixado.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEditSaver } from '../src/utils/photoEditSaver.js';
import { defaultSettings } from '../src/utils/photoEnhance.js';
import { ANALYSIS, home, openPhotos, photoFiles } from './photo-page-fixture.mjs';

const scene = (name, url, options, run) => test(name, async () => {
  const view = await openPhotos(url, options);
  try { await run(view); } finally { await view.close(); }
});
const desk = '/editor-fotos?imovel=1';
const image = name => new File([`local:${name}`], name, { type: 'image/jpeg' });
const entry = (driveId, settings = null) => ({ driveId, analysis: ANALYSIS, settings, updatedAt: '2026-12-20T12:00:00Z', updatedByName: 'Ana Teste' });
const SEEN = ['f1', 'f2', 'f3', 'f4'].map(id => entry(id));

scene('entrada: imóveis em grupos, com busca, e quem não tem pasta vai para o cadastro', '/editor-fotos', {
  properties: [home(1), home(2), home(3), home(4, { driveFolderUrl: null })],
  desks: [{ propertyId: 1, ok: 3, fix: 2, redo: 1, edited: 2, updatedAt: '2026-12-20T12:00:00Z' }, { propertyId: 2, ok: 1, fix: 0, redo: 4, edited: 0, updatedAt: '2026-12-10T12:00:00Z' }],
}, async view => {
  assert.deepEqual(view.all('section h2').map(title => title.textContent), ['Últimos ajustes 1', 'Fotos para refazer 1', 'Ainda não abertos 1', 'Sem pasta de fotos 1']);
  assert.ok(view.text().includes('5 fotos, 4 para refazer'));
  assert.equal(view.all('.pack')[3].getAttribute('href'), '/properties-map?property=4');
  await view.type('Buscar imóvel', 'bairro 2');
  assert.equal(view.all('.pack').length, 1);
  await view.click(view.all('.pack')[0]);
  assert.equal(view.page.location, '/editor-fotos?imovel=2');
});

scene('entrada que não carrega oferece tentar de novo', '/editor-fotos', { refusal: 'Sem resposta' }, async view => {
  assert.ok(view.text().includes('Os imóveis não carregaram'));
  view.page.refusal = '';
  await view.click('Tentar de novo');
  assert.equal(view.all('.pack').length, 1);
});

scene('fotos do computador abrem na mesa avulsa, não são gravadas e pedem confirmação para sair', '/editor-fotos', {}, async view => {
  await view.addFiles('Escolher fotos do computador', [image('sala 1.jpg'), image('dois.jpg'), new File(['x'], 'lista.txt', { type: 'text/plain' })]);
  assert.equal(view.page.location, '/editor-fotos?avulsas=1');
  assert.equal(view.order().length, 2);
  await view.click('Baixar as 2');
  assert.equal(view.page.downloads[0].name, 'Fotos - fotos editadas.zip');
  await view.click('Nomear pelo arquivo (1)');
  await view.click(view.slide(1));
  await view.click('Baixar esta');
  assert.equal(view.page.downloads[1].name, '01 - Sala.jpg');
  await view.click('Mesa');
  await view.click(view.all('.process-band a')[0]);
  assert.ok(view.text().includes('Sair da mesa?'));
  assert.equal(view.page.location, '/editor-fotos?avulsas=1');
  await view.click('Sair da mesa');
  assert.equal(view.page.location, '/editor-fotos');
  assert.deepEqual([view.page.edited, view.page.ordered], [[], []]);
});

scene('mesa: ordem guardada, fora do anúncio, foto nova e análise gravada uma vez', desk, { selection: { order: ['f3', 'f1'], hidden: ['f2'], rooms: { f3: 'Sala' } }, edits: [entry('f1')] }, async view => {
  assert.deepEqual(view.order(), ['f3', 'f1', 'f4']);
  assert.ok(view.text().includes('Fora do anúncio 1') && view.text().includes('Nova na pasta'));
  assert.ok(view.text().includes('3 fotos no anúncio, 1 fora.'));
  assert.deepEqual(view.page.edited.flat().map(item => [item.driveId, 'settings' in item]).sort(), [['f2', false], ['f3', false], ['f4', false]], 'só a análise, e só de quem não tinha');
  assert.equal(view.page.ordered.length, 0, 'abrir não muda a ordem');
  assert.equal(view.all('.curtain [role="status"]').length, 0);
  assert.equal(view.field('Comparar o antes e o depois de todas as fotos').value, '0', 'a cortina abriu sozinha');
});

scene('mudar a ordem pelo teclado, usar como capa, tirar do anúncio e desfazer', desk, { edits: SEEN }, async view => {
  await view.key('ArrowRight', { shiftKey: true }, view.slide(1));
  assert.deepEqual(view.order(), ['f2', 'f1', 'f3', 'f4']);
  assert.deepEqual(view.page.ordered.at(-1), { order: ['f2', 'f1', 'f3', 'f4'], hidden: [] });
  await view.pick(4);
  await view.click('Usar como capa');
  assert.deepEqual(view.order(), ['f4', 'f2', 'f1', 'f3']);
  await view.pick(2);
  await view.pick(3, { shiftKey: true });
  assert.ok(view.text().includes('2 marcadas'));
  await view.click('Tirar do anúncio');
  assert.deepEqual(view.page.ordered.at(-1), { order: ['f4', 'f3'], hidden: ['f2', 'f1'] });
  await view.perform(() => view.lastToast().action.onClick());
  assert.deepEqual(view.order(), ['f4', 'f2', 'f1', 'f3']);
  await view.click('Ordem da pasta');
  assert.deepEqual(view.order(), ['f1', 'f2', 'f3', 'f4']);
  assert.equal(view.page.ordered.at(-1), null);
  assert.equal(view.page.edited.length, 0);
});

scene('cômodos: nome em grupo, o que falta, filtro, ordem e nome do arquivo', desk, { edits: SEEN, files: photoFiles(4, { 2: 'cozinha.jpg' }) }, async view => {
  await view.pick(3);
  await view.pick(4);
  await view.click('Cômodo');
  await view.click('Fachada');
  assert.deepEqual(view.page.ordered.at(-1).rooms, { f3: 'Fachada', f4: 'Fachada' });
  assert.ok(view.text().includes('Falta foto de: Sala, Cozinha, Quarto (2), Banheiro.'), view.text());
  await view.click('Nomear pelo arquivo (1)');
  await view.click('Ordenar por cômodo');
  assert.deepEqual(view.order(), ['f3', 'f4', 'f2', 'f1']);
  await view.click('Cozinha 1');
  assert.deepEqual(view.order(), ['f2']);
  await view.click('Cozinha 1');
  await view.click(view.slide(3));
  await view.click('Baixar esta');
  assert.equal(view.page.downloads.at(-1).name, 'CA01 - 03 - Cozinha.jpg');
});

scene('fotos parecidas aparecem marcadas', desk, { edits: SEEN, twins: { f4: 'f2' } }, async view => {
  assert.ok(view.text().includes('Parecida com a 2'));
  await view.click('Parecidas 2');
  assert.deepEqual(view.order(), ['f2', 'f4']);
});

scene('estilo em grupo grava o ajuste, e desfazer volta ao automático', desk, { edits: SEEN }, async view => {
  await view.pick(1);
  await view.pick(2);
  await view.click('Estilo');
  await view.click(view.all('[data-popover] button')[1]);
  assert.equal(view.saved('f1').settings.adjust.exp, 0.25);
  assert.equal(view.saved('f2').settings.adjust.exp, 0.25);
  assert.equal(view.saved('f3'), undefined);
  await view.perform(() => view.lastToast().action.onClick());
  assert.equal(view.saved('f1').settings, null);
});

scene('foto aberta: estilo, desfazer, próxima e de volta para a mesa', desk, { edits: SEEN }, async view => {
  await view.click(view.slide(2));
  assert.equal(view.page.location, '/editor-fotos?imovel=1&foto=f2');
  await view.click('Acolhedor');
  assert.equal(view.saved('f2').settings.adjust.temp, 0.35);
  assert.ok(view.text().includes('por Pessoa de teste'));
  await view.click('Usar nas outras 3');
  assert.equal(view.saved('f4').settings.adjust.temp, 0.35);
  await view.key('z', { ctrlKey: true });
  assert.equal(view.saved('f2').settings, null);
  await view.type('Intensidade do realce', 0.5);
  assert.equal(view.saved('f2').settings.adjust.amt, 0.5);
  await view.key('ArrowRight');
  assert.equal(view.page.location, '/editor-fotos?imovel=1&foto=f3');
  await view.key('Escape');
  assert.equal(view.page.location, '/editor-fotos?imovel=1');
});

scene('enquadrar: formato, foto inteira e prumo', `${desk}&foto=f1`, { edits: SEEN }, async view => {
  await view.click('Enquadrar');
  await view.click(view.all('[role="radio"]').find(item => item.textContent.startsWith('1:1')));
  assert.deepEqual(view.saved('f1').settings.crop, { x: 0.125, y: 0, w: 0.75, h: 1, ratio: '1:1' });
  await view.click('Foto inteira');
  assert.equal(view.saved('f1').settings, null, 'sem corte, a foto volta ao automático');
  await view.click('Prumo');
  await view.drag('[data-plumb]', [500, 100], [510, 600]); // parede 1,1° torta
  assert.equal(view.saved('f1').settings.adjust.rot, 1.6);
  assert.equal(view.jobs('render').at(-1).settings.crop, null, 'a foto aparece inteira');
});

scene('retocar: apagar, trocar a origem, borrar e clarear um canto', `${desk}&foto=f1`, { edits: SEEN }, async view => {
  await view.click('Retocar');
  await view.drag('[data-area-surface]', [100, 75], [300, 225]);
  const [heal] = view.saved('f1').settings.heals;
  assert.deepEqual([heal.sx, heal.sy, view.jobs('healSource').length], [0.1, 0.2, 1]);
  assert.ok(Math.abs(heal.w - 0.2) < 0.02, JSON.stringify(heal));
  await view.drag('[data-source]', [200, 200], [400, 200]);
  assert.ok(view.saved('f1').settings.heals[0].sx > 0.25);
  await view.drag('[data-area-surface]', [0, 0], [900, 600]);
  assert.equal(view.lastToast().message, 'Marque uma área menor. Apagar funciona em objetos pequenos.');
  await view.click(view.all('[role="radio"]')[1]);
  await view.drag('[data-area-surface]', [500, 300], [600, 400]);
  assert.equal(view.saved('f1').settings.blurs.length, 1);
  await view.click(view.all('[role="radio"]')[2]);
  await view.click('Marcar no meio da foto');
  await view.type('Luz da área', -0.3);
  assert.equal(view.saved('f1').settings.lights[0].a, -0.3);
  await view.click('Tirar: clarear um canto 1');
  const { heals, blurs, lights } = view.saved('f1').settings;
  assert.deepEqual([heals.length, blurs.length, lights.length], [1, 1, 0]);
});

scene('originais: saem sem edição, e a aba Luz explica', `${desk}&foto=f1`, { edits: SEEN, files: photoFiles(2) }, async view => {
  await view.click('Saída');
  await view.click(view.all('[role="radio"]').find(item => item.textContent.startsWith('Originais')));
  await view.click('Luz');
  assert.ok(view.text().includes('As fotos estão saindo como vieram'));
  await view.click('Baixar esta');
  const [job] = view.jobs('export');
  assert.deepEqual([job.original, job.maxSide, job.watermark], [true, 1920, null]);
  await view.click('Mesa');
  assert.equal(view.all('.curtain').length, 0);
  await view.click('Baixar as 2');
  assert.equal(view.page.downloads.at(-1).name, 'CA01 - Casa 1 - fotos originais.zip');
});

scene('gravação que falha avisa e tenta de novo; foto estragada não para as outras', desk, { saveFails: true, broken: ['f2'], files: photoFiles(3) }, async view => {
  assert.ok(view.text().includes('Os ajustes não foram salvos.'));
  assert.equal(view.all('.slide-state').length, 1);
  view.page.saveFails = false;
  await view.click('Tentar de novo');
  assert.deepEqual(view.page.edited.flat().map(item => item.driveId).sort(), ['f1', 'f3']);
  view.page.broken = [];
  await view.click(view.slide(2));
  assert.equal(view.all('.slide-state').length, 0);
});

scene('criar capa: espera a ordem ser gravada e vai para a capa do imóvel', desk, { edits: SEEN }, async view => {
  await view.perform(() => { view.slide(1).focus(); view.slide(1).dispatchEvent(new view.window.KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true, cancelable: true })); });
  await view.click('Criar capa de post');
  assert.deepEqual(view.page.ordered.at(-1).order, ['f2', 'f1', 'f3', 'f4']);
  assert.equal(view.page.location, '/capa-post?imovel=1');
});

scene('imóvel sem pasta: avisa e aceita fotos do computador', desk, { properties: [home(1, { driveFolderUrl: null })] }, async view => {
  assert.ok(view.text().includes('Este imóvel não tem fotos cadastradas'));
  await view.addFiles('Escolher fotos do computador', [image('a.jpg')]);
  assert.equal(view.order().length, 1);
  assert.equal(view.page.ordered.length + view.page.edited.length, 0);
});

scene('navegador antigo recebe uma explicação', '/editor-fotos', { oldBrowser: true }, async view => assert.ok(view.text().includes('Este navegador não trata fotos')));

test('fila de gravação: um pedido por vez, sem perder o que mudou no meio', async () => {
  const sent = [];
  let release;
  const saver = createEditSaver({ save: async list => { sent.push(list); await new Promise(resolve => { release = resolve; }); return []; } });
  const automatic = defaultSettings(ANALYSIS);
  const photo = settings => [{ source: 'drive', driveId: 'a', analysis: ANALYSIS, settings }];
  assert.equal(saver.track(photo(automatic)), true);
  const first = saver.flush();
  const changed = { ...automatic, crop: { x: 0, y: 0, w: 0.5, h: 1, ratio: 'free' } };
  saver.track(photo(changed));
  await saver.flush();
  assert.equal(sent.length, 1, 'espera o primeiro terminar');
  release();
  await new Promise(resolve => setImmediate(resolve));
  release();
  await first;
  assert.deepEqual(sent.map(([item]) => 'settings' in item), [false, true]);
  assert.equal(saver.track(photo(changed)), false, 'nada novo');
});
