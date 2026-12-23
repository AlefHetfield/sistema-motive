import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMarketOverview, decodeEntities, indicatorValue, INDICATORS, isExplainer, isHousingTopic, parseAbecipNews, parseFeed, parseSeries, pickNews } from '../api/marketOverview.js';

const NOW = Date.parse('2026-12-04T15:00:00-03:00');
const hoursAgo = hours => new Date(NOW - hours * 3600 * 1000).toUTCString();

const googleItem = (title, source, hours, link = 'https://news.google.com/rss/articles/abc?oc=5') => `
  <item><title>${title} - ${source}</title><link>${link}</link><guid isPermaLink="false">x</guid>
  <pubDate>${hoursAgo(hours)}</pubDate><description>&lt;a href="x"&gt;texto&lt;/a&gt;</description>
  <source url="https://exemplo.com.br">${source}</source></item>`;

test('feed: tira o jornal do título, decodifica entidades e CDATA e ignora links inseguros', () => {
  const xml = `<rss><channel><title>Busca</title><items>não é item</items>
    ${googleItem('Caixa &amp; bancos: juros do financiamento sobem', 'Valor Econômico', 2)}
    <item><title><![CDATA[Copom mantém a Selic em 13,75% &#8211; entenda]]></title><link>https://agenciabrasil.ebc.com.br/x</link><pubDate>${hoursAgo(5)}</pubDate></item>
    ${googleItem('Link perigoso', 'Golpe', 1, 'javascript:alert(1)')}
    <item><title>Sem data</title><link>https://exemplo.com.br</link></item>
  </channel></rss>`;
  const items = parseFeed(xml, { source: 'Agência Brasil' });
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], { title: 'Caixa & bancos: juros do financiamento sobem', url: 'https://news.google.com/rss/articles/abc?oc=5', source: 'Valor Econômico', publishedAt: new Date(Date.parse(hoursAgo(2))).toISOString() });
  assert.equal(items[1].title, `Copom mantém a Selic em 13,75% ${String.fromCharCode(8211)} entenda`);
  assert.equal(items[1].source, 'Agência Brasil');
  assert.equal(decodeEntities('&lt;b&gt; &#x41;&#66; &desconhecida;'), '<b> AB &desconhecida;');
});

test('assuntos de financiamento: filtro do feed geral de economia', () => {
  assert.ok(isHousingTopic('Crédito IMOBILIÁRIO cresce em outubro'));
  assert.ok(isHousingTopic('Governo muda regras do Minha Casa, Minha Vida'));
  assert.ok(isHousingTopic('Copom mantém Selic'));
  assert.ok(!isHousingTopic('Balança comercial tem superávit'));
  assert.ok(isExplainer('SFH: entenda como funciona o Sistema Financeiro de Habitação'));
  assert.ok(isExplainer('O que é FGTS e quando dá para sacar'));
  assert.ok(!isExplainer('Caixa muda regras do financiamento imobiliário'));
});

test('manchetes: mais recentes da semana, sem repetição e no máximo duas por jornal', () => {
  const item = (title, source, hours) => ({ title, source, url: 'https://exemplo.com.br', publishedAt: new Date(NOW - hours * 3600 * 1000).toISOString() });
  // Cada feed na sua ordem (relevância): alterna entre eles e mostra da mais nova para a mais antiga.
  const picked = pickNews([
    [item('Antiga demais', 'Folha', 24 * 8), item('Terceira do Valor', 'Valor', 3), item('Primeira do Valor', 'Valor', 1), item('Segunda do Valor', 'Valor', 2)],
    [item('Primeira do Valor', 'Outro jornal', 4), item('Notícia do Estadão', 'Estadão', 30)],
  ], { now: NOW });
  // Rodada 1: "Terceira do Valor" e a "Primeira do Valor" do Outro jornal; rodada 2: a mesma manchete no Valor
  // é repetida e sai, entram "Segunda do Valor" e o Estadão. A semana passada fica de fora.
  assert.deepEqual(picked.map(news => `${news.title} (${news.source})`), ['Segunda do Valor (Valor)', 'Terceira do Valor (Valor)', 'Primeira do Valor (Outro jornal)', 'Notícia do Estadão (Estadão)']);
  // Um feed com muitas notícias recentes não toma o lugar das mais relevantes do outro.
  const local = Array.from({ length: 10 }, (_, i) => item(`Notícia local ${i}`, `Jornal local ${i}`, i / 10));
  const national = Array.from({ length: 10 }, (_, i) => item(`Notícia nacional ${i}`, `Jornal nacional ${i}`, 20 + i));
  const mixed = pickNews([national, local], { now: NOW });
  assert.equal(mixed.length, 6);
  assert.equal(mixed.filter(news => news.title.includes('nacional')).length, 3);
});

const abecipCard = (slug, title, image) => `<div><a href="/p/${slug}" class="linkCustom">${image ? `<img width="530" src="${image}" alt="${title}" loading="lazy">` : ''}<div class="overlay"></div></a><div><a href="/p/${slug}" class="linkCustom">${title}</a></div></div>`;
const abecipMap = (...rows) => `<urlset>${rows.map(([slug, date]) => `<url><loc>https://abecip.org.br/p/${slug}</loc><lastmod>${date}</lastmod><image:image><image:loc>https://x.com/y.jpg</image:loc></image:image></url>`).join('')}</urlset>`;

test('Abecip: junta página e mapa do site, separa o jornal do título e só aceita foto https', () => {
  const dash = String.fromCharCode(8211);
  const html = '<a href="/s/a-abecip">Sobre</a>'
    + abecipCard('a', 'Setor defende faixa 5 - Valor Econômico', 'https://fotos.com/a.jpg?x=1&amp;y=2')
    + abecipCard('b', `STJ &amp; aluguel ${dash} Folha de São Paulo`, 'http://fotos.com/b.jpg')
    + abecipCard('c', 'Poupança em novembro - veja os números', '')
    + abecipCard('sem-data', 'Fora do mapa - Exame', 'https://fotos.com/d.jpg');
  const items = parseAbecipNews(html, abecipMap(['a', '2026-12-04T13:00:00+00:00'], ['b', '2026-12-04T10:00:00-03:00'], ['c', '2026-12-03T13:00:00+00:00']));
  assert.deepEqual(items, [
    { title: 'Setor defende faixa 5', source: 'Valor Econômico', via: 'Abecip', url: 'https://abecip.org.br/p/a', publishedAt: '2026-12-04T13:00:00.000Z', image: 'https://fotos.com/a.jpg?x=1&y=2' },
    { title: 'STJ & aluguel', source: 'Folha de São Paulo', via: 'Abecip', url: 'https://abecip.org.br/p/b', publishedAt: '2026-12-04T13:00:00.000Z' },
    { title: 'Poupança em novembro - veja os números', source: 'Abecip', url: 'https://abecip.org.br/p/c', publishedAt: '2026-12-03T13:00:00.000Z' },
  ]);
  assert.deepEqual(parseAbecipNews('<html></html>', ''), []);
});

test('manchetes: a mesma notícia em dois feeds fica com a versão que tem foto', () => {
  const base = { title: 'Regras adiadas', source: 'Valor', publishedAt: new Date(NOW - 3600000).toISOString() };
  const picked = pickNews([[{ ...base, url: 'https://google/1' }], [{ ...base, url: 'https://abecip/1', image: 'https://f/1.jpg' }]], { now: NOW });
  assert.deepEqual(picked.map(item => item.url), ['https://abecip/1']);
});

test('indicadores: ignora dias futuros da Selic e acumula 12 meses do INCC', () => {
  const selic = parseSeries(JSON.stringify([{ data: '05/12/2026', valor: '13.75' }, { data: '03/12/2026', valor: '14.25' }, { data: '04/12/2026', valor: '13.75' }]));
  assert.deepEqual(indicatorValue(INDICATORS[0], selic, '2026-12-03'), { value: 14.25, date: '2026-12-03' });
  assert.deepEqual(indicatorValue(INDICATORS[0], selic, '2026-12-04'), { value: 13.75, date: '2026-12-04' });
  const incc = INDICATORS.find(indicator => indicator.id === 'incc');
  const months = Array.from({ length: 12 }, (_, i) => ({ date: `2026-${String(i + 1).padStart(2, '0')}-01`, value: 0.5 }));
  assert.deepEqual(indicatorValue(incc, months, '2026-12-04'), { value: 6.17, date: '2026-12-01' });
  assert.equal(indicatorValue(incc, months.slice(1), '2026-12-04'), null);
  assert.throws(() => parseSeries('{"erro":true}'), /inesperada/);
});

// Servidor falso: responde cada URL conforme `routes` e conta os pedidos.
const fakeFetch = routes => {
  const calls = [];
  const fetchImpl = async url => {
    calls.push(url);
    const route = routes.find(([match]) => url.includes(match));
    const answer = route ? (typeof route[1] === 'function' ? route[1]() : route[1]) : { status: 404, body: '' };
    return { ok: answer.status >= 200 && answer.status < 300, status: answer.status, text: async () => answer.body };
  };
  return { fetchImpl, calls };
};
const sgs = rows => ({ status: 200, body: JSON.stringify(rows) });
const monthly = value => Array.from({ length: 12 }, (_, i) => ({ data: `01/${String(i + 1).padStart(2, '0')}/2026`, valor: String(value) }));
const feed = (...items) => ({ status: 200, body: `<rss><channel>${items.join('')}</channel></rss>` });

test('quadro: busca uma vez, guarda por uma hora, repete a série que veio vazia (304) e mantém o último valor bom', async () => {
  let clock = NOW;
  let selicAnswers = 0;
  const routes = [
    ['sgs.432/', () => (++selicAnswers === 1 ? { status: 304, body: '' } : selicAnswers <= 2 ? sgs([{ data: '04/12/2026', valor: '13.75' }]) : { status: 500, body: '' })],
    ['sgs.7811/', sgs([{ data: '01/12/2026', valor: '0.1705' }])],
    ['sgs.195/', sgs([{ data: '04/12/2026', dataFim: '04/01/2027', valor: '0.6395' }])],
    ['sgs.13522/', sgs([{ data: '01/10/2026', valor: '4.63' }])],
    ['sgs.192/', sgs(monthly(0.4))],
    ['news.google.com', feed(googleItem('Crédito imobiliário cresce', 'Valor Econômico', 2))],
    ['abecip.org.br/t/noticias', { status: 200, body: abecipCard('a', 'Setor defende faixa 5 - Valor Econômico', 'https://fotos.com/a.jpg') }],
    ['abecip.org.br/sitemaps', { status: 200, body: abecipMap(['a', new Date(NOW - 3 * 3600000).toISOString()]) }],
    ['agenciabrasil', feed(`<item><title>Copom mantém Selic</title><link>https://agenciabrasil.ebc.com.br/a</link><pubDate>${hoursAgo(1)}</pubDate></item>`, `<item><title>Balança comercial</title><link>https://agenciabrasil.ebc.com.br/b</link><pubDate>${hoursAgo(1)}</pubDate></item>`)],
  ];
  const { fetchImpl, calls } = fakeFetch(routes);
  const getOverview = createMarketOverview({ fetchImpl, now: () => clock, pause: async () => {} });

  const first = await getOverview();
  assert.deepEqual(first.indicators.map(indicator => [indicator.id, indicator.value]), [['selic', 13.75], ['tr', 0.1705], ['poupanca', 0.6395], ['ipca', 4.63], ['incc', 4.91]]);
  assert.equal(first.indicators[0].date, '2026-12-04');
  assert.deepEqual(first.news.map(news => [news.title, news.source]), [['Copom mantém Selic', 'Agência Brasil'], ['Crédito imobiliário cresce', 'Valor Econômico'], ['Setor defende faixa 5', 'Valor Econômico']]);
  assert.equal(first.news[2].image, 'https://fotos.com/a.jpg');
  assert.equal(calls.filter(url => url.includes('sgs.432/')).length, 2, 'a Selic vazia é pedida de novo');
  const callsAfterFirst = calls.length;

  clock += 30 * 60 * 1000;
  await getOverview();
  assert.equal(calls.length, callsAfterFirst, 'dentro de uma hora não busca de novo');

  // Depois de uma hora: responde na hora com o que tinha e atualiza por trás; a Selic falha e fica a anterior.
  clock += 31 * 60 * 1000;
  routes[5][1] = { status: 503, body: '' };
  for (const index of [6, 7, 8]) routes[index][1] = { status: 503, body: '' };
  const served = await getOverview();
  assert.equal(served.updatedAt, first.updatedAt);
  await new Promise(resolve => setTimeout(resolve, 20));
  const refreshed = await getOverview();
  assert.notEqual(refreshed.updatedAt, first.updatedAt);
  assert.equal(refreshed.indicators.find(indicator => indicator.id === 'selic').value, 13.75, 'mantém o último valor bom');
  assert.equal(refreshed.news.length, 3, 'sem nenhum feed, mantém as manchetes anteriores');
});

test('quadro: sem nada carregado, devolve vazio e só tenta de novo depois de 10 minutos', async () => {
  let clock = NOW;
  const { fetchImpl, calls } = fakeFetch([]);
  const getOverview = createMarketOverview({ fetchImpl, now: () => clock, pause: async () => {} });
  assert.deepEqual(await getOverview(), { indicators: [], news: [], updatedAt: null });
  const attempts = calls.length;
  clock += 5 * 60 * 1000;
  await getOverview();
  assert.equal(calls.length, attempts);
  clock += 6 * 60 * 1000;
  await getOverview();
  assert.ok(calls.length > attempts);
});
