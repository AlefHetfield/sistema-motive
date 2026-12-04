import { useEffect, useState } from 'react';
import { ExternalLink, Landmark, Newspaper, RefreshCw, TrendingUp } from 'lucide-react';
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

function IndicatorRow({ indicator }) {
  const caption = indicator.unit.replace('% ', '');
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-gray-900">{indicator.label}</p>
        <p className="mt-0.5 truncate text-[11px] text-gray-500">{indicator.hint}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-bold tabular-nums text-gray-900">{percent(indicator.id, indicator.value)}% <span className="text-[11px] font-medium text-gray-500">{caption}</span></p>
        <p className="mt-0.5 text-[11px] tabular-nums text-gray-400">{referenceLabel(indicator)}</p>
      </div>
    </div>
  );
}

function NewsRow({ news }) {
  return (
    <a href={news.url} target="_blank" rel="noopener noreferrer" className="group flex items-start gap-3 px-5 py-3 transition hover:bg-gray-50">
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-semibold leading-5 text-gray-900 group-hover:text-primary">{news.title}</span>
        <span className="mt-1 block truncate text-xs text-gray-500">{news.source} · {formatRelativeTime(news.publishedAt)}</span>
      </span>
      <ExternalLink size={14} aria-hidden="true" className="mt-1 shrink-0 text-gray-300 group-hover:text-primary" />
      <span className="sr-only"> (abre em nova aba)</span>
    </a>
  );
}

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
      <div className="flex items-center justify-between gap-4 border-b border-gray-100 px-5 py-4">
        <div>
          <div className="flex items-center gap-2"><TrendingUp size={19} className="text-primary" /><h2 id="market-title" className="font-bold text-gray-900">Mercado</h2></div>
          <p className="mt-1 text-xs text-gray-500">Indicadores do Banco Central e notícias de crédito imobiliário</p>
        </div>
        {market.updatedAt && <span className="shrink-0 text-[11px] text-gray-400">Atualizado às {clock.format(new Date(market.updatedAt))}</span>}
      </div>

      {market.status === 'loading' && (
        <div className="grid gap-px bg-gray-100 xl:grid-cols-3" aria-busy="true">
          <div className="space-y-3 bg-white p-5">{[1, 2, 3, 4, 5].map(item => <div key={item} className="h-9 animate-pulse rounded-lg bg-gray-100" />)}</div>
          <div className="space-y-3 bg-white p-5 xl:col-span-2">{[1, 2, 3, 4].map(item => <div key={item} className="h-11 animate-pulse rounded-lg bg-gray-100" />)}</div>
        </div>
      )}

      {market.status === 'empty' && (
        <div className="px-5 py-8 text-center text-sm text-gray-500">
          Não foi possível carregar os dados do mercado agora.
          <button type="button" onClick={retry} className="mx-auto mt-2 flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"><RefreshCw size={13} />Tentar novamente</button>
        </div>
      )}

      {market.status === 'ready' && (
        <div className="grid xl:grid-cols-3">
          {market.indicators.length > 0 && (
            <div className="border-b border-gray-100 xl:border-b-0 xl:border-r">
              <p className="flex items-center gap-1.5 px-5 pb-1 pt-4 text-[11px] font-bold uppercase tracking-wide text-gray-500"><Landmark size={13} />Indicadores</p>
              <div className="divide-y divide-gray-100">{market.indicators.map(indicator => <IndicatorRow key={indicator.id} indicator={indicator} />)}</div>
            </div>
          )}
          <div className={market.indicators.length > 0 ? 'xl:col-span-2' : 'xl:col-span-3'}>
            <p className="flex items-center gap-1.5 px-5 pb-1 pt-4 text-[11px] font-bold uppercase tracking-wide text-gray-500"><Newspaper size={13} />Notícias da semana</p>
            {market.news.length > 0 ? (
              <div className="grid divide-y divide-gray-100 lg:grid-cols-2 lg:divide-y-0">
                {market.news.map(news => <NewsRow key={news.url} news={news} />)}
              </div>
            ) : <p className="px-5 py-6 text-sm text-gray-500">Nenhuma notícia de crédito imobiliário nos últimos dias.</p>}
          </div>
        </div>
      )}
      {market.status === 'ready' && <p className="border-t border-gray-100 bg-gray-50/70 px-5 py-2.5 text-[11px] text-gray-400">Fontes: Banco Central (SGS), Google Notícias e Agência Brasil. As notícias abrem no site de cada jornal.</p>}
    </section>
  );
}
