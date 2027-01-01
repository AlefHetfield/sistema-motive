// A página do Buscador de Matrículas em um navegador simulado: escrever, escolher, andar pela quadra e copiar.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openMatriculas } from './matricula-page-fixture.mjs';

const run = (name, check, options) => test(name, async () => {
  const page = await openMatriculas(options);
  try { await check(page); } finally { await page.close(); }
});

run('do endereço à matrícula: uma busca só, a ficha aberta e o número copiado como está na base', async page => {
  assert.match(page.heading(), /Comece pelo que você tem/);
  await page.search('rua modelo 120');
  assert.equal(page.page.asked.length, 1, 'escrever não consulta o servidor');
  assert.equal(page.url(), '?rua=rua modelo&numero=120');
  assert.deepEqual(page.chips(), ['Rua Modelo', 'Número 120']);
  assert.equal(page.heading(), '1 registro');
  assert.equal(page.card().title, 'Matrícula 1.003');
  assert.match(page.card().text, /Quadra 1, lote 03/);
  await page.click('Copiar matrícula');
  assert.equal(page.page.copied, '1003');
  assert.match(page.card().text, /Matrícula copiada/);
  assert.equal(page.toasts.length, 0, 'a confirmação fica no botão');
  await page.click('Copiar dados');
  assert.equal(page.page.copied, 'Matrícula: 1003\nEndereço: Rua Modelo, 120\nBairro: Jardim Exemplo\nCidade: Sumaré\nQuadra: 1\nLote: 03');
  await page.click('Copiar link');
  assert.equal(page.page.copied, 'http://localhost:5173/matriculas?matricula=1003');
});

run('a planta mostra o lado da rua buscada e avisa dos lotes com o outro nome', async page => {
  await page.search('rua modelo');
  assert.deepEqual(page.lots(), ['01', '02', '03', '04', '05', '06', '07']);
  assert.deepEqual(page.lots('.lot[data-match]'), ['01', '03', '05', '06', '07']);
  assert.match(page.text(), /Rua Modelo, também Rua 07/);
  assert.match(page.text(), /Os lotes sem destaque estão registrados com outro nome de rua/);
  await page.click('Ver a quadra inteira, mais 1 lado');
  assert.equal(page.lots().length, 13);
  assert.match(page.text(), /Avenida Fictícia/);
});

run('os lotes vizinhos, o lote com duas matrículas e o que não tem nenhuma', async page => {
  await page.search('rua modelo 140');
  await page.click('Próximo lote: 06');
  assert.equal(page.card().title, 'Matrícula Não informada');
  assert.equal(page.button('Copiar matrícula'), undefined);
  assert.match(page.button('Lote 06, sem matrícula na base').className, /lot/);
  await page.click('Próximo lote: 07');
  assert.match(page.card().text, /mais de uma matrícula na base/);
  await page.click('91.007, Rua Modelo, sem número');
  assert.equal(page.card().title, 'Matrícula 91.007');
  await page.click('Próximo lote: 08');
  assert.equal(page.lots().length, 13, 'o lado do lote aberto aparece');
});

run('número que a base não tem: onde ele deve ficar, e a busca sem ele', async page => {
  await page.search('rua modelo 130');
  assert.match(page.heading(), /O número 130 não está na base na Rua Modelo/);
  assert.deepEqual(page.lots('.lot[data-guess]'), ['03', '04', '05']);
  assert.match(page.text(), /entre os números 120 e 140.*/);
  assert.match(page.text(), /É uma estimativa/);
  await page.openLot('04');
  assert.equal(page.card().title, 'Matrícula 1.004');
  await page.click('Ver sem o número');
  assert.equal(page.url(), '?rua=rua modelo');
});

run('bairro grande: escolher a quadra, em ordem; a outra cidade é oferecida', async page => {
  await page.type('parque inv');
  assert.deepEqual(page.options(), ['bairro Parque Inv', 'Parque InventadoBairro, 14 registros', 'Parque InventadoBairro de Hortolândia, 4 registros']);
  await page.key('ArrowDown'); await page.submit();
  assert.equal(page.url(), '?bairro="PARQUE INVENTADO"');
  const blocks = page.all('button[aria-label^="Quadra "]').map(element => element.getAttribute('aria-label').split(':')[0].slice(7));
  assert.deepEqual(blocks, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', 'B', 'AA']);
  assert.match(page.text(), /Fora de Sumaré, a mesma busca acha:Hortolândia, 4 registros/);
  await page.click('Quadra AA: 1 registro');
  assert.equal(page.url(), '?bairro="PARQUE INVENTADO"&quadra=AA');
  assert.equal(page.card().title, 'Matrícula 3.023');
  await page.click('Hortolândia');
  assert.equal(page.heading(), 'Nenhum registro com tudo isso em Hortolândia');
  await page.click('Tirar quadra AA');
  assert.equal(page.heading(), '4 registros');
});

run('mais de um registro com o mesmo número pede conferência; a lista vai para a planilha', async page => {
  await page.search('rua dos tachos 12');
  assert.match(page.text(), /mais de um registro com esse número/);
  assert.equal(page.card(), null);
  assert.match(page.text(), /Rua dos Tachos/);
  assert.doesNotMatch(page.text(), /Rua Rua/);
  await page.click('Lista');
  await page.click(page.all('ul button').find(element => /2\.002/.test(element.textContent)));
  assert.equal(page.card().title, 'Matrícula 2.002');
  await page.click('Copiar tudo');
  const rows = page.page.copied.split('\n').map(row => row.split('\t'));
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[2], ['2002', 'Rua dos Tachos', '12', 'A', '02', 'Vila Inventada', 'Sumaré', '']);
});

run('o que se escreve depois completa a busca; tirar etiquetas e voltar refazem', async page => {
  await page.search('jardim exemplo');
  await page.search('1');
  assert.deepEqual(page.chips(), ['Bairro Jardim Exemplo', 'Quadra 1']);
  await page.search('8');
  assert.equal(page.url(), '?bairro=jardim exemplo&lote=8&quadra=1');
  assert.equal(page.card().title, 'Matrícula 1.110');
  await page.search('9');
  assert.equal(page.card().title, 'Matrícula 1.111', 'outro número troca o lote');
  await page.click('Tirar Lote: 9');
  assert.equal(page.heading(), '14 registros');
  await page.back();
  assert.equal(page.card().title, 'Matrícula 1.111');
  await page.key('Backspace');
  assert.deepEqual(page.chips(), ['Bairro Jardim Exemplo', 'Quadra 1'], 'apagar com o campo vazio tira a última');
});

run('vistas há pouco ficam no aparelho, por pessoa, e podem ser limpas', async page => {
  await page.search('1003');
  assert.equal(page.button('Hortolândia'), undefined, 'matrícula é procurada em todas as cidades');
  await page.click('Nova busca');
  assert.match(page.text(), /Vistas há pouco.*1\.003Rua Modelo, 120/);
  assert.doesNotMatch(page.text(), /9\.999/);
  await page.click(page.all('section[aria-label="Vistas há pouco"] li button')[0]);
  assert.equal(page.url(), '?matricula=1003');
  await page.click('Nova busca');
  await page.click('Limpar');
  assert.doesNotMatch(page.text(), /Vistas há pouco/);
  assert.equal(localStorage.getItem('matriculas:vistas:1'), null);
}, { storage: { 'matriculas:vistas:2': JSON.stringify([{ id: 9, matricula: '9999', matriculaDisponivel: true, endereco: 'a', numero: '', lote: '', quadra: '', bairro: '', cidade: '' }]) } });

run('links antigos abrem a mesma busca', async page => {
  assert.deepEqual(page.chips(), ['Rua Modelo', 'Número 100']);
  assert.equal(page.card().title, 'Matrícula 1.001');
  await page.go('/matriculas?texto=quadra&cidade=todas');
  assert.deepEqual(page.chips(), ['Texto quadra']);
  assert.equal(page.card().title, 'Matrícula 5.001', 'sem quadra nem bairro também tem ficha');
}, { url: '/matriculas?rua=Rua+Modelo&numero=100&pagina=2' });

run('a última busca da aba volta ao abrir a página, e Nova busca a esquece', async page => {
  assert.equal(page.heading(), '1 registro');
  await page.click('Nova busca');
  assert.equal(sessionStorage.getItem('matriculas:ultima-busca'), null);
  assert.match(page.heading(), /Comece/);
}, { session: { 'matriculas:ultima-busca': 'matricula=1003' } });

run('no celular a ficha abre por cima e fechar mostra a planta', async page => {
  assert.equal(page.card().drawer, true);
  await page.click('Fechar');
  assert.equal(page.card(), null);
  assert.ok(page.lots().includes('03'));
  await page.openLot('03');
  assert.equal(page.card().drawer, true);
}, { mobile: true, url: '/matriculas?matricula=1003' });

run('falha na busca deixa tentar de novo; busca lenta não troca a mais nova', async page => {
  page.page.failure = 'Servidor fora do ar.';
  await page.search('rua modelo');
  assert.match(page.all('[role="alert"]')[0].textContent, /Servidor fora do ar/);
  page.page.failure = '';
  await page.click('Tentar de novo');
  assert.equal(page.heading(), '6 registros');
  let release;
  page.page.hold = new Promise(resolve => { release = resolve; });
  await page.search('matrícula 1003');
  assert.equal(page.heading(), '6 registros', 'a anterior fica à vista enquanto a nova carrega');
  page.page.hold = null;
  await page.search('matrícula 1005');
  await page.perform(() => release());
  assert.equal(page.card().title, 'Matrícula 1.005');
});

run('sem a lista de ruas ainda dá para buscar', async page => {
  assert.match(page.text(), /As ruas e os bairros não carregaram/);
  await page.search('rua modelo 120');
  assert.equal(page.card().title, 'Matrícula 1.003');
  page.page.metadataFails = false;
  await page.click('Carregar de novo');
  assert.doesNotMatch(page.text(), /não carregaram/);
}, { metadataFails: true });

run('copiar negado pelo navegador avisa', async page => {
  page.page.copyFails = true;
  await page.click('Copiar matrícula');
  assert.equal(page.toasts.at(-1).type, 'error');
}, { url: '/matriculas?matricula=1003' });
