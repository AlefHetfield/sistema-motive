// Página de Recibos: preencher o canhoto, ver o recibo ao lado e gerar o PDF. Tudo inventado; nada chega a um servidor.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { full, openReceipts } from './receipts-page-fixture.mjs';

let screen;
const open = async options => { screen = await openReceipts(options); return screen; };
afterEach(async () => { await screen?.close(); screen = null; });

test('vazio: o recibo do mês atual, com um salário mínimo, mostra com nome o que falta', async () => {
  const page = await open();
  assert.equal(page.month(), 'Janeiro de 2027');
  assert.equal(page.status(), 'Faltam 3 dados');
  assert.deepEqual([...new Set(page.blanks())], ['nome da empresa', 'CNPJ', 'nome do sócio']);
  assert.match(page.slip(), /Referente ao mês: Janeiro\/2027/);
  assert.match(page.slip(), /R\$ 1\.551,27, referente ao meu PRO LABORE/);
  assert.match(page.slip(), /Salário mínimo vigente: R\$ 1\.743,00/);
  assert.equal(page.all('.text-amber-700, .text-red-700').length, 0, 'nada é cobrado antes da hora');
  assert.equal(page.button('Começar outro recibo'), undefined);
  assert.equal(await page.draft(), null);
});

test('CNPJ completo busca a empresa sozinho e resume o que veio', async () => {
  const page = await open();
  await page.type('cnpj', '1122233300018');
  assert.deepEqual(page.page.lookups, []);
  await page.type('cnpj', '11222333000181');
  assert.deepEqual(page.page.lookups, ['11.222.333/0001-81']);
  assert.equal(page.status(), 'Falta 1 dado');
  assert.match(page.slip(), /EMPRESA DE TESTE LTDA.*Rua Um, 10 - Centro.*13170-000.*Sumaré \/ SP.*CNPJ: 11\.222\.333\/0001-81/s);
  assert.equal(page.box('endereco'), null, 'os campos ficam fechados');
  await page.click('Corrigir dados da empresa');
  assert.equal(page.focused(), 'empresa');
  await page.type('endereco', 'Rua Nova, 99');
  assert.match(page.slip(), /Rua Nova, 99/);
});

test('trocar o CNPJ não deixa a empresa anterior no recibo, nem a resposta atrasada dela', async () => {
  const page = await open();
  page.page.held = {};
  await page.type('cnpj', '11222333000181');
  assert.match(page.box('cnpj').textContent, /Buscando a empresa/);
  await page.type('cnpj', '12ABC34501DE35');
  await page.perform(() => page.page.held['12.ABC.345/01DE-35']());
  await page.perform(() => page.page.held['11.222.333/0001-81']());
  assert.match(page.slip(), /OUTRA EMPRESA SA/);
  assert.doesNotMatch(page.slip(), /EMPRESA DE TESTE/);
  await page.type('cnpj', '12ABC34501DE3');
  assert.doesNotMatch(page.slip(), /OUTRA EMPRESA|Campinas/);
});

test('sem resposta: avisa, abre os campos e deixa tentar de novo', async () => {
  const page = await open();
  page.page.refusal = 'Consulta de CNPJ indisponível.';
  await page.type('cnpj', '11222333000181');
  assert.match(page.box('cnpj').textContent, /Consulta de CNPJ indisponível/);
  await page.type('empresa', 'Empresa à Mão');
  assert.match(page.slip(), /Empresa à Mão/);
  page.page.refusal = '';
  await page.click('Tentar de novo');
  assert.match(page.slip(), /EMPRESA DE TESTE LTDA/);
});

test('preencher à mão antes do CNPJ: a busca não apaga o que foi escrito', async () => {
  const page = await open();
  await page.click('Preencher à mão');
  await page.type('empresa', 'Empresa à Mão');
  await page.type('cnpj', '11222333000181');
  assert.deepEqual(page.page.lookups, []);
  assert.match(page.slip(), /Empresa à Mão/);
  await page.click('Buscar empresa');
  assert.match(page.slip(), /EMPRESA DE TESTE LTDA/);
});

test('CNPJ errado: só reclama ao sair do campo', async () => {
  const page = await open();
  await page.type('cnpj', '11222333000182');
  assert.doesNotMatch(page.box('cnpj').textContent, /inválido/);
  await page.leave();
  assert.match(page.box('cnpj').textContent, /CNPJ inválido/);
  assert.deepEqual(page.page.lookups, []);
});

test('clicar no recibo leva ao campo, mesmo com os dados da empresa fechados', async () => {
  const page = await open({ draft: full() });
  await page.click(page.slot('socio'));
  assert.equal(page.focused(), 'socio');
  await page.click(page.slot('endereco'));
  assert.equal(page.focused(), 'endereco');
  await page.type('endereco', '');
  assert.equal(page.slot('endereco').dataset.state, 'optional');
  assert.equal(page.status(), 'Tudo preenchido');
});

test('mês e ano: o salário mínimo acompanha; fora do período não dá para escolher', async () => {
  const page = await open({ draft: full() });
  assert.match(document.querySelector('.receipt-stub').textContent, /teto do INSS e a tabela do IR de 2026/);
  await page.click('Ano anterior');
  await page.click('Dezembro de 2026');
  assert.equal(page.value('bruto'), '1.621,00');
  assert.match(page.slip(), /Dezembro\/2026/);
  assert.doesNotMatch(document.querySelector('.receipt-stub').textContent, /tabela do IR de/);
  await page.click('Ano anterior');
  assert.equal(page.month(), 'Dezembro de 2025');
  assert.deepEqual([page.button('Abril de 2025').disabled, page.button('Maio de 2025').disabled, page.button('Ano anterior').disabled], [true, false, true]);
  await page.click('Maio de 2025');
  await page.click('Próximo ano');
  await page.click('Próximo ano');
  assert.deepEqual([page.month(), page.button('Próximo ano').disabled], ['Maio de 2027', true]);
});

test('voltar ao primeiro ano em um mês que não existe nele cai no primeiro mês', async () => {
  const page = await open({ draft: full({ mes: '2026-02' }) });
  await page.click('Ano anterior');
  assert.equal(page.month(), 'Maio de 2025');
});

test('valor: sugestões, conta e o recibo junto', async () => {
  const page = await open({ draft: full() });
  await page.type('bruto', '840000');
  assert.match(page.slip(), /Honorário pro-labore8\.400,00/);
  assert.match(page.slip(), /VALOR LÍQUIDOR\$ 6\.328,83/);
  await page.click(page.all('.receipt-stub button').find(item => item.textContent.startsWith('Teto do INSS')));
  assert.equal(page.value('bruto'), '8.475,55');
  await page.type('bruto', '10000');
  await page.leave();
  assert.match(page.box('bruto').textContent, /não cobre o INSS mínimo \(R\$ 191,73\)/);
});

test('gerar com falta cobra e leva ao primeiro; completo baixa o PDF e destaca o recibo', async () => {
  const page = await open();
  await page.click('Gerar PDF');
  assert.equal(page.focused(), 'cnpj');
  assert.match(page.box('socio').textContent, /Falta o nome do sócio/);
  await page.type('cnpj', '11222333000181');
  await page.type('socio', 'Sócio de Teste');
  assert.equal(page.torn(), false);
  await page.click('Gerar PDF');
  assert.deepEqual(page.page.saved.map(file => file.name), ['recibo_prolabore_Sócio_Janeiro-2027.pdf']);
  assert.ok(page.page.saved[0].texts.includes('Referente ao mês: Janeiro/2027'));
  assert.equal(page.status(), 'Recibo de janeiro de 2027 baixado');
  assert.equal(page.torn(), true);
  await page.click('Fevereiro de 2027');
  assert.equal(page.torn(), false, 'mexer junta o recibo ao canhoto de novo');
  assert.equal(page.status(), 'Tudo preenchido');
});

test('o PDF falhou: avisa e não perde nada', async () => {
  const page = await open({ draft: full() });
  page.page.pdfFails = true;
  await page.click('Gerar PDF');
  assert.deepEqual([page.page.toasts.at(-1).type, page.torn()], ['error', false]);
  assert.match(page.slip(), /Sócio de Teste/);
  page.page.pdfFails = false;
  await page.click('Gerar PDF');
  assert.equal(page.page.saved.length, 1);
});

test('fica guardado depois de gerar; no mês seguinte abre no mês novo', async () => {
  const page = await open({ draft: full({ mes: '2026-11', bruto: 1621 }), savedAt: new Date(2026, 11, 3) });
  assert.equal(page.month(), 'Janeiro de 2027');
  assert.equal(page.value('bruto'), '1.743,00');
  await page.click('Gerar PDF');
  assert.equal((await page.draft()).receipt.socio, 'Sócio de Teste');
});

test('começar outro limpa, mantém o mês e tem volta', async () => {
  const page = await open({ draft: full({ mes: '2026-12', bruto: 3000 }) });
  await page.click('Começar outro recibo');
  assert.deepEqual([page.status(), page.month(), page.value('bruto')], ['Faltam 3 dados', 'Dezembro de 2026', '1.621,00']);
  assert.equal(await page.draft(), null);
  await page.perform(() => page.page.toasts.at(-1).action.onClick());
  assert.deepEqual([page.status(), page.value('bruto')], ['Tudo preenchido', '3.000,00']);
});

test('rascunho estragado ou navegador sem armazenamento: abre em branco e avisa', async () => {
  const page = await open({ raw: '{"version":1' });
  assert.equal(page.status(), 'Faltam 3 dados');
  await page.close();
  const blocked = await open({ storage: false });
  await blocked.type('socio', 'Sócio de Teste');
  await blocked.perform(() => new Promise(resolve => setTimeout(resolve, 520)));
  assert.match(document.body.textContent, /não deixou guardar/);
});
