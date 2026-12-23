import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Calculator, FileText, MapPinned, RefreshCw, UserPlus } from 'lucide-react';
import HealthCheck from '../components/HealthCheck';
import ProcessTrack from '../components/ProcessTrack';
import ClientPriorities from '../components/dashboard/ClientPriorities';
import MarketPanel from '../components/dashboard/MarketPanel';
import MyTasks from '../components/dashboard/MyTasks';
import RecentActivity from '../components/dashboard/RecentActivity';
import TodayAgenda from '../components/dashboard/TodayAgenda';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../config/api';
import { fetchClients, fetchProperties, taskApi } from '../services/api';
import { clientsLink } from '../utils/clientLinks';
import { CLIENT_STATUS_PHASES, clientPhaseIndex } from '../utils/clientStatus';
import { STALLED_CLIENT_DAYS, stalledAlert } from '../utils/clientStatusAge';
import { clientPriorities, propertiesToReview, summarizeClients } from '../utils/dashboard';

const SHORTCUTS = [
    { label: 'Novo cliente', to: '/clients?new=1', icon: UserPlus, main: true },
    { label: 'Simular crédito', to: '/simulador', icon: Calculator },
    { label: 'Gerar contrato', to: '/contract-generator', icon: FileText },
    { label: 'Mapa de imóveis', to: '/properties-map', icon: MapPinned },
];

// "Sexta-feira, 04 de dezembro": só a primeira letra em maiúscula.
const formatLongDate = date => {
    const text = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).format(date);
    return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
};

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const plural = (count, singular, pluralForm) => `${count} ${count === 1 ? singular : pluralForm}`;
// "2026-12" -> "dezembro".
const monthName = month => new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));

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

// Atalhos do topo: botões baixos ao lado da saudação; no celular, quatro ícones numa linha.
const Shortcuts = () => (
    <nav aria-label="Atalhos de trabalho" className="order-last grid w-full grid-cols-4 gap-2 sm:flex sm:flex-wrap xl:order-none xl:w-auto">
        {SHORTCUTS.map(({ label, to, icon, main }) => {
            const Icon = icon;
            return (
                <Link key={to} to={to} className={`flex min-h-10 flex-col items-center justify-start gap-1 rounded-lg px-1 py-2 text-center text-xs font-semibold leading-4 transition-colors sm:flex-row sm:gap-2 sm:px-3 sm:text-[13px] ${main ? 'bg-primary text-white hover:bg-primary/90' : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}>
                    <Icon size={17} aria-hidden="true" className={`shrink-0 ${main ? '' : 'text-primary'}`} />{label}
                </Link>
            );
        })}
    </nav>
);

// Um valor com link para a lista que o explica. No celular, nome à esquerda e valor à direita.
const Figure = ({ label, value, note, to }) => (
    <Link to={to} className="group flex items-start justify-between gap-4 px-1 py-2.5 sm:block sm:px-5 sm:py-1 sm:first:pl-1">
        <span className="text-[13px] text-gray-600 group-hover:text-primary sm:block">{label}</span>
        <span className="text-right sm:block sm:text-left">
            <span className="block text-lg font-semibold leading-6 tabular-nums tracking-tight text-gray-900 sm:mt-0.5 sm:text-[22px] sm:leading-7">{value}</span>
            {note && <span className="block text-xs text-gray-500">{note}</span>}
        </span>
    </Link>
);

// O trilho do processo, igual ao da tela de Clientes: cada fase abre a lista já filtrada nela.
const ProcessOverview = ({ summary }) => {
    const { active, waiting, stalled, commissions, signedCommissions } = summary;
    const steps = CLIENT_STATUS_PHASES.map((phase, index) => {
        const clients = active.filter(client => clientPhaseIndex(client.status) === index);
        return { label: phase.label, short: phase.short, count: clients.length, alert: stalledAlert(clients), to: clientsLink({ phase: index }) };
    });
    // Sem nenhum valor conhecido, "R$ 0" pareceria "nada a receber".
    const unknownCommission = Number(commissions.total) === 0 && (commissions.missingCount > 0 || commissions.reviewCount > 0);
    const commissionNote = [
        Number(signedCommissions.total) > 0 && `${currency.format(Number(signedCommissions.total))} já assinados`,
        !unknownCommission && commissions.missingCount > 0 && `${commissions.missingCount} a informar`,
        commissions.reviewCount > 0 && `${commissions.reviewCount} a revisar`,
    ].filter(Boolean).join(', ');
    const signedNote = [
        `${summary.signedLastMonth} em ${monthName(summary.lastMonth)}`,
        summary.signedWithoutDate > 0 && `${summary.signedWithoutDate} sem data`,
    ].filter(Boolean).join(', ');

    return (
        <section aria-label="Clientes em andamento">
            <ProcessTrack label="Fases do processo" steps={steps} actionLabel={step => `Ver os clientes em ${step.label}`} />
            <p className="px-1 pt-2.5 text-[13px] text-gray-600">
                <span className="font-semibold text-gray-900">{plural(active.length, 'cliente ativo', 'clientes ativos')}</span>
                {waiting > 0 && `, ${waiting} em espera`}
                {stalled.length > 0 && <>. <span className="font-semibold text-amber-700">{stalled.length} sem mudar de etapa há {STALLED_CLIENT_DAYS} dias ou mais</span></>}
            </p>
            <div className="mt-3 divide-y divide-gray-200 border-t border-gray-200 sm:grid sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:pt-3">
                <Figure label="Em financiamento" value={currency.format(summary.financing)} note={waiting > 0 && 'Inclui quem está em espera'} to={clientsLink()} />
                <Figure label="Comissões a receber" value={unknownCommission ? 'A informar' : currency.format(Number(commissions.total))} note={commissionNote} to={clientsLink({ tab: 'signed', sale: true })} />
                <Figure label={`Assinados em ${monthName(summary.month)}`} value={summary.signedThisMonth} note={signedNote} to={clientsLink({ tab: 'signed', month: summary.month })} />
            </div>
        </section>
    );
};

const Skeleton = () => (
    <div className="mx-auto max-w-[1600px] space-y-5 p-4 sm:px-7 sm:pt-3" aria-busy="true" aria-label="Carregando o dashboard">
        <div className="h-11 w-56 animate-pulse rounded-lg bg-gray-200" />
        <div className="h-14 animate-pulse rounded-lg bg-gray-200" />
        <div className="h-20 animate-pulse rounded-lg bg-gray-200" />
        <div className="grid gap-5 xl:grid-cols-3">
            <div className="h-96 animate-pulse rounded-2xl bg-gray-200 xl:col-span-2" />
            <div className="h-96 animate-pulse rounded-2xl bg-gray-200" />
        </div>
    </div>
);

const Dashboard = () => {
    const { user } = useAuth();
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

    useEffect(() => {
        refresh();
    }, []);

    const summary = useMemo(() => (clients ? summarizeClients(clients) : null), [clients]);
    const priorities = useMemo(() => (clients ? clientPriorities(clients) : null), [clients]);
    const propertyReviews = useMemo(() => (properties ? propertiesToReview(properties) : null), [properties]);

    if (isLoading) return <Skeleton />;

    const firstName = user?.nome?.trim().split(/\s+/)[0] || 'bem-vindo';

    return (
        <div className="mx-auto min-h-full max-w-[1600px] space-y-5 p-4 sm:px-7 sm:pb-7 sm:pt-3">
            <header className="flex flex-wrap items-center gap-x-4 gap-y-4">
                <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-bold tracking-tight text-gray-900">Olá, {firstName}.</h2>
                    <p className="mt-0.5 text-[13px] text-gray-500">{formatLongDate(new Date())}</p>
                </div>
                <Shortcuts />
                <HealthCheck />
            </header>

            {failed.length > 0 && (
                <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    <span className="flex items-center gap-2"><AlertCircle size={17} className="shrink-0" />Não foi possível carregar: {failed.join(', ')}.</span>
                    <button type="button" onClick={refresh} className="inline-flex shrink-0 items-center gap-1.5 font-semibold hover:underline"><RefreshCw size={15} />Tentar novamente</button>
                </div>
            )}

            {summary && <ProcessOverview summary={summary} />}

            {/* Agenda e tarefas vêm antes no celular; na tela larga ficam na coluna da direita. */}
            <div className="grid items-start gap-5 xl:grid-cols-3">
                <div className="grid min-w-0 items-start gap-5 md:grid-cols-2 xl:col-start-3 xl:row-start-1 xl:grid-cols-1">
                    <TodayAgenda />
                    {tasks && <MyTasks data={tasks} onChange={next => setData(current => ({ ...current, tasks: next }))} />}
                </div>
                <ClientPriorities clients={priorities} properties={propertyReviews} className="min-w-0 xl:col-span-2 xl:col-start-1 xl:row-start-1" />
            </div>

            <MarketPanel />
            <RecentActivity activities={activities} />
        </div>
    );
};

export default Dashboard;
