import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Calculator, FileText, MapPinned, RefreshCw, UserPlus } from 'lucide-react';
import HealthCheck from '../components/HealthCheck';
import ClientSkyline from '../components/dashboard/ClientSkyline';
import MarketPanel from '../components/dashboard/MarketPanel';
import MonthFigures from '../components/dashboard/MonthFigures';
import MyTasks from '../components/dashboard/MyTasks';
import RecentActivity from '../components/dashboard/RecentActivity';
import TodayAgenda from '../components/dashboard/TodayAgenda';
import ToResolve from '../components/dashboard/ToResolve';
import WeatherCard from '../components/dashboard/WeatherCard';
import { useAuth } from '../context/AuthContext';
import useMobileLayout from '../hooks/useMobileLayout';
import { API_BASE_URL } from '../config/api';
import { fetchClients, fetchProperties, taskApi } from '../services/api';
import { clientPriorities, clientSkyline, dashboardHeadline, propertyReviews, summarizeClients } from '../utils/dashboard';

const SHORTCUTS = [
  { label: 'Novo cliente', to: '/clients?new=1', icon: UserPlus, main: true },
  { label: 'Simular crédito', to: '/simulador', icon: Calculator },
  { label: 'Gerar contrato', to: '/contract-generator', icon: FileText },
  { label: 'Imóveis', to: '/properties-map', icon: MapPinned },
];

const longDate = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

const fetchRecentActivities = async () => {
  const response = await fetch(`${API_BASE_URL}/api/activities/recent?limit=6`, { credentials: 'include' });
  if (!response.ok) throw new Error('Falha ao buscar as atividades recentes.');
  return response.json();
};

const SOURCES = [
  ['clients', 'clientes', fetchClients],
  ['properties', 'imóveis', () => fetchProperties({ view: 'summary' })],
  ['activities', 'atividades', fetchRecentActivities],
  ['tasks', 'tarefas', () => taskApi('/dashboard')],
];

// Cada parte carrega por conta própria: se uma falhar, as outras aparecem e a que falhou é avisada.
async function loadDashboard() {
  const results = await Promise.allSettled(SOURCES.map(([, , load]) => load()));
  const data = {};
  const failed = [];
  results.forEach((result, index) => {
    const [key, name] = SOURCES[index];
    if (result.status === 'fulfilled') data[key] = result.value;
    else {
      console.error(`Erro ao carregar ${name} no dashboard:`, result.reason);
      failed.push(name);
    }
  });
  return { data, failed };
}

// No celular, quatro ícones numa linha; na tela larga, dois por dois, na coluna dos números.
const Shortcuts = () => <nav aria-label="Atalhos de trabalho" className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap xl:grid xl:grid-cols-2">
  {SHORTCUTS.map(({ label, to, icon, main }) => {
    const Icon = icon;
    return <Link key={to} to={to} className={`flex min-h-10 flex-col items-center gap-1 rounded-lg px-1 py-2 text-center text-xs font-semibold leading-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:flex-row sm:gap-2 sm:px-3 sm:text-sm ${main ? 'bg-marca-200 text-marca-800 hover:bg-marca-100' : 'bg-white/10 text-white hover:bg-white/20'}`}>
      <Icon size={17} aria-hidden="true" className="shrink-0" />{label}
    </Link>;
  })}
</nav>;

// O que importa agora, em uma frase: quantos estão parados e por quem começar.
const Headline = ({ headline }) => <h2 className="font-display max-w-[46ch] text-xl font-semibold leading-7 text-white lg:text-[1.75rem] lg:leading-10 compact:text-2xl compact:leading-8">
  {headline.lead}
  {headline.first && <> Comece por <Link to={`/clients?client=${headline.first.client.id}`} className="underline decoration-marca-300 decoration-1 underline-offset-[5px] hover:decoration-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">{headline.first.client.nome || 'cliente sem nome'}</Link>, {headline.first.where}.</>}
</h2>;

const Skeleton = () => <div aria-busy="true" aria-label="Carregando o dashboard">
  <div className="process-band"><div className="mx-auto max-w-[1600px] space-y-6 px-4 pb-7 pt-6 lg:px-7">
    <div className="h-20 max-w-2xl animate-pulse rounded-lg bg-white/10" />
    <div className="h-44 animate-pulse rounded-lg bg-white/10" />
  </div></div>
  <div className="mx-auto grid max-w-[1600px] gap-5 p-4 lg:px-7 lg:py-6 xl:grid-cols-3">
    <div className="h-96 animate-pulse rounded-2xl bg-gray-200 xl:col-span-2" />
    <div className="h-96 animate-pulse rounded-2xl bg-gray-200" />
  </div>
</div>;

export default function Dashboard() {
  const { user } = useAuth();
  const mobile = useMobileLayout();
  // O que ainda não carregou, ou falhou, fica sem valor; nunca vira zero na tela.
  const [{ clients, properties, activities, tasks }, setData] = useState({});
  const [failed, setFailed] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Ao tentar de novo, o que já tinha carregado continua na tela.
  const refresh = () => loadDashboard().then(result => {
    setData(current => ({ ...current, ...result.data }));
    setFailed(result.failed);
    setIsLoading(false);
  });
  useEffect(() => { refresh(); }, []);

  const overview = useMemo(() => {
    if (!clients) return null;
    const summary = summarizeClients(clients);
    const priorities = clientPriorities(clients);
    return { summary, priorities, headline: dashboardHeadline(summary, priorities), skyline: clientSkyline(clients) };
  }, [clients]);
  const reviews = useMemo(() => (properties ? propertyReviews(properties) : null), [properties]);

  if (isLoading) return <Skeleton />;

  const firstName = user?.nome?.trim().split(/\s+/)[0];

  return <div className="min-h-full">
    <div className="process-band">
      <div className="mx-auto grid max-w-[1600px] gap-x-12 gap-y-5 px-4 pb-5 pt-3 lg:px-7 lg:pb-6 lg:pt-5 xl:grid-cols-[minmax(0,1fr)_19rem] compact:gap-y-4 compact:px-4 compact:pb-4 compact:pt-3">
        <div className="min-w-0">
          <div className="mb-1 flex items-center justify-between gap-3 lg:justify-start">
            <p className="text-sm text-marca-200">Olá{firstName && `, ${firstName}`}. <span className="max-sm:hidden">Hoje é </span><span className="max-sm:inline-block max-sm:first-letter:uppercase">{longDate.format(new Date())}</span>.</p>
            <HealthCheck />
          </div>
          {overview && <Headline headline={overview.headline} />}
        </div>
        <div className="max-lg:order-last xl:pt-1"><Shortcuts /></div>
        {overview && <>
          <ClientSkyline skyline={overview.skyline} className="min-w-0 xl:self-end" />
          {!mobile && <MonthFigures summary={overview.summary} className="-mx-3 grid grid-cols-3 xl:flex xl:flex-col xl:justify-end" />}
        </>}
      </div>
    </div>

    <div className="mx-auto max-w-[1600px] space-y-5 p-4 lg:px-7 lg:py-6 compact:space-y-4 compact:px-4 compact:py-4">
      {failed.length > 0 && <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
        <span className="flex items-center gap-2"><AlertCircle size={17} aria-hidden="true" className="shrink-0" />Não foi possível carregar: {failed.join(', ')}.</span>
        <button type="button" onClick={refresh} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 font-semibold hover:underline"><RefreshCw size={15} aria-hidden="true" />Tentar novamente</button>
      </div>}

      {/* Duas colunas que descem cada uma no seu ritmo. Na tela estreita elas se desfazem (contents) e vale a ordem
          escrita em cada parte: o tempo e o dia, o que há para resolver, os números e, por último, as notícias. */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-3 compact:gap-4">
        <div className="min-w-0 max-xl:contents xl:col-start-3 xl:row-start-1 xl:space-y-5 xl:compact:space-y-4">
          <WeatherCard className="max-xl:order-1" />
          <section aria-labelledby="my-day-title" className="min-w-0 rounded-2xl bg-white pb-3 max-xl:order-2">
            <h2 id="my-day-title" className="font-display px-3 pb-1 pt-4 text-lg font-semibold leading-7 text-gray-900 lg:px-5 lg:pt-5 compact:pt-4">Seu dia</h2>
            <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-1">
              <TodayAgenda />
              {tasks && <MyTasks data={tasks} onChange={next => setData(current => ({ ...current, tasks: next }))} />}
            </div>
          </section>
          <RecentActivity activities={activities} className="min-w-0 pt-2 max-xl:order-6" />
        </div>
        <div className="min-w-0 max-xl:contents xl:col-span-2 xl:col-start-1 xl:row-start-1 xl:space-y-5 xl:compact:space-y-4">
          <ToResolve clients={overview?.priorities ?? null} properties={reviews} className="min-w-0 max-xl:order-3" />
          {mobile && overview && <div className="process-band order-4 rounded-2xl p-2 sm:p-3"><MonthFigures summary={overview.summary} className="sm:grid sm:grid-cols-3" /></div>}
          <MarketPanel className="min-w-0 max-xl:order-5" />
        </div>
      </div>
    </div>
  </div>;
}
