import { Check } from 'lucide-react';
import { PAYMENTS } from '../../utils/clientFormat';
import { paymentText } from '../../utils/clientList';

/** "Paga" ou "a receber": um clique troca. Sem venda não há comissão. `amount`: mostra também o valor. */
export default function PaymentToggle({ client, field, onToggle, large = false, amount = false }) {
  const label = PAYMENTS[field];
  const paid = client[field] === true;
  if (field === 'comissaoPaga' && !client.venda) return <span className={`text-[13px] text-slate-500 ${large ? 'flex min-h-11 items-center px-3' : 'min-h-7 px-1.5 leading-7'}`}>Sem comissão</span>;
  const value = amount ? paymentText(client, field) : '';
  return <button type="button" role="switch" aria-checked={paid} aria-label={`${label} de ${client.nome} paga${value && `, ${value}`}`} title={paid ? `${label} paga. Clique para marcar como a receber.` : `${label} a receber. Clique para marcar como paga.`} onClick={() => onToggle(client, field, !paid)}
    className={`group/pay inline-flex min-w-0 items-center gap-2 rounded-lg text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${large ? 'min-h-11 px-3 hover:bg-slate-100' : 'min-h-7 px-1.5 hover:bg-slate-200/60'} ${paid ? 'text-slate-600' : 'font-semibold text-slate-900'}`}>
    <span aria-hidden="true" className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded ${paid ? 'bg-primary text-white' : 'border-[1.5px] border-slate-400 bg-white text-transparent group-hover/pay:border-primary'}`}><Check size={13} strokeWidth={3} /></span>
    <span className="truncate">{label}{large && (paid ? ' paga' : ' a receber')}{value && <span className={`ml-1.5 tabular-nums ${/^a /.test(value) && !paid ? 'text-amber-700' : 'font-normal text-slate-600'}`}>{value}</span>}</span>
  </button>;
}
