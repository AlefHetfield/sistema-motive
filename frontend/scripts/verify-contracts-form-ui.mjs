// Página de Contratos: preencher e ver o texto ao lado. Tudo inventado; nada chega a um servidor.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { full, openContracts } from './contracts-page-fixture.mjs';

let screen;
const open = async options => { screen = await openContracts(options); return screen; };
afterEach(async () => { await screen?.close(); screen = null; });

test('vazio: cinco partes abertas, e a folha mostra com nome o que falta', async () => {
  const page = await open();
  assert.deepEqual(page.rail(), ['faltam 5', 'faltam 5', 'faltam 4', 'falta 1', '✓']);
  assert.deepEqual(page.blanks('vendedores'), ['nome completo', 'estado civil', 'RG', 'CPF', 'endereço']);
  assert.deepEqual(page.blanks('valores'), ['valor do imóvel']);
  assert.match(page.sheet('contrato'), /^Sumaré, 31 de dezembro de 2026\./);
  assert.equal(page.status(), 'Faltam 15 dados');
  assert.equal(page.all('.text-amber-700, .text-red-700').length, 0, 'nada é cobrado antes da hora');
  assert.equal(page.button('Começar outro contrato'), undefined);
  assert.equal(await page.draft(), null);
});

test('escolher o cliente traz imóvel, vendedor, valores e os documentos do último contrato; dá para desfazer', async () => {
  const page = await open();
  await page.choose('Cliente', '1');
  assert.deepEqual(['compradores.0.nome', 'compradores.0.cpf', 'compradores.0.estadoCivil', 'compradores.0.rg', 'vendedores.0.nome', 'imovel.endereco', 'imovel.matricula', 'contrato.cidade'].map(page.value),
    ['Ana Cliente', '529.982.247-25', 'divorciada', '12.345-6', 'Otávio Proprietário', 'Rua das Flores, 38', '45.101', 'Hortolândia']);
  assert.equal(page.select('Imóvel do mapa').value, '71');
  assert.match(page.sheet('compradores'), /ANA CLIENTE, divorciada, inscrita na cédula de identidade RG nº 12\.345-6 SSP\/SP/);
  assert.match(page.sheet('valores'), /R\$ 190\.000,00 \(cento e noventa mil reais\), pagos através de financiamento/);
  assert.deepEqual(page.rail(), ['faltam 4', '✓', 'falta 1', '✓', '✓']);
  assert.match(page.box('contrato.cidade').closest('section').textContent, /No histórico de Ana Cliente/);
  assert.equal(page.lastToast().message, 'Preenchido com o cadastro de Ana Cliente.');
  await page.perform(() => page.lastToast().action.onClick());
  assert.deepEqual([page.value('compradores.0.nome'), page.select('Cliente').value], ['', '']);
});

test('trocar de cliente não mistura dados do anterior', async () => {
  const page = await open();
  await page.choose('Cliente', '1');
  await page.choose('Cliente', '2');
  assert.deepEqual(['compradores.0.nome', 'compradores.0.rg', 'vendedores.0.nome', 'imovel.endereco', 'imovel.matricula'].map(page.value), ['Beto Cliente', '', '', 'AP0031 - Aurora', '']);
  await page.choose('Imóvel do mapa', '71');
  assert.deepEqual([page.value('vendedores.0.nome'), page.value('compradores.0.nome'), page.value('imovel.endereco')], ['Otávio Proprietário', 'Beto Cliente', 'Rua das Flores, 38']);
  await page.choose('Cliente', '');
  assert.equal(page.value('compradores.0.nome'), 'Beto Cliente', 'desvincular não apaga o que está escrito');
});

test('o texto acompanha a digitação e acende o dado do campo em uso', async () => {
  const page = await open();
  await page.type('vendedores.0.nome', 'Vera Vendedora');
  assert.match(page.sheet('vendedores'), /^VENDEDOR\(ES\)VERA VENDEDORA, estado civil/);
  assert.equal(page.all('[data-active]')[0].dataset.slot, 'vendedores.0.nome');
  await page.type('vendedores.0.cpf', '11144477736');
  assert.equal(page.value('vendedores.0.cpf'), '111.444.777-36');
  assert.doesNotMatch(page.box('vendedores.0.cpf').textContent, /inválido/, 'enquanto digita, sem bronca');
  await page.leave();
  assert.match(page.box('vendedores.0.cpf').textContent, /CPF inválido/);
  await page.click(page.all('[data-slot="vendedores.0.rg"]')[0]);
  assert.equal(page.focused(), 'vendedores.0.rg', 'clicar no texto leva ao campo');
});

test('estado civil: sugestões com o tratamento certo, pelo teclado, e texto livre', async () => {
  const page = await open();
  await page.type('compradores.0.estadoCivil', 'cas');
  assert.deepEqual(page.all('[role="option"]').map(item => item.textContent), ['casado']);
  await page.key('ArrowDown');
  await page.key('Enter');
  assert.equal(page.value('compradores.0.estadoCivil'), 'casado');
  assert.equal(page.all('[role="listbox"]').length, 0);
  await page.click('Inscrita', page.box('compradores.0.nome').closest('fieldset'));
  assert.equal(page.value('compradores.0.estadoCivil'), 'casada');
  await page.type('compradores.0.estadoCivil', 'casada em separação total');
  assert.match(page.sheet('compradores'), /casada em separação total, inscrita na/);
});

test('segunda pessoa: mesmo endereço em um clique; remover tem volta', async () => {
  const page = await open({ draft: { data: full() } });
  await page.click('Adicionar 2º vendedor');
  assert.equal(page.status(), 'Faltam 5 dados');
  await page.type('vendedores.1.nome', 'Otto Segundo');
  await page.click('Usar o mesmo endereço do 1º vendedor');
  assert.equal(page.value('vendedores.1.endereco'), 'Rua Um, 1');
  assert.match(page.sheet('vendedores'), /Rua Um, 1; e OTTO SEGUNDO, /);
  assert.match(page.sheet('contrato'), /OTTO SEGUNDO/);
  await page.click('Remover 1º vendedor');
  assert.equal(page.value('vendedores.0.nome'), 'Otto Segundo');
  await page.perform(() => page.lastToast().action.onClick());
  assert.equal(page.value('vendedores.0.nome'), 'Vera Vendedora');
});

test('imóvel: outro tipo e a descrição da matrícula no lugar do texto pronto', async () => {
  const page = await open({ draft: { data: full() } });
  await page.click('Outro');
  assert.deepEqual(page.blanks('imovel'), ['tipo']);
  await page.type('imovel.categoria', 'chácara');
  assert.match(page.sheet('imovel'), /Um\(a\) chácara localizado\(a\) à Rua do Imóvel, 3, objeto da matrícula nº 45\.101/);
  await page.click('Usar a descrição completa da matrícula');
  await page.type('imovel.descricao', 'Um lote com frente para a Rua Três.');
  assert.doesNotMatch(page.sheet('imovel'), /chácara/);
  assert.match(page.sheet('imovel'), /Um lote com frente para a Rua Três\.$/);
  await page.click('Voltar ao texto pronto');
  assert.match(page.sheet('imovel'), /chácara/);
  await page.type('imovel.cartorio', '');
  assert.deepEqual(page.all('[role="option"]').map(item => item.textContent), ['Cartório Um', 'Cartório Dois'], 'sugere os cartórios dos contratos já gerados');
});

test('pagamento: só entra na folha o que tem valor', async () => {
  const page = await open();
  assert.doesNotMatch(page.sheet('valores'), /R\$|reservado/);
  assert.equal(page.all('[data-field="valores.banco"], [data-field="valores.prazoDias"]').length, 0, 'banco e prazo são do financiamento');
  await page.type('valores.valorImovel', '24000000');
  assert.deepEqual(page.blanks('valores'), ['forma de pagamento']);
  await page.type('valores.sinal', '500000');
  assert.deepEqual(page.blanks('valores'), []);
  assert.match(page.sheet('valores'), /R\$ 5\.000,00 \(cinco mil reais\), pagos ao vendedor como sinal;/);
  assert.doesNotMatch(page.sheet('valores'), /FGTS|recursos próprios|financiamento|reservado|zero reais/);
  await page.type('valores.financiamento', '23500000');
  assert.equal(page.value('valores.banco'), 'Caixa Econômica Federal');
  assert.match(page.sheet('valores'), /instituição financeira Caixa Econômica Federal ou outro/);
  await page.type('valores.reservaDocumentacao', '900000');
  assert.match(page.sheet('valores'), /será reservado o valor de R\$ 9\.000,00 \(nove mil reais\) do comprador/);
  await page.type('valores.sinal', '');
  assert.doesNotMatch(page.sheet('valores'), /como sinal/);
});

test('pagamento: mostra a diferença e fecha a conta em um clique', async () => {
  const page = await open({ draft: { data: full() } });
  assert.match(page.box('valores.soma').textContent, /A soma fecha/);
  await page.type('valores.valorImovel', '25000050');
  assert.match(page.box('valores.soma').textContent, /Faltam R\$\s10\.000,50 para fechar/);
  assert.equal(page.status(), 'Falta 1 dado');
  await page.click('Pôr no financiamento');
  assert.equal(page.value('valores.financiamento'), '200.000,50');
  await page.type('valores.sinal', '6000000');
  assert.match(page.box('valores.soma').textContent, /passa R\$\s60\.000,00/);
  assert.deepEqual(page.all('button', page.box('valores.soma')).map(item => item.textContent), ['Tirar do financiamento'], 'só oferece de onde dá para tirar');
  await page.click('Tirar do financiamento');
  assert.equal(page.status(), 'Tudo preenchido');
});
