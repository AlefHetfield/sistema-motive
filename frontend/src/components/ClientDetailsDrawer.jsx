import { useEffect, useState } from 'react';
import {
    Archive,
    Banknote,
    Building2,
    Calendar,
    Calculator,
    CheckCircle2,
    Clock3,
    Download,
    FilePenLine,
    FileSignature,
    FileText,
    History,
    Home,
    Landmark,
    MapPin,
    PauseCircle,
    PlayCircle,
    RotateCcw,
    Trash2,
    UserRound,
    UsersRound,
    X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { deleteClientSimulation, downloadContractDocx, fetchClientActivities, fetchClientContracts, fetchClientSimulations } from '../services/api';
import DeleteSimulationModal from './DeleteSimulationModal';
import StatusBadge from './ui/StatusBadge';
import ClientTasks from './ClientTasks';
import SignedStageSelect, { SignedStageAge, SignedStageProgress } from './SignedStageSelect';
import { clientCreatedLabel } from '../utils/clientAvatar';
import { formatClientCommission, getClientCommissionBreakdown } from '../utils/clientCommission';
import { productName } from '../utils/housingProduct';
import { NO_SIGNED_STAGE_LABEL, SIGNED_CLIENT_STATUSES } from '../utils/signedStage';

const SIGNED_STATUSES = SIGNED_CLIENT_STATUSES;

const formatDate = (value, includeTime = false) => {
    if (!value) return 'Não informada';
    const options = includeTime
        ? { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
        : { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' };
    return new Intl.DateTimeFormat('pt-BR', options).format(new Date(value));
};

const formatCurrency = (value) => value
    ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value))
    : 'Não informado';

const formatCpf = (value) => {
    const digits = String(value || '').replace(/\D/g, '');
    if (digits.length !== 11) return value || 'Não informado';
    return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
};

const statusLabel = (status) => SIGNED_STATUSES.includes(status) ? 'Assinado' : (status || 'Sem status');

const DetailItem = ({ icon, label, value }) => (
    <div className="flex gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-gray-500 shadow-sm">
            {icon}
        </div>
        <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{label}</p>
            <p className="mt-0.5 break-words text-sm font-medium text-gray-800">{value || 'Não informado'}</p>
        </div>
    </div>
);

const actionDescription = (activity) => {
    if (activity.action === 'created') return 'Cliente cadastrado';
    if (activity.action === 'deleted') return 'Cliente movido para a lixeira';
    if (activity.action === 'restored') return 'Cliente restaurado da lixeira';
    if (activity.action === 'paused') return 'Atendimento colocado em espera';
    if (activity.action === 'resumed') return 'Atendimento retomado';
    if (activity.action === 'simulation_created') return 'Simulação habitacional salva';
    if (activity.action === 'simulation_deleted') return 'Simulação habitacional excluída';
    if (activity.action === 'contract_created') return 'Contrato de compra e venda gerado';
    if (activity.action === 'contract_deleted') return 'Contrato excluído';
    if (activity.action === 'status_changed') {
        return `${statusLabel(activity.statusAntes)} → ${statusLabel(activity.statusDepois)}`;
    }
    if (activity.action === 'stage_changed') {
        return `Etapa: ${activity.etapaAntes || NO_SIGNED_STAGE_LABEL} → ${activity.etapaDepois || NO_SIGNED_STAGE_LABEL}`;
    }
    return 'Dados do cliente atualizados';
};

export default function ClientDetailsDrawer({
    client,
    activeTab,
    isAssistant,
    onStageChange,
    stageUpdating = false,
    onClose,
    onEdit,
    onComplete,
    onArchive,
    onRestore,
    onDelete,
    onPause,
    onResume,
}) {
    const navigate = useNavigate();
    const { user } = useAuth();
    const commission = user?.role === 'ADM' && client.venda ? getClientCommissionBreakdown(client) : null;
    const [activities, setActivities] = useState([]);
    const [isLoadingHistory, setIsLoadingHistory] = useState(true);
    const [simulations, setSimulations] = useState([]);
    const [isLoadingSimulations, setIsLoadingSimulations] = useState(true);
    const [contracts, setContracts] = useState([]);
    const [isLoadingContracts, setIsLoadingContracts] = useState(true);
    const [downloadingContractId, setDownloadingContractId] = useState(null);
    const [deletingSimulationId, setDeletingSimulationId] = useState(null);
    const [simulationPendingDelete, setSimulationPendingDelete] = useState(null);
    // Assinados acompanham registro e garantia; arquivados mostram a última etapa, sem editar.
    const signed = SIGNED_STATUSES.includes(client.status);
    const showStage = signed || Boolean(client.etapaPosAssinatura);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.key === 'Escape' && !simulationPendingDelete) onClose();
        };
        document.addEventListener('keydown', handleKeyDown);
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = previousOverflow;
        };
    }, [onClose, simulationPendingDelete]);

    // Recarrega o histórico quando o servidor confirma uma alteração (ex.: troca de etapa aqui no painel).
    useEffect(() => {
        let active = true;
        fetchClientActivities(client.id)
            .then(data => active && setActivities(Array.isArray(data) ? data : []))
            .catch(() => active && setActivities([]))
            .finally(() => active && setIsLoadingHistory(false));
        return () => { active = false; };
    }, [client.id, client.ultimaAtualizacao]);

    useEffect(() => {
        let active = true;
        fetchClientSimulations(client.id)
            .then(data => active && setSimulations(Array.isArray(data) ? data : []))
            .catch(() => active && setSimulations([]))
            .finally(() => active && setIsLoadingSimulations(false));
        return () => { active = false; };
    }, [client.id]);

    useEffect(() => {
        let active = true;
        fetchClientContracts(client.id)
            .then(data => active && setContracts(Array.isArray(data) ? data : []))
            .catch(() => active && setContracts([]))
            .finally(() => active && setIsLoadingContracts(false));
        return () => { active = false; };
    }, [client.id]);

    const openSimulation = (simulation) => {
        onClose();
        navigate('/simulador', { state: { housingSimulation: simulation } });
    };

    const startContract = () => {
        onClose();
        navigate('/contract-generator', { state: { contractClientId: client.id } });
    };

    const openContract = (contract) => {
        onClose();
        navigate('/contract-generator', { state: { contractClientId: client.id, contractData: contract.contractData } });
    };

    const downloadContract = async (contract) => {
        setDownloadingContractId(contract.id);
        try {
            const { blob, fileName } = await downloadContractDocx(contract.id);
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch (error) {
            toast.error(error.message || 'Não foi possível baixar o contrato.');
        } finally {
            setDownloadingContractId(null);
        }
    };

    const removeSimulation = async () => {
        const simulation = simulationPendingDelete;
        if (!simulation) return;
        setDeletingSimulationId(simulation.id);
        try {
            await deleteClientSimulation(client.id, simulation.id);
            setSimulations(current => current.filter(item => item.id !== simulation.id));
            setSimulationPendingDelete(null);
            toast.success('Simulação excluída do histórico.');
        } catch (error) {
            toast.error(error.message || 'Não foi possível excluir a simulação.');
        } finally {
            setDeletingSimulationId(null);
        }
    };

    return (
        <div className="fixed inset-0 z-[9000]">
            <button type="button" className="absolute inset-0 bg-gray-950/35 backdrop-blur-[2px]" onClick={onClose} aria-label="Fechar detalhes" />
            <aside role="dialog" aria-modal="true" aria-labelledby="client-details-title" className="mobile-safe-bottom absolute inset-y-0 right-0 flex w-full max-w-xl animate-in slide-in-from-right flex-col bg-white shadow-2xl duration-200">
                <header className="border-b border-gray-100 px-5 py-5 sm:px-6">
                    <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                            <div className="mb-2 flex flex-wrap items-center gap-2">
                                <StatusBadge status={client.status} label={statusLabel(client.status)} />
                                {client.emEspera && <StatusBadge status="Em espera" />}
                                <span className="text-xs text-gray-400">Cliente #{client.id}</span>
                            </div>
                            <h2 id="client-details-title" className="truncate text-xl font-bold text-gray-900">{client.nome}</h2>
                            <p className="mt-1 text-sm text-gray-500">CPF {formatCpf(client.cpf)}</p>
                            {clientCreatedLabel(client.createdAt) && <p className="mt-0.5 text-xs text-gray-400">{clientCreatedLabel(client.createdAt)}</p>}
                        </div>
                        <button type="button" onClick={onClose} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Fechar painel">
                            <X size={20} />
                        </button>
                    </div>
                </header>

                <div className="flex-1 space-y-7 overflow-y-auto px-5 py-6 sm:px-6">
                    {client.emEspera && (
                        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                            <div className="flex gap-3">
                                <PauseCircle size={20} className="mt-0.5 shrink-0 text-amber-700" />
                                <div className="min-w-0">
                                    <h3 className="font-semibold text-amber-950">Atendimento em espera</h3>
                                    <p className="mt-1 text-sm text-amber-900">{client.motivoEspera || 'Motivo não informado'}</p>
                                    {client.observacaoEspera && <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-amber-800">{client.observacaoEspera}</p>}
                                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-amber-700">
                                        {client.dataRetomada && <span>Retomada prevista: {formatDate(client.dataRetomada)}</span>}
                                        {client.pausadoPor && <span>Por: {client.pausadoPor}</span>}
                                    </div>
                                </div>
                            </div>
                        </section>
                    )}
                    {showStage && (
                        <section aria-labelledby="client-stage-title" className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
                            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                                <div className="min-w-0">
                                    <h3 id="client-stage-title" className="flex items-center gap-2 text-sm font-bold text-gray-900"><Landmark size={17} className="text-primary" />Registro e garantia</h3>
                                    {client.etapaPosAssinatura
                                        ? <SignedStageAge client={client} className="mt-0.5" />
                                        : <p className="mt-0.5 text-[11px] text-gray-500">{signed ? 'Escolha "Em Registro" quando o contrato for ao cartório.' : 'Sem etapa registrada.'}</p>}
                                </div>
                                {signed && onStageChange && <SignedStageSelect client={client} onChange={onStageChange} disabled={stageUpdating} loading={stageUpdating} />}
                            </div>
                            <SignedStageProgress className="mt-4" stage={client.etapaPosAssinatura} signedOn={client.dataAssinaturaContrato ? formatDate(client.dataAssinaturaContrato) : null} />
                        </section>
                    )}
                    <section>
                        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900"><Home size={17} className="text-primary" />Imóvel</h3>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <DetailItem icon={<Building2 size={17} />} label="Empreendimento" value={client.imovel} />
                            <DetailItem icon={<MapPin size={17} />} label="Cidade" value={client.cidade} />
                            <DetailItem icon={<FileText size={17} />} label="Matrícula" value={client.matricula} />
                            <DetailItem icon={<Calendar size={17} />} label="Assinatura" value={client.dataAssinaturaContrato ? formatDate(client.dataAssinaturaContrato) : 'Não informada'} />
                        </div>
                    </section>

                    <section>
                        <div className="mb-3 flex items-center justify-between gap-3">
                            <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900"><FileSignature size={17} className="text-primary" />Contratos gerados</h3>
                            <button type="button" onClick={startContract} className="rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary transition hover:bg-primary hover:text-white">Novo contrato</button>
                        </div>
                        {isLoadingContracts ? (
                            <div className="space-y-3">{[1, 2].map(item => <div key={item} className="h-24 animate-pulse rounded-xl bg-gray-100" />)}</div>
                        ) : contracts.length ? (
                            <div className="space-y-3">
                                {contracts.map(contract => (
                                    <article key={contract.id} className="rounded-xl border border-gray-100 bg-gray-50/70 p-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0"><span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">CONTRATO · {String(contract.templateVersion || 'v1').toUpperCase()}</span><p className="mt-2 truncate text-sm font-bold text-gray-900">{contract.buyerName}</p><p className="mt-1 text-xs text-gray-500">Imóvel {formatCurrency(contract.propertyValue)} · Financiamento {formatCurrency(contract.financed)}</p></div>
                                            <button type="button" disabled={downloadingContractId === contract.id} onClick={() => downloadContract(contract)} className="rounded-lg p-2 text-gray-400 transition hover:bg-primary/10 hover:text-primary disabled:opacity-40" title="Baixar Word">{downloadingContractId === contract.id ? <Clock3 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}</button>
                                        </div>
                                        <div className="mt-3 flex items-center justify-between gap-3 border-t border-gray-200/70 pt-3"><p className="min-w-0 truncate text-[11px] text-gray-400">{formatDate(contract.createdAt, true)} · {contract.createdByName}</p><button type="button" onClick={() => openContract(contract)} className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-primary shadow-sm ring-1 ring-gray-200 transition hover:bg-primary hover:text-white">Reabrir dados</button></div>
                                    </article>
                                ))}
                            </div>
                        ) : <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">Nenhum contrato gerado para este cliente.</p>}
                    </section>

                    <section>
                        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900"><UsersRound size={17} className="text-primary" />Atendimento</h3>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <DetailItem icon={<UserRound size={17} />} label="Responsável" value={client.responsavel} />
                            <DetailItem icon={<UserRound size={17} />} label="Corretor" value={client.corretor} />
                            <DetailItem icon={<Building2 size={17} />} label="Agência" value={client.agencia} />
                            <DetailItem icon={<Clock3 size={17} />} label="Última alteração" value={client.ultimaAtualizacao ? formatDate(client.ultimaAtualizacao, true) : 'Não informada'} />
                        </div>
                    </section>

                    {!isAssistant && (
                        <section>
                            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900"><Banknote size={17} className="text-primary" />Financeiro</h3>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <DetailItem icon={<Banknote size={17} />} label="Valor financiado" value={formatCurrency(client.valorFinanciado)} />
                                <DetailItem icon={<FileText size={17} />} label="Modalidade" value={client.modalidade} />
                                <DetailItem icon={<CheckCircle2 size={17} />} label="Remuneração" value={client.remuneracaoPaga ? 'Paga' : 'Pendente'} />
                                <DetailItem icon={<CheckCircle2 size={17} />} label="Comissão" value={!client.venda ? 'Não se aplica' : client.comissaoPaga ? 'Paga' : 'Pendente'} />
                            </div>
                            {commission && <div className="mt-3 space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
                                <h4 className="text-sm font-bold text-primary">Comissão da venda</h4>
                                <dl className="space-y-2 text-sm">
                                    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1"><dt className="text-gray-500">Comissão bruta</dt><dd className="font-semibold tabular-nums text-gray-800">{formatClientCommission(commission.gross)}</dd></div>
                                    {commission.discounts.map((discount, index) => <div key={`${index}-${discount.descricao}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1"><dt className="min-w-0 text-gray-500 [overflow-wrap:anywhere]">{discount.descricao}</dt><dd className="font-medium tabular-nums text-gray-700">− {formatClientCommission(discount.valor)}</dd></div>)}
                                    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1"><dt className="text-gray-500">Total de descontos</dt><dd className="font-semibold tabular-nums text-gray-800">{formatClientCommission(commission.discountTotal)}</dd></div>
                                    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-primary/15 pt-3 text-primary"><dt className="font-semibold">Comissão líquida estimada</dt><dd className="font-bold tabular-nums [overflow-wrap:anywhere]">{commission.requiresReview ? 'Revisar valores' : formatClientCommission(commission.net)}</dd></div>
                                </dl>
                                {commission.requiresReview && <p role="alert" className="text-xs font-medium text-amber-700">Os descontos superam a comissão bruta. Revise os valores no cadastro.</p>}
                            </div>}
                        </section>
                    )}

                    <section>
                        <div className="mb-3 flex items-center justify-between gap-3">
                            <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900"><Calculator size={17} className="text-primary" />Simulações habitacionais</h3>
                            {simulations.length > 0 && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{simulations.length}</span>}
                        </div>
                        {isLoadingSimulations ? (
                            <div className="space-y-3">{[1, 2].map(item => <div key={item} className="h-24 animate-pulse rounded-xl bg-gray-100" />)}</div>
                        ) : simulations.length ? (
                            <div className="space-y-3">
                                {simulations.map(simulation => {
                                    const program = productName(simulation, ' - ');
                                    const canDelete = user?.role === 'ADM' || simulation.createdById === user?.id;
                                    return (
                                        <article key={simulation.id} className="rounded-xl border border-gray-100 bg-gray-50/70 p-4">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${simulation.bank === 'CAIXA' ? 'bg-blue-50 text-blue-700' : 'bg-red-50 text-red-700'}`}>{simulation.bank}</span><span className="text-xs font-semibold text-gray-600">{program} · {simulation.system}</span></div>
                                                    <p className="mt-2 text-base font-bold text-gray-900">{formatCurrency(simulation.financed)}</p>
                                                    <p className="mt-0.5 text-xs font-semibold text-primary">Parcela estimada {formatCurrency(simulation.firstInstallment)}</p>
                                                    <p className="mt-1 text-xs text-gray-500">Imóvel {formatCurrency(simulation.propertyValue)} · {simulation.term} meses</p>
                                                </div>
                                                {canDelete && <button type="button" disabled={deletingSimulationId === simulation.id} onClick={() => setSimulationPendingDelete(simulation)} className="rounded-lg p-2 text-gray-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40" title="Excluir simulação"><Trash2 size={16} /></button>}
                                            </div>
                                            <div className="mt-3 flex items-center justify-between gap-3 border-t border-gray-200/70 pt-3">
                                                <p className="min-w-0 truncate text-[11px] text-gray-400">{formatDate(simulation.createdAt, true)} · {simulation.createdByName}</p>
                                                <button type="button" onClick={() => openSimulation(simulation)} className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-primary shadow-sm ring-1 ring-gray-200 transition hover:bg-primary hover:text-white">Reabrir</button>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        ) : (
                            <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">Nenhuma simulação vinculada a este cliente.</p>
                        )}
                    </section>

                    <section>
                        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900"><FileText size={17} className="text-primary" />Observações</h3>
                        <div className="min-h-20 whitespace-pre-wrap rounded-xl border border-gray-100 bg-gray-50 p-4 text-sm leading-6 text-gray-600">
                            {client.observacoes || 'Nenhuma observação registrada.'}
                        </div>
                    </section>

                    <section>
                        <ClientTasks key={client.id} clientId={client.id} clientName={client.nome} />
                        <h3 className="mb-3 mt-5 flex items-center gap-2 text-sm font-bold text-gray-900"><History size={17} className="text-primary" />Histórico recente</h3>
                        {isLoadingHistory ? (
                            <div className="space-y-3">{[1, 2, 3].map(item => <div key={item} className="h-14 animate-pulse rounded-xl bg-gray-100" />)}</div>
                        ) : activities.length ? (
                            <div className="space-y-1">
                                {activities.map((activity, index) => (
                                    <div key={activity.id} className="relative flex gap-3 pb-4">
                                        {index < activities.length - 1 && <span className="absolute left-[7px] top-5 h-full w-px bg-gray-200" />}
                                        <span className="relative mt-1.5 h-3.5 w-3.5 shrink-0 rounded-full border-2 border-white bg-primary ring-1 ring-primary/30" />
                                        <div className="min-w-0">
                                            <p className="text-sm font-medium text-gray-800">{actionDescription(activity)}</p>
                                            <p className="mt-0.5 text-xs text-gray-400">{formatDate(activity.createdAt, true)} · {activity.userName}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">Nenhuma atividade registrada.</p>
                        )}
                    </section>
                </div>

                <footer className="border-t border-gray-100 bg-white px-5 py-4 sm:px-6">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        <button type="button" onClick={() => onDelete(client)} className="mr-auto rounded-lg p-2.5 text-red-500 hover:bg-red-50" title="Excluir cliente"><Trash2 size={18} /></button>
                        {activeTab === 'archived' && <button type="button" onClick={() => onRestore(client)} className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/10"><RotateCcw size={17} />Restaurar</button>}
                        {activeTab === 'signed' && <button type="button" onClick={() => onArchive(client)} className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-semibold text-orange-600 hover:bg-orange-50"><Archive size={17} />Arquivar</button>}
                        {activeTab === 'active' && (client.emEspera ? (
                            <button type="button" onClick={() => onResume(client)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"><PlayCircle size={17} />Retomar</button>
                        ) : (
                            <button type="button" onClick={() => onPause(client)} className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-semibold text-amber-700 hover:bg-amber-50"><PauseCircle size={17} />Em espera</button>
                        ))}
                        {activeTab === 'active' && !client.emEspera && client.status === 'Assinando Contrato' && <button type="button" onClick={() => onComplete(client)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"><CheckCircle2 size={17} />Concluir</button>}
                        <button type="button" onClick={() => onEdit(client)} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-primary/90"><FilePenLine size={17} />Editar</button>
                    </div>
                </footer>
            </aside>
            <DeleteSimulationModal
                simulation={simulationPendingDelete}
                clientName={client.nome}
                isDeleting={Boolean(deletingSimulationId)}
                onCancel={() => !deletingSimulationId && setSimulationPendingDelete(null)}
                onConfirm={removeSimulation}
            />
        </div>
    );
}
