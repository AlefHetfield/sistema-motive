// Dashboard: a frase do topo, as barras dos clientes, os números do mês, o que há para resolver, o tempo, as notícias e as falhas de carga.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { after, afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describeDay, shortDay, weatherNote } from '../src/utils/weather.js';

const { window } = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:5173/dashboard', pretendToBeVisual: true });
const server = {};
let mobile = false;
window.matchMedia = () => ({ matches: mobile, addEventListener() {}, removeEventListener() {} });
for (const [name, value] of Object.entries({
  window, document: window.document, navigator: window.navigator, HTMLElement: window.HTMLElement, Event: window.Event,
  IS_REACT_ACT_ENVIRONMENT: true, __dashboardServer: server,
  fetch: async () => { const body = await server.activities(); return { ok: true, json: async () => body }; },
})) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
console.error = () => {}; // as falhas de propósito são registradas no console

const frontend = fileURLToPath(new URL('../', import.meta.url));
const bundlePath = fileURLToPath(new URL(`../.verify-dashboard-${randomUUID()}.mjs`, import.meta.url));
const output = await build({
  absWorkingDir: frontend, entryPoints: ['src/pages/Dashboard.jsx'], bundle: true, write: false, platform: 'node', format: 'esm',
  packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' },
  plugins: [{ name: 'dashboard-fixtures', setup(builder) {
    builder.onResolve({ filter: /\/services\/api$|\/AuthContext$|^sonner$/ }, args => ({ path: args.path, namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => {
      if (path === 'sonner') return { contents: 'export const toast={error(){},success(){}};' };
      if (path.endsWith('/AuthContext')) return { contents: 'export const useAuth=()=>({user:{id:1,nome:"Alef Teste",role:"ADM"}});' };
      return { contents: ['fetchClients', 'fetchProperties', 'taskApi', 'getHealth', 'fetchCalendarStatus', 'fetchCalendarEvents', 'fetchMarketOverview', 'fetchWeather']
        .map(name => `export const ${name}=async(...args)=>globalThis.__dashboardServer.${name}(...args);`).join('') };
    });
  } }],
});
await writeFile(bundlePath, output.outputFiles[0].text);
const { default: Dashboard } = await import(pathToFileURL(bundlePath).href);
await unlink(bundlePath);
const { createRoot } = await import('react-dom/client');

const ago = days => new Date(Date.now() - days * 86400000).toISOString();
// O dia de hoje em São Paulo, como o sistema grava a assinatura: depois das 21h, em UTC, já é amanhã.
const today = () => `${new Date().toLocaleDateString('sv', { timeZone: 'America/Sao_Paulo' })}T00:00:00.000Z`;
const client = (id, nome, status, days, more) => ({ id, nome, status, statusSince: days === null ? null : ago(days), ...more });
const task = (id, title, more) => ({ id, title, version: 1, status: 'TODO', dueDate: null, ...more });
let root;
let tasks;
let calls;

beforeEach(() => {
  mobile = false;
  calls = [];
  tasks = [task(1, 'Pedir matrícula'), task(2, 'Ligar para o cartório')];
  Object.assign(server, {
    fetchClients: () => [
      client(1, 'Ana Martins', 'Inconforme', 40), client(2, 'Bruno Carvalho', 'Aprovado', 9), client(3, 'Camila Souza', 'Aprovado', 2),
      client(4, 'Davi Rocha', 'Baixando FGTS', 20, { emEspera: true, valorFinanciado: 200000 }),
      client(5, 'Elisa Prado', 'Assinado', 60, { etapaPosAssinatura: 'Exigência', etapaPosAssinaturaEm: ago(5), dataAssinaturaContrato: today(), venda: true, comissaoEstimada: '5000.00' }),
    ],
    fetchProperties: () => [{ id: 1, status: 'Disponível', lastAvailabilityCheck: null }, { id: 2, status: 'Disponível', lastAvailabilityCheck: ago(1) }],
    activities: () => [{ id: 1, clientId: 2, userName: 'Marcos', clientNome: 'Bruno Carvalho', action: 'status_changed', statusAntes: 'Documentação Recebida', statusDepois: 'Aprovado', createdAt: ago(9) }],
    taskApi: (path, options) => {
      calls.push([path, options?.method || 'GET', options?.body]);
      if (options?.method === 'PATCH') { tasks = tasks.filter(item => `/${item.id}` !== path); return {}; }
      return { tasks, total: tasks.length, unread: 0, dueToday: 0, overdue: 1, waiting: 0 };
    },
    getHealth: () => ({ ok: true }),
    fetchCalendarStatus: () => ({ configured: true }),
    fetchCalendarEvents: () => ({ events: [] }),
    fetchMarketOverview: () => ({ indicators: [{ id: 'selic', label: 'Selic', value: 13.75, unit: '% ao ano', reference: 'day', date: '2026-12-31' }], news: [], updatedAt: null }),
    fetchWeather: () => ({ city: 'Sumaré', temperature: 32, kind: 'clear', label: 'Céu limpo', night: false, high: { temperature: 34, hour: 15 }, low: 22, rainHour: 17, days: [{ date: '2027-01-01', kind: 'rain', label: 'Chuva fraca', max: 33, min: 21, rain: 4 }] }),
  });
});
const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise(resolve => setTimeout(resolve, 0)); });
const open = async () => {
  const container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  await act(async () => { root.render(React.createElement(MemoryRouter, null, React.createElement(Dashboard))); });
  await settle();
};
afterEach(async () => { await act(async () => root.unmount()); document.body.replaceChildren(); });
after(() => window.close());
const all = selector => [...document.querySelectorAll(selector)];
const region = label => document.querySelector(`section[aria-label="${label}"]`);
const byTitle = title => all('h2, h3').find(item => item.textContent.startsWith(title)).closest('section');
const click = async element => { await act(async () => { element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true })); }); await settle(); };

test('o topo diz quantos estão parados e por quem começar, com link para o cliente', async () => {
  await open();
  const headline = document.querySelector('.process-band h2');
  assert.equal(headline.textContent, '2 clientes parados. Comece por Ana Martins, há 40 dias em Inconforme.');
  assert.equal(headline.querySelector('a').getAttribute('href'), '/clients?client=1');
  assert.deepEqual(all('nav[aria-label="Atalhos de trabalho"] a').map(link => link.getAttribute('href')), ['/clients?new=1', '/simulador', '/contract-generator', '/properties-map']);
});

test('uma barra por cliente ativo; a fase abre a lista e a legenda conta cada situação', async () => {
  await open();
  const chart = region('Clientes ativos por etapa');
  assert.deepEqual([...chart.querySelectorAll('a.skyline-slot')].map(bar => [bar.getAttribute('aria-label'), bar.getAttribute('href')]), [
    ['Bruno Carvalho, há 9 dias em Aprovado', '/clients?client=2'], ['Camila Souza, há 2 dias em Aprovado', '/clients?client=3'],
    ['Davi Rocha, há 20 dias em Baixando FGTS, em espera', '/clients?client=4'], ['Ana Martins, há 40 dias em Inconforme', '/clients?client=1'],
  ]);
  const phases = [...chart.querySelectorAll('.skyline-phase-link')];
  assert.equal(phases[0].getAttribute('aria-label'), 'Cadastro: 2 clientes, 1 parado. Ver a lista');
  assert.deepEqual(phases.map(link => link.getAttribute('href')), [1, 2, 3, 4, 5].map(phase => `/clients?fase=${phase}`));
  assert.deepEqual([...chart.querySelectorAll('.skyline-legend li')].map(item => item.textContent), ['1 em andamento', '2 parados há 7 dias ou mais', '1 em espera']);
});

test('teclado: as barras são uma parada só, e as setas passam de uma para outra', async () => {
  await open();
  const bars = all('a.skyline-slot');
  assert.deepEqual(bars.map(bar => bar.tabIndex), [0, -1, -1, -1]);
  const press = key => act(async () => { document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
  await act(async () => bars[0].focus());
  assert.match(document.querySelector('.skyline-tip').textContent, /Bruno Carvalho.*há 9 dias/);
  await press('ArrowRight');
  assert.equal(document.activeElement, bars[1]);
  assert.deepEqual(bars.map(bar => bar.tabIndex), [-1, 0, -1, -1]);
  await press('ArrowLeft');
  await press('ArrowLeft');
  assert.equal(document.activeElement, bars[0], 'na ponta o foco fica onde está');
  await act(async () => bars[0].blur());
  assert.equal(document.querySelector('.skyline-tip'), null);
});

test('celular: a barra não é link, a fase inteira é, e os números vêm depois do que há para fazer', async () => {
  mobile = true;
  await open();
  assert.equal(all('a.skyline-slot').length, 0);
  assert.equal(all('.skyline-slot').length, 4);
  assert.equal(all('.skyline-phase-link').length, 5);
  assert.equal(all('section[aria-label="Números do mês"]').length, 1);
  assert.ok(byTitle('Para resolver').compareDocumentPosition(region('Números do mês')) & window.Node.DOCUMENT_POSITION_FOLLOWING);
});

test('números do mês: assinados, comissões e financiamento, cada um com a lista que o explica', async () => {
  await open();
  const [signed, commissions, financing] = region('Números do mês').querySelectorAll('a');
  assert.match(signed.textContent, /^Assinados em \p{L}+1/u);
  assert.match(signed.getAttribute('href'), /^\/clients\?tab=signed&mes=\d{4}-\d{2}$/);
  assert.match(commissions.textContent, /5\.000.*já assinados/);
  assert.equal(commissions.getAttribute('href'), '/clients?tab=signed&venda=sim');
  assert.match(financing.textContent, /200\.000Inclui quem está em espera/);
});

test('para resolver: quem espera há mais tempo primeiro, assinado com pendência e imóveis já filtrados', async () => {
  await open();
  const section = byTitle('Para resolver');
  assert.deepEqual([...section.querySelectorAll('li a')].map(link => link.getAttribute('href')), ['/clients?client=1', '/clients?client=2', '/clients?client=5']);
  assert.match(section.querySelectorAll('li')[2].textContent, /Exigência \(já assinado\)/);
  const review = [...section.querySelectorAll('a')].at(-1);
  assert.match(review.textContent, /1 imóvel para confirmar a disponibilidade/);
  assert.equal(new URLSearchParams(review.getAttribute('href').split('?')[1]).get('situacao'), 'Disponível');
});

test('lista longa mostra oito e abre o resto', async () => {
  server.fetchClients = () => Array.from({ length: 14 }, (_, index) => client(index + 1, `Cliente ${index + 1}`, 'Inconforme', 10 + index));
  await open();
  const section = byTitle('Para resolver');
  assert.equal(section.querySelectorAll('li').length, 8);
  await click([...section.querySelectorAll('button')].find(button => button.textContent === 'Mostrar os 14 clientes'));
  assert.equal(section.querySelectorAll('li').length, 14);
});

test('concluir uma tarefa ali mesmo atualiza a lista', async () => {
  await open();
  await click(document.querySelector('button[aria-label="Concluir Pedir matrícula"]'));
  assert.deepEqual(calls[1], ['/1', 'PATCH', { version: 1, status: 'DONE' }]);
  assert.doesNotMatch(byTitle('Tarefas').textContent, /Pedir matrícula/);
  assert.match(byTitle('Tarefas').textContent, /1 pendente/);
});

test('uma parte que falha avisa e não vira zero; tentar de novo busca outra vez', async () => {
  const clients = server.fetchClients;
  server.fetchClients = () => { throw new Error('fora do ar'); };
  await open();
  assert.match(document.querySelector('[role="alert"]').textContent, /Não foi possível carregar: clientes/);
  assert.equal(region('Clientes ativos por etapa'), null);
  assert.equal(region('Números do mês'), null);
  assert.match(byTitle('Para resolver').textContent, /Não foi possível conferir os clientes agora/);
  assert.match(byTitle('Tarefas').textContent, /Pedir matrícula/, 'o que carregou continua na tela');
  server.fetchClients = clients;
  await click([...document.querySelectorAll('[role="alert"] button')][0]);
  assert.equal(document.querySelector('[role="alert"]'), null);
  assert.equal(all('a.skyline-slot').length, 4);
});

test('sem clientes: diz isso, sem gráfico quebrado nem "comece por"', async () => {
  server.fetchClients = () => [];
  await open();
  assert.equal(document.querySelector('.process-band h2').textContent, 'Nenhum cliente em andamento.');
  assert.equal(all('.skyline-phase').length, 5);
  assert.match(byTitle('Para resolver').textContent, /Nenhum cliente esperando por você/);
});

test('sem Google Agenda, "Seu dia" fica só com as tarefas', async () => {
  server.fetchCalendarStatus = () => ({ configured: false });
  await open();
  assert.equal(all('#today-agenda').length, 0);
  assert.match(byTitle('Seu dia').textContent, /Pedir matrícula/);
});

test('tempo em Sumaré: agora, o que muda até a noite e os próximos dias, com o crédito da fonte', async () => {
  await open();
  const card = region('Tempo em Sumaré');
  assert.match(card.textContent, /Sumaré32°Céu limpo/);
  assert.match(card.textContent, /Chega a 34° às 15h\. Chuva a partir das 17h\./);
  assert.match(card.querySelector('li').textContent, /^sexta-feira: chuva fraca, de 21° a 33°, 4 mm de chuva/);
  assert.equal(card.querySelector('.weather-sky').dataset.sky, 'clear');
  assert.match(card.querySelector('a').textContent, /MET Norway/);
});

test('sem previsão o quadro some, e o resto do Dashboard não é afetado nem avisa erro', async () => {
  for (const fetchWeather of [() => null, () => { throw new Error('fora do ar'); }]) {
    server.fetchWeather = fetchWeather;
    await open();
    assert.equal(region('Tempo em Sumaré'), null);
    assert.equal(document.querySelector('[role="alert"]'), null);
    assert.ok(byTitle('Seu dia'));
    await act(async () => root.unmount());
    document.body.replaceChildren();
  }
  await open();
});

test('a frase do tempo: calor que ainda vem, queda à noite e chuva', () => {
  const now = { kind: 'cloudy', temperature: 28, high: null, low: 28, rainHour: null };
  assert.equal(weatherNote(now), 'Sem chuva até o fim do dia.');
  assert.equal(weatherNote({ ...now, low: 19 }), 'Cai para 19° até a meia-noite. Sem chuva até o fim do dia.');
  assert.equal(weatherNote({ ...now, high: { temperature: 30, hour: 1 }, rainHour: 1 }), 'Chega a 30° à 1h. Chuva a partir da 1h.');
  // Já está chovendo: o nome do tempo diz isso.
  assert.equal(weatherNote({ ...now, kind: 'rain', low: 19, rainHour: 14 }), 'Cai para 19° até a meia-noite.');
  assert.equal(shortDay('2027-01-02'), 'sáb');
  assert.equal(describeDay({ date: '2027-01-03', label: 'Céu limpo', max: 30, min: 18, rain: 0 }), 'domingo: céu limpo, de 18° a 30°');
});

test('notícias: a primeira com foto é a manchete, as outras vêm ao lado e abrem em nova aba', async () => {
  const news = (title, image) => ({ title, image, url: `https://exemplo.com/${title}`, source: 'Jornal', publishedAt: new Date().toISOString() });
  server.fetchMarketOverview = () => ({ indicators: [], updatedAt: null, news: [news('Sem foto'), news('Com foto', 'https://exemplo.com/a.jpg'), news('Outra com foto', 'https://exemplo.com/b.jpg')] });
  await open();
  const section = byTitle('Notícias do mercado');
  const links = [...section.querySelectorAll('a')];
  assert.deepEqual(links.map(link => decodeURI(link.href).split('/').at(-1)), ['Com foto', 'Outra com foto', 'Sem foto']);
  assert.equal(links[0].closest('li'), null, 'a manchete fica fora da lista');
  assert.ok(links.every(link => link.target === '_blank' && link.rel.includes('noopener')));
  // A foto que não abre some e deixa o título.
  await act(async () => { links[0].querySelector('img').dispatchEvent(new window.Event('error')); });
  assert.equal(section.querySelectorAll('img').length, 1);
  assert.match(section.querySelector('a').textContent, /Com foto/);
});
