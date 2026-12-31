// Página de Contratos: gerar, guardar, reabrir e ver as páginas. Tudo inventado; nada chega a um servidor.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { full, openContracts } from './contracts-page-fixture.mjs';

let screen;
const open = async options => { screen = await openContracts(options); return screen; };
afterEach(async () => { await screen?.close(); screen = null; });

test('gerar com pendência não chama o servidor: mostra o que falta e leva ao primeiro', async () => {
  const page = await open({ draft: { data: full(data => { data.vendedores[0].rg = ''; data.imovel.cartorio = ''; }) } });
  await page.click('Gerar em Word');
  assert.deepEqual(page.calls, []);
  assert.equal(page.focused(), 'vendedores.0.rg');
  assert.match(page.box('vendedores.0.rg').textContent, /Falta o RG\./);
  assert.match(page.box('imovel.cartorio').textContent, /Falta o cartório\./);
  await page.click('Copiar o que falta');
  assert.deepEqual(page.copied, ['Para o contrato, falta:\nVendedor (Vera Vendedora): RG\nImóvel: cartório']);
  await page.click(page.all('[data-part="imovel"]')[0]);
  assert.equal(page.focused(), 'imovel.cartorio', 'a régua leva ao que falta na parte');
});

test('gerar para o cliente grava na ficha, baixa o Word e deixa de ser rascunho', async () => {
  const page = await open({ draft: { data: full(), clientId: 1 } });
  assert.equal((await page.draft()).clientId, 1);
  await page.click('Gerar em Word');
  assert.deepEqual(page.calls.map(call => call.slice(0, 2)), [['client', 1], ['download', 700]]);
  assert.deepEqual(page.calls[0][2], full());
  assert.equal(page.page.saved, 'Contrato.docx');
  assert.equal(page.status(), 'Contrato gerado');
  assert.equal(await page.draft(), null);
  await page.click('Baixar de novo');
  assert.deepEqual(page.calls.at(-1), ['download', 700], 'não gera outro contrato igual');
  await page.type('imovel.matricula', '45.102');
  assert.equal(page.status(), 'Tudo preenchido');
  assert.equal((await page.draft()).data.imovel.matricula, '45.102');
  await page.click('Começar outro contrato');
  assert.equal(page.value('imovel.matricula'), '');
});

test('avulso por padrão; ou cadastra o comprador, e o próximo já vai para a ficha dele', async () => {
  const page = await open({ clients: [], draft: { data: full() } });
  await page.click('Gerar em Word');
  assert.equal(page.calls[0][0], 'standalone');
  await page.type('imovel.matricula', '1');
  await page.click(page.all('button').find(item => item.textContent.startsWith('Cadastrar o comprador')));
  await page.click('Gerar em Word');
  assert.equal(page.calls[2][0], 'register');
  assert.match(page.lastToast().message, /comprador cadastrado/);
  await page.type('imovel.matricula', '2');
  await page.click('Gerar em Word');
  assert.deepEqual(page.calls[4].slice(0, 2), ['client', 99]);
});

test('recusa do servidor aparece e nada se perde', async () => {
  const page = await open({ draft: { data: full() } });
  page.page.refusal = 'O CPF informado já pertence ao cliente Fulano.';
  await page.click('Gerar em Word');
  assert.deepEqual([page.lastToast().type, page.lastToast().message], ['error', page.page.refusal]);
  assert.equal(page.status(), 'Tudo preenchido');
  assert.equal(page.value('compradores.0.nome'), 'Caio Comprador');
});

test('CPF de quem já tem ficha: oferece guardar nela; CPF diferente do da ficha: avisa', async () => {
  const page = await open({ draft: { data: full() } });
  assert.match(page.box('compradores.0.cpf').textContent, /Já tem ficha: Ana Cliente/);
  await page.click('Guardar na ficha');
  assert.equal(page.select('Cliente').value, '1');
  assert.equal(page.value('compradores.0.nome'), 'Caio Comprador');
  await page.type('compradores.0.cpf', '11144477735');
  assert.match(page.box('compradores.0.cpf').textContent, /Não é o CPF de Ana Cliente/);
  await page.click('Desvincular');
  assert.equal(page.select('Cliente').value, '');
});

test('corretor: sem clientes, o contrato fica entre os dele', async () => {
  const page = await open({ role: 'CORRETOR', draft: { data: full(), clientId: 1 }, state: { contractClientId: 1 } });
  assert.equal(page.select('Cliente'), undefined);
  assert.doesNotMatch(document.body.textContent, /Ana Cliente|Cadastrar o comprador/);
  await page.click('Gerar em Word');
  assert.equal(page.calls[0][0], 'standalone');
});

test('vindo da ficha: preenche, limpa o pedido do endereço e guarda a volta ao rascunho', async () => {
  const page = await open({ draft: { data: full(data => { data.vendedores[0].nome = 'Do Rascunho'; }) }, state: { contractClientId: 1 } });
  assert.deepEqual([page.value('compradores.0.nome'), page.value('vendedores.0.nome'), page.page.location.state], ['Ana Cliente', 'Otávio Proprietário', null]);
  assert.equal(page.lastToast().action.label, 'Voltar ao rascunho');
  await page.perform(() => page.lastToast().action.onClick());
  assert.equal(page.value('vendedores.0.nome'), 'Do Rascunho');
});

test('vindo da ficha com um contrato: abre como foi gerado', async () => {
  const page = await open({ state: { contractClientId: 1, contractData: full(data => { delete data.valores.reservaDocumentacao; }) } });
  assert.deepEqual([page.value('compradores.0.nome'), page.select('Cliente').value, page.status()], ['Caio Comprador', '1', 'Tudo preenchido']);
});

test('rascunho de cliente que foi excluído vira contrato avulso; listas fora do ar não travam a página', async () => {
  const page = await open({ draft: { data: full(), clientId: 55 } });
  await page.click('Gerar em Word');
  assert.equal(page.calls[0][0], 'standalone');
  await page.close();
  const offline = await open({ draft: { data: full(), clientId: 1 }, failure: ['clients', 'properties'] });
  assert.match(document.body.textContent, /Não foi possível carregar uma das listas/);
  await offline.click('Gerar em Word');
  assert.deepEqual(offline.calls[0].slice(0, 2), ['client', 1], 'o vínculo continua mesmo sem a lista');
});

test('gerados: por mês, busca, abre de novo e baixa', async () => {
  const page = await open({ url: '/contract-generator?tab=gerados', draft: { data: full() } });
  const names = () => page.all('[data-contract] p:first-child').filter((_, index) => index % 3 === 0).map(item => item.textContent);
  assert.deepEqual(page.all('h2').map(item => item.textContent), ['Dezembro de 2026', 'Novembro de 2026']);
  assert.deepEqual(names(), ['Ana Cliente', 'Zoé Avulsa']);
  await page.type(page.all('[aria-label="Buscar contrato"]')[0], 'zoe avenida');
  assert.deepEqual(names(), ['Zoé Avulsa']);
  await page.click('Baixar em Word o contrato de Zoé Avulsa');
  assert.deepEqual(page.calls, [['download', 12]]);
  await page.click('Abrir');
  assert.deepEqual([page.page.location.search, page.value('compradores.0.nome'), page.status()], ['', 'Zoé Avulsa', 'Tudo preenchido']);
  await page.perform(() => page.lastToast().action.onClick());
  assert.equal(page.value('compradores.0.nome'), 'Caio Comprador');
});

test('excluir pede confirmação e só aparece para quem pode', async () => {
  const page = await open({ url: '/contract-generator?tab=gerados', role: 'ASSISTENTE' });
  assert.deepEqual(page.all('[aria-label^="Excluir o contrato"]').map(item => item.getAttribute('aria-label')), ['Excluir o contrato de Ana Cliente']);
  await page.click('Excluir o contrato de Ana Cliente');
  await page.click('Não');
  assert.deepEqual(page.calls, []);
  await page.click('Excluir o contrato de Ana Cliente');
  await page.click('Excluir');
  assert.deepEqual(page.calls, [['delete', 11]]);
  assert.equal(page.all('[data-contract]').length, 1);
});

test('páginas: espera a vez, mostra todas e não converte de novo sem mudança', async () => {
  const page = await open({ draft: { data: full() } });
  page.page.previews.push({ status: 429, message: 'Ocupado' });
  await page.click('Ver páginas');
  assert.match(document.querySelector('[role="dialog"]').textContent, /Montando as páginas/);
  await page.pause(1700);
  assert.equal(page.all('[role="dialog"] canvas').length, 3);
  await page.click('Fechar');
  page.page.previews.push({ status: 503, message: 'Conversor fora do ar.' });
  await page.click('Ver páginas');
  await page.pause(100);
  assert.equal(page.all('[role="dialog"] canvas').length, 3, 'reaproveita a conversão');
  await page.click('Fechar');
  await page.type('imovel.matricula', '9');
  await page.click('Ver páginas');
  await page.pause(100);
  assert.match(document.querySelector('[role="dialog"] [role="alert"]').textContent, /Conversor fora do ar/);
  await page.click('Tentar de novo');
  await page.pause(100);
  assert.equal(page.all('[role="dialog"] canvas').length, 3);
});
