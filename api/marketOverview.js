import express from 'express';

// Quadro "Mercado" do Dashboard: indicadores do Banco Central e manchetes sobre crédito imobiliário.
// O servidor busca tudo e guarda em memória por uma hora; o navegador só recebe o resumo pronto.
// Se uma fonte falhar, o quadro segue com o último valor bom (ou sem aquela parte), sem travar a tela.

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const FRESH_FOR = HOUR;
// Depois de uma falha, tenta de novo em 10 minutos, e não a cada visita.
const RETRY_AFTER = 10 * MINUTE;
const REQUEST_TIMEOUT = 8000;
const REQUEST_HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; rss-reader/1.0)', Accept: '*/*' };

// Séries do SGS (Banco Central). O INCC-DI (192) é o mesmo publicado pela FGV.
// `days` é quantos dias para trás pedir (as mensais saem com um ou dois meses de atraso);
// `accumulate` soma os 12 últimos meses de uma série mensal.
export const INDICATORS = [
  { id: 'selic', label: 'Selic', series: 432, days: 10, unit: '% ao ano', hint: 'Meta definida pelo Copom', reference: 'day' },
  { id: 'tr', label: 'TR', series: 7811, days: 70, unit: '% no mês', hint: 'Corrige o saldo dos financiamentos', reference: 'month' },
  { id: 'poupanca', label: 'Poupança', series: 195, days: 10, unit: '% no mês', hint: 'Rendimento de quem aplica hoje', reference: 'day' },
  { id: 'ipca', label: 'IPCA', series: 13522, days: 120, unit: '% em 12 meses', hint: 'Inflação oficial', reference: 'month' },
  { id: 'incc', label: 'INCC-DI', series: 192, days: 450, accumulate: true, unit: '% em 12 meses', hint: 'Custo da construção', reference: 'month' },
];

// "2026-12-04" -> "04/12/2026"
const brFromIso = isoDate => isoDate.split('-').reverse().join('/');
const daysBefore = (isoDate, days) => new Date(Date.parse(`${isoDate}T12:00:00Z`) - days * DAY).toISOString().slice(0, 10);
// Pede por período, até hoje: a Selic já traz os próximos dias, e "últimos N" podia vir só com datas futuras.
const sgsUrl = (series, today, days) => `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${series}/dados?formato=json&dataInicial=${brFromIso(daysBefore(today, days))}&dataFinal=${brFromIso(today)}`;

// Manchetes: a seleção diária da Abecip (com foto), duas buscas no Google Notícias (a ordem do feed é a de
// relevância, então só as primeiras entram) e o feed de economia da Agência Brasil, filtrado pelos assuntos
// que interessam ao financiamento.
// A Abecip não tem RSS: a página de notícias traz título e foto; o mapa do site traz a data de cada uma.
const ABECIP_SITE = 'https://abecip.org.br';
const ABECIP_NEWS = `${ABECIP_SITE}/t/noticias`;
const ABECIP_SITEMAP = `${ABECIP_SITE}/sitemaps/noticias.xml`;
const GOOGLE_NEWS_QUERIES = [
  '"financiamento imobiliário" OR "crédito imobiliário" when:7d',
  '"Minha Casa Minha Vida" (Caixa OR financiamento OR faixa OR regras OR juros) when:7d',
];
const GOOGLE_NEWS_TOP = 20;
const googleNewsUrl = query => `https://news.google.com/rss/search?${new URLSearchParams({ q: query, hl: 'pt-BR', gl: 'BR', ceid: 'BR:pt-419' })}`;
const AGENCIA_BRASIL_FEED = 'https://agenciabrasil.ebc.com.br/rss/economia/feed.xml';
const HOUSING_TERMS = ['imobili', 'habitac', 'minha casa', 'fgts', 'moradia', 'casa propria', 'selic', 'construcao civil'];

const COMBINING_MARKS = new RegExp(`[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`, 'g');
const plain = value => String(value || '').normalize('NFD').replace(COMBINING_MARKS, '').toLowerCase().replace(/\s+/g, ' ').trim();

const saoPauloDate = time => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(time));

// ---------- Banco Central ----------

// "04/12/2026" -> "2026-12-04"
const isoFromBr = value => {
  const [day, month, year] = String(value || '').split('/');
  return year && month && day ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : '';
};

export function parseSeries(text) {
  const rows = JSON.parse(text);
  if (!Array.isArray(rows)) throw new Error('Resposta inesperada do Banco Central.');
  return rows
    .map(row => ({ date: isoFromBr(row?.data), value: Number(row?.valor) }))
    .filter(row => row.date && Number.isFinite(row.value))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Valor de um indicador a partir das linhas da série. A Selic já traz os próximos dias; vale o de hoje.
export function indicatorValue(definition, rows, today) {
  const usable = rows.filter(row => row.date <= today);
  if (!usable.length) return null;
  const latest = usable[usable.length - 1];
  if (!definition.accumulate) return { value: latest.value, date: latest.date };
  const months = usable.slice(-12);
  if (months.length < 12) return null;
  const factor = months.reduce((total, row) => total * (1 + row.value / 100), 1);
  return { value: Math.round((factor - 1) * 10000) / 100, date: latest.date };
}

// ---------- Feeds de notícias (RSS) ----------

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const value = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isInteger(value) && value > 0 && value < 0x110000 ? String.fromCodePoint(value) : match;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

const CDATA_OPEN = '<![CDATA[';
const CDATA_CLOSE = ']]>';
const textOf = raw => {
  let text = String(raw || '').trim();
  if (text.startsWith(CDATA_OPEN) && text.endsWith(CDATA_CLOSE)) text = text.slice(CDATA_OPEN.length, -CDATA_CLOSE.length);
  return decodeEntities(text.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
};

// Posição da próxima abertura da tag `name` (exata: <item> ou <item ...>, nunca <items>).
const findTag = (text, name, from = 0) => {
  for (let open = text.indexOf(`<${name}`, from); open >= 0; open = text.indexOf(`<${name}`, open + 1)) {
    const after = text[open + name.length + 1];
    if (after === '>' || after === ' ' || after === '/') return open;
  }
  return -1;
};

// Conteúdo da primeira tag `name` dentro de `block` (aceita atributos: <source url="...">).
const tagContent = (block, name) => {
  const open = findTag(block, name);
  if (open < 0) return '';
  const start = block.indexOf('>', open);
  const end = block.indexOf(`</${name}>`, start);
  return start < 0 || end < 0 ? '' : block.slice(start + 1, end);
};

const safeUrl = value => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
};

// Só https: a foto é carregada pelo navegador dentro do sistema.
const safeImage = value => {
  const url = safeUrl(value);
  return url.startsWith('https:') ? url : '';
};

// Lê os <item> de um RSS. `source` é usado quando o item não diz de onde veio.
export function parseFeed(xml, { source = '' } = {}) {
  const items = [];
  let cursor = 0;
  for (;;) {
    const start = findTag(xml, 'item', cursor);
    if (start < 0) break;
    const end = xml.indexOf('</item>', start);
    if (end < 0) break;
    cursor = end + 7;
    const block = xml.slice(start, end);
    const itemSource = textOf(tagContent(block, 'source')) || source;
    let title = textOf(tagContent(block, 'title'));
    // O Google Notícias põe o nome do jornal no fim do título ("Manchete - Valor Econômico").
    if (itemSource && title.endsWith(` - ${itemSource}`)) title = title.slice(0, -(itemSource.length + 3)).trim();
    const url = safeUrl(textOf(tagContent(block, 'link')));
    const published = Date.parse(textOf(tagContent(block, 'pubDate')));
    if (!title || !url || !Number.isFinite(published)) continue;
    // A Agência Brasil manda a foto da matéria nesta tag; o Google Notícias não manda foto.
    const image = safeImage(textOf(tagContent(block, 'imagem-destaque')));
    items.push({ title, url, source: itemSource, publishedAt: new Date(published).toISOString(), ...(image && { image }) });
  }
  return items;
}

// A Abecip republica matérias dos jornais e põe o nome do jornal no fim do título ("Manchete - Valor Econômico").
const splitSource = title => {
  const [, headline, source] = title.match(/^(.+)\s[-\u2013\u2014]\s(.{2,40})$/) || [];
  return source && /^[\p{Lu}\d]/u.test(source) ? { title: headline.trim(), source: source.trim(), via: 'Abecip' } : { title, source: 'Abecip' };
};

// Notícias da Abecip: os cartões da página (link, foto e título) com a data que está no mapa do site.
export function parseAbecipNews(html, sitemap) {
  const dates = new Map();
  for (const [, block] of sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)) dates.set(textOf(tagContent(block, 'loc')), Date.parse(textOf(tagContent(block, 'lastmod'))));
  const posts = new Map();
  for (const [, path, content] of html.matchAll(/<a\s[^>]*?href="(\/p\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const post = posts.get(path) || { title: '', image: '' };
    post.title ||= textOf(content);
    post.image ||= safeImage(decodeEntities(content.match(/<img\s[^>]*?\bsrc="([^"]+)"/)?.[1] || ''));
    posts.set(path, post);
  }
  return [...posts].flatMap(([path, { title, image }]) => {
    const url = safeUrl(ABECIP_SITE + decodeEntities(path));
    const published = dates.get(url);
    if (!title || !url || !Number.isFinite(published)) return [];
    return [{ ...splitSource(title), url, publishedAt: new Date(published).toISOString(), ...(image && { image }) }];
  });
}

export const isHousingTopic = title => {
  const text = plain(title);
  return HOUSING_TERMS.some(term => text.includes(term));
};

// Guias e textos explicativos ("entenda como funciona o SFH") são republicados toda semana e não são notícia.
const EXPLAINER_TERMS = ['entenda como', 'como funciona', 'o que e ', 'passo a passo', 'guia completo', 'tudo sobre', 'saiba como'];
export const isExplainer = title => {
  const text = `${plain(title)} `;
  return EXPLAINER_TERMS.some(term => text.includes(term));
};

// Escolhe as manchetes alternando entre os feeds, cada um na sua ordem (a de relevância, no Google Notícias):
// só da última semana, sem repetir a mesma manchete e com no máximo duas por jornal. Ordenar tudo só por data
// deixava jornais locais na frente das notícias de alcance nacional. Na tela, saem da mais nova para a mais antiga.
// Quando a mesma manchete está em mais de um feed, vale a que tem foto.
export function pickNews(feeds, { now = Date.now(), limit = 6, perSource = 2, maxAgeDays = 7 } = {}) {
  const queues = feeds.map(items => items.filter(item => {
    const age = now - Date.parse(item.publishedAt);
    return age >= -HOUR && age <= maxAgeDays * DAY;
  }));
  const titleKeyOf = item => plain(item.title).slice(0, 70);
  const withImage = new Map(queues.flat().filter(item => item.image).map(item => [titleKeyOf(item), item]));
  const seenTitles = new Set();
  const bySource = new Map();
  const picked = [];
  while (picked.length < limit && queues.some(queue => queue.length)) {
    for (const queue of queues) {
      if (picked.length === limit) break;
      while (queue.length) {
        const next = queue.shift();
        const titleKey = titleKeyOf(next);
        const item = next.image ? next : withImage.get(titleKey) || next;
        const sourceKey = plain(item.source);
        if (seenTitles.has(titleKey) || (bySource.get(sourceKey) || 0) >= perSource) continue;
        seenTitles.add(titleKey);
        bySource.set(sourceKey, (bySource.get(sourceKey) || 0) + 1);
        picked.push(item);
        break;
      }
    }
  }
  return picked.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

// ---------- Busca e memória ----------

export function createMarketOverview({ fetchImpl = fetch, now = () => Date.now(), pause = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  let snapshot = null;
  let refreshing = null;
  let lastAttempt = -Infinity;
  const lastGoodIndicator = new Map();

  // O Banco Central às vezes responde vazio (304) a pedidos em sequência ou repetidos: um de cada vez,
  // com pausa, e uma segunda tentativa com um dia a mais no período (outro endereço, mesmos dados úteis).
  const fetchText = async url => {
    const response = await fetchImpl(url, { headers: REQUEST_HEADERS, signal: AbortSignal.timeout(REQUEST_TIMEOUT) });
    const text = await response.text();
    if (!response.ok || !text.trim()) throw new Error(`HTTP ${response.status}`);
    return text;
  };

  const loadIndicators = async () => {
    const today = saoPauloDate(now());
    const results = [];
    let failed = false;
    for (const [index, definition] of INDICATORS.entries()) {
      if (index) await pause(600);
      let reading = null;
      for (let attempt = 0; attempt < 2 && !reading; attempt++) {
        try {
          if (attempt) await pause(2000);
          reading = indicatorValue(definition, parseSeries(await fetchText(sgsUrl(definition.series, today, definition.days + attempt))), today);
          if (!reading) throw new Error('sem valores no período');
        } catch (error) {
          if (attempt) console.warn(`[MERCADO] Série ${definition.series} indisponível: ${error.message}`);
        }
      }
      const { id, label, unit, hint, reference } = definition;
      if (reading) lastGoodIndicator.set(id, { id, label, unit, hint, reference, ...reading });
      else failed = true;
      if (lastGoodIndicator.has(id)) results.push(lastGoodIndicator.get(id));
    }
    return { indicators: results, failed };
  };

  const loadNews = async () => {
    const feeds = [
      Promise.all([fetchText(ABECIP_NEWS), fetchText(ABECIP_SITEMAP)]).then(([html, sitemap]) => {
        const items = parseAbecipNews(html, sitemap);
        // Se o site mudar de formato, o registro avisa em vez de a fonte sumir em silêncio.
        if (!items.length) throw new Error('nenhuma notícia reconhecida na página da Abecip');
        return items;
      }),
      ...GOOGLE_NEWS_QUERIES.map(query => fetchText(googleNewsUrl(query)).then(xml => parseFeed(xml).slice(0, GOOGLE_NEWS_TOP))),
      fetchText(AGENCIA_BRASIL_FEED).then(xml => parseFeed(xml, { source: 'Agência Brasil' }).filter(item => isHousingTopic(item.title))),
    ];
    const settled = await Promise.allSettled(feeds);
    settled.filter(result => result.status === 'rejected').forEach(result => console.warn(`[MERCADO] Feed de notícias indisponível: ${result.reason?.message}`));
    const loaded = settled.filter(result => result.status === 'fulfilled');
    if (!loaded.length) return { news: snapshot?.news || [], failed: true };
    const feedsWithNews = loaded.map(result => result.value.filter(item => !isExplainer(item.title)));
    return { news: pickNews(feedsWithNews, { now: now() }), failed: loaded.length < settled.length };
  };

  const refresh = async () => {
    const [{ indicators, failed: indicatorsFailed }, { news, failed: newsFailed }] = await Promise.all([loadIndicators(), loadNews()]);
    if (!indicators.length && !news.length) return;
    const failed = indicatorsFailed || newsFailed;
    snapshot = { indicators, news, updatedAt: new Date(now()).toISOString(), expiresAt: now() + (failed ? RETRY_AFTER : FRESH_FOR) };
  };

  return async function getMarketOverview() {
    const stale = !snapshot || now() >= snapshot.expiresAt;
    if (stale && !refreshing && now() - lastAttempt >= RETRY_AFTER) {
      lastAttempt = now();
      refreshing = refresh()
        .catch(error => console.error('[MERCADO] Falha ao atualizar o quadro:', error))
        .finally(() => { refreshing = null; });
    }
    // Só a primeira visita espera a busca; depois, responde na hora com o que tem e atualiza por trás.
    if (!snapshot && refreshing) await refreshing;
    if (!snapshot) return { indicators: [], news: [], updatedAt: null };
    const { indicators, news, updatedAt } = snapshot;
    return { indicators, news, updatedAt };
  };
}

export function createMarketRouter(requireAuth, getMarketOverview = createMarketOverview()) {
  const router = express.Router();
  router.get('/', requireAuth, async (_req, res) => {
    try {
      res.set('Cache-Control', 'private, max-age=300');
      res.json(await getMarketOverview());
    } catch (error) {
      console.error('[MERCADO] Erro ao montar o quadro:', error);
      res.status(500).json({ error: 'Não foi possível carregar os dados do mercado.' });
    }
  });
  return router;
}
