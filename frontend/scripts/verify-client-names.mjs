// O padrão dos nomes dos clientes e a janela que corrige os que já estavam cadastrados.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientName, nameFixes } from '../src/utils/clientName.js';
import { openClients } from './clients-page-fixture.mjs';

const now = new Date('2026-12-31T15:00:00Z');
let serial = 0;
const client = (nome, more = {}) => ({ id: ++serial, nome, status: 'Aprovado', statusSince: now.toISOString(), createdAt: now.toISOString(), corretor: 'Bia', responsavel: 'Lia', modalidade: 'FGTS', venda: false, emEspera: false, ...more });
const run = (name, options, check) => test(name, async () => {
  const page = await openClients({ now, ...options });
  try { await check(page); } finally { await page.close(); }
});

test('nome todo em maiúsculas ou minúsculas ganha a primeira letra maiúscula', () => {
  const cases = {
    'PESSOA DE EXEMPLO DOS SANTOS E SILVA': 'Pessoa de Exemplo dos Santos e Silva',
    'pessoa da silva': 'Pessoa da Silva',
    'ÁGATA ÉVORA GONÇALVES': 'Ágata Évora Gonçalves',
    'DE SOUZA EXEMPLO': 'De Souza Exemplo',
    "PESSOA D'ÁVILA SANT'ANNA": "Pessoa D'Ávila Sant'Anna",
    'ANA-MARIA J.R. EXEMPLO': 'Ana-Maria J.R. Exemplo',
    'PESSOA E. EXEMPLO': 'Pessoa E. Exemplo',
    'PESSOA EXEMPLO III': 'Pessoa Exemplo III',
    '  PESSOA   EXEMPLO ': 'Pessoa Exemplo',
    'PESSOA EXEMPLO (OUTRA PESSOA)': 'Pessoa Exemplo (Outra Pessoa)',
    'PESSOA EXEMPLO (Outra)': 'Pessoa Exemplo (Outra)',
    'PESSOA EXEMPLO (OUTRA': 'Pessoa Exemplo (Outra',
  };
  for (const [before, after] of Object.entries(cases)) {
    assert.equal(clientName(before), after);
    assert.equal(clientName(after), after, 'aplicar de novo não muda nada');
  }
  assert.equal(clientName('JOA\u0303O EXEMPLO'), 'João Exemplo', 'acento gravado separado da letra');
});

test('grafia escolhida por alguém fica como está; só "de", "da" e "dos" são acertados', () => {
  for (const name of ['Pessoa McDonald', 'Pessoa DiCaprio Exemplo', 'Pessoa Exemplo (FGTS)', 'Pessoa E Exemplo', 'Pessoa', '']) assert.equal(clientName(name), name);
  assert.equal(clientName('Pessoa Dos Santos De Exemplo'), 'Pessoa dos Santos de Exemplo');
  assert.deepEqual([clientName(null), clientName(undefined), clientName('123 (2º)')], ['', '', '123 (2º)']);
});

test('a lista de correções traz só quem muda, em ordem alfabética', () => {
  const list = [{ id: 1, nome: 'ZECA EXEMPLO' }, { id: 2, nome: 'Ana Exemplo' }, { id: 3, nome: 'bia exemplo' }, { id: 4, nome: null }, { id: 5, nome: 'Caio  Exemplo ' }];
  assert.deepEqual(nameFixes(list), [{ id: 3, from: 'bia exemplo', to: 'Bia Exemplo' }, { id: 1, from: 'ZECA EXEMPLO', to: 'Zeca Exemplo' }], 'Espaço a mais, que ninguém vê, não vira correção');
});

const mixed = () => [client('ZECA EXEMPLO'), client('Ana Exemplo'), client('BIA DOS EXEMPLO'), client('CEF LTDA')];
const rows = page => page.all('[data-name-fix]');
const box = (page, name) => rows(page).find(row => row.textContent.includes(name)).querySelector('[type="checkbox"]');
const field = (page, name) => rows(page).find(row => row.textContent.includes(name)).querySelector('input:not([type="checkbox"])');

run('a pessoa confere, corrige um acento, deixa um de fora e aplica os outros', { clients: mixed() }, async page => {
  assert.match(page.all('[data-name-notice]')[0].textContent, /^3 clientes estão com o nome em maiúsculas ou fora do padrão\./);
  await page.click('Conferir nomes');
  assert.deepEqual(rows(page).map(row => field(page, row.querySelector('label, p').textContent)?.value), ['Bia dos Exemplo', 'Cef Ltda', 'Zeca Exemplo']);
  await page.type(field(page, 'BIA DOS EXEMPLO'), 'Bía dos Exemplo');
  await page.click(box(page, 'CEF LTDA'));
  assert.deepEqual([field(page, 'CEF LTDA').value, field(page, 'CEF LTDA').disabled], ['CEF LTDA', true], 'Desmarcado, mostra que fica como está');
  assert.equal(page.writes.length + page.page.renames.length, 0, 'nada é gravado antes de confirmar');
  await page.click('Padronizar 2 nomes');
  const [bia, cef, zeca] = ['BIA', 'CEF', 'ZECA'].map(start => page.page.original.find(item => item.nome.startsWith(start)).id);
  assert.deepEqual(page.page.renames, [[{ id: bia, from: 'BIA DOS EXEMPLO', to: 'Bía dos Exemplo' }, { id: zeca, from: 'ZECA EXEMPLO', to: 'Zeca Exemplo' }]]);
  assert.equal(page.dialog(), undefined);
  assert.deepEqual(page.names().toSorted(), ['Ana Exemplo', 'Bía dos Exemplo', 'CEF LTDA', 'Zeca Exemplo']);
  assert.equal(page.toasts.at(-1).message, '2 nomes padronizados.');
  assert.equal(page.all('[data-name-notice]').length, 0, 'quem ficou de fora não é cobrado de novo');
  assert.deepEqual(JSON.parse(localStorage.getItem('motive-client-names-kept')), { [cef]: 'CEF LTDA' });
  await page.perform(() => page.toasts.at(-1).action.onClick());
  assert.deepEqual(page.page.renames.at(-1), [{ id: bia, from: 'Bía dos Exemplo', to: 'BIA DOS EXEMPLO' }, { id: zeca, from: 'Zeca Exemplo', to: 'ZECA EXEMPLO' }]);
  assert.match(page.all('[data-name-notice]')[0].textContent, /^2 clientes/, 'desfeito, o aviso volta');
});

run('desmarcar todos deixa como está e tira o aviso', { clients: [client('CEF LTDA')] }, async page => {
  assert.match(page.all('[data-name-notice]')[0].textContent, /^1 cliente está com o nome/);
  await page.click('Conferir nomes');
  await page.click(page.labelled('Marcar todos'));
  await page.click('Deixar como está');
  assert.equal(page.page.renames.length, 0);
  assert.equal(page.all('[data-name-notice]').length, 0);
});

run('campo apagado volta para a sugestão, e recusa do servidor mantém a janela', { clients: mixed() }, async page => {
  await page.click('Conferir nomes');
  await page.type(field(page, 'ZECA'), '   ');
  page.page.refusal = 'Sem conexão.';
  await page.click('Padronizar 3 nomes');
  assert.match(page.dialog().textContent, /Sem conexão\./);
  assert.equal(page.page.renames.at(-1).find(item => item.from === 'ZECA EXEMPLO').to, 'Zeca Exemplo');
  assert.ok(page.names().includes('ZECA EXEMPLO'));
  page.page.refusal = '';
  // Enquanto a janela estava aberta, outra pessoa mudou um dos cadastros.
  page.page.database.find(item => item.nome === 'ZECA EXEMPLO').nome = 'José Exemplo';
  await page.click('Padronizar 3 nomes');
  assert.equal(page.toasts.at(-1).message, '2 nomes padronizados. Outro mudou enquanto isso e ficou como está.');
  assert.ok(page.names().includes('José Exemplo'), 'a lista é buscada de novo');
});

run('o histórico do cliente guarda o nome de antes', { clients: [{ ...client('Ana Exemplo'), id: 500 }], activities: { 500: [{ id: 1, clientId: 500, action: 'renamed', clientNome: 'ANA EXEMPLO', statusAntes: 'Aprovado', statusDepois: 'Aprovado', userName: 'Lia', createdAt: now.toISOString() }] } }, async page => {
  await page.click('Ana Exemplo');
  await page.click('Histórico');
  assert.match(page.drawer('client-sheet').textContent, /Nome alterado\. Antes: ANA EXEMPLO/);
});

run('só administradores veem o aviso', { clients: mixed(), role: 'ASSISTENTE' }, async page => {
  assert.equal(page.all('[data-name-notice]').length, 0);
});

run('sem nomes fora do padrão, não há aviso', { clients: [client('Ana Exemplo')] }, async page => {
  assert.equal(page.all('[data-name-notice]').length, 0);
});

run('no cadastro, o nome é acertado ao sair do campo', { clients: [client('CEF LTDA')] }, async page => {
  await page.click('Novo cliente');
  const name = document.getElementById('nome');
  await page.type(name, 'PESSOA DOS SANTOS');
  await page.leave(name);
  assert.equal(name.value, 'Pessoa dos Santos');
  await page.type(name, 'OUTRA PESSOA');
  await page.type(document.getElementById('corretor'), 'Bia');
  await page.submit(name.closest('form'));
  assert.equal(page.writes.at(-1).nome, 'Outra Pessoa', 'Enter sem sair do campo também acerta');
  await page.click('Ações de CEF LTDA');
  await page.click('Editar cadastro');
  await page.leave(document.getElementById('nome'));
  await page.submit(document.getElementById('nome').closest('form'));
  assert.equal(page.writes.at(-1).nome, 'CEF LTDA', 'quem só edita outra coisa não muda o nome que ficou de fora');
});
