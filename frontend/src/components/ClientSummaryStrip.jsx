import { useState } from 'react';
import { ChevronDown, ClipboardList } from 'lucide-react';
import { formatClientCommission } from '../utils/clientCommission';

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const money = value => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

function Amount({ mobile, label, value, title, muted = false, note, noteTone = 'text-gray-500' }) {
    return (
        <div className={mobile ? 'flex items-baseline justify-between gap-3' : 'flex min-w-0 items-baseline gap-1.5'} title={title}>
            <dt className="shrink-0 text-[13px] text-gray-500">{label}</dt>
            <dd className={`whitespace-nowrap text-sm font-semibold tabular-nums ${muted ? 'text-gray-500' : 'text-gray-900'}`}>
                {value}
                {note && <span className={`ml-1.5 text-xs font-normal ${noteTone}`}>({note})</span>}
            </dd>
        </div>
    );
}

/**
 * Quantos clientes a seleção tem e quanto ela soma, numa linha só (lista e Kanban).
 * `total` é quantos há na aba, para mostrar "5 de 16" quando algo está filtrando.
 */
export default function ClientSummaryStrip({
    mobile = false,
    shown,
    total,
    financing = null,
    remuneration = null,
    remunerationLabel = 'Remuneração',
    commission = null,
    onOpenCommissionReport,
}) {
    const [open, setOpen] = useState(false);
    const amounts = [
        financing !== null && { key: 'financing', label: 'Financiamento', value: money(financing) },
        remuneration !== null && { key: 'remuneration', label: remunerationLabel, value: money(remuneration), title: '0,8% do valor financiado (FGTS limitado a R$ 200 mil)' },
    ].filter(Boolean);

    if (commission) {
        // Sem nenhum valor conhecido, "R$ 0,00" pareceria "nada a receber".
        const unknown = Number(commission.total) === 0 && (commission.missingCount > 0 || commission.reviewCount > 0);
        const pending = [
            commission.reviewCount > 0 && `${commission.reviewCount} a revisar`,
            commission.missingCount > 0 && `${commission.missingCount} a informar`,
        ].filter(Boolean).join(', ');
        amounts.push({
            key: 'commission',
            label: 'Comissões a receber',
            value: unknown ? (commission.missingCount > 0 ? 'A informar' : 'A revisar') : formatClientCommission(commission.total),
            muted: unknown,
            title: `Comissões líquidas estimadas de ${plural(commission.count, 'venda ainda não paga', 'vendas ainda não pagas')}`,
            note: pending,
            noteTone: commission.reviewCount > 0 ? 'text-amber-700' : 'text-gray-500',
        });
    }

    const count = <p className="whitespace-nowrap text-sm font-semibold text-gray-900" aria-live="polite">{shown === total ? plural(total, 'cliente', 'clientes') : `${shown} de ${plural(total, 'cliente', 'clientes')}`}</p>;
    const report = commission && (
        <button
            type="button"
            onClick={onOpenCommissionReport}
            aria-label="Abrir relatório de comissões"
            disabled={!commission.count}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg text-[13px] font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent ${mobile ? 'min-h-11 px-3' : 'px-2 py-1'}`}
        >
            <ClipboardList size={14} aria-hidden="true" />{mobile ? 'Relatório de comissões' : 'Relatório'}
        </button>
    );

    if (mobile) {
        return (
            <section aria-label="Resumo da seleção" className="mb-2">
                <div className="flex min-h-11 items-center justify-between gap-3 px-1">
                    {count}
                    {amounts.length > 0 && (
                        <button type="button" className="flex min-h-11 items-center gap-1 px-1 text-sm font-semibold text-primary" aria-expanded={open} aria-controls="client-summary-content" onClick={() => setOpen(value => !value)}>
                            {open ? 'Ocultar valores' : 'Ver valores'}
                            <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                        </button>
                    )}
                </div>
                {open && (
                    <div id="client-summary-content" className="app-card rounded-xl border bg-white px-3 py-3">
                        <dl className="space-y-2">{amounts.map(({ key, ...amount }) => <Amount key={key} mobile {...amount} />)}</dl>
                        {report && <div className="-mb-1.5 mt-1 flex justify-end">{report}</div>}
                    </div>
                )}
            </section>
        );
    }

    return (
        <section aria-label="Resumo da seleção" className="flex flex-wrap items-center gap-x-6 gap-y-1.5 px-2.5 py-2.5">
            {count}
            {amounts.length > 0 && (
                <div className="ml-auto flex items-center gap-x-3">
                    <dl className="flex flex-wrap items-baseline justify-end gap-x-6 gap-y-1">{amounts.map(({ key, ...amount }) => <Amount key={key} {...amount} />)}</dl>
                    {report}
                </div>
            )}
        </section>
    );
}
