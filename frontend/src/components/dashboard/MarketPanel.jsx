import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { fetchMarketOverview } from '../../services/api';
import { formatRelativeTime } from '../../utils/relativeTime';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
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

// Foto da matéria; se não carregar, some, e o título ocupa o lugar.
function Photo({ news, className }) {
  const [failed, setFailed] = useState(false);
  if (!news.image || failed) return null;
  return <img src={news.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`bg-gray-100 object-cover ${className}`} />;
}

const Origin = ({ news }) => <span className="mt-1.5 block text-[13px] leading-5 text-gray-600">{news.source}{news.via && ` via ${news.via}`}, {formatRelativeTime(news.publishedAt)}<span className="sr-only"> (abre em nova aba)</span></span>;

// A manchete, com a foto grande; ao lado das outras notícias, a foto cresce até acompanhar a altura delas.
const LeadNews = ({ news }) => (
  <a href={news.url} target="_blank" rel="noopener noreferrer" className="group flex flex-col rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
    <Photo news={news} className="mb-3 w-full rounded-lg max-md:aspect-[16/10] md:min-h-60 md:flex-[1_1_0]" />
    <span className="font-display block text-xl font-semibold leading-7 text-gray-900 group-hover:text-primary">{news.title}</span>
    <Origin news={news} />
  </a>
);

// As outras: com ou sem foto, os títulos começam na mesma linha.
const NewsItem = ({ news }) => (
  <li>
    <a href={news.url} target="_blank" rel="noopener noreferrer" className="group -mx-2 flex items-start gap-4 rounded-lg px-2 py-2.5 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
      <span className="min-w-0 flex-1">
        <span className="line-clamp-3 text-[15px] font-semibold leading-[1.375rem] text-gray-900 group-hover:text-primary">{news.title}</span>
        <Origin news={news} />
      </span>
      <Photo news={news} className="h-20 w-28 shrink-0 rounded-md" />
    </a>
  </li>
);

// A primeira com foto vira a manchete. Depois dela, as que têm foto vêm antes; em cada grupo, da mais nova para a mais antiga.
const arrangeNews = news => {
  const [lead, ...others] = [...news].sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image)));
  return { lead, others };
};

// Mercado: indicadores do Banco Central e manchetes sobre crédito imobiliário. O servidor busca e
// guarda tudo por uma hora (api/marketOverview.js); aqui só aparece o resumo. Carrega depois do resto do painel.
export default function MarketPanel({ className = '' }) {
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

  const { lead, others } = arrangeNews(market.news);

  return (
    <section className={`rounded-2xl bg-white px-3 pb-4 pt-4 lg:px-5 lg:pb-5 lg:pt-5 compact:pt-4 ${className}`} aria-labelledby="market-title">
      <h2 id="market-title" className="font-display text-lg font-semibold leading-7 text-gray-900">Notícias do mercado</h2>

      {market.status === 'loading' && (
        <div className="grid gap-6 pt-3 md:grid-cols-2" aria-busy="true">
          <div className="aspect-[16/10] animate-pulse rounded-lg bg-gray-100" />
          <div className="space-y-4">{[1, 2, 3].map(item => <div key={item} className="h-20 animate-pulse rounded-lg bg-gray-100" />)}</div>
        </div>
      )}

      {market.status === 'empty' && (
        <div className="py-3 text-sm text-gray-600">
          Não foi possível carregar os dados do mercado agora.
          <button type="button" onClick={retry} className="mt-1 flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline"><RefreshCw size={14} aria-hidden="true" />Tentar novamente</button>
        </div>
      )}

      {market.status === 'ready' && (
        <>
          {lead
            ? <div className="grid grid-cols-1 gap-x-7 gap-y-3 pt-3 md:grid-cols-2">
                <LeadNews news={lead} />
                {others.length > 0 && <ul className="md:-mt-2.5">{others.map(news => <NewsItem key={news.url} news={news} />)}</ul>}
              </div>
            : <p className="py-3 text-sm text-gray-600">Nenhuma notícia de crédito imobiliário nos últimos dias.</p>}
          {market.indicators.length > 0 && (
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-gray-200 pt-4 sm:grid-cols-3 lg:grid-cols-5">
              {market.indicators.map(indicator => <Indicator key={indicator.id} indicator={indicator} />)}
            </dl>
          )}
          <p className="mt-3 text-xs text-gray-500">Fontes: Banco Central, Abecip, Google Notícias e Agência Brasil{market.updatedAt && `. Atualizado às ${clock.format(new Date(market.updatedAt))}`}.</p>
        </>
      )}
    </section>
  );
}
