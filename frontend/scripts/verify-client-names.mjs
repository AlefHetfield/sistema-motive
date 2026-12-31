// O padrão dos nomes dos clientes e onde ele aparece na página.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientName } from '../src/utils/clientName.js';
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

run('o histórico do cliente guarda o nome de antes', { clients: [{ ...client('Ana Exemplo'), id: 500 }], activities: { 500: [{ id: 1, clientId: 500, action: 'renamed', clientNome: 'ANA EXEMPLO', statusAntes: 'Aprovado', statusDepois: 'Aprovado', userName: 'Lia', createdAt: now.toISOString() }] } }, async page => {
  await page.click('Ana Exemplo');
  await page.click('Histórico');
  assert.match(page.drawer('client-sheet').textContent, /Nome alterado\. Antes: ANA EXEMPLO/);
});

run('no cadastro, o nome é acertado ao sair do campo', { clients: [client('Ana Exemplo')] }, async page => {
  await page.click('Novo cliente');
  const name = document.getElementById('nome');
  await page.type(name, 'PESSOA DOS SANTOS');
  await page.leave(name);
  assert.equal(name.value, 'Pessoa dos Santos');
  await page.type(name, 'OUTRA PESSOA');
  await page.type(document.getElementById('corretor'), 'Bia');
  await page.submit(name.closest('form'));
  assert.equal(page.writes.at(-1).nome, 'Outra Pessoa', 'Enter sem sair do campo também acerta');
  await page.click('Ações de Ana Exemplo');
  await page.click('Editar cadastro');
  await page.type(document.getElementById('nome'), 'ana de exemplo');
  await page.submit(document.getElementById('nome').closest('form'));
  assert.equal(page.writes.at(-1).nome, 'Ana de Exemplo');
});
