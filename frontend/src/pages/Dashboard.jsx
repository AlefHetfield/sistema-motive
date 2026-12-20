import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    AlertCircle,
    AlertTriangle,
    ArrowRight,
    Banknote,
    Building2,
    CalendarDays,
    CheckCircle2,
    ChevronRight,
    Clock3,
    FileText,
    HandCoins,
    Home,
    MapPinned,
    ListTodo,
    RefreshCw,
    Sparkles,
    UserPlus,
    Users,
} from 'lucide-react';
import { toast } from 'sonner';
import HealthCheck from '../components/HealthCheck';
import StatusBadge from '../components/ui/StatusBadge';
import MarketPanel from '../components/dashboard/MarketPanel';
import TodayAgenda from '../components/dashboard/TodayAgenda';
import { AVAILABILITY_REVIEW_DAYS } from '../components/properties/propertyConstants';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../config/api';
import { fetchClients, fetchProperties, taskApi } from '../services/api';
import { summarizeClientCommissions } from '../utils/clientCommission';
import { formatRelativeTime } from '../utils/relativeTime';
import { NO_SIGNED_STAGE_LABEL } from '../utils/signedStage';
import { taskDateLabel } from '../utils/taskDates';

const SIGNED_STATUSES = ['Assinado-Movido', 'Assinado'];
const FINAL_STATUSES = [...SIGNED_STATUSES, 'Arquivado'];
const ATTENTION_STATUSES = ['Inconforme', 'Aguardando Reserva'];
const DAY_IN_MS = 24 * 60 * 60 * 1000;

const QUICK_ACTIONS = [
    { label: 'Novo cliente', description: 'Iniciar atendimento', to: '/clients?new=1', icon: UserPlus, tone: 'bg-primary text-white shadow-primary/20' },
    { label: 'Simular crédito', description: 'Abrir simulador', to: '/simulador', icon: Building2, tone: 'bg-emerald-50 text-emerald-800' },
    { label: 'Gerar contrato', description: 'Criar documento', to: '/contract-generator', icon: FileText, tone: 'bg-violet-50 text-violet-800' },
    { label: 'Mapa de imóveis', description: 'Consultar opções', to: '/properties-map', icon: MapPinned, tone: 'bg-sky-50 text-sky-800' },
];

const safeDate = value => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
};

const daysSince = value => {
    const date = safeDate(value);
    return date ? Math.max(0, Math.floor((Date.now() - date.getTime()) / DAY_IN_MS)) : null;
};

// "Sexta-feira, 04 de dezembro": só a primeira letra em maiúscula.
const formatLongDate = date => {
    const text = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).format(date);
    return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
};

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const plural = (count, singular, pluralForm) => `${count} ${count === 1 ? singular : pluralForm}`;
const monthKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

// Mês da assinatura ("2026-12"). A data de assinatura é só dia, sem hora: lida como texto, não vira o dia
// anterior no fuso de Brasília. Sem ela, vale a última atualização do cliente.
const signatureMonth = client => {
    if (client.dataAssinaturaContrato) return String(client.dataAssinaturaContrato).slice(0, 7);
    const fallback = safeDate(client.ultimaAtualizacao || client.updatedAt);
    return fallback ? monthKey(fallback) : '';
};

const activityLabel = action => ({
    created: 'cadastrou',
    updated: 'atualizou',
    status_changed: 'alterou o status de',
    stage_changed: 'alterou a etapa de',
    deleted: 'excluiu',
}[action] || 'atualizou');

// Ícone ao lado do nome, para o valor (que pode ser em reais) ter a largura toda do cartão.
const MetricCard = props => {
    const Icon = props.icon;
    return (
    <Link
        to={props.to}
        title={props.title}
        className={`group min-w-0 bg-white p-3 transition-colors hover:bg-slate-50/80 sm:p-5 ${props.className || ''}`}
    >
        <div className="flex items-center gap-2.5">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${props.tone}`}><Icon size={17} /></span>
            <p className="min-w-0 truncate text-xs font-medium text-gray-500 sm:text-sm">{props.label}</p>
        </div>
        <p className="mt-3 truncate text-2xl font-bold tabular-nums tracking-tight text-gray-900 sm:text-[1.75rem] sm:leading-9">{props.value}</p>
        <div className="mt-2 flex items-center justify-between gap-2">
            <span className="truncate text-xs text-gray-500">{props.helper}</span>
            <ChevronRight size={15} className="hidden shrink-0 text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-primary sm:block" />
        </div>
    </Link>
    );
};

const Dashboard = () => {
    const { user } = useAuth();
    const [clients, setClients] = useState([]);
    const [properties, setProperties] = useState([]);
    const [activities, setActivities] = useState([]);
    const [taskDashboard, setTaskDashboard] = useState(null);
    const [taskBusy, setTaskBusy] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');

    const loadDashboardData = async () => {
        setIsLoading(true);
        setError('');
        try {
            const [clientData, propertyData, activityResponse, taskData] = await Promise.all([
                fetchClients(),
                fetchProperties({ view: 'summary' }),
                fetch(`${API_BASE_URL}/api/activities/recent?limit=6`, { credentials: 'include' }),
                taskApi('/dashboard').catch(() => null),
            ]);
            setClients(Array.isArray(clientData) ? clientData : []);
            setProperties(Array.isArray(propertyData) ? propertyData : []);
            if (activityResponse.ok) setActivities(await activityResponse.json());
            if (taskData) setTaskDashboard(taskData);
        } catch (loadError) {
            console.error('Erro ao carregar o dashboard:', loadError);
            setError('Não foi possível carregar todos os dados do painel.');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadDashboardData();
    }, []);

    const dashboard = useMemo(() => {
        const active = clients.filter(client => !FINAL_STATUSES.includes(client.status));
        const operational = active.filter(client => !client.emEspera);
        const waitingAction = operational.filter(client => ATTENTION_STATUSES.includes(client.status));
        const stalled = operational.filter(client => {
            const age = daysSince(client.ultimaAtualizacao || client.updatedAt || client.createdAt);
            return age !== null && age >= 7;
        });
        const today = new Date();
        const financing = active.reduce((sum, client) => sum + (Number(client.valorFinanciado) || 0), 0);
        const signed = clients.filter(client => SIGNED_STATUSES.includes(client.status));
        const signedThisMonth = signed.filter(client => signatureMonth(client) === monthKey(today));
        const signedLastMonth = signed.filter(client => signatureMonth(client) === monthKey(new Date(today.getFullYear(), today.getMonth() - 1, 1)));
        // Comissões ainda não pagas das vendas em andamento e das já assinadas (as arquivadas ficam de fora).
        const commissions = summarizeClientCommissions(clients.filter(client => client.status !== 'Arquivado' && client.venda === true && client.comissaoPaga !== true));
        const overdueProperties = properties.filter(property => {
            if (property.status === 'Confirmando disponibilidade') return true;
            if (property.status !== 'Disponível') return false;
            const age = daysSince(property.lastAvailabilityCheck);
            return age === null || age >= AVAILABILITY_REVIEW_DAYS;
        });

        const stalledIds = new Set(stalled.map(client => client.id));
        const priorityClients = operational
            .filter(client => ATTENTION_STATUSES.includes(client.status) || stalledIds.has(client.id))
            .map(client => ({
                id: `client-${client.id}`,
                title: client.nome || 'Cliente sem nome',
                description: client.status === 'Inconforme'
                    ? 'Pendência de conformidade'
                    : client.status === 'Aguardando Reserva'
                        ? 'Aguardando reserva do imóvel'
                        : `Sem atualização há ${daysSince(client.ultimaAtualizacao || client.updatedAt || client.createdAt)} dias`,
                status: client.status,
                kind: client.status === 'Inconforme' ? 'danger' : client.status === 'Aguardando Reserva' ? 'warning' : 'neutral',
                to: `/clients?client=${client.id}`,
                score: client.status === 'Inconforme' ? 3 : client.status === 'Aguardando Reserva' ? 2 : 1,
            }));

        const priorityProperties = overdueProperties.slice(0, 4).map(property => ({
            id: `property-${property.id}`,
            title: property.title || property.code || 'Imóvel sem título',
            description: property.status === 'Confirmando disponibilidade'
                ? 'Disponibilidade precisa ser confirmada'
                : property.lastAvailabilityCheck
                    ? `Disponibilidade sem revisão há ${daysSince(property.lastAvailabilityCheck)} dias`
                    : 'Disponibilidade ainda não revisada',
            status: 'Mapa',
            kind: 'property',
            to: `/properties-map?property=${property.id}`,
            score: property.status === 'Confirmando disponibilidade' ? 2 : 1,
        }));

        const priorities = [...priorityClients, ...priorityProperties]
            .sort((a, b) => b.score - a.score)
            .slice(0, 8);

        return { active, operational, waitingAction, stalled, financing, commissions, signedThisMonth, signedLastMonth, overdueProperties, priorities };
    }, [clients, properties]);

    if (isLoading) {
        return (
            <div className="space-y-5 p-4 sm:p-6">
                <div className="h-28 animate-pulse rounded-2xl bg-gray-200" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {[1, 2, 3, 4].map(item => <div key={item} className="h-36 animate-pulse rounded-2xl bg-gray-200" />)}
                </div>
                <div className="grid gap-5 xl:grid-cols-3">
                    <div className="h-96 animate-pulse rounded-2xl bg-gray-200 xl:col-span-2" />
                    <div className="h-96 animate-pulse rounded-2xl bg-gray-200" />
                </div>
            </div>
        );
    }

    const firstName = user?.nome?.trim().split(/\s+/)[0] || 'bem-vindo';
    const completeTask = async task => {
        if (taskBusy) return;
        setTaskBusy(task.id);
        try {
            await taskApi(`/${task.id}`, { method: 'PATCH', body: { version: task.version, status: 'DONE' } });
            setTaskDashboard(await taskApi('/dashboard'));
            window.dispatchEvent(new Event('motive:task-notifications-changed'));
            toast.success('Tarefa concluída.');
        } catch (taskError) { toast.error(taskError.message); }
        finally { setTaskBusy(null); }
    };

    return (
        <div className="min-h-full p-4 sm:px-7 sm:pb-7 sm:pt-3">
            <div className="mx-auto max-w-[1600px] space-y-5">
                <section className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <h2 className="text-xl font-bold tracking-tight text-gray-900">Olá, {firstName}.</h2>
                            <p className="mt-1 text-xs text-gray-500">{formatLongDate(new Date())}</p>
                        </div>
                        <HealthCheck />
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Atalhos de trabalho">
                        {QUICK_ACTIONS.map(action => {
                            const QuickIcon = action.icon;
                            return (
                                <Link key={action.label} to={action.to} className="group flex min-w-0 items-center gap-2.5 rounded-xl border border-[#DDE4E8] bg-white px-3 py-2.5 text-secondary shadow-[0_1px_2px_rgba(23,47,67,0.035)] transition hover:border-primary/30 hover:bg-slate-50">
                                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${action.tone}`}><QuickIcon size={16} /></span>
                                    <span className="min-w-0">
                                        <span className="block text-sm font-semibold leading-5">{action.label}</span>
                                        <span className="mt-0.5 hidden text-xs leading-5 text-gray-500 lg:block">{action.description}</span>
                                    </span>
                                </Link>
                            );
                        })}
                    </div>
                </section>

                {error && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        <span className="flex items-center gap-2"><AlertCircle size={17} />{error}</span>
                        <button type="button" onClick={loadDashboardData} className="inline-flex items-center gap-1.5 font-semibold hover:underline"><RefreshCw size={15} />Tentar novamente</button>
                    </div>
                )}

                {/* Celular: o primeiro ocupa a linha e os outros vão em pares; tablet: 3 + 2; tela larga: os 5 lado a lado. */}
                <section className="app-card grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-[#E7ECEF] sm:grid-cols-6 xl:grid-cols-5">
                    <MetricCard
                        className="col-span-2 xl:col-span-1"
                        label="Em financiamento"
                        value={currency.format(dashboard.financing)}
                        helper={`${plural(dashboard.active.length, 'cliente ativo', 'clientes ativos')}${dashboard.active.length > dashboard.operational.length ? ` · ${dashboard.active.length - dashboard.operational.length} em espera` : ''}`}
                        title="Soma dos valores financiados dos clientes ativos"
                        icon={Banknote}
                        tone="bg-blue-50 text-primary"
                        to="/clients"
                    />
                    <MetricCard
                        className="sm:col-span-2 xl:col-span-1"
                        label="Comissões a receber"
                        value={currency.format(Number(dashboard.commissions.total) || 0)}
                        helper={dashboard.commissions.count
                            ? `${plural(dashboard.commissions.count, 'venda', 'vendas')}${dashboard.commissions.missingCount ? ` · ${dashboard.commissions.missingCount} a informar` : ''}${dashboard.commissions.reviewCount ? ` · ${dashboard.commissions.reviewCount} a revisar` : ''}`
                            : 'Nenhuma comissão pendente'}
                        title="Vendas em andamento e já assinadas com comissão ainda não paga"
                        icon={HandCoins}
                        tone="bg-violet-50 text-violet-600"
                        to="/clients"
                    />
                    <MetricCard
                        className="sm:col-span-2 xl:col-span-1"
                        label="Assinados no mês"
                        value={dashboard.signedThisMonth.length}
                        helper={`Mês passado: ${dashboard.signedLastMonth.length}`}
                        icon={CheckCircle2}
                        tone="bg-emerald-50 text-emerald-600"
                        to="/clients"
                    />
                    <MetricCard className="sm:col-span-3 xl:col-span-1" label="Aguardando ação" value={dashboard.waitingAction.length} helper="Inconformes ou aguardando reserva" icon={AlertTriangle} tone="bg-red-50 text-red-600" to="/clients" />
                    <MetricCard className="sm:col-span-3 xl:col-span-1" label="Parados há 7+ dias" value={dashboard.stalled.length} helper="Clientes sem atualização recente" icon={Clock3} tone="bg-amber-50 text-amber-600" to="/clients" />
                </section>

                <section className="grid gap-5 xl:grid-cols-3">
                    <div className="app-card overflow-hidden rounded-2xl border bg-white xl:col-span-2">
                        <div className="flex items-center justify-between gap-4 border-b border-gray-100 px-5 py-4">
                            <div>
                                <div className="flex items-center gap-2"><Sparkles size={19} className="text-accent" /><h2 className="font-bold text-gray-900">Prioridades de hoje</h2></div>
                                <p className="mt-1 text-xs text-gray-500">Pendências organizadas por urgência</p>
                            </div>
                            <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600">{dashboard.priorities.length}</span>
                        </div>

                        <div className="divide-y divide-gray-100">
                            {dashboard.priorities.length > 0 ? dashboard.priorities.map(item => {
                                const itemStyle = item.kind === 'danger'
                                    ? { icon: AlertCircle, box: 'bg-red-50 text-red-600', accent: 'bg-red-500' }
                                    : item.kind === 'warning'
                                        ? { icon: CalendarDays, box: 'bg-amber-50 text-amber-600', accent: 'bg-amber-500' }
                                        : item.kind === 'property'
                                            ? { icon: Home, box: 'bg-violet-50 text-violet-600', accent: 'bg-violet-500' }
                                            : { icon: Clock3, box: 'bg-slate-100 text-slate-600', accent: 'bg-slate-400' };
                                const ItemIcon = itemStyle.icon;
                                return (
                                    <Link key={item.id} to={item.to} className="group relative flex items-center gap-3 px-5 py-3.5 transition hover:bg-gray-50">
                                        <span className={`absolute inset-y-3 left-0 w-1 rounded-r-full ${itemStyle.accent}`} />
                                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${itemStyle.box}`}><ItemIcon size={17} /></span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-semibold text-gray-900">{item.title}</span>
                                            <span className="mt-0.5 block truncate text-xs text-gray-500">{item.description}</span>
                                            {/* No celular o selo vai para baixo e o nome ganha a largura toda. */}
                                            <StatusBadge status={item.status} size="xs" className="mt-1.5 sm:hidden" />
                                        </span>
                                        <StatusBadge status={item.status} size="xs" className="hidden sm:inline-flex" />
                                        <ChevronRight size={16} className="shrink-0 text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-primary" />
                                    </Link>
                                );
                            }) : (
                                <div className="px-6 py-14 text-center">
                                    <CheckCircle2 size={32} className="mx-auto text-emerald-500" />
                                    <p className="mt-3 text-sm font-semibold text-gray-800">Nenhuma prioridade pendente</p>
                                    <p className="mt-1 text-xs text-gray-500">Tudo em dia por aqui.</p>
                                </div>
                            )}
                        </div>

                        {dashboard.priorities.length > 0 && (
                            <div className="border-t border-gray-100 bg-gray-50/70 px-5 py-3 text-right">
                                <Link to="/clients" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">Ver todos os clientes <ArrowRight size={14} /></Link>
                            </div>
                        )}
                    </div>

                    {/* Coluna da direita: tarefas e, logo abaixo, a agenda do dia. */}
                    <div className="flex min-w-0 flex-col gap-5">
                    {taskDashboard&&<div className="app-card overflow-hidden rounded-2xl border bg-white"><div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 py-4"><div><div className="flex items-center gap-2"><ListTodo size={18} className="text-primary"/><h2 className="font-bold text-gray-900">Minhas tarefas</h2>{taskDashboard.unread>0&&<span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-sky-700">{taskDashboard.unread} nova{taskDashboard.unread===1?'':'s'}</span>}</div><p className="mt-1 text-xs text-gray-500">{taskDashboard.total} pendentes · {taskDashboard.overdue} atrasadas</p></div><Link to="/tasks" aria-label="Ver todas as tarefas" className="rounded-lg p-1.5 text-primary hover:bg-primary/5"><ArrowRight size={17}/></Link></div><div className="divide-y divide-gray-100">{taskDashboard.tasks.length>0?taskDashboard.tasks.slice(0,4).map(task=>{const overdue=task.dueDate&&task.dueDate.slice(0,10)<new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date());return <div key={task.id} className={`flex items-center gap-2.5 px-4 py-3 ${task.isNew?'bg-sky-50/40':''}`}><button type="button" disabled={taskBusy===task.id} onClick={()=>completeTask(task)} aria-label={`Concluir ${task.title}`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-slate-300 text-transparent hover:border-emerald-500 hover:text-emerald-600 disabled:opacity-40"><CheckCircle2 size={16}/></button><Link to={`/tasks?task=${task.id}`} className="min-w-0 flex-1"><span className="flex items-center gap-1.5"><span className="truncate text-sm font-semibold text-slate-900">{task.title}</span>{task.isNew&&<span className="shrink-0 rounded-full bg-sky-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-sky-700">Nova</span>}</span><span className={`mt-0.5 block truncate text-[11px] ${overdue?'font-semibold text-red-600':'text-slate-500'}`}>{overdue?'Atrasada':task.status==='WAITING'?'Aguardando retorno':task.dueDate?taskDateLabel(task.dueDate):task.delegatedBy?`Por ${task.delegatedBy.nome}`:'Sem prazo'}</span></Link><ChevronRight size={15} className="shrink-0 text-slate-300"/></div>}) : <div className="px-5 py-10 text-center"><CheckCircle2 size={28} className="mx-auto text-emerald-500"/><p className="mt-2 text-sm font-semibold text-slate-800">Tudo em dia por aqui</p></div>}</div><div className="grid grid-cols-3 gap-px border-t bg-slate-100 text-center"><Link to="/tasks?view=day" className="bg-white px-2 py-3 hover:bg-slate-50"><strong className="block text-base text-sky-700">{taskDashboard.dueToday}</strong><span className="text-[10px] text-slate-500">Hoje</span></Link><Link to="/tasks?view=overdue" className="bg-white px-2 py-3 hover:bg-slate-50"><strong className="block text-base text-red-600">{taskDashboard.overdue}</strong><span className="text-[10px] text-slate-500">Atrasadas</span></Link><Link to="/tasks?view=waiting" className="bg-white px-2 py-3 hover:bg-slate-50"><strong className="block text-base text-amber-600">{taskDashboard.waiting}</strong><span className="text-[10px] text-slate-500">Aguardando</span></Link></div></div>}
                    <TodayAgenda />
                    </div>
                </section>

                <MarketPanel />

                <section className="app-card rounded-2xl border bg-white">
                    <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
                        <div><h2 className="font-bold text-gray-900">Atividade recente</h2><p className="mt-1 text-xs text-gray-500">Últimas movimentações da equipe</p></div>
                        <Clock3 size={18} className="text-gray-400" />
                    </div>
                    {activities.length > 0 ? (
                        <div className="grid divide-y divide-gray-100 md:grid-cols-2 md:divide-x md:divide-y-0 xl:grid-cols-3">
                            {activities.map((activity, index) => (
                                <Link key={`${activity.id}-${index}`} to={`/clients?client=${activity.clientId}`} className="group flex min-w-0 items-start gap-3 px-5 py-4 transition hover:bg-gray-50">
                                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Users size={15} /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm text-gray-700"><strong className="font-semibold text-gray-900">{activity.userName}</strong> {activityLabel(activity.action)} <strong className="font-semibold text-gray-900">{activity.clientNome}</strong></span>
                                        <span className="mt-1 block truncate text-xs text-gray-400">{activity.action === 'status_changed' ? `${activity.statusAntes || 'Sem status'} → ${activity.statusDepois || 'Sem status'} · ` : ''}{activity.action === 'stage_changed' ? `${activity.etapaAntes || NO_SIGNED_STAGE_LABEL} → ${activity.etapaDepois || NO_SIGNED_STAGE_LABEL} · ` : ''}{formatRelativeTime(activity.createdAt)}</span>
                                    </span>
                                </Link>
                            ))}
                        </div>
                    ) : <p className="px-5 py-8 text-center text-sm text-gray-400">Nenhuma atividade recente.</p>}
                </section>
            </div>
        </div>
    );
};

export default Dashboard;
