import { Check } from 'lucide-react';
import StatusSelect from './StatusSelect';
import { getStatusDefinition } from './ui/statusDefinitions';
import { daysInClientStatus } from '../utils/clientStatusAge';
import { NO_SIGNED_STAGE_LABEL, SIGNED_STAGE_PHASES, signedStageNeedsAttention } from '../utils/signedStage';

const COLUMNS = [SIGNED_STAGE_PHASES];
const EMPTY_OPTION = { status: 'Assinado', label: NO_SIGNED_STAGE_LABEL, hint: 'sem etapa' };

// Etapa de registro e garantia de um cliente assinado; "Assinado" quando ainda não tem.
export default function SignedStageSelect({ client, onChange, disabled = false, loading = false, size = 'sm' }) {
    return (
        <StatusSelect
            noun="etapa"
            phases={SIGNED_STAGE_PHASES}
            columns={COLUMNS}
            emptyOption={EMPTY_OPTION}
            currentStatus={client.etapaPosAssinatura}
            clientName={client.nome}
            onChange={stage => onChange(client, stage)}
            disabled={disabled}
            loading={loading}
            size={size}
        />
    );
}

// Há quanto tempo o assinado está na etapa; pendências (exigência, inconforme) em destaque.
export function SignedStageAge({ client, className = 'mt-1' }) {
    if (!client.etapaPosAssinatura) return null;
    const days = daysInClientStatus({ status: client.etapaPosAssinatura, statusSince: client.etapaPosAssinaturaEm });
    if (days === null) return null;
    const attention = signedStageNeedsAttention(client);
    const since = new Date(client.etapaPosAssinaturaEm).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    return (
        <p className={`${className} text-[11px] ${attention ? 'font-semibold text-amber-700' : 'text-gray-500'}`} title={`Nesta etapa desde ${since}`}>
            {days === 0 ? 'Etapa atualizada hoje' : `${days} ${days === 1 ? 'dia' : 'dias'} nesta etapa`}
        </p>
    );
}

// Passos do andamento depois da assinatura; cada etapa marca o passo em que o cliente está.
const PROGRESS_STEPS = [
    { label: 'Assinatura', stages: [] },
    { label: 'Registro', stages: ['Em Registro', 'Exigência'] },
    { label: 'Garantia', stages: ['Garantia Enviada', 'Garantia Inconforme'] },
    { label: 'Conforme', stages: ['Garantia Conforme'] },
];

const CURRENT_TONES = {
    amber: { node: 'border-amber-500 bg-amber-50 text-amber-600 ring-4 ring-amber-100', text: 'text-amber-700' },
    red: { node: 'border-red-500 bg-red-50 text-red-600 ring-4 ring-red-100', text: 'text-red-700' },
    default: { node: 'border-primary bg-white text-primary ring-4 ring-primary/10', text: 'text-primary' },
};

function stepState(index, stage) {
    if (stage === 'Garantia Conforme') return 'done';
    const currentIndex = stage ? PROGRESS_STEPS.findIndex(step => step.stages.includes(stage)) : 0;
    if (index < currentIndex || index === 0) return 'done';
    return index === currentIndex ? 'current' : 'upcoming';
}

// Linha do tempo compacta: assinatura → registro → garantia → conforme.
export function SignedStageProgress({ stage, signedOn = null, className = '' }) {
    const { icon: StageIcon, tone } = getStatusDefinition(stage || 'Assinado');
    const currentTone = CURRENT_TONES[tone] || CURRENT_TONES.default;
    return (
        <ol aria-label="Andamento do registro e da garantia" className={`grid grid-cols-4 ${className}`}>
            {PROGRESS_STEPS.map((step, index) => {
                const state = stepState(index, stage);
                const nextState = index < PROGRESS_STEPS.length - 1 ? stepState(index + 1, stage) : null;
                const detail = state === 'current' ? stage : index === 0 ? signedOn : state === 'done' ? 'Concluído' : null;
                return (
                    <li key={step.label} className="relative flex min-w-0 flex-col items-center text-center">
                        {nextState && <span aria-hidden="true" className={`absolute left-1/2 top-3.5 h-0.5 w-full ${nextState === 'upcoming' ? 'bg-gray-200' : 'bg-emerald-400'}`} />}
                        <span
                            aria-hidden="true"
                            className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold ${
                                state === 'done' ? 'border-emerald-500 bg-emerald-500 text-white'
                                    : state === 'current' ? currentTone.node
                                        : 'border-gray-200 bg-white text-gray-400'}`}
                        >
                            {state === 'done' ? <Check size={14} strokeWidth={3} /> : state === 'current' ? <StageIcon size={14} /> : index + 1}
                        </span>
                        <span className={`mt-1.5 text-xs font-semibold ${state === 'upcoming' ? 'text-gray-400' : 'text-gray-800'}`}>{step.label}</span>
                        <span className={`mt-0.5 max-w-full truncate px-1 text-[11px] leading-4 ${state === 'current' ? `font-semibold ${currentTone.text}` : 'text-gray-400'}`}>
                            {detail || '\u00a0'}
                        </span>
                        <span className="sr-only">{state === 'done' ? 'concluído' : state === 'current' ? 'etapa atual' : 'a fazer'}</span>
                    </li>
                );
            })}
        </ol>
    );
}
