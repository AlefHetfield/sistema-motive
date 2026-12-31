import { ClipboardList } from 'lucide-react';
import { formatClientCommission } from '../../utils/clientCommission';
import { clientsText, money, plural } from '../../utils/clientFormat';

const Amount = ({ label, title, note, children }) => <div title={title} className="flex items-baseline justify-between gap-2 max-lg:w-full"><dt className="text-slate-600">{label}</dt><dd className="font-semibold tabular-nums text-slate-900">{children}{note}</dd></div>;

/**
 * A soma do que está na lista, presa embaixo da tela. Sem `totals` (assistente), só a quantidade. `onPending` mostra só as
 * vendas em que falta acertar a comissão.
 */
export default function ClientTotals({ shown, total, totals, commission, onReport, onPending }) {
  // Sem nenhum valor conhecido, "R$ 0,00" pareceria "nada a receber".
  const unknown = commission && Number(commission.total) === 0 && (commission.missingCount > 0 || commission.reviewCount > 0);
  const pending = commission ? [commission.reviewCount > 0 && `${commission.reviewCount} a revisar`, commission.missingCount > 0 && `${commission.missingCount} a informar`].filter(Boolean).join(', ') : '';
  return <section aria-label="Soma da lista" className="mobile-safe-bottom z-10 border-t border-slate-200 bg-white lg:sticky lg:bottom-0">
    <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-7 gap-y-1.5 px-4 py-2.5 text-[13px] leading-5 lg:px-7 compact:px-4">
      <p aria-live="polite" className="text-sm font-semibold text-slate-900">{shown === total ? clientsText(total) : `${shown} de ${clientsText(total)}`}</p>
      {totals && <dl className="flex flex-wrap items-baseline gap-x-7 gap-y-1 max-lg:w-full lg:ml-auto">
        <Amount label="Financiamento">{money(totals.financing)}</Amount>
        <Amount label="Remuneração" title="0,8% do valor financiado, com o FGTS limitado a R$ 200 mil">{money(totals.remuneration)}</Amount>
        {commission && <Amount label="Comissões a receber" note={pending && (onPending ? <button type="button" onClick={onPending} title="Mostrar estas vendas" className="ml-1.5 rounded font-semibold text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{pending}</button> : <span className="ml-1.5 font-normal text-slate-600">{pending}</span>)} title={`Comissões líquidas estimadas de ${plural(commission.count, 'venda', 'vendas')}, sem as já pagas`}>{unknown ? '' : formatClientCommission(commission.total)}</Amount>}
      </dl>}
      {commission && <button type="button" onClick={onReport} disabled={!commission.count} className="-my-1 flex min-h-9 items-center gap-1.5 rounded-lg px-2 font-semibold text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-50 max-lg:-mx-2 max-lg:min-h-11"><ClipboardList size={15} aria-hidden="true" />Relatório de comissões</button>}
    </div>
  </section>;
}
