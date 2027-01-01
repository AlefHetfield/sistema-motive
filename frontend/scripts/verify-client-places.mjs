// O padrão da cidade e do imóvel dos clientes, e onde ele aparece na página.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cityName } from '../src/utils/cityName.js';
import { propertyName } from '../src/utils/clientPlace.js';
import { openClients } from './clients-page-fixture.mjs';

const now = new Date('2027-01-01T15:00:00Z');
const client = more => ({ id: 500, nome: 'Ana Exemplo', status: 'Aprovado', statusSince: now.toISOString(), createdAt: now.toISOString(), corretor: 'Bia', responsavel: 'Lia', modalidade: 'FGTS', venda: false, emEspera: false, ...more });
const run = (name, options, check) => test(name, async () => {
  const page = await openClients({ now, ...options });
  try { await check(page); } finally { await page.close(); }
});
const becomes = (fix, cases) => {
  for (const [before, after] of Object.entries(cases)) {
    assert.equal(fix(before), after);
    assert.equal(fix(after), after, 'aplicar de novo não muda nada');
  }
};

test('a cidade ganha os acentos da lista de municípios', () => {
  becomes(cityName, {
    SUMARE: 'Sumaré', 'sumaré': 'Sumaré', '  Sumaré ': 'Sumaré', 'HORTOLANDIA': 'Hortolândia', 'SAO  PAULO': 'São Paulo',
    'santa barbara doeste': "Santa Bárbara d'Oeste", 'SANTA BÁRBARA D’OESTE': "Santa Bárbara d'Oeste", 'SUMARE\u0301': 'Sumaré',
  });
});

test('o estado sai quando é São Paulo e fica quando é outro', () => {
  becomes(cityName, { 'SUMARE/SP': 'Sumaré', 'Sumaré - SP': 'Sumaré', 'sumare sp': 'Sumaré', 'Sumaré, SP': 'Sumaré', 'POCOS DE CALDAS - MG': 'Poços de Caldas/MG', SP: 'SP', 'VILA INVENTADA/SP': 'Vila Inventada/SP' });
});

test('cidade fora da lista, ou com duas grafias possíveis, só tem as maiúsculas acertadas', () => {
  becomes(cityName, { 'LUGAR DE EXEMPLO': 'Lugar de Exemplo', IPORA: 'Ipora', 'iporã': 'Iporã', 'IPORA - PR': 'Iporã/PR' });
  assert.deepEqual([cityName(null), cityName(undefined), cityName(' ')], ['', '', '']);
});

test('o imóvel ganha a primeira letra maiúscula em cada palavra', () => {
  becomes(propertyName, {
    'CONDOMÍNIO DAS ACÁCIAS - APTO 12': 'Condomínio das Acácias - Apto 12',
    'residencial exemplo, bloco b, apto 12': 'Residencial Exemplo, Bloco B, Apto 12',
    'ROSA E EXEMPLO': 'Rosa e Exemplo',
    'Imóvel NÃO informado': 'Imóvel não Informado',
    'Casa com piscina no centro': 'Casa com Piscina no Centro',
    'SÃO EXEMPLO DO Campo': 'São Exemplo do Campo',
    "JARDIM DALL'EXEMPLO (TEMOS CHAVE)": "Jardim Dall'Exemplo (Temos Chave)",
    '  Vila   Exemplo ': 'Vila Exemplo',
  });
});

test('siglas, códigos, blocos e numerais do imóvel ficam em maiúsculas', () => {
  becomes(propertyName, {
    'ApÊ CDHU': 'Apê CDHU', 'apê cdhu': 'Apê CDHU', 'RESIDENCIAL MRV EXEMPLO': 'Residencial MRV Exemplo',
    'ca9001 - JD EXEMPLO': 'CA9001 - Jd Exemplo', 'CA-902 - PQ EXEMPLO II': 'CA-902 - Pq Exemplo II', 'CA9003-EXT - Vila Exemplo': 'CA9003-EXT - Vila Exemplo',
    'BLOCO E APTO 12': 'Bloco E Apto 12', 'TORRE A - CASA E TERRENO': 'Torre A - Casa e Terreno', 'JARDIM EXEMPLO I': 'Jardim Exemplo I',
    'RUA XV DE NOVEMBRO, Nº 120, JARDIM EXEMPLO, SUMARÉ/SP': 'Rua XV de Novembro, nº 120, Jardim Exemplo, Sumaré/SP', 'Rua Exemplo, 12, Sumaré - SP': 'Rua Exemplo, 12, Sumaré - SP',
    'TERRENO 250M² 12B': 'Terreno 250m² 12B',
  });
});

test('o imóvel que é um texto, um link ou uma grafia escolhida fica como está', () => {
  const text = `Casa de teste ${'com sala, cozinha e quintal '.repeat(6)}`.trim();
  for (const value of [text, 'https://exemplo.com/CASA-1', 'Edifício McExemplo', 'CA9001', '']) assert.equal(propertyName(value), value);
  assert.deepEqual([propertyName(null), propertyName(undefined)], ['', '']);
});

run('no cadastro, a cidade e o imóvel são acertados ao sair do campo', { clients: [client({ imovel: 'Vila Exemplo', cidade: 'Campinas' })] }, async page => {
  await page.click('Novo cliente');
  await page.click('Digitar');
  const property = document.getElementById('imovel'), city = document.getElementById('cidade');
  await page.type(property, 'CONDOMÍNIO EXEMPLO - APTO 12');
  await page.leave(property);
  assert.equal(property.value, 'Condomínio Exemplo - Apto 12');
  await page.type(city, 'SUMARE');
  await page.leave(city);
  for (let tries = 0; city.value === 'SUMARE' && tries < 50; tries += 1) await page.wait();
  assert.equal(city.value, 'Sumaré');
});

run('o histórico guarda o imóvel e a cidade de antes', {
  clients: [client({ imovel: 'Apê CDHU', cidade: 'Sumaré' })],
  activities: { 500: [['property_renamed', 'ApÊ CDHU'], ['city_renamed', 'SUMARE']].map(([action, clientNome], index) => ({ id: index + 1, clientId: 500, action, clientNome, statusAntes: 'Aprovado', statusDepois: 'Aprovado', userName: 'Sistema', createdAt: now.toISOString() })) },
}, async page => {
  await page.click('Ana Exemplo');
  await page.click('Histórico');
  assert.match(page.drawer('client-sheet').textContent, /Imóvel reescrito\. Antes: ApÊ CDHU/);
  assert.match(page.drawer('client-sheet').textContent, /Cidade reescrita\. Antes: SUMARE/);
});
