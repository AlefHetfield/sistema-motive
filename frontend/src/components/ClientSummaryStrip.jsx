import { useState } from 'react';
import { Building, ChevronDown, ChevronRight, ClipboardList, LockKeyhole, Percent, User } from 'lucide-react';
import { formatClientCommission } from '../utils/clientCommission';

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const money = (value, compact = false) => new Intl.NumberFormat('pt-BR', compact
    ? { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 }
    : { style: 'currency', currency: 'BRL' }).format(value);

// Classes literais para o Tailwind gerar as variações usadas.
const METRIC_COLUMNS = { 1: 'sm:grid-cols-1 2xl:flex-[1]', 2: 'sm:grid-cols-2 2xl:flex-[2]', 3: 'sm:grid-cols-3 2xl:flex-[3]', 4: 'sm:grid-cols-4 2xl:flex-[4]' };

function Metric({ icon, label, tone = 'text-gray-500', value, valueClass = 'text-gray-900', title, notes = [], action, actionBelow = false }) {
    const Icon = icon;
    return (
        <div className="min-w-0 bg-white px-3 py-3 sm:px-4">
            <dt className={`flex items-start gap-1.5 text-[11px] font-semibold uppercase leading-4 tracking-wide sm:items-center ${tone}`}>
                <Icon size={13} className="mt-px shrink-0 sm:mt-0" aria-hidden="true" />
                <span className="min-w-0 sm:truncate">{label}</span>
                {!actionBelow && action && <span className="ml-auto shrink-0">{action}</span>}
            </dt>
            <dd className={`mt-1 truncate text-lg font-bold tabular-nums leading-6 ${valueClass}`} title={title}>{value}</dd>
            {notes.filter(Boolean).map(note => (
                <dd key={note.text} className={`mt-0.5 truncate text-xs ${note.tone || 'text-gray-500'}`}>{note.text}</dd>
            ))}
            {actionBelow && action && <dd className="-ml-1.5 mt-1.5">{action}</dd>}
        </div>
    );
}

function QuickFilter({ item, pressed, onToggle }) {
    const Icon = item.icon;
    const disabled = !item.count && !pressed;
    return (
        <button
            type="button"
            aria-pressed={pressed}
            disabled={disabled}
            onClick={() => onToggle(pressed ? '' : item.key)}
            title={pressed ? 'Mostrar todos os clientes' : item.title}
            className={`group flex min-w-0 flex-col items-start px-3 py-3 text-left sm:px-4 transition-colors focus-visible:relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${pressed ? 'bg-amber-50 ring-1 ring-inset ring-amber-300' : 'bg-white hover:bg-slate-50'} disabled:cursor-default disabled:hover:bg-white`}
        >
            <span className={`flex max-w-full items-start gap-1.5 text-[11px] font-semibold uppercase leading-4 tracking-wide sm:items-center ${pressed ? 'text-amber-800' : disabled ? 'text-gray-400' : item.tone}`}>
                <Icon size={13} className="mt-px shrink-0 sm:mt-0" aria-hidden="true" />
                <span className="min-w-0 sm:truncate">{item.label}</span>
            </span>
            <span className={`mt-1 flex items-center gap-1.5 text-lg font-bold tabular-nums leading-6 ${disabled ? 'text-gray-400' : 'text-gray-900'}`}>
                {item.count}
                {pressed
                    ? <span className="text-xs font-semibold text-amber-700">· filtrando</span>
                    : !disabled && <ChevronRight size={15} className="text-gray-300 transition-colors group-hover:text-gray-500" aria-hidden="true" />}
            </span>
            {item.note && <span className="mt-0.5 max-w-full text-xs leading-4 sm:truncate font-normal normal-case tracking-normal text-gray-500">{item.note}</span>}
        </button>
    );
}

/**
 * Resumo único da seleção (lista e Kanban): números da seleção atual e, nos ativos,
 * atalhos que filtram a lista (aguardando ação, parados, em espera).
 */
export default function ClientSummaryStrip({
    mobile = false,
    total,
    financing = null,
    remuneration = null,
    remunerationLabel = 'Remuneração',
    commission = null,
    onOpenCommissionReport,
    quickFilters = null,
    activeQuickFilter = '',
    onQuickFilterChange,
}) {
    const [open, setOpen] = useState(false);
    const metrics = [
        { key: 'total', icon: User, label: 'Clientes', value: total },
        financing !== null && { key: 'financing', icon: Building, label: 'Financiamento', tone: 'text-blue-700', value: money(financing, mobile), title: money(financing) },
        remuneration !== null && { key: 'remuneration', icon: Percent, label: remunerationLabel, tone: 'text-purple-700', value: money(remuneration, mobile), title: `${money(remuneration)} · 0,8% do valor financiado (FGTS limitado a R$ 200 mil)` },
    ].filter(Boolean);

    if (commission) {
        // Sem nenhum valor conhecido, "R$ 0,00" pareceria "nada a receber".
        const unknown = Number(commission.total) === 0 && (commission.missingCount > 0 || commission.reviewCount > 0);
        metrics.push({
            key: 'commission',
            icon: LockKeyhole,
            label: 'Comissões a receber',
            tone: 'text-primary',
            value: unknown ? (commission.missingCount > 0 ? 'A informar' : 'A revisar') : formatClientCommission(commission.total),
            valueClass: unknown ? 'text-gray-500' : 'text-primary',
            title: 'Comissões líquidas estimadas das vendas ainda não pagas',
            notes: [
                { text: `${plural(commission.count, 'venda', 'vendas')}${commission.missingCount ? ` · ${commission.missingCount} a informar` : ''}` },
                commission.reviewCount > 0 && { text: `Total parcial · ${commission.reviewCount} a revisar`, tone: 'font-semibold text-amber-700' },
            ],
            // No celular o título quebra em duas linhas; o botão vai para baixo do valor.
            actionBelow: mobile,
            action: (
                <button
                    type="button"
                    onClick={onOpenCommissionReport}
                    disabled={!commission.count}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                    aria-label="Abrir relatório de comissões"
                >
                    <ClipboardList size={13} aria-hidden="true" />Relatório
                </button>
            ),
        });
    }

    const content = (
        <div className="flex flex-col gap-px bg-slate-100 2xl:flex-row">
            <dl className={`grid grid-cols-2 gap-px bg-slate-100 ${METRIC_COLUMNS[metrics.length]}`}>
                {metrics.map(({ key, ...metric }) => <Metric key={key} {...metric} />)}
            </dl>
            {quickFilters && (
                <div role="group" aria-label="Filtrar clientes que precisam de atenção" className="grid grid-cols-3 gap-px bg-slate-100 2xl:flex-[3]">
                    {quickFilters.map(item => <QuickFilter key={item.key} item={item} pressed={activeQuickFilter === item.key} onToggle={onQuickFilterChange} />)}
                </div>
            )}
        </div>
    );

    return (
        <section aria-label="Resumo da seleção" className="app-card mb-3 overflow-clip rounded-2xl border bg-white sm:mb-5">
            {mobile ? (
                <>
                    <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left" aria-expanded={open} aria-controls="client-summary-content" onClick={() => setOpen(value => !value)}>
                        <span className="text-sm font-semibold text-gray-900">Resumo <span className="ml-1 font-normal text-gray-500">· {plural(total, 'cliente', 'clientes')}{activeQuickFilter && ' · filtrando'}</span></span>
                        <ChevronDown size={17} className={`text-primary transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </button>
                    {open && <div id="client-summary-content" className="border-t border-slate-100">{content}</div>}
                </>
            ) : content}
        </section>
    );
}
