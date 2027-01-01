import assert from 'node:assert/strict';
import { test } from 'node:test';
import { home, openCovers, photoFiles, savedCover } from './covers-page-fixture.mjs';

const scene = (name, url, options, run) => test(name, async () => {
  const view = await openCovers(url, options);
  try { await run(view); } finally { await view.close(); }
});
const editor = '/capa-post?imovel=1';
const made = async download => JSON.parse(await download.blob.text());

scene('mural: valor mudou, guardadas e sem capa, com busca', '/capa-post', {
  properties: [home(1), home(2, { price: 280000 }), home(3), home(4, { status: 'Indisponível' })], covers: [savedCover(1), savedCover(2)],
}, async view => {
  assert.deepEqual(view.all('.mural-group h2').map(title => title.textContent), ['O valor mudou 1', 'Capas guardadas 1', 'Ainda sem capa 1']);
  assert.ok(view.text().includes('De R$ 300 Mil para R$ 280 Mil'));
  const arts = view.all('.mural-art').map(canvas => canvas.texts.join(' '));
  assert.ok(arts[0].includes('VILA GUARDADA') && arts[0].includes('R$ 280 Mil'), arts[0]);
  assert.ok(arts[2].includes('BAIRRO 3') && !arts[2].includes('ENTRADA'));
  await view.type('Buscar imóvel', 'bairro 3');
  assert.equal(view.all('.mural-tile').length, 1);
  await view.type('Buscar imóvel', 'não existe');
  assert.ok(view.text().includes('Nenhum imóvel com “não existe”'));
  await view.click('Limpar busca');
  await view.click(view.all('.mural-tile')[0]);
  assert.equal(view.page.location, '/capa-post?imovel=2');
});

scene('mural que não carrega oferece tentar de novo', '/capa-post', { refusal: 'Sem resposta' }, async view => {
  assert.ok(view.text().includes('As capas não carregaram'));
  view.page.refusal = '';
  await view.click('Tentar de novo');
  assert.equal(view.all('.mural-tile').length, 1);
});

scene('capa nova: cadastro, primeira foto do anúncio e troca com um clique', editor, { selection: { order: ['f3', 'f1'], hidden: ['f2'] } }, async view => {
  assert.ok(view.art().includes('BAIRRO 1') && view.art().includes('R$ 300 Mil'));
  assert.equal(view.photos()[0].getAttribute('aria-pressed'), 'true');
  const before = view.pictures()[0];
  await view.click(view.photos()[2]);
  assert.notEqual(view.pictures()[0], before);
  await view.click('Desfazer');
  assert.equal(view.pictures()[0], before, 'desfazer volta a foto');
  assert.equal(view.photos().at(-1).title, 'Foto 8, fora do anúncio');
});

scene('escrever na arte, desfazer com o teclado e cancelar com Esc', editor, {}, async view => {
  const open = async field => view.click(view.all(`[data-text="${field}"]`)[0]);
  await open('bairro');
  await view.type('Bairro ou nome do imóvel', 'Jardim');
  const input = () => view.all('.art-input')[0];
  await view.type(input(), 'Jardim Novo');
  assert.ok(view.art().includes('JARDIM NOVO'));
  await view.type(input(), '');
  assert.ok(input(), 'apagar tudo não fecha o campo');
  await view.type(input(), 'Jardim Azul');
  await view.key('Enter', {}, input());
  assert.equal(input(), undefined);
  assert.ok(view.art().includes('JARDIM AZUL'));
  await open('preco');
  await view.type(input(), '285000');
  await view.key('Enter', {}, input());
  assert.ok(view.art().includes('R$ 285 Mil'), 'só números viram o formato da capa');
  await open('cidade');
  await view.type(input(), 'Outra');
  await view.key('Escape', {}, input());
  assert.ok(view.art().includes('Sumaré'));
  await view.key('z', { ctrlKey: true }, view.window.document.body);
  assert.ok(view.text().length > 0);
});

scene('condições, selos até três e vendido', editor, {}, async view => {
  await view.type('Entrada', '20000');
  await view.type('Parcelas', '1500');
  assert.ok(view.art().includes('R$ 20.000') && view.art().includes('R$ 1.500'));
  await view.check('Mostrar parcelas');
  assert.ok(!view.art().includes('R$ 1.500'));
  for (const seal of ['Aceita FGTS', 'Pronto para morar', 'Imóvel exclusivo']) await view.click(seal);
  assert.equal(view.button('Acabou de chegar').disabled, true);
  assert.ok(view.art().includes('FGTS'));
  await view.check('Vendido: faixa sobre a foto');
  assert.ok(view.art().includes('VENDIDO') && !view.art().includes('R$ 20.000') && !view.art().includes('FGTS'));
  assert.ok(view.field('Legenda do post').value.startsWith('🎉 VENDIDO!'));
});

scene('entrada e parcela pelo simulador só entram com o botão', editor, {}, async view => {
  await view.click('Calcular');
  assert.ok(view.text().includes('Informe a renda para calcular.'));
  await view.type('Renda familiar', 'R$ 700000');
  assert.ok(!view.art().includes('ENTRADA '));
  const use = view.all('[data-popover] button').at(-1);
  assert.match(use.textContent, /^Usar R\$ [\d.]+ e R\$ [\d.]+$/);
  await view.click(use);
  assert.ok(view.art().includes('ENTRADA ') && view.art().includes('PARCELAS '));
  assert.equal(view.all('[data-popover]').length, 0);
});

scene('legenda: acompanha a arte até ser editada; trocar o estilo volta à automática', editor, {}, async view => {
  const caption = () => view.field('Legenda do post').value;
  assert.ok(caption().includes('Bairro 1') && caption().includes('CRECI'));
  await view.check('Assinar');
  assert.ok(!caption().includes('CRECI'));
  await view.type('Legenda do post', 'Minha legenda');
  await view.type('Cidade', 'Campinas');
  assert.equal(caption(), 'Minha legenda');
  await view.click('Copiar');
  assert.deepEqual(view.page.copied, ['Minha legenda']);
  await view.click('WhatsApp');
  assert.ok(caption().startsWith('*Casa à venda em Bairro 1, Campinas*'));
  await view.type('WhatsApp para contato', '(19) 90000-0000');
  assert.deepEqual(JSON.parse(localStorage.getItem('motive:capas:contato:v1.9') || localStorage.getItem(Object.keys(localStorage).find(key => key.includes('contato')))), { phone: '(19) 90000-0000', sign: false });
});

scene('capa guardada volta como estava e avisa que o valor mudou', editor, { properties: [home(1, { price: 280000 })], covers: [savedCover(1, {}, { caption: 'Por R$ 300 Mil' })] }, async view => {
  assert.ok(view.text().includes('mudou de R$ 300 Mil para R$ 280 Mil'));
  assert.ok(view.art().includes('VILA GUARDADA') && view.art().includes('R$ 280 Mil') && view.art().includes('R$ 20.000'));
  assert.equal(view.field('Legenda do post').value, 'Por R$ 280 Mil');
  await view.click('Ligar “Baixou o preço”');
  await view.click('Guardar no imóvel');
  const [{ id, settings }] = view.page.saves;
  assert.equal(id, 1);
  assert.equal(settings.propertyPrice, 280000);
  assert.equal(settings.tags.preco, true);
  assert.equal(settings.photos[0], 'f2');
  assert.deepEqual(settings.frames.sq, [{ z: 1.5, x: 0, y: 0 }]);
  assert.ok(!view.text().includes('mudou de R$'));
});

scene('baixar: um PNG do tamanho certo, e a capa fica guardada', editor, {}, async view => {
  await view.format('Retrato');
  await view.click('Baixar');
  const [file] = view.page.downloads;
  assert.equal(file.name, 'capa-retrato-bairro-1.png');
  assert.deepEqual((await made(file)).size, [1080, 1350]);
  assert.equal(view.page.saves.length, 1);
  assert.equal(view.page.saves[0].settings.layoutId, 'pt');
});

scene('todos os formatos em um .zip', editor, {}, async view => {
  await view.click('Outras formas de exportar');
  await view.click('Todos os formatos (.zip)');
  const [file] = view.page.downloads;
  assert.equal(file.name, 'capas-bairro-1.zip');
  const inside = await file.blob.text();
  for (const name of ['capa-quadrada-bairro-1.png', 'capa-retrato-bairro-1.png', 'capa-vertical-bairro-1.png']) assert.ok(inside.includes(name), name);
  assert.ok(!inside.includes('carrossel'), 'carrossel que nunca foi aberto não entra');
});

scene('carrossel: começa com as próximas fotos, ganha nomes, muda a ordem e sai numerado', editor, { files: photoFiles(12) }, async view => {
  await view.format('Carrossel');
  assert.equal(view.pages().length, 7, 'capa, cinco fotos e fechamento');
  await view.click(view.pages()[1]);
  await view.click('Cozinha');
  assert.deepEqual(view.art(), ['COZINHA']);
  assert.equal(view.all('.art-text').length, 0, 'os textos da capa só se mudam na capa');
  await view.click('Mover a página para depois');
  await view.click(view.photos()[7]);
  assert.equal(view.pages().length, 8);
  await view.click(view.photos()[7]);
  assert.equal(view.pages().length, 7, 'clicar de novo tira');
  await view.check('Fechamento com contato');
  assert.equal(view.pages().length, 6);
  await view.check('Fechamento com contato');
  await view.click(view.pages().at(-1));
  assert.ok(view.art().includes('(19) 98293-8955') && view.art().includes('3 dormitórios'));
  await view.click('Baixar o carrossel');
  const [file] = view.page.downloads;
  assert.equal(file.name, 'carrossel-bairro-1.zip');
  const inside = await file.blob.text();
  for (let number = 1; number <= 7; number += 1) assert.ok(inside.includes(`carrossel-bairro-1-0${number}.jpg`), String(number));
  const { carousel, layoutId } = view.page.saves[0].settings;
  assert.equal(layoutId, 'ca');
  assert.deepEqual(carousel.pages.map(page => [page.id, page.label]), [['f3', ''], ['f2', 'Cozinha'], ['f4', ''], ['f5', ''], ['f6', '']]);
});

scene('faltando foto, não exporta e mostra onde falta', editor, { files: photoFiles(1) }, async view => {
  await view.format('Vertical');
  assert.ok(view.text().includes('A capa vertical está sem as fotos 2 e 3.'));
  await view.click('Baixar');
  assert.deepEqual(view.page.downloads, []);
  assert.equal(view.lastToast().type, 'error');
});

scene('realce que falha: avisa quais fotos e elas entram como estão', editor, {
  treatFails: true,
}, async view => {
  await view.check('Realçar as fotos');
  assert.ok(view.text().includes('A foto 1') || view.text().includes('As fotos 1'), 'diz quais não puderam ser realçadas');
  await view.click('Baixar');
  assert.equal(view.page.downloads.length, 1);
});

scene('sem a lista de fotos, guardar não perde as da capa', editor, { driveDown: true, covers: [savedCover(1)] }, async view => {
  await view.type('Entrada', '25000');
  await view.click('Guardar no imóvel');
  assert.deepEqual(view.page.saves[0].settings.photos, ['f2', null, null]);
});

scene('sair com mudanças pergunta; só olhar os formatos, não', editor, {}, async view => {
  await view.format('Vertical');
  await view.click('Todas as capas');
  assert.equal(view.page.location, '/capa-post');
});

scene('sair depois de mudar um texto', editor, {}, async view => {
  await view.type('Cidade', 'Campinas');
  await view.click('Todas as capas');
  assert.equal(view.page.location, editor);
  await view.click('Continuar na capa');
  await view.click('Todas as capas');
  await view.click('Sair sem guardar');
  assert.equal(view.page.location, '/capa-post');
  assert.deepEqual(view.page.saves, []);
});

scene('falha ao guardar avisa e mantém as mudanças pendentes', editor, { covers: [savedCover(1)] }, async view => {
  await view.type('Cidade', 'Campinas');
  view.page.refusal = 'Sem resposta do servidor';
  await view.click('Guardar no imóvel');
  assert.equal(view.lastToast().message, 'Sem resposta do servidor');
  assert.ok(view.text().includes('Há mudanças não guardadas.'));
});

scene('capa avulsa: sem imóvel, com foto do computador e textos do navegador', '/capa-post?avulsa=1', { storage: { 'motive:capa-post:v1': { layoutId: 'sq', values: { bairro: 'Centro' } } } }, async view => {
  assert.ok(view.art().includes('CENTRO'));
  assert.equal(view.button('Guardar no imóvel'), undefined);
  assert.equal(view.button('Calcular'), undefined);
  const input = view.field('Escolher foto do computador');
  Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], 'casa.jpg', { type: 'image/jpeg' })] });
  await view.perform(() => input.dispatchEvent(new view.window.Event('change', { bubbles: true })));
  assert.equal(view.photos().length, 1);
  await view.click('Baixar');
  assert.equal(view.page.downloads[0].name, 'capa-quadrada-centro.png');
  assert.deepEqual(view.page.saves, []);
});

scene('imóvel que não existe', '/capa-post?imovel=99', {}, async view => {
  assert.ok(view.text().includes('A capa não abriu') && view.text().includes('Imóvel não encontrado.'));
});
