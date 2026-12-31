import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import FancySelect from '../components/FancySelect';
import { fetchClients, saveClient } from '../services/api';
import { moveClientToTrash, trashConfirmation } from '../utils/clientTrash';
import useActivityLog from '../hooks/useActivityLog';
import { useAuth } from '../context/AuthContext';
import { FilePenLine, Trash2, PlusCircle, List, User, MoreHorizontal, Home, Search, AlertTriangle, Calendar, CheckCircle2, Clock, X, Archive, RotateCcw, Filter, ChevronDown, Hourglass, ArrowUpDown, ArrowUp, ArrowDown, LayoutGrid, PauseCircle, PlayCircle, Landmark } from 'lucide-react';
import KanbanBoard from '../components/KanbanBoard';
import LoadingAnimation from '../components/LoadingAnimation';
import ClientModal from '../components/ClientModal';
import ConfirmModal from '../components/ConfirmModal';
import CompleteProcessModal from '../components/CompleteProcessModal';
import ClientDetailsDrawer from '../components/ClientDetailsDrawer';
import PauseClientModal from '../components/PauseClientModal';
import SearchInput from '../components/SearchInput';
import StatusBadge from '../components/ui/StatusBadge';
import useMobileLayout from '../hooks/useMobileLayout';
import ClientStatusAge from '../components/ClientStatusAge';
import StatusSelect from '../components/StatusSelect';
import SignedStageSelect, { SignedStageAge } from '../components/SignedStageSelect';
import ClientAvatar from '../components/ClientAvatar';
import ClientSummaryStrip from '../components/ClientSummaryStrip';
import ProcessTrack, { ProcessSteps } from '../components/ProcessTrack';
import ClientTrashModal from '../components/ClientTrashModal';
import ClientCommissionReport from '../components/ClientCommissionReport';
import { formatClientCommission, getClientCommissionBreakdown, summarizeClientCommissions } from '../utils/clientCommission';
import { stalledAlert, stalledCount } from '../utils/clientStatusAge';
import { formatCPF } from '../utils/cpf';
import { readClientsLink, withoutClientsLink } from '../utils/clientLinks';
import { ACTIVE_CLIENT_STATUSES, CLIENT_STATUS_PHASES, clientNeedsAttention, clientPhaseIndex } from '../utils/clientStatus';
import { NO_SIGNED_STAGE_LABEL, SIGNED_CLIENT_STATUSES, SIGNED_STAGE_IN_PROGRESS, SIGNED_STAGE_STEPS, SIGNED_STAGES, signatureMonth, signedStageNeedsAttention, signedStageOrder, signedStepIndex } from '../utils/signedStage';

// Status dos ativos na ordem do processo (fases compartilhadas com o Kanban).
const STATUS_OPTIONS = ACTIVE_CLIENT_STATUSES;
const SIGNED_STATUSES = SIGNED_CLIENT_STATUSES;
const FINAL_STATUSES = [...SIGNED_STATUSES, "Arquivado"];

// Barra laranja na miniatura da linha: pendência do processo (ativos) ou do registro e garantia (assinados).
const rowNeedsAttention = (client, tab) => (tab === 'signed' ? signedStageNeedsAttention(client) : tab === 'active' && clientNeedsAttention(client));

// Faixa de cada aba: as fases, em qual delas o cliente está e o aviso em laranja de cada fase.
const pendingCount = clients => clients.filter(signedStageNeedsAttention).length;
const stagePending = clients => { const count = pendingCount(clients); return count ? `${count} com pendência` : null; };
const TRACK_BY_TAB = {
    active: { label: 'Fases do processo', chip: 'Fase', steps: CLIENT_STATUS_PHASES, indexOf: client => clientPhaseIndex(client.status), alert: stalledAlert, alertCount: stalledCount },
    signed: { label: 'Andamento depois da assinatura', chip: 'Andamento', steps: SIGNED_STAGE_STEPS, indexOf: client => signedStepIndex(client.etapaPosAssinatura), alert: stagePending, alertCount: pendingCount },
};

// Valor do filtro de etapa para assinados que ainda não têm etapa.
const NO_STAGE_FILTER = '__sem-etapa';

// Atalhos de filtro de cada aba; um por vez, ligados pela barra da lista e pela folha de filtros.
// O detalhe ("breakdown") conta quantos há em cada valor do campo e aparece na dica; os zerados ficam de fora.
const QUICK_FILTERS_BY_TAB = {
    active: [
        { key: 'waiting', label: 'Em espera', icon: PauseCircle, tone: 'text-slate-600', match: client => Boolean(client.emEspera), title: 'Mostrar só clientes em espera' },
    ],
    signed: [
        {
            key: 'signedAttention', label: 'Aguardando ação', icon: AlertTriangle, tone: 'text-amber-700', match: signedStageNeedsAttention,
            title: 'Mostrar só assinados com exigência no registro ou garantia inconforme',
            breakdown: { field: 'etapaPosAssinatura', parts: [
                { value: 'Exigência', label: count => (count === 1 ? 'exigência' : 'exigências') },
                { value: 'Garantia Inconforme', label: count => (count === 1 ? 'garantia inconforme' : 'garantias inconformes') },
            ] },
        },
        {
            key: 'signedInProgress', label: 'Em andamento', icon: Landmark, tone: 'text-blue-700', match: client => SIGNED_STAGE_IN_PROGRESS.includes(client.etapaPosAssinatura),
            title: 'Mostrar só assinados em registro no cartório ou com garantia enviada ao banco',
            breakdown: { field: 'etapaPosAssinatura', parts: [
                { value: 'Em Registro', label: () => 'em registro' },
                { value: 'Garantia Enviada', label: count => (count === 1 ? 'garantia enviada' : 'garantias enviadas') },
            ] },
        },
    ],
};

const compactMoney = value => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 }).format(value);

// Comissão da venda numa etiqueta curta; o valor exato fica na dica.
const CommissionTag = ({ commission }) => {
    if (commission.requiresReview) return <span className="font-semibold text-amber-700" title="Os descontos superam a comissão estimada">Comissão: revisar</span>;
    if (commission.net === null || commission.net === undefined) return <span className="text-gray-600" title="Comissão estimada não informada">Comissão a informar</span>;
    return <span className="font-semibold text-primary" title={`Comissão líquida estimada: ${formatClientCommission(commission.net)}`}>Comissão {compactMoney(Number(commission.net))}</span>;
};

// Busca sem diferenciar acentos nem maiúsculas ("joao" encontra "João").
const searchable = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

const clientCountLabel = count => `${count} ${count === 1 ? 'cliente' : 'clientes'}`;

const formatDate = (isoDate) => {
    if (!isoDate) return '';
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return '';
    const day = String(d.getUTCDate()).padStart(2, '0');
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const year = d.getUTCFullYear();
    return `${day}/${month}/${year}`;
};

const getWaitResumeLabel = (dateValue) => {
    if (!dateValue) return 'Sem previsão de retomada';
    const date = new Date(dateValue).toISOString().slice(0, 10);
    const now = new Date();
    const offset = now.getTimezoneOffset();
    const today = new Date(now.getTime() - offset * 60 * 1000).toISOString().slice(0, 10);
    if (date < today) return `Retomada atrasada · ${formatDate(dateValue)}`;
    if (date === today) return 'Retomar hoje';
    return `Retomar em ${formatDate(dateValue)}`;
};

// Data de retomada vencida ou para hoje.
const resumeIsDue = dateValue => Boolean(dateValue) && new Date(dateValue).toISOString().slice(0, 10) <= new Date().toISOString().slice(0, 10);

// Verifica se o cliente foi criado há menos de 24 horas
const isNewClient = (creationDate) => {
    if (!creationDate) return false;
    const now = new Date();
    const created = new Date(creationDate);
    const diffHours = (now - created) / (1000 * 60 * 60);
    return diffHours < 24;
};

// Selo discreto "Novo" nas primeiras 24h, sem competir com as cores de status.
const NewBadge = ({ creationDate }) => {
    if (!isNewClient(creationDate)) return null;
    return (
        <span className="inline-flex shrink-0 items-center rounded bg-menta px-1.5 py-0.5 text-[11px] font-semibold leading-none text-mata-800" title="Cadastrado nas últimas 24 horas">
            Novo
        </span>
    );
};

const PAYMENT_LABELS = { remuneracaoPaga: 'Remuneração', comissaoPaga: 'Comissão' };
const PAYMENT_SHORT_LABELS = { remuneracaoPaga: 'Rem.', comissaoPaga: 'Com.' };

// Liga/desliga "paga" com área de clique confortável; o aviso depois traz "Desfazer".
const PaymentToggle = ({ client, field, onToggle, large = false, className = '' }) => {
    const label = PAYMENT_LABELS[field];
    const paid = Boolean(client[field]);
    const unavailable = field === 'comissaoPaga' && !client.venda;
    const state = unavailable ? 'Sem venda' : paid ? 'Paga' : 'Pendente';
    const Icon = paid ? CheckCircle2 : Clock;
    const tone = unavailable ? 'cursor-not-allowed border-dashed border-gray-200 text-gray-400' : paid ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50';
    return (
        <button
            type="button"
            role="switch"
            aria-checked={paid}
            aria-label={`${label} paga`}
            disabled={unavailable}
            onClick={() => onToggle(client, field, !paid)}
            title={unavailable ? 'Comissão só existe em clientes com venda' : `${label} ${paid ? 'paga' : 'pendente'}. Clique para marcar como ${paid ? 'pendente' : 'paga'}.`}
            className={`items-center border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${large ? 'flex min-h-11 min-w-0 gap-2.5 rounded-xl px-3 py-1.5 text-left' : 'inline-flex min-h-7 shrink-0 gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold'} ${className} ${tone}`}
        >
            {!unavailable && <Icon size={large ? 16 : 13} className="shrink-0" aria-hidden="true" />}
            {large ? (
                <span className="min-w-0 leading-tight">
                    <span className="block truncate text-[11px] font-medium opacity-80">{label}</span>
                    <span className="block text-sm font-semibold">{state}</span>
                </span>
            ) : unavailable ? 'Sem comissão' : `${PAYMENT_SHORT_LABELS[field]} ${state.toLocaleLowerCase('pt-BR')}`}
        </button>
    );
};

// Componente de Skeleton Loader para a tabela
const SkeletonRow = ({ columns }) => (
    <tr className="bg-white border-b">
        {[...Array(columns)].map((_, i) => (
            <td key={i} className="px-6 py-4">
                <div className="h-4 bg-gray-200 rounded animate-pulse"></div>
            </td>
        ))}
    </tr>
);

const SortableHeader = ({ label, column, sortDescriptor, onSort, align = 'left' }) => {
    const active = sortDescriptor.column === column;
    return (
        <th
            aria-sort={active ? sortDescriptor.direction : undefined}
            className={`px-2.5 py-2.5 text-[13px] font-medium text-gray-600 first:pl-4 ${align === 'right' ? 'text-right' : 'text-left'}`}
        >
            <button
                type="button"
                onClick={() => onSort(column)}
                className={`inline-flex items-center gap-1 transition-colors hover:text-primary ${align === 'right' ? 'float-right' : ''}`}
            >
                {label}
                {active ? (
                    sortDescriptor.direction === 'ascending'
                        ? <ArrowUp size={13} className="text-primary" />
                        : <ArrowDown size={13} className="text-primary" />
                ) : <ArrowUpDown size={13} className="opacity-40" />}
            </button>
        </th>
    );
};

const ClientActionsMenu = ({ client, activeTab, onDelete, onRestore, onPause, onResume, compact = false }) => {
    const [open, setOpen] = useState(false);
    const buttonRef = useRef(null);
    const menuRef = useRef(null);

    const toggleMenu = () => {
        setOpen(current => !current);
    };

    useLayoutEffect(() => {
        if (!open) return;
        const updatePosition = (event) => {
            const menu = menuRef.current;
            const button = buttonRef.current;
            if (!menu || !button || (event?.type === 'scroll' && menu.contains(event.target))) return;

            const rect = button.getBoundingClientRect();
            const menuRect = menu.getBoundingClientRect();
            const margin = 8;
            const gap = 6;
            const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
            const spaceAbove = rect.top - gap - margin;
            const openUpwards = spaceBelow < menuRect.height && spaceAbove > spaceBelow;
            const preferredTop = openUpwards ? rect.top - menuRect.height - gap : rect.bottom + gap;

            menu.style.top = `${Math.max(margin, Math.min(preferredTop, window.innerHeight - menuRect.height - margin))}px`;
            menu.style.left = `${Math.max(margin, Math.min(rect.right - menuRect.width, window.innerWidth - menuRect.width - margin))}px`;
            menu.style.visibility = 'visible';
        };

        updatePosition();
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
        };
    }, [open, activeTab, client.emEspera]);

    useEffect(() => {
        if (!open) return;
        const close = (event) => {
            if (!buttonRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false);
        };
        const closeOnEscape = (event) => event.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [open]);

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                onClick={toggleMenu}
                className={`rounded-lg ${compact ? 'p-1.5' : 'p-2'} text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800`}
                aria-label={`Mais ações para ${client.nome}`}
                aria-haspopup="menu"
                aria-expanded={open}
            >
                <MoreHorizontal size={18} />
            </button>
            {open && createPortal(
                <div
                    ref={menuRef}
                    role="menu"
                    style={{ visibility: 'hidden', width: 'min(14rem, calc(100vw - 16px))', maxHeight: 'calc(100dvh - 16px)' }}
                    className="app-floating fixed z-[9999] overflow-y-auto rounded-xl p-1.5"
                >
                    {activeTab === 'signed' && (
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => { setOpen(false); onRestore(client); }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                        >
                            <RotateCcw size={16} className="text-primary" />
                            Restaurar para ativos
                        </button>
                    )}
                    {activeTab === 'active' && (client.emEspera ? (
                        <button type="button" role="menuitem" onClick={() => { setOpen(false); onResume(client); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-emerald-700 hover:bg-emerald-50">
                            <PlayCircle size={16} />
                            Retomar atendimento
                        </button>
                    ) : (
                        <button type="button" role="menuitem" onClick={() => { setOpen(false); onPause(client); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-amber-700 hover:bg-amber-50">
                            <PauseCircle size={16} />
                            Colocar em espera
                        </button>
                    ))}
                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setOpen(false); onDelete(client); }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                    >
                        <Trash2 size={16} />
                        Excluir cliente
                    </button>
                </div>,
                document.body
            )}
        </>
    );
};

const ClientsList = () => {
    const { user } = useAuth();
    const mobile = useMobileLayout();
    const [searchParams, setSearchParams] = useSearchParams();
    const [allClients, setAllClients] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const loadRequestRef = useRef(0);
    const [searchTerm, setSearchTerm] = useState('');
    const [appliedSearchTerm, setAppliedSearchTerm] = useState('');
    useEffect(() => {
        const term = searchTerm.trim();
        if (term === appliedSearchTerm) return undefined;
        const timer = setTimeout(() => setAppliedSearchTerm(term), 250);
        return () => clearTimeout(timer);
    }, [searchTerm, appliedSearchTerm]);
    const [activeTab, setActiveTab] = useState('active');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingClient, setEditingClient] = useState(null);
    const [updatingStatusMap, setUpdatingStatusMap] = useState({});
    const [confirmModal, setConfirmModal] = useState({ isOpen: false, title: '', message: '', onConfirm: null, confirmColor: 'blue' });
    const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
    const [filters, setFilters] = useState({ agencia: '', responsavel: '', status: '', venda: '', modalidade: '' });
    const [monthYearFilter, setMonthYearFilter] = useState('');
    const [sortDescriptor, setSortDescriptor] = useState({ column: null, direction: null });
    const [viewMode, setViewMode] = useState('table'); // 'table' ou 'kanban'
    const [completionClient, setCompletionClient] = useState(null);
    const [detailsClientId, setDetailsClientId] = useState(null);
    const [pauseClient, setPauseClient] = useState(null);
    const [quickFilter, setQuickFilter] = useState(''); // chave de QUICK_FILTERS_BY_TAB ou '' sem atalho
    const [phaseFilter, setPhaseFilter] = useState(null); // fase escolhida no trilho (só na lista)
    const [commissionReportSelection, setCommissionReportSelection] = useState(null);
    const [trashOpen, setTrashOpen] = useState(false);
    const { logActivity } = useActivityLog();
    const filterDropdownRef = useRef(null);

    // A tabela usa só a rolagem da página: o cabeçalho fica preso logo abaixo da barra de
    // ferramentas. Se não couber na largura, ela rola de lado com a coluna Ações sempre visível.
    const [toolbarElement, setToolbarElement] = useState(null);
    const [toolbarHeight, setToolbarHeight] = useState(0);
    const [tableWrapper, setTableWrapper] = useState(null);
    const [tableOverflowing, setTableOverflowing] = useState(false);

    useLayoutEffect(() => {
        if (!toolbarElement || typeof ResizeObserver === 'undefined') return undefined;
        const update = () => setToolbarHeight(toolbarElement.offsetHeight);
        update();
        const observer = new ResizeObserver(update);
        observer.observe(toolbarElement);
        return () => observer.disconnect();
    }, [toolbarElement]);

    useLayoutEffect(() => {
        const table = tableWrapper?.querySelector('table');
        if (!table || typeof ResizeObserver === 'undefined') return undefined;
        const update = () => setTableOverflowing(table.offsetWidth > tableWrapper.clientWidth + 1);
        update();
        const observer = new ResizeObserver(update);
        observer.observe(tableWrapper);
        observer.observe(table);
        return () => observer.disconnect();
    }, [tableWrapper]);
    const stickyActionsClass = tableOverflowing ? 'sticky right-0 bg-inherit shadow-[-10px_0_12px_-12px_rgba(15,23,42,0.4)]' : '';
    
    // Verifica se o usuário é assistente (não vê dados de financiamento)
    const isAssistant = user?.role === 'ASSISTENTE';
    const isAdmin = user?.role === 'ADM';
    const brokerSuggestions = useMemo(() => [...new Set(allClients.map(client => client.corretor?.trim()).filter(Boolean))].sort((first, second) => first.localeCompare(second, 'pt-BR')), [allClients]);
    const detailsClient = detailsClientId ? allClients.find(client => client.id === detailsClientId) : null;
    
    // Só a primeira carga ocupa a tela; as atualizações após salvar acontecem por trás,
    // mantendo a lista, a rolagem e o Kanban onde estavam. Respostas antigas são descartadas.
    const loadClients = async () => {
        const request = ++loadRequestRef.current;
        try {
            const clients = await fetchClients();
            if (request === loadRequestRef.current) setAllClients(clients);
        } catch (error) {
            console.error("Erro ao buscar clientes:", error);
            if (request === loadRequestRef.current) toast.error('Não foi possível atualizar a lista de clientes.');
        } finally {
            if (request === loadRequestRef.current) setIsLoading(false);
        }
    };

    // Fechar dropdown ao clicar fora
    useEffect(() => {
        const handleClickOutside = (event) => {
            // Verifica se o clique foi fora do botão E fora do dropdown
            if (filterDropdownRef.current && !filterDropdownRef.current.contains(event.target)) {
                // Verifica se não clicou em nenhum elemento do dropdown (que está no portal)
                const dropdownElement = document.querySelector('[data-filter-dropdown]');
                if (dropdownElement && !dropdownElement.contains(event.target)) {
                    setIsFilterDropdownOpen(false);
                }
            }
        };
        if (isFilterDropdownOpen) {
            // Pequeno delay para evitar fechar imediatamente após abrir
            setTimeout(() => {
                document.addEventListener('mousedown', handleClickOutside);
            }, 100);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isFilterDropdownOpen]);

    useEffect(() => {
        loadClients();
    }, []);

    // Atalhos de outras telas (Dashboard) chegam com a aba e os filtros no endereço. Aplica uma vez e
    // limpa o endereço, para ele não contradizer os filtros que a pessoa mudar depois.
    useLayoutEffect(() => {
        const view = readClientsLink(searchParams);
        if (!view) return;
        setActiveTab(view.tab);
        setPhaseFilter(view.phase);
        setMonthYearFilter(view.month);
        setQuickFilter('');
        setFilters({ agencia: '', responsavel: '', status: '', venda: view.sale, modalidade: '' });
        setSearchParams(withoutClientsLink(searchParams), { replace: true });
    }, [searchParams, setSearchParams]);

    useEffect(() => {
        if (isLoading) return;
        const shouldCreate = searchParams.get('new') === '1';
        const requestedClientId = Number(searchParams.get('client'));
        let handled = false;

        if (shouldCreate) {
            setEditingClient(null);
            setIsModalOpen(true);
            handled = true;
        } else if (requestedClientId && allClients.some(client => client.id === requestedClientId)) {
            setDetailsClientId(requestedClientId);
            handled = true;
        }

        if (handled) {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete('new');
            nextParams.delete('client');
            setSearchParams(nextParams, { replace: true });
        }
    }, [allClients, isLoading, searchParams, setSearchParams]);

    // A linha inteira abre o painel do cliente. Não abre ao clicar em controles da linha,
    // em menus abertos a partir dela (renderizados fora, em portal) nem ao selecionar texto.
    const openDetailsFromRow = (event, clientId) => {
        if (!event.currentTarget.contains(event.target)) return;
        if (event.target.closest('button, a, input, select, textarea, label, [role="menu"], [role="listbox"]')) return;
        if (window.getSelection?.()?.toString()) return;
        setDetailsClientId(clientId);
    };

    const handleOpenModal = (client = null) => {
        setEditingClient(client);
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setEditingClient(null);
    };

    const handleSaveClient = async (clientData) => {
        try {
            if (!clientData) {
                throw new Error('Dados do cliente não fornecidos');
            }

            const isNewClient = !clientData.id;
            const savedClient = await saveClient(clientData);

            if (!savedClient || !savedClient.id) {
                throw new Error('Resposta inválida do servidor');
            }

            if (isNewClient) {
                logActivity && logActivity(`Cliente '${savedClient.nome}' adicionado.`);
                toast.success(`Cliente ${savedClient.nome} adicionado com sucesso`);
            } else {
                logActivity && logActivity(`Cliente '${savedClient.nome}' atualizado.`);
                toast.success(`Cliente ${savedClient.nome} atualizado com sucesso`);
            }

            handleCloseModal();
            loadClients(); // Recarrega os dados para exibir as atualizações
        } catch (error) {
            console.error('Erro ao salvar cliente:', error);
            toast.error(`Erro ao salvar cliente: ${error.message || 'Tente novamente'}`);
            throw error;
        }
    };

    const handleDelete = (client) => {
        setConfirmModal({ isOpen: true, ...trashConfirmation(client), onConfirm: () => moveClientToTrash(client, loadClients) });
    };

    const handleRequestCompletion = (client) => {
        setCompletionClient(client);
    };

    const handleCompleteProcess = async (client, dateValue) => {
        const [year, month, day] = dateValue.split('-');
        const signatureDate = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).toISOString();

        try {
            await saveClient({ id: client.id, status: 'Assinado-Movido', dataAssinaturaContrato: signatureDate });
            logActivity && logActivity(`Cliente '${client.nome}' concluído e movido para Assinados`);
            toast.success(`${client.nome} concluído com sucesso`);
            setCompletionClient(null);
            await loadClients();
        } catch (error) {
            console.error('Erro ao concluir processo:', error);
            throw new Error('Não foi possível concluir o processo. Tente novamente.');
        }
    };

    const handlePauseClient = async (client, waitData) => {
        const resumeDate = waitData.resumeDate
            ? new Date(`${waitData.resumeDate}T00:00:00.000Z`).toISOString()
            : null;
        try {
            await saveClient({
                id: client.id,
                emEspera: true,
                motivoEspera: waitData.reason,
                observacaoEspera: waitData.note || null,
                dataRetomada: resumeDate,
            });
            logActivity && logActivity(`Cliente '${client.nome}' colocado em espera`);
            toast.success(`${client.nome} foi colocado em espera`);
            setPauseClient(null);
            await loadClients();
        } catch (error) {
            console.error('Erro ao colocar cliente em espera:', error);
            throw new Error('Não foi possível colocar o cliente em espera.');
        }
    };

    const handleResumeClient = (client) => {
        setConfirmModal({
            isOpen: true,
            title: 'Retomar atendimento',
            message: `Retomar o atendimento de ${client.nome} na etapa “${client.status}”?`,
            confirmColor: 'green',
            confirmText: 'Retomar atendimento',
            onConfirm: async () => {
                try {
                    await saveClient({ id: client.id, emEspera: false });
                    logActivity && logActivity(`Atendimento de '${client.nome}' retomado`);
                    toast.success(`${client.nome} voltou ao fluxo ativo`);
                    setConfirmModal({ isOpen: false });
                    await loadClients();
                } catch (error) {
                    console.error('Erro ao retomar cliente:', error);
                    toast.error('Não foi possível retomar o atendimento');
                }
            }
        });
    };

    const handleArchive = async (client) => {
        setConfirmModal({
            isOpen: true,
            title: 'Arquivar Cliente',
            message: `Arquivar o cliente ${client.nome}?`,
            confirmColor: 'orange',
            confirmText: 'Arquivar cliente',
            onConfirm: async () => {
                try {
                    await saveClient({ id: client.id, status: 'Arquivado' });
                    logActivity && logActivity(`Cliente '${client.nome}' arquivado`);
                    toast.success(`${client.nome} arquivado com sucesso`);
                    loadClients();
                    setConfirmModal({ isOpen: false });
                } catch (error) {
                    console.error("Erro ao arquivar cliente:", error);
                    toast.error('Erro ao arquivar cliente');
                    setConfirmModal({ isOpen: false });
                }
            }
        });
    };

    const handleRestore = async (client) => {
        setConfirmModal({
            isOpen: true,
            title: 'Restaurar Cliente',
            message: `Restaurar ${client.nome} para Processos Ativos?`,
            confirmColor: 'purple',
            confirmText: 'Restaurar cliente',
            onConfirm: async () => {
                try {
                    await saveClient({ id: client.id, status: 'Aprovado' });
                    logActivity && logActivity(`Cliente '${client.nome}' restaurado para Processos Ativos`);
                    toast.success(`${client.nome} restaurado com sucesso`);
                    loadClients();
                    setConfirmModal({ isOpen: false });
                } catch (error) {
                    console.error("Erro ao restaurar cliente:", error);
                    toast.error('Erro ao restaurar cliente');
                    setConfirmModal({ isOpen: false });
                }
            }
        });
    };

    const handleRestoreToSigned = async (client) => {
        setConfirmModal({
            isOpen: true,
            title: 'Restaurar Cliente',
            message: `Restaurar ${client.nome} para Assinados?`,
            confirmColor: 'blue',
            confirmText: 'Restaurar cliente',
            onConfirm: async () => {
                try {
                    await saveClient({ id: client.id, status: 'Assinado-Movido' });
                    logActivity && logActivity(`Cliente '${client.nome}' restaurado para Assinados`);
                    toast.success(`${client.nome} restaurado para Assinados`);
                    loadClients();
                    setConfirmModal({ isOpen: false });
                } catch (error) {
                    console.error("Erro ao restaurar cliente:", error);
                    toast.error('Erro ao restaurar cliente');
                    setConfirmModal({ isOpen: false });
                }
            }
        });
    };

    // Remuneração e comissão pagas: muda na hora e o aviso oferece "Desfazer".
    const setPaymentStatus = async (client, field, paid, { undoing = false } = {}) => {
        const label = PAYMENT_LABELS[field];
        setAllClients(list => list.map(c => c.id === client.id ? { ...c, [field]: paid } : c));
        try {
            await saveClient({ id: client.id, [field]: paid });
            logActivity?.(`${label} marcada como ${paid ? 'paga' : 'pendente'} para ${client.nome}`);
            const what = label.toLocaleLowerCase('pt-BR');
            toast.success(undoing
                ? `Desfeito: ${what} de ${client.nome} voltou para ${paid ? 'paga' : 'pendente'}`
                : `${label} de ${client.nome} marcada como ${paid ? 'paga' : 'pendente'}`, {
                id: `payment-${client.id}-${field}`,
                duration: undoing ? 3000 : 6000,
                action: undoing ? undefined : { label: 'Desfazer', onClick: () => setPaymentStatus(client, field, !paid, { undoing: true }) },
            });
        } catch (error) {
            const what = label.toLocaleLowerCase('pt-BR');
            console.error(`Erro ao atualizar ${what} paga:`, error);
            setAllClients(list => list.map(c => c.id === client.id ? { ...c, [field]: !paid } : c));
            toast.error(`Erro ao atualizar ${what} paga`);
        }
    };

    // Obter valores únicos para os filtros
    const uniqueAgencias = useMemo(() => {
        const agencias = allClients.map(c => c.agencia).filter(Boolean);
        return [...new Set(agencias)].sort();
    }, [allClients]);

    const uniqueResponsaveis = useMemo(() => {
        const responsaveis = allClients.map(c => c.responsavel || c.corretor).filter(Boolean);
        return [...new Set(responsaveis)].sort();
    }, [allClients]);

    const uniqueModalidades = useMemo(() => {
        const modalidades = allClients.map(c => c.modalidade).filter(Boolean);
        return [...new Set(modalidades)].sort();
    }, [allClients]);

    // Obter meses/anos únicos das datas de assinatura
    const uniqueMonthYears = useMemo(() => {
        // O mês escolhido entra mesmo sem ninguém: um atalho pode pedir um mês ainda sem assinaturas.
        const monthYears = [...allClients.map(signatureMonth), monthYearFilter]
            .filter(Boolean)
            .map(value => {
                const [year, month] = value.split('-').map(Number);
                return { year, month: month - 1, value };
            });
        
        // Remover duplicatas
        const unique = [...new Map(monthYears.map(item => [item.value, item])).values()];
        
        // Ordenar por data (mais recente primeiro)
        unique.sort((a, b) => {
            if (a.year !== b.year) return b.year - a.year;
            return b.month - a.month;
        });
        
        // Formatar para exibição
        const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 
                           'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
        
        return unique.map(item => ({
            value: item.value,
            label: `${monthNames[item.month]} ${item.year}`
        }));
    }, [allClients, monthYearFilter]);

    const handleClearFilters = () => {
        setFilters({ agencia: '', responsavel: '', status: '', venda: '', modalidade: '' });
        setQuickFilter('');
        setPhaseFilter(null);
        setMonthYearFilter('');
    };

    const tabQuickFilters = QUICK_FILTERS_BY_TAB[activeTab] || null;
    const activeQuickFilter = tabQuickFilters?.find(filter => filter.key === quickFilter) || null;
    // No Kanban o trilho leva até a coluna em vez de filtrar.
    const track = viewMode === 'table' ? TRACK_BY_TAB[activeTab] || null : null;
    const activePhase = track && phaseFilter !== null ? phaseFilter : null;
    // Nos assinados, o filtro "Status" escolhe a etapa de registro e garantia.
    const filteringStage = activeTab === 'signed';
    const statusFilterOptions = filteringStage
        ? [{ label: 'Todas as etapas', value: '' }, { label: `${NO_SIGNED_STAGE_LABEL} (sem etapa)`, value: NO_STAGE_FILTER }, ...SIGNED_STAGES.map(stage => ({ label: stage, value: stage }))]
        : [{ label: 'Todos os status', value: '' }, ...STATUS_OPTIONS.map(status => ({ label: status, value: status }))];
    const activeFiltersCount = Object.values(filters).filter(v => v !== '').length
        + (monthYearFilter && activeTab !== 'active' ? 1 : 0)
        + (activeQuickFilter ? 1 : 0)
        + (activePhase !== null ? 1 : 0);

    const activeFilterChips = useMemo(() => {
        const labels = {
            agencia: 'Agência',
            responsavel: 'Responsável',
            status: 'Status',
            venda: 'Tipo',
            modalidade: 'Modalidade',
        };

        const chips = Object.entries(filters)
            .filter(([, value]) => value !== '')
            .map(([key, value]) => ({
                key,
                label: key === 'status' && activeTab === 'signed' ? 'Etapa' : labels[key],
                value: key === 'venda' ? (value === 'sim' ? 'Com venda' : 'Sem venda') : value === NO_STAGE_FILTER ? 'Sem etapa' : value,
            }));

        if (monthYearFilter && activeTab !== 'active') {
            const period = uniqueMonthYears.find(item => item.value === monthYearFilter);
            chips.push({ key: 'monthYear', label: 'Período', value: period?.label || monthYearFilter });
        }

        if (activeQuickFilter) {
            chips.push({ key: 'quick', label: 'Situação', value: activeQuickFilter.label });
        }

        if (activePhase !== null) {
            chips.push({ key: 'phase', label: track.chip, value: track.steps[activePhase].label });
        }

        return chips;
    }, [activeTab, filters, monthYearFilter, uniqueMonthYears, activeQuickFilter, activePhase, track]);
    // O trilho e os atalhos já mostram o que está ligado; as etiquetas ficam para o resto.
    const visibleFilterChips = activeFilterChips.filter(chip => chip.key !== 'phase' && (mobile || chip.key !== 'quick'));

    const handleRemoveFilter = (key) => {
        if (key === 'phase') {
            setPhaseFilter(null);
            return;
        }
        if (key === 'quick') {
            setQuickFilter('');
            return;
        }
        if (key === 'monthYear') {
            setMonthYearFilter('');
            return;
        }
        setFilters(current => ({ ...current, [key]: '' }));
    };

    // O Kanban mostra todas as fases, então a escolhida na lista não acompanha.
    const changeViewMode = (mode) => {
        setViewMode(mode);
        setPhaseFilter(null);
    };

    const handleSort = (column) => {
        setSortDescriptor(previous => ({
            column,
            direction: previous.column === column && previous.direction === 'ascending' ? 'descending' : 'ascending',
        }));
    };

    // Seleção da aba, busca e filtros avançados, ainda sem o atalho e a fase do trilho: é dela
    // que saem as contagens dos dois, cada uma considerando o outro mas não a si mesma.
    const baseClients = useMemo(() => {
        const search = searchable(appliedSearchTerm);
        const searchDigits = search.replace(/\D/g, '');

        return allClients.filter(client => {
            // tab filtering
            let tabMatch = true;
            if (activeTab === 'active') {
                // active excludes final statuses
                tabMatch = !FINAL_STATUSES.includes(client.status);
            } else if (activeTab === 'signed') {
                tabMatch = SIGNED_STATUSES.includes(client.status);
            } else if (activeTab === 'archived') {
                tabMatch = client.status === 'Arquivado';
            }

            // Filtros avançados
            const agenciaMatch = filters.agencia === '' || client.agencia === filters.agencia;
            const responsavelMatch = filters.responsavel === '' || (client.responsavel === filters.responsavel || client.corretor === filters.responsavel);
            const statusMatch = filters.status === '' || (activeTab === 'signed'
                ? (filters.status === NO_STAGE_FILTER ? !client.etapaPosAssinatura : client.etapaPosAssinatura === filters.status)
                : client.status === filters.status);
            const vendaMatch = filters.venda === '' || (filters.venda === 'sim' ? client.venda : !client.venda);
            const modalidadeMatch = filters.modalidade === '' || client.modalidade === filters.modalidade;

            // Filtro de mês/ano de assinatura (apenas para abas signed e archived)
            let monthYearMatch = true;
            if (monthYearFilter && (activeTab === 'signed' || activeTab === 'archived') && client.dataAssinaturaContrato) {
                monthYearMatch = signatureMonth(client) === monthYearFilter;
            } else if (monthYearFilter && (activeTab === 'signed' || activeTab === 'archived')) {
                monthYearMatch = false; // Se filtro ativo mas cliente sem data, não exibir
            }
            
            // Se não há busca, retorna apenas filtros
            if (search === '') {
                return tabMatch && agenciaMatch && responsavelMatch && statusMatch && vendaMatch && modalidadeMatch && monthYearMatch;
            }
            
            // Nome, imóvel, cidade e atendimento, sem diferenciar acentos.
            const fieldMatch = [client.nome, client.imovel, client.cidade, client.corretor, client.responsavel]
                .some(value => searchable(value).includes(search));

            // CPF (só faz busca se o termo tiver números)
            const cpfMatch = searchDigits.length > 0 && client.cpf && client.cpf.replace(/\D/g, '').includes(searchDigits);

            const textMatch = fieldMatch || cpfMatch;

            return tabMatch && agenciaMatch && responsavelMatch && statusMatch && vendaMatch && modalidadeMatch && monthYearMatch && textMatch;
        });
    }, [allClients, appliedSearchTerm, filters, activeTab, monthYearFilter]);

    const quickFilterItems = useMemo(() => {
        if (!tabQuickFilters) return null;
        return tabQuickFilters.map(({ match, breakdown, ...filter }) => {
            const matched = baseClients.filter(client => match(client) && (activePhase === null || track.indexOf(client) === activePhase));
            const note = breakdown && matched.length ? breakdown.parts
                .map(({ value, label }) => {
                    const count = matched.filter(client => client[breakdown.field] === value).length;
                    return count ? `${count} ${label(count)}` : null;
                })
                .filter(Boolean)
                .join(' · ') : null;
            return { ...filter, count: matched.length, note };
        });
    }, [tabQuickFilters, baseClients, activePhase, track]);

    const trackSteps = useMemo(() => {
        if (!track) return null;
        const candidates = activeQuickFilter ? baseClients.filter(activeQuickFilter.match) : baseClients;
        return track.steps.map((step, index) => {
            const stepClients = candidates.filter(client => track.indexOf(client) === index);
            return { label: step.label, short: step.short, count: stepClients.length, alert: track.alert(stepClients), alertCount: track.alertCount(stepClients) };
        });
    }, [track, baseClients, activeQuickFilter]);

    const tabCounts = useMemo(() => {
        const signed = allClients.filter(client => SIGNED_STATUSES.includes(client.status)).length;
        const archived = allClients.filter(client => client.status === 'Arquivado').length;
        return { active: allClients.length - signed - archived, signed, archived };
    }, [allClients]);

    const filteredClients = useMemo(() => {
        const filtered = baseClients.filter(client => (!activeQuickFilter || activeQuickFilter.match(client))
            && (activePhase === null || track.indexOf(client) === activePhase));

        // Aplicar ordenação se sortDescriptor estiver definido
        if (sortDescriptor.column && sortDescriptor.direction) {
            filtered.sort((a, b) => {
                let first = a[sortDescriptor.column];
                let second = b[sortDescriptor.column];

                // Tratamento especial para campos específicos
                if (sortDescriptor.column === 'status' && activeTab === 'signed') {
                    // Nos assinados, pela ordem das etapas de registro e garantia (sem etapa primeiro).
                    first = signedStageOrder(a.etapaPosAssinatura);
                    second = signedStageOrder(b.etapaPosAssinatura);
                } else if (sortDescriptor.column === 'status') {
                    // Ordenação por posição na lista STATUS_OPTIONS
                    const firstIndex = STATUS_OPTIONS.indexOf(first);
                    const secondIndex = STATUS_OPTIONS.indexOf(second);
                    first = firstIndex !== -1 ? firstIndex : 999;
                    second = secondIndex !== -1 ? secondIndex : 999;
                } else if (sortDescriptor.column === 'nome' || sortDescriptor.column === 'imovel' || sortDescriptor.column === 'responsavel' || sortDescriptor.column === 'corretor' || sortDescriptor.column === 'agencia') {
                    // Ordenação de strings (case-insensitive)
                    first = (first || '').toString().toLowerCase();
                    second = (second || '').toString().toLowerCase();
                } else if (sortDescriptor.column === 'createdAt' || sortDescriptor.column === 'dataAssinaturaContrato') {
                    // Ordenação de datas
                    first = first ? new Date(first).getTime() : 0;
                    second = second ? new Date(second).getTime() : 0;
                } else if (sortDescriptor.column === 'valorFinanciado') {
                    // Ordenação de valores numéricos
                    first = first ? parseFloat(first) : 0;
                    second = second ? parseFloat(second) : 0;
                }

                let cmp = first < second ? -1 : first > second ? 1 : 0;

                if (sortDescriptor.direction === 'descending') {
                    cmp *= -1;
                }

                return cmp;
            });
        }

        if (activeTab === 'active') {
            filtered.sort((a, b) => Number(Boolean(a.emEspera)) - Number(Boolean(b.emEspera)));
        }

        return filtered;
    }, [baseClients, activeQuickFilter, activePhase, track, activeTab, sortDescriptor]);

    const commissionSummary = useMemo(
        () => summarizeClientCommissions(isAdmin ? filteredClients : [], { excludePaid: true }),
        [filteredClients, isAdmin],
    );
    const openCommissionReport = () => {
        const tabLabel = { active: 'Ativos', signed: 'Assinados', archived: 'Arquivados' }[activeTab];
        const scope = [
            tabLabel,
            appliedSearchTerm && `Busca “${appliedSearchTerm}”`,
            ...activeFilterChips.map(chip => `${chip.label} · ${chip.value}`),
        ].filter(Boolean).join(' • ').slice(0, 500);
        setCommissionReportSelection({ clients: filteredClients.filter(client => client.venda), scope });
    };

    // Calcular estatísticas financeiras
    const financialStats = useMemo(() => {
        const financiamentoTotal = filteredClients.reduce((sum, client) => {
            const valor = Number(client.valorFinanciado) || 0;
            return sum + valor;
        }, 0);

        const remuneracao = filteredClients.reduce((sum, client) => {
            const valor = Number(client.valorFinanciado) || 0;
            let valorConsiderado = valor;
            
            // Se for FGTS, trava em 200.000
            if (client.modalidade?.toUpperCase() === 'FGTS' && valor > 200000) {
                valorConsiderado = 200000;
            }
            
            // 0,8% do valor considerado
            return sum + (valorConsiderado * 0.008);
        }, 0);

        return { financiamentoTotal, remuneracao };
    }, [filteredClients]);

    // Portal do dropdown de filtros calculado fora do JSX para evitar parsing estranho
    const filterDropdownPortal = isFilterDropdownOpen ? createPortal(
        <>
        {mobile && (
            <button
                type="button"
                aria-label="Fechar filtros"
                onClick={() => setIsFilterDropdownOpen(false)}
                className="fixed inset-0 z-[9998] cursor-default bg-slate-950/35 backdrop-blur-[1px]"
            />
        )}
        <div
            data-filter-dropdown
            role={mobile ? 'dialog' : undefined}
            aria-modal={mobile ? 'true' : undefined}
            aria-label={mobile ? 'Filtros de clientes' : undefined}
            style={{
                position: 'fixed',
                ...(mobile ? {
                    left: 0,
                    right: 0,
                    bottom: 0,
                } : {
                    top: (filterDropdownRef.current?.getBoundingClientRect().bottom || 0) + 8,
                    right: Math.max(8, window.innerWidth - (filterDropdownRef.current?.getBoundingClientRect().right || 0)),
                }),
            }}
            className={mobile
                ? 'z-[9999] max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl app-floating animate-in fade-in slide-in-from-bottom-2 duration-300'
                : 'z-[9999] max-h-[80vh] w-80 overflow-y-auto rounded-2xl app-floating animate-in fade-in slide-in-from-top-2 duration-300'}
        >
            {mobile && (
                <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white/95 px-4 py-3 backdrop-blur-xl">
                    <div>
                        <h2 className="font-bold text-gray-900">Filtros de clientes</h2>
                        <p className="text-xs text-gray-500">Refine a lista sem perder o contexto.</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setIsFilterDropdownOpen(false)}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-gray-100 text-gray-600"
                        aria-label="Fechar filtros"
                    >
                        <X size={20} />
                    </button>
                </div>
            )}
            <div className="p-4 sm:p-5 space-y-3 sm:space-y-4">
                {mobile && <>
                    <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-600">Visualização</p>
                        <div className="flex gap-2" aria-label="Modo de visualização">
                            {[[ 'table', 'Lista', List ], [ 'kanban', 'Kanban', LayoutGrid ]].map(([value, label, icon]) => { const Icon = icon; return <button key={value} type="button" aria-pressed={viewMode === value} onClick={() => changeViewMode(value)} className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border text-sm font-semibold ${viewMode === value ? 'border-primary bg-primary/10 text-primary' : 'border-gray-200 text-gray-600'}`}><Icon size={17} />{label}</button>; })}
                        </div>
                    </div>
                    {quickFilterItems && <div className="flex flex-wrap gap-2" role="group" aria-label="Filtros rápidos">
                        {quickFilterItems.map(item => {
                            const pressed = quickFilter === item.key;
                            return <button key={item.key} type="button" aria-pressed={pressed} onClick={() => setQuickFilter(pressed ? '' : item.key)} className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${pressed ? 'border-amber-300 bg-amber-50 text-amber-700' : 'border-gray-200 text-gray-600'}`}>{item.label} <span className="tabular-nums opacity-70">{item.count}</span></button>;
                        })}
                    </div>}
                    {activeTab !== 'active' && uniqueMonthYears.length > 0 && <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-600">Período</p>
                        <FancySelect ariaLabel="Filtrar por período" value={monthYearFilter} onChange={setMonthYearFilter} placeholder="Todos os períodos" options={[{ label: 'Todos os períodos', value: '' }, ...uniqueMonthYears]} />
                    </div>}
                </>}
                {/* Status (nos assinados, a etapa de registro e garantia) */}
                <div>
                    <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">{filteringStage ? 'Etapa' : 'Status'}</label>
                    <div className="relative">
                        <FancySelect
                            value={filters.status}
                            onChange={(val) => setFilters({ ...filters, status: val })}
                            placeholder={statusFilterOptions[0].label}
                            options={statusFilterOptions}
                        />
                    </div>
                </div>

                {/* Agência */}
                <div>
                    <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">Agência</label>
                    <div className="relative">
                        <FancySelect
                            value={filters.agencia}
                            onChange={(val) => setFilters({ ...filters, agencia: val })}
                            placeholder="Todas as agências"
                            options={[{ label: 'Todas as agências', value: '' }, ...uniqueAgencias.map(a => ({ label: a, value: a }))]}
                        />
                    </div>
                </div>

                {/* Responsável */}
                <div>
                    <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">Responsável</label>
                    <div className="relative">
                        <FancySelect
                            value={filters.responsavel}
                            onChange={(val) => setFilters({ ...filters, responsavel: val })}
                            placeholder="Todos os responsáveis"
                            options={[{ label: 'Todos os responsáveis', value: '' }, ...uniqueResponsaveis.map(r => ({ label: r, value: r }))]}
                        />
                    </div>
                </div>

                {/* Modalidade */}
                <div>
                    <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">Modalidade</label>
                    <div className="relative">
                        <FancySelect
                            value={filters.modalidade}
                            onChange={(val) => setFilters({ ...filters, modalidade: val })}
                            placeholder="Todas as modalidades"
                            options={[{ label: 'Todas as modalidades', value: '' }, ...uniqueModalidades.map(m => ({ label: m, value: m }))]}
                        />
                    </div>
                </div>

                {/* Tipo: com ou sem venda */}
                <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-600">Tipo</p>
                    <div role="group" aria-label="Filtrar por tipo" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
                        {[['', 'Todos'], ['sim', 'Com venda'], ['nao', 'Sem venda']].map(([value, label]) => (
                            <button
                                key={label}
                                type="button"
                                aria-pressed={filters.venda === value}
                                onClick={() => setFilters(current => ({ ...current, venda: value }))}
                                className={`min-h-9 rounded-lg px-2 text-xs font-semibold transition-colors ${filters.venda === value ? 'bg-white text-primary shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Rodapé: limpar e quantidade resultante */}
                <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-3">
                    <button
                        type="button"
                        onClick={handleClearFilters}
                        disabled={activeFiltersCount === 0}
                        className="rounded-lg px-2 py-1.5 text-sm font-semibold text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                    >
                        Limpar filtros
                    </button>
                    {mobile
                        ? <button type="button" onClick={() => setIsFilterDropdownOpen(false)} className="min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-white">Ver {clientCountLabel(filteredClients.length)}</button>
                        : <span className="text-xs font-medium text-gray-500" aria-live="polite">{clientCountLabel(filteredClients.length)}</span>}
                </div>
            </div>
        </div>
        </>,
        document.body
    ) : null;

    // Atualização rápida de status com UI otimista: atualiza localmente e tenta persistir no backend
    const handleQuickStatusUpdate = async (clientId, newStatus) => {
        const prevClients = allClients;
        const prevClient = prevClients.find(c => c.id === clientId);
        const prevStatus = prevClient ? prevClient.status : null;

        // marca como atualizando (para UX, desabilitar select se necessário)
        setUpdatingStatusMap(m => ({ ...m, [clientId]: true }));

        // atualização otimista no estado local
        setAllClients(list => list.map(c => c.id === clientId ? { ...c, status: newStatus, statusSince: newStatus === c.status ? c.statusSince : new Date().toISOString() } : c));

        try {
            const savedClient = await saveClient({ id: clientId, status: newStatus });
            setAllClients(list => list.map(c => c.id === clientId ? savedClient : c));
            logActivity && logActivity(`Status do cliente ${clientId} alterado para ${newStatus}`);
            toast.success(`${savedClient.nome || 'Cliente'}: etapa alterada para ${newStatus}`);
        } catch (error) {
            // reverte para o estado anterior em caso de falha
            console.error('Erro ao atualizar status:', error);
            setAllClients(list => list.map(c => c.id === clientId ? { ...c, status: prevStatus, statusSince: prevClient?.statusSince } : c));
            toast.error(`Não foi possível alterar a etapa de ${prevClient?.nome || 'este cliente'}. Ela continua em ${prevStatus}.`);
        } finally {
            setUpdatingStatusMap(m => {
                const copy = { ...m };
                delete copy[clientId];
                return copy;
            });
        }
    };

    // Etapa de registro e garantia dos assinados: muda na hora e volta atrás se falhar.
    const handleStageUpdate = async (client, stage) => {
        const previous = { etapaPosAssinatura: client.etapaPosAssinatura ?? null, etapaPosAssinaturaEm: client.etapaPosAssinaturaEm ?? null };
        setUpdatingStatusMap(m => ({ ...m, [client.id]: true }));
        setAllClients(list => list.map(c => c.id === client.id ? { ...c, etapaPosAssinatura: stage, etapaPosAssinaturaEm: stage ? new Date().toISOString() : null } : c));
        try {
            const savedClient = await saveClient({ id: client.id, etapaPosAssinatura: stage });
            setAllClients(list => list.map(c => c.id === client.id ? savedClient : c));
            logActivity?.(`Etapa de ${client.nome} alterada para ${stage || NO_SIGNED_STAGE_LABEL}`);
            toast.success(stage ? `${client.nome}: etapa alterada para ${stage}` : `${client.nome} voltou para ${NO_SIGNED_STAGE_LABEL}, sem etapa`);
        } catch (error) {
            console.error('Erro ao alterar etapa:', error);
            setAllClients(list => list.map(c => c.id === client.id ? { ...c, ...previous } : c));
            toast.error(error.message || 'Não foi possível alterar a etapa.');
        } finally {
            setUpdatingStatusMap(m => {
                const copy = { ...m };
                delete copy[client.id];
                return copy;
            });
        }
    };

    if (isLoading) {
        return <LoadingAnimation fullScreen size="lg" message="Carregando clientes..." />;
    }

    const tabList = (
        <div className={`no-scrollbar flex overflow-x-auto ${mobile ? 'w-full' : 'gap-2'}`} role="tablist" aria-label="Situação dos clientes">
            {[
                { id: 'active', label: 'Ativos' },
                { id: 'signed', label: 'Assinados' },
                { id: 'archived', label: 'Arquivados' },
            ].map(tab => (
                <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={() => {
                        if (tab.id === activeTab) return;
                        setActiveTab(tab.id);
                        // Atalhos, fases e opções de status são de cada aba.
                        setQuickFilter('');
                        setPhaseFilter(null);
                        setFilters(current => ({ ...current, status: '' }));
                    }}
                    className={`shrink-0 whitespace-nowrap rounded-lg font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white ${mobile ? 'min-h-11 flex-1 px-2 text-sm' : 'font-display px-3 py-1 text-xl first:-ml-3'} ${
                        activeTab === tab.id
                            ? 'text-white'
                            : 'text-mata-300 hover:text-white'
                    }`}
                >
                    <span className={activeTab === tab.id ? 'border-b-[3px] border-menta pb-1' : 'pb-1'}>{tab.label}</span> <span className="text-sm font-normal tabular-nums [font-stretch:100%]">{tabCounts[tab.id]}</span>
                </button>
            ))}
        </div>
    );

    const trashButton = (
        <button
            type="button"
            onClick={() => setTrashOpen(true)}
            aria-label="Lixeira de clientes"
            title="Lixeira de clientes"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-menta transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
            <Trash2 size={18} aria-hidden="true" />
        </button>
    );

    const newClientButton = (
        <button
            type="button"
            onClick={() => handleOpenModal()}
            aria-label={mobile ? 'Novo cliente' : undefined}
            title={mobile ? 'Novo cliente' : undefined}
            className={`flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 ${mobile ? 'w-11 bg-primary text-white hover:bg-primary-hover focus-visible:ring-primary/40' : 'bg-menta px-4 py-2.5 text-mata-800 hover:bg-mata-100 focus-visible:ring-white'}`}
        >
            <PlusCircle size={mobile ? 20 : 18} aria-hidden="true" />
            {!mobile && <span>Novo cliente</span>}
        </button>
    );

    const summary = (
        <ClientSummaryStrip
            mobile={mobile}
            shown={filteredClients.length}
            total={tabCounts[activeTab]}
            financing={isAssistant ? null : financialStats.financiamentoTotal}
            remuneration={isAssistant ? null : financialStats.remuneracao}
            remunerationLabel={activeTab === 'active' ? 'Remuneração estimada' : 'Remuneração'}
            commission={isAdmin ? commissionSummary : null}
            onOpenCommissionReport={openCommissionReport}
        />
    );

    return (
        <div id="active-clients-content" className="min-h-full w-full min-w-0">
            {/* Abas e faixa das etapas rolam com a página; só a busca e os atalhos ficam fixos no topo. */}
            <div className="process-band">
            <div className={`mx-auto max-w-[1600px] ${mobile ? 'px-3 pb-4 pt-1' : 'px-7 pb-6 pt-5 compact:px-4 compact:pb-4 compact:pt-3'}`}>
            {mobile ? <div className="flex items-center gap-1"><div className="min-w-0 flex-1">{tabList}</div>{trashButton}</div> : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    {tabList}
                    <div className="flex items-center gap-2">
                        {trashButton}
                        <div className="flex items-center rounded-lg bg-white/10 p-1" role="group" aria-label="Modo de visualização">
                            <button
                                type="button"
                                aria-pressed={viewMode === 'table'}
                                onClick={() => changeViewMode('table')}
                                className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${viewMode === 'table' ? 'bg-menta text-mata-800' : 'text-menta hover:text-white'}`}
                            >
                                <List size={16} />
                                <span>Lista</span>
                            </button>
                            <button
                                type="button"
                                aria-pressed={viewMode === 'kanban'}
                                onClick={() => changeViewMode('kanban')}
                                className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${viewMode === 'kanban' ? 'bg-menta text-mata-800' : 'text-menta hover:text-white'}`}
                            >
                                <LayoutGrid size={16} />
                                <span>Kanban</span>
                            </button>
                        </div>
                        {newClientButton}
                    </div>
                </div>
            )}

            {trackSteps && (
                <div className={mobile ? 'pt-2' : 'pt-5 compact:pt-3'}>
                    <ProcessTrack
                        label={track.label}
                        steps={trackSteps}
                        activeIndex={activePhase}
                        onSelect={index => setPhaseFilter(current => (current === index ? null : index))}
                        actionLabel={(step, pressed) => (pressed ? 'Mostrar todas as fases' : `Mostrar só ${step.label}`)}
                    />
                </div>
            )}
            </div>
            </div>

            <div className={`mx-auto max-w-[1600px] ${mobile ? 'px-3 pb-3' : 'px-7 pb-7 compact:px-4 compact:pb-4'}`}>
            <section ref={setToolbarElement} aria-label="Ferramentas de clientes" className={`clients-toolbar sticky top-0 z-40 ${mobile ? 'py-3' : 'py-4 compact:py-3'}`}>
                <div className={mobile ? 'flex items-center gap-2' : 'flex items-center gap-3'}>
                    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row">
                        <div className="min-w-0 flex-1">
                            <SearchInput
                                id="search-client"
                                label="Pesquisar clientes"
                                placeholder={mobile ? 'Nome, CPF, imóvel…' : 'Buscar por nome, CPF, imóvel ou corretor'}
                                value={searchTerm}
                                onChange={setSearchTerm}
                                onClear={() => { setSearchTerm(''); setAppliedSearchTerm(''); }}
                                onSubmit={() => setAppliedSearchTerm(searchTerm.trim())}
                            />
                        </div>
                        {!mobile && (activeTab === 'signed' || activeTab === 'archived') && uniqueMonthYears.length > 0 && (
                            <div className="sm:w-52">
                                <FancySelect
                                    value={monthYearFilter}
                                    onChange={(val) => setMonthYearFilter(val)}
                                    placeholder="Todos os períodos"
                                    options={[{ label: 'Todos os períodos', value: '' }, ...uniqueMonthYears]}
                                />
                            </div>
                        )}
                    </div>

                    {!mobile && quickFilterItems && (
                        <div role="group" aria-label="Filtros rápidos" className="flex shrink-0 items-center gap-2">
                            {quickFilterItems.map(item => {
                                const pressed = quickFilter === item.key;
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        aria-pressed={pressed}
                                        disabled={!item.count && !pressed}
                                        onClick={() => setQuickFilter(pressed ? '' : item.key)}
                                        title={pressed ? 'Mostrar todos os clientes' : [item.title, item.note].filter(Boolean).join('\n')}
                                        className={`flex h-11 items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-default disabled:opacity-50 ${pressed ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}
                                    >
                                        {item.label} <span className="tabular-nums font-normal">{item.count}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <div className={mobile ? 'flex shrink-0 items-center gap-2' : 'flex items-center justify-end gap-2'}>
                        <div className="relative" ref={filterDropdownRef}>
                            <button
                                type="button"
                                aria-expanded={isFilterDropdownOpen}
                                aria-label={activeFiltersCount ? `Filtros (${activeFiltersCount} ativos)` : 'Filtros'}
                                onClick={() => setIsFilterDropdownOpen(!isFilterDropdownOpen)}
                                title={mobile ? 'Filtros' : undefined}
                                className={`relative flex items-center gap-2 rounded-lg border text-sm font-semibold transition-colors ${mobile ? 'h-11 w-11 justify-center' : 'h-11 px-3'} ${activeFiltersCount > 0 ? 'border-primary/40 bg-primary/5 text-primary' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}
                            >
                                <Filter size={mobile ? 18 : 16} aria-hidden="true" />
                                {!mobile && <span>Filtros</span>}
                                {activeFiltersCount > 0 && <span className={`rounded-full bg-primary px-1.5 py-0.5 text-[10px] leading-none text-white ${mobile ? 'absolute -right-1.5 -top-1.5 ring-2 ring-white' : ''}`}>{activeFiltersCount}</span>}
                                {!mobile && <ChevronDown size={14} className={`transition-transform ${isFilterDropdownOpen ? 'rotate-180' : ''}`} />}
                            </button>
                            {filterDropdownPortal}
                        </div>

                        {mobile && newClientButton}
                    </div>
                </div>

                {visibleFilterChips.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {visibleFilterChips.map(chip => (
                            <button
                                key={chip.key}
                                type="button"
                                onClick={() => handleRemoveFilter(chip.key)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                                title={`Remover filtro ${chip.label}`}
                            >
                                <span>{chip.label}: {chip.value}</span>
                                <X size={12} />
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={handleClearFilters}
                            className="px-2 py-1 text-xs font-semibold text-gray-500 hover:text-gray-800"
                        >
                            Limpar filtros
                        </button>
                    </div>
                )}
            </section>

            {/* Resumo da seleção: dentro do cartão da lista no computador, solto no celular e no Kanban */}
            {mobile && (viewMode === 'table' || activeTab === 'active') && summary}

            {/* Visualização Kanban - Apenas para aba "active" */}
            {viewMode === 'kanban' && activeTab === 'active' && (
                <div className="animate-fade-in">
                    {!mobile && <div className="app-card mb-4 rounded-xl border bg-white">{summary}</div>}
                    <KanbanBoard 
                        brokerSuggestions={brokerSuggestions}
                        clients={filteredClients}
                        onUpdate={loadClients}
                        onRequestCompletion={handleRequestCompletion}
                        onPauseClient={setPauseClient}
                        onResumeClient={handleResumeClient}
                    />
                </div>
            )}

            {/* Mensagem quando modo Kanban em abas não "active" */}
            {viewMode === 'kanban' && activeTab !== 'active' && (
                <div className="app-card rounded-2xl border bg-white p-12 text-center">
                    <LayoutGrid size={48} className="mx-auto text-gray-300 mb-4" />
                    <p className="text-gray-600 font-medium">Modo Kanban está disponível apenas para clientes Ativos</p>
                    <button
                        onClick={() => setActiveTab('active')}
                        className="mt-4 px-6 py-2 bg-primary text-white rounded-xl hover:bg-primary/90 transition-colors"
                    >
                        Ver Clientes Ativos
                    </button>
                </div>
            )}

            {/* Visualização Desktop - Tabela */}
            {viewMode === 'table' && (
                <div className="app-card hidden overflow-clip rounded-2xl border bg-white lg:block">
                    {!mobile && <div className="border-b border-gray-100 px-1.5">{summary}</div>}
                    <div ref={setTableWrapper} className={tableOverflowing ? 'thin-scrollbar overflow-x-auto' : 'overflow-x-clip'}>
                        <table className="w-full text-left">
                            <thead className="sticky z-10 border-b border-gray-200 bg-white" style={{ top: tableOverflowing ? 0 : toolbarHeight }}>
                                <tr className="bg-inherit">
                                    <SortableHeader label="Cliente" column="nome" sortDescriptor={sortDescriptor} onSort={handleSort} />
                                    <SortableHeader label={activeTab === 'archived' ? 'Status' : 'Etapa'} column="status" sortDescriptor={sortDescriptor} onSort={handleSort} />
                                    <SortableHeader label="Imóvel" column="imovel" sortDescriptor={sortDescriptor} onSort={handleSort} />
                                    <SortableHeader label="Atendimento" column="responsavel" sortDescriptor={sortDescriptor} onSort={handleSort} />
                                    {activeTab !== 'active' && <SortableHeader label="Concluído em" column="dataAssinaturaContrato" sortDescriptor={sortDescriptor} onSort={handleSort} />}
                                    {!isAssistant && <SortableHeader label="Financeiro" column="valorFinanciado" sortDescriptor={sortDescriptor} onSort={handleSort} align="right" />}
                                    <th className={`px-2.5 py-2.5 pr-4 text-right text-[13px] font-medium text-gray-600 ${stickyActionsClass}`}>Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {filteredClients.length > 0 ? filteredClients.map(client => {
                                    const commission = isAdmin && client.venda ? getClientCommissionBreakdown(client) : null;
                                    const [imovelName, imovelMeta] = client.imovel ? client.imovel.split(' - ', 2) : [client.imovel || '', ''];
                                    const attention = rowNeedsAttention(client, activeTab);
                                    return (
                                        <tr key={client.id} onClick={event => openDetailsFromRow(event, client.id)} className={`group cursor-pointer transition-all ${client.emEspera ? 'bg-slate-50/90 opacity-80 hover:opacity-100' : 'bg-white hover:bg-gray-50/80'}`}>
                                            <td className="py-2 pl-4 pr-2.5">
                                                <div className="flex min-w-[170px] max-w-[220px] items-center gap-3 2xl:max-w-[270px]">
                                                    <ClientAvatar name={client.nome} createdAt={client.createdAt} />
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <button type="button" onClick={() => setDetailsClientId(client.id)} className="truncate text-left text-sm font-semibold text-gray-900 hover:text-primary" title={client.nome}>{client.nome}</button>
                                                            <NewBadge creationDate={client.createdAt} />
                                                            {client.emEspera && <StatusBadge status="Em espera" size="xs" />}
                                                        </div>
                                                        <span className="text-xs text-gray-500">{formatCPF(client.cpf) || 'CPF não informado'}</span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-2.5 py-2">
                                                {activeTab === 'archived' ? (
                                                    <div>
                                                        <StatusBadge status={client.status} />
                                                        {client.etapaPosAssinatura && <p className="mt-1 text-xs text-gray-500">Última etapa: {client.etapaPosAssinatura}</p>}
                                                    </div>
                                                ) : (
                                                    <div className="flex items-start gap-3">
                                                        <span className="pt-0.5"><ProcessSteps steps={track.steps} current={track.indexOf(client)} attention={attention} paused={client.emEspera} /></span>
                                                        <div className="min-w-0">
                                                            {activeTab === 'active'
                                                                ? <StatusSelect plain currentStatus={client.status} clientName={client.nome} onChange={(newStatus) => handleQuickStatusUpdate(client.id, newStatus)} disabled={client.emEspera || !!updatingStatusMap[client.id]} loading={!!updatingStatusMap[client.id]} />
                                                                : <SignedStageSelect plain client={client} onChange={handleStageUpdate} disabled={!!updatingStatusMap[client.id]} loading={!!updatingStatusMap[client.id]} />}
                                                            {client.emEspera
                                                                ? <p className={`mt-0.5 text-xs ${resumeIsDue(client.dataRetomada) ? 'font-semibold text-amber-700' : 'text-gray-500'}`}>{getWaitResumeLabel(client.dataRetomada)}</p>
                                                                : activeTab === 'active' ? <ClientStatusAge client={client} className="mt-0.5 text-xs" /> : <SignedStageAge client={client} className="mt-0.5" />}
                                                        </div>
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-2.5 py-2">
                                                <div className="max-w-[150px] 2xl:max-w-[200px]">
                                                    <p className="truncate text-sm font-medium text-gray-800">{imovelName || 'Imóvel não informado'}</p>
                                                    <p className="truncate text-xs text-gray-500">{[imovelMeta, client.cidade, client.matricula && `Matrícula ${client.matricula}`].filter(Boolean).join(' · ') || 'Sem detalhes'}</p>
                                                </div>
                                            </td>
                                            <td className="px-2.5 py-2">
                                                <div className="max-w-[130px] 2xl:max-w-[180px]">
                                                    <p className="truncate text-sm font-medium text-gray-800">{client.corretor || client.responsavel || 'Não definido'}</p>
                                                    <p className="truncate text-xs text-gray-500">{[client.responsavel && client.responsavel !== client.corretor ? `Responsável: ${client.responsavel}` : null, client.agencia].filter(Boolean).join(' · ') || 'Sem agência'}</p>
                                                </div>
                                            </td>
                                            {activeTab !== 'active' && (
                                                <td className="px-2.5 py-2">
                                                    {client.dataAssinaturaContrato ? (
                                                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-gray-600"><Calendar size={14} />{formatDate(client.dataAssinaturaContrato)}</span>
                                                    ) : <span className="text-xs text-gray-400">Não informada</span>}
                                                </td>
                                            )}
                                            {!isAssistant && (
                                                <td className="px-2.5 py-2 text-right">
                                                    <p className="whitespace-nowrap text-sm font-semibold text-gray-900">{client.valorFinanciado ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(client.valorFinanciado)) : '—'}</p>
                                                    <p className="mt-0.5 flex items-center justify-end gap-1.5 whitespace-nowrap text-xs text-gray-500">
                                                        {commission
                                                            ? <>{client.modalidade && <span>{client.modalidade}</span>}<CommissionTag commission={commission} /></>
                                                            : <span>{[client.modalidade, client.venda ? 'Venda' : null].filter(Boolean).join(' · ') || 'Sem modalidade'}</span>}
                                                    </p>
                                                    {(activeTab === 'signed' || activeTab === 'archived') && (
                                                        <div className="mt-1.5 flex justify-end gap-1.5">
                                                            <PaymentToggle client={client} field="remuneracaoPaga" onToggle={setPaymentStatus} />
                                                            <PaymentToggle client={client} field="comissaoPaga" onToggle={setPaymentStatus} />
                                                        </div>
                                                    )}
                                                </td>
                                            )}
                                            <td className={`py-2 pl-2.5 pr-3 ${stickyActionsClass}`}>
                                                <div className="flex items-center justify-end gap-0.5">
                                                    <button type="button" onClick={() => handleOpenModal(client)} className="rounded-lg p-1.5 text-primary transition-colors hover:bg-primary/10" title="Editar cliente"><FilePenLine size={17} /></button>
                                                    {activeTab === 'active' && !client.emEspera && client.status === 'Assinando Contrato' && (
                                                        <button type="button" onClick={() => handleRequestCompletion(client)} className="rounded-lg p-1.5 text-emerald-600 transition-colors hover:bg-emerald-50" title="Concluir processo"><CheckCircle2 size={17} /></button>
                                                    )}
                                                    {activeTab === 'signed' && <button type="button" onClick={() => handleArchive(client)} className="rounded-lg p-1.5 text-primary hover:bg-primary/10" title="Arquivar cliente"><Archive size={17} /></button>}
                                                    {activeTab === 'archived' && <button type="button" onClick={() => handleRestoreToSigned(client)} className="rounded-lg p-1.5 text-primary hover:bg-primary/10" title="Restaurar para assinados"><RotateCcw size={17} /></button>}
                                                    <ClientActionsMenu compact client={client} activeTab={activeTab} onDelete={handleDelete} onRestore={handleRestore} onPause={setPauseClient} onResume={handleResumeClient} />
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                }) : (
                                    <tr>
                                        <td colSpan={(isAssistant ? 5 : 6) + (activeTab !== 'active' ? 1 : 0)} className="px-6 py-14 text-center">
                                            <Search size={24} className="mx-auto mb-2 text-gray-300" />
                                            <p className="text-sm font-medium text-gray-600">Nenhum cliente encontrado</p>
                                            <p className="mt-1 text-xs text-gray-400">{searchTerm || activeFilterChips.length ? 'Tente ajustar a busca ou remover filtros.' : 'Não há clientes nesta categoria.'}</p>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

                {/* Celular: cards compactos; tocar no card abre o painel com todos os detalhes */}
                {viewMode === 'table' && (
                <div className="space-y-2.5 pb-3 animate-fade-in lg:hidden">
                    {filteredClients.length > 0 ? (
                        filteredClients.map(client => {
                            const commission = isAdmin && client.venda ? getClientCommissionBreakdown(client) : null;
                            const [imovelName, imovelMeta] = client.imovel ? client.imovel.split(' - ', 2) : [client.imovel || '', ''];
                            const canComplete = activeTab === 'active' && !client.emEspera && client.status === 'Assinando Contrato';

                            return (
                                <article key={client.id} onClick={event => openDetailsFromRow(event, client.id)} className={`app-card relative cursor-pointer overflow-hidden rounded-xl border transition-opacity ${client.emEspera ? 'bg-slate-50 opacity-80' : 'bg-white'}`}>
                                    {/* Cliente e ações */}
                                    <div className="flex items-start gap-3 pb-1 pl-3 pr-1.5 pt-2.5">
                                        <ClientAvatar name={client.nome} createdAt={client.createdAt} />
                                        <div className="min-w-0 flex-1 pt-0.5">
                                            <div className="flex min-w-0 items-center gap-1.5">
                                                <button type="button" data-inline-link onClick={() => setDetailsClientId(client.id)} className="min-w-0 truncate text-left text-[15px] font-semibold leading-5 text-gray-900 hover:text-primary">{client.nome}</button>
                                                <NewBadge creationDate={client.createdAt} />
                                                {client.emEspera && <StatusBadge status="Em espera" size="xs" />}
                                            </div>
                                            <p className="mt-0.5 truncate text-xs text-gray-500">{[formatCPF(client.cpf) || 'CPF não informado', client.modalidade, client.venda ? 'Venda' : null].filter(Boolean).join(' · ')}</p>
                                        </div>
                                        <div className="flex shrink-0 items-center">
                                            <button type="button" onClick={() => handleOpenModal(client)} className="rounded-lg p-2.5 text-primary transition-colors hover:bg-primary/10" aria-label={`Editar ${client.nome}`} title="Editar cliente"><FilePenLine size={18} aria-hidden="true" /></button>
                                            {activeTab === 'signed' && <button type="button" onClick={() => handleArchive(client)} className="rounded-lg p-2.5 text-primary transition-colors hover:bg-primary/10" aria-label={`Arquivar ${client.nome}`} title="Arquivar cliente"><Archive size={18} aria-hidden="true" /></button>}
                                            {activeTab === 'archived' && <button type="button" onClick={() => handleRestoreToSigned(client)} className="rounded-lg p-2.5 text-primary transition-colors hover:bg-primary/10" aria-label={`Restaurar ${client.nome} para assinados`} title="Restaurar para assinados"><RotateCcw size={18} aria-hidden="true" /></button>}
                                            <ClientActionsMenu client={client} activeTab={activeTab} onDelete={handleDelete} onRestore={handleRestore} onPause={setPauseClient} onResume={handleResumeClient} />
                                        </div>
                                    </div>

                                    {/* Etapa e há quanto tempo está nela */}
                                    <div className="flex items-center justify-between gap-2 px-3 pb-2.5">
                                        {activeTab === 'archived' ? (
                                            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                                                <StatusBadge status={client.status} />
                                                <span className="text-xs text-gray-500">{client.dataAssinaturaContrato ? `Concluído em ${formatDate(client.dataAssinaturaContrato)}` : 'Conclusão não informada'}</span>
                                            </div>
                                        ) : (
                                            <div className="flex min-w-0 items-center gap-3">
                                                <ProcessSteps steps={track.steps} current={track.indexOf(client)} attention={rowNeedsAttention(client, activeTab)} paused={client.emEspera} />
                                                <div className="min-w-0">
                                                    {activeTab === 'active'
                                                        ? <StatusSelect plain currentStatus={client.status} clientName={client.nome} onChange={(newStatus) => handleQuickStatusUpdate(client.id, newStatus)} disabled={client.emEspera || !!updatingStatusMap[client.id]} loading={!!updatingStatusMap[client.id]} />
                                                        : <SignedStageSelect plain client={client} onChange={handleStageUpdate} disabled={!!updatingStatusMap[client.id]} loading={!!updatingStatusMap[client.id]} />}
                                                    {client.emEspera
                                                        ? <p className={`-mt-2 text-xs ${resumeIsDue(client.dataRetomada) ? 'font-semibold text-amber-700' : 'text-gray-500'}`}>{getWaitResumeLabel(client.dataRetomada)}</p>
                                                        : activeTab === 'active' ? <ClientStatusAge client={client} className="-mt-2 text-xs" />
                                                            : <SignedStageAge client={client} className="-mt-2" />}
                                                    {activeTab === 'signed' && <p className="mt-0.5 text-xs text-gray-500">{client.dataAssinaturaContrato ? `Assinado em ${formatDate(client.dataAssinaturaContrato)}` : 'Assinatura não informada'}</p>}
                                                </div>
                                            </div>
                                        )}
                                        {canComplete && (
                                            <button type="button" onClick={() => handleRequestCompletion(client)} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100">
                                                <CheckCircle2 size={15} aria-hidden="true" />
                                                Concluir
                                            </button>
                                        )}
                                    </div>

                                    {/* Imóvel, corretor e valores */}
                                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-gray-100 px-3 py-2.5">
                                        <p className="flex min-w-0 items-center gap-1.5 text-sm text-gray-800">
                                            <Home size={14} className="shrink-0 text-gray-400" aria-hidden="true" />
                                            <span className="truncate"><span className="font-medium">{imovelName || 'Imóvel não informado'}</span>{imovelMeta && <span className="text-gray-500"> · {imovelMeta}</span>}</span>
                                        </p>
                                        {isAssistant ? <span /> : (
                                            <p className={`whitespace-nowrap text-right text-sm ${client.valorFinanciado ? 'font-semibold text-gray-900' : 'text-gray-400'}`}>
                                                {client.valorFinanciado ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(client.valorFinanciado)) : 'Sem valor'}
                                            </p>
                                        )}
                                        <p className="flex min-w-0 items-center gap-1.5 text-xs text-gray-600">
                                            <User size={14} className="shrink-0 text-gray-400" aria-hidden="true" />
                                            <span className="truncate">{client.corretor || client.responsavel || 'Corretor não definido'}</span>
                                        </p>
                                        {commission ? <span className="justify-self-end whitespace-nowrap text-xs"><CommissionTag commission={commission} /></span> : <span />}
                                    </div>

                                    {/* Pagamentos (Assinados e Arquivados) */}
                                    {!isAssistant && activeTab !== 'active' && (
                                        <div className="grid grid-cols-2 gap-2 border-t border-gray-100 px-3 py-2.5">
                                            <PaymentToggle large client={client} field="remuneracaoPaga" onToggle={setPaymentStatus} />
                                            <PaymentToggle large client={client} field="comissaoPaga" onToggle={setPaymentStatus} />
                                        </div>
                                    )}
                                </article>
                            );
                        })
                    ) : (
                        <div className="app-card rounded-2xl border bg-white px-6 py-12 text-center">
                            <Search size={24} className="mx-auto mb-2 text-gray-300" aria-hidden="true" />
                            <p className="text-sm font-medium text-gray-600">Nenhum cliente encontrado</p>
                            <p className="mt-1 text-xs text-gray-400">{searchTerm || activeFilterChips.length ? 'Tente ajustar a busca ou remover filtros.' : 'Não há clientes nesta categoria.'}</p>
                        </div>
                    )}
                </div>
                )}

            </div>

            {isAdmin && commissionReportSelection && <ClientCommissionReport clients={commissionReportSelection.clients} scope={commissionReportSelection.scope} onClose={() => setCommissionReportSelection(null)} />}

            {trashOpen && <ClientTrashModal canPurge={isAdmin} onClose={() => setTrashOpen(false)} onChange={loadClients} />}

            <ClientModal 
                brokerSuggestions={brokerSuggestions}
                isOpen={isModalOpen}
                onClose={handleCloseModal}
                onSave={handleSaveClient}
                clientToEdit={editingClient}
                onDelete={handleDelete}
            />

            {detailsClient && (
                <ClientDetailsDrawer
                    key={detailsClient.id}
                    client={detailsClient}
                    activeTab={activeTab}
                    isAssistant={isAssistant}
                    onStageChange={handleStageUpdate}
                    stageUpdating={!!updatingStatusMap[detailsClient.id]}
                    onClose={() => setDetailsClientId(null)}
                    onEdit={(client) => {
                        setDetailsClientId(null);
                        handleOpenModal(client);
                    }}
                    onComplete={(client) => {
                        setDetailsClientId(null);
                        handleRequestCompletion(client);
                    }}
                    onArchive={(client) => {
                        setDetailsClientId(null);
                        handleArchive(client);
                    }}
                    onRestore={(client) => {
                        setDetailsClientId(null);
                        if (activeTab === 'archived') handleRestoreToSigned(client);
                        else handleRestore(client);
                    }}
                    onDelete={(client) => {
                        setDetailsClientId(null);
                        handleDelete(client);
                    }}
                    onPause={(client) => {
                        setDetailsClientId(null);
                        setPauseClient(client);
                    }}
                    onResume={(client) => {
                        setDetailsClientId(null);
                        handleResumeClient(client);
                    }}
                />
            )}

            {pauseClient && (
                <PauseClientModal
                    key={pauseClient.id}
                    client={pauseClient}
                    onClose={() => setPauseClient(null)}
                    onConfirm={handlePauseClient}
                />
            )}

            {completionClient && (
                <CompleteProcessModal
                    key={completionClient.id}
                    client={completionClient}
                    onClose={() => setCompletionClient(null)}
                    onConfirm={handleCompleteProcess}
                />
            )}

            <ConfirmModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal({ ...confirmModal, isOpen: false })}
                onConfirm={confirmModal.onConfirm}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmColor={confirmModal.confirmColor}
                confirmText={confirmModal.confirmText}
                warning={confirmModal.warning}
            />
        </div>
    );
};

export default ClientsList;
