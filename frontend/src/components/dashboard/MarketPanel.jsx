import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { fetchMarketOverview } from '../../services/api';
import { formatRelativeTime } from '../../utils/relativeTime';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const VISIBLE_NEWS = 3;
// TR e poupança são taxas pequenas, publicadas com quatro casas.
const DETAILED = new Set(['tr', 'poupanca']);
const percent = (id, value) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: DETAILED.has(id) ? 4 : 2 }).format(value);
const clock = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });

// "2026-12-04" -> "04/12"; "2026-10-01" (mensal) -> "out/2026".
const referenceLabel = indicator => {
  const [year, month, day] = String(indicator.date || '').split('-');
  if (!year) return '';
  if (indicator.reference === 'day') return `${day}/${month}`;
  const label = `${MONTHS[Number(month) - 1]}/${year}`;
  return indicator.unit.includes('12 meses') ? `até ${label}` : label;
};

function Indicator({ indicator }) {
  return (
    <div className="min-w-0" title={indicator.hint}>
      <dt className="text-[13px] text-gray-600">{indicator.label}</dt>
      <dd className="mt-0.5">
        <span className="font-wide text-lg font-semibold tabular-nums text-gray-900">{percent(indicator.id, indicator.value)}%</span>
        <span className="block text-xs text-gray-500">{indicator.unit.replace('% ', '')}, {referenceLabel(indicator)}</span>
      </dd>
    </div>
  );
}

// A foto fica à direita: com ou sem ela, os títulos começam na mesma linha. Se não carregar, some.
function NewsItem({ news }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <li className="min-w-0">
      <a href={news.url} target="_blank" rel="noopener noreferrer" className="group flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-gray-50">
        <span className="min-w-0 flex-1">
          <span className="line-clamp-3 text-sm font-semibold leading-5 text-gray-900 group-hover:text-primary">{news.title}</span>
          <span className="mt-1 block text-xs text-gray-500">{news.source}{news.via && ` via ${news.via}`}, {formatRelativeTime(news.publishedAt)}</span>
          <span className="sr-only"> (abre em nova aba)</span>
        </span>
        {news.image && !imageFailed && (
          <img src={news.image} alt="" width="96" height="72" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="h-[72px] w-24 shrink-0 rounded-md bg-gray-100 object-cover" />
        )}
      </a>
    </li>
  );
}

// As que têm foto vêm antes; dentro de cada grupo, continua da mais nova para a mais antiga.
const featuredNews = news => [...news].sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image))).slice(0, VISIBLE_NEWS);

// Quadro "Mercado": indicadores do Banco Central e manchetes sobre crédito imobiliário. O servidor busca e
// guarda tudo por uma hora (api/marketOverview.js); aqui só aparece o resumo. Carrega depois do resto do painel.
export default function MarketPanel() {
  const [market, setMarket] = useState({ status: 'loading', indicators: [], news: [], updatedAt: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    fetchMarketOverview()
      .then(data => {
        if (!active) return;
        const indicators = Array.isArray(data?.indicators) ? data.indicators : [];
        const news = Array.isArray(data?.news) ? data.news : [];
        setMarket({ status: indicators.length || news.length ? 'ready' : 'empty', indicators, news, updatedAt: data?.updatedAt || null });
      })
      .catch(() => { if (active) setMarket({ status: 'empty', indicators: [], news: [], updatedAt: null }); });
    return () => { active = false; };
  }, [attempt]);

  const retry = () => {
    setMarket(current => ({ ...current, status: 'loading' }));
    setAttempt(current => current + 1);
  };

  return (
    <section className="app-card overflow-hidden rounded-2xl border bg-white" aria-labelledby="market-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pt-4">
        <h2 id="market-title" className="text-base font-semibold text-gray-900">Mercado</h2>
        <p className="text-xs text-gray-500">Banco Central, Abecip, Google Notícias e Agência Brasil{market.updatedAt && `, atualizado às ${clock.format(new Date(market.updatedAt))}`}</p>
      </div>

      {market.status === 'loading' && (
        <div className="space-y-4 p-4" aria-busy="true">
          <div className="h-12 animate-pulse rounded-lg bg-gray-100" />
          <div className="h-14 animate-pulse rounded-lg bg-gray-100" />
        </div>
      )}

      {market.status === 'empty' && (
        <div className="px-5 py-8 text-center text-sm text-gray-500">
          Não foi possível carregar os dados do mercado agora.
          <button type="button" onClick={retry} className="mx-auto mt-2 flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"><RefreshCw size={13} />Tentar novamente</button>
        </div>
      )}

      {market.status === 'ready' && (
        <>
          {market.indicators.length > 0 && (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 px-4 py-4 sm:grid-cols-3 lg:grid-cols-5">
              {market.indicators.map(indicator => <Indicator key={indicator.id} indicator={indicator} />)}
            </dl>
          )}
          {market.news.length > 0
            ? <ul className="mx-2 grid gap-x-4 border-t border-gray-100 py-2 lg:grid-cols-3">{featuredNews(market.news).map(news => <NewsItem key={news.url} news={news} />)}</ul>
            : <p className="mx-4 border-t border-gray-100 py-4 text-sm text-gray-500">Nenhuma notícia de crédito imobiliário nos últimos dias.</p>}
        </>
      )}
    </section>
  );
}
