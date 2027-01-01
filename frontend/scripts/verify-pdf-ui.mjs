// A página do Editor de PDF em um navegador simulado: o que entra na mesa, o que se faz com as folhas e o que sai.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { doc, openPdfEditor } from './pdf-page-fixture.mjs';

const MB = 1024 * 1024;
const run = (name, check, options) => test(name, async () => {
  const editor = await openPdfEditor(options);
  try { await check(editor); } finally { await editor.close(); }
});
const extrato = () => doc('Extrato.pdf', 3), rg = () => doc('RG.pdf');

run('a mesa vazia convida a escolher; o que entra junto vira um arquivo só', async editor => {
  assert.match(editor.text(), /documentos do cliente/);
  assert.equal(editor.button('Baixar PDF'), undefined);
  assert.equal(editor.leaveTab(), false, 'sem nada na mesa, fechar a aba não pergunta');
  await editor.add(rg(), extrato());
  assert.deepEqual(editor.desk(), [['Documentos.pdf', 'RG.pdf', 'Extrato 1', 'Extrato 2', 'Extrato 3']]);
  assert.match(editor.text(), /4 páginas em 1 arquivo, cerca de 400 KB/);
  assert.equal(editor.leaveTab(), true, 'há folhas que ainda não foram baixadas');
});

run('quem não abre diz por quê e não atrapalha os outros', async editor => {
  await editor.add(rg(), doc('Contrato.docx', 1, { failure: 'Salve como PDF no Word.' }));
  assert.deepEqual(editor.desk(), [['RG.pdf', 'RG.pdf']]);
  assert.deepEqual([editor.toasts.at(-1).message, editor.toasts.at(-1).description], ['Contrato.docx não entrou.', 'Salve como PDF no Word.']);
  await editor.add(doc('a.pdf', 1, { surprise: 'detalhe técnico' }), doc('b.pdf', 1, { failure: 'Com defeito.' }));
  assert.equal(editor.toasts.at(-1).message, '2 arquivos não entraram.');
  assert.doesNotMatch(editor.toasts.at(-1).description, /técnico/);
});

run('PDF com senha: erra, acerta e avisa como sai; cancelar deixa de fora', async editor => {
  await editor.add(doc('Holerite.pdf', 1, { password: '123' }));
  assert.match(editor.top().textContent, /Este PDF tem senha/);
  await editor.answer('999');
  assert.match(editor.top().querySelector('[role="alert"]').textContent, /não abriu/);
  await editor.answer('123');
  assert.equal(editor.names().length, 1);
  assert.match(editor.text(), /Holerite\.pdf tinha senha\. As páginas saem como imagem e sem senha\./);
  await editor.add(doc('Outro.pdf', 1, { password: '1' }));
  await editor.click('Cancelar');
  assert.equal(editor.desk()[0].length, 2);
  assert.equal(editor.toasts.length, 0, 'cancelar não é erro');
});

run('documento assinado avisa que a cópia não vale como original', async editor => {
  await editor.add(doc('Contrato.pdf', 1, { signed: true }));
  assert.match(editor.text(), /Contrato\.pdf tem assinatura digital/);
});

run('cortar separa, juntar volta, e o aviso desfaz', async editor => {
  await editor.add(rg(), extrato());
  await editor.click('Separar a partir da página 2');
  assert.deepEqual(editor.desk(), [['RG.pdf', 'RG.pdf'], ['Extrato.pdf', 'Extrato 1', 'Extrato 2', 'Extrato 3']]);
  await editor.click('Juntar com o de cima');
  assert.equal(editor.names().length, 1);
  await editor.click('Um arquivo por documento');
  assert.deepEqual(editor.names(), ['RG.pdf', 'Extrato.pdf']);
  await editor.click('Juntar tudo');
  await editor.click('Limpar a mesa');
  assert.deepEqual(editor.desk(), []);
  await editor.perform(() => editor.toasts.at(-1).action.onClick());
  assert.deepEqual(editor.desk(), [['Documentos.pdf', 'RG.pdf', 'Extrato 1', 'Extrato 2', 'Extrato 3']]);
  await editor.press('z', { ctrlKey: true });
  assert.deepEqual(editor.desk(), []);
});

run('marcar várias: girar, pôr em outro arquivo, tirar', async editor => {
  await editor.add(extrato(), rg());
  await editor.click('Marcar página 1 de Documentos');
  await editor.click('Marcar página 3 de Documentos', { shiftKey: true });
  assert.match(editor.text(), /3 marcadas/);
  await editor.click('Girar');
  await editor.click('Pôr em outro arquivo');
  assert.deepEqual(editor.desk(), [['RG.pdf', 'RG.pdf'], ['Extrato.pdf', 'Extrato 1', 'Extrato 2', 'Extrato 3']]);
  await editor.click('Baixar 2 arquivos');
  assert.deepEqual(editor.page.builds.map(item => item.pages), [['RG.pdf 1'], ['Extrato.pdf 1 girada 1', 'Extrato.pdf 2 girada 1', 'Extrato.pdf 3 girada 1']]);
  await editor.press('a', { ctrlKey: true });
  assert.match(editor.text(), /4 marcadas/);
  await editor.press('Escape');
  await editor.click('Marcar página 2 de Extrato');
  await editor.press('Delete');
  assert.deepEqual(editor.desk()[1], ['Extrato.pdf', 'Extrato 1', 'Extrato 3']);
});

run('pelo teclado, Shift com as setas muda a folha de lugar', async editor => {
  await editor.add(extrato());
  const move = (number, key) => editor.perform(() => editor.button(`Abrir página ${number} de Extrato`).dispatchEvent(new window.KeyboardEvent('keydown', { key, shiftKey: true, bubbles: true, cancelable: true })));
  await move(1, 'ArrowRight');
  assert.deepEqual(editor.desk()[0].slice(1), ['Extrato 2', 'Extrato 1', 'Extrato 3']);
  await move(2, 'ArrowRight');
  await move(3, 'ArrowRight');
  assert.deepEqual(editor.desk()[0].slice(1), ['Extrato 2', 'Extrato 3', 'Extrato 1']);
  assert.match(document.activeElement.title, /página 1$/, 'o foco acompanha a folha');
  await move(3, 'ArrowLeft');
  await move(2, 'ArrowLeft');
  assert.deepEqual(editor.desk()[0].slice(1), ['Extrato 1', 'Extrato 2', 'Extrato 3']);
});

run('a folha aberta: passa, gira, corta e, tirada, mostra a próxima', async editor => {
  await editor.add(extrato());
  await editor.click('Abrir página 2 de Extrato');
  const title = () => editor.top().querySelector('h2').textContent;
  assert.equal(title(), 'Página 2 de 3');
  await editor.press('ArrowRight');
  assert.equal(title(), 'Página 3 de 3');
  assert.equal(editor.button('Próxima página'), undefined);
  await editor.press('ArrowLeft');
  await editor.click('Girar para a esquerda');
  await editor.click('Tirar a página');
  assert.equal(title(), 'Página 2 de 2');
  await editor.click('Tirar a página');
  await editor.click('Tirar a página');
  assert.equal(editor.top(), document, 'sem folhas, a janela fecha');
  assert.match(editor.text(), /documentos do cliente/);
});

run('o nome escrito vale no download; apagado, volta o automático', async editor => {
  await editor.add(extrato());
  await editor.rename(0, 'Extratos dez/2026');
  await editor.click('Baixar PDF');
  assert.deepEqual(editor.page.saved, ['Extratos dez 2026.pdf']);
  assert.equal(editor.leaveTab(), false, 'já está baixado');
  await editor.rename(0, '');
  assert.deepEqual(editor.names(), ['Extrato.pdf']);
});

run('vários saem em .zip; "Baixar só este" leva um', async editor => {
  await editor.add(rg(), rg());
  await editor.click('Separar a partir da página 2');
  await editor.click('Baixar 2 arquivos');
  assert.match(editor.page.saved[0], /^documentos-\d{4}-\d\d-\d\d\.zip$/);
  assert.equal(new Set(editor.page.zipped).size, 2, 'nomes iguais não se cobrem no .zip');
  await editor.click('Baixar só este');
  assert.equal(editor.page.builds.length, 3);
  assert.match(editor.page.saved[1], /\.pdf$/);
});

run('o limite de tamanho vai para a geração; sem caber, a pessoa decide', async editor => {
  await editor.add(extrato());
  await editor.choose(2 * MB);
  editor.page.result = { size: 1.5 * MB, reduced: 2 };
  await editor.click('Baixar PDF');
  assert.equal(editor.page.builds[0].limit, 2 * MB);
  assert.equal(editor.toasts.at(-1).description, '2 páginas perderam um pouco de nitidez para caber.');
  editor.page.result = { size: 3 * MB, reduced: 3, fits: false };
  await editor.click('Baixar PDF');
  assert.equal(editor.page.saved.length, 1, 'não baixa sozinho acima do limite');
  assert.match(editor.toasts.at(-1).message, /^Extrato\.pdf ficou com 3 MB/);
  await editor.perform(() => editor.toasts.at(-1).action.onClick());
  assert.equal(editor.page.saved.length, 2);
  editor.page.result = { failure: 'memória' };
  await editor.click('Baixar PDF');
  assert.equal(editor.toasts.at(-1).message, 'O PDF não foi gerado.');
  assert.equal(editor.button('Baixar PDF').disabled, false, 'dá para tentar de novo');
});

run('a mesa continua ao voltar para a página, mas não para outra pessoa', async editor => {
  await editor.add(extrato());
  await editor.exit();
  await editor.enter();
  assert.deepEqual(editor.names(), ['Extrato.pdf']);
  await editor.exit();
  editor.page.user = { id: 2, role: 'CORRETOR' };
  await editor.enter();
  assert.deepEqual(editor.desk(), []);
  assert.deepEqual([editor.page.closed, editor.page.released], [['doc1'], ['doc1']], 'o documento sai da memória');
});

run('prévia que falha não impede de usar a folha', async editor => {
  await editor.add(doc('Scan.pdf', 1, { broken: true }));
  assert.match(editor.text(), /A prévia não abriu/);
  await editor.click('Baixar PDF');
  assert.equal(editor.page.saved.length, 1);
});
