import { useId, useRef } from 'react';
import { LockKeyhole, Plus, Trash2 } from 'lucide-react';
import { formatClientCommission } from '../../utils/clientCommission';
import { maskMoney } from '../../utils/moneyInput';
import { controlClass, formLabelClass } from '../ui/styles';

const Line = ({ label, children, strong = false }) => <div className={`flex flex-wrap justify-between gap-x-3 ${strong ? 'border-t border-slate-200 pt-2 font-semibold text-slate-900' : 'text-slate-600'}`}><span className="min-w-0 [overflow-wrap:anywhere]">{label}</span><span className="tabular-nums">{children}</span></div>;

function Discount({ id, title, note, checked, onChange }) {
  return <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
    <input id={id} type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} className="h-4 w-4 accent-primary" />
    <span>{title}<span className="block text-xs font-normal text-slate-600">{note}</span></span>
  </label>;
}

/** Comissão da venda, só para o administrador: valor bruto, descontos fixos, outros descontos e o líquido na hora. */
export default function CommissionFields({ form, breakdown, errors, onChange, onErrors }) {
  const base = useId();
  const nextKey = useRef(0);
  const addRef = useRef(null);
  const discounts = form.descontosComissao;
  const setDiscounts = list => onChange({ descontosComissao: list });
  const add = () => {
    const key = `n${nextKey.current++}`;
    setDiscounts([...discounts, { key, descricao: '', valor: '' }]);
    requestAnimationFrame(() => document.getElementById(`${base}-${key}-descricao`)?.focus());
  };
  const update = (key, field, value) => {
    const shown = field === 'valor' ? maskMoney(value, 15) : value;
    if (shown === null) return;
    setDiscounts(discounts.map(item => (item.key === key ? { ...item, [field]: shown } : item)));
    onErrors({ ...errors, [key]: { ...errors[key], [field]: undefined } });
  };
  const remove = key => {
    setDiscounts(discounts.filter(item => item.key !== key));
    onErrors(Object.fromEntries(Object.entries(errors).filter(([known]) => known !== key)));
    addRef.current?.focus();
  };
  const review = breakdown.requiresReview;
  return <section aria-label="Comissão administrativa" className="space-y-4 rounded-lg bg-slate-50 p-4">
    <div>
      <label htmlFor="comissaoEstimada" className={`${formLabelClass} flex items-center justify-between gap-2`}>Comissão bruta (R$)<span className="inline-flex items-center gap-1 text-xs font-normal text-slate-600"><LockKeyhole size={12} aria-hidden="true" />Só administradores veem</span></label>
      <input id="comissaoEstimada" inputMode="numeric" placeholder="0,00" value={form.comissaoEstimada} onChange={event => { const value = maskMoney(event.target.value, 15); if (value !== null) onChange({ comissaoEstimada: value }); }} aria-invalid={review} aria-describedby={review ? 'commission-review-error' : undefined} className={`${controlClass} font-semibold`} />
    </div>
    <div className="grid gap-x-4 sm:grid-cols-2">
      <Discount id="visitaDiego" title="Visita Diego" note="Desconto de R$ 1.000,00" checked={form.visitaDiego} onChange={visitaDiego => onChange({ visitaDiego })} />
      <Discount id="reservaAnuncios" title="Reserva Anúncios" note="Desconto de R$ 500,00" checked={form.reservaAnuncios} onChange={reservaAnuncios => onChange({ reservaAnuncios })} />
    </div>
    <div className="space-y-2">
      {discounts.map((discount, index) => {
        const problems = errors[discount.key] || {};
        const field = name => `${base}-${discount.key}-${name}`;
        const input = (name, label, placeholder, more) => <div>
          <input id={field(name)} data-field={`${discount.key}-${name}`} aria-label={label} placeholder={placeholder} value={discount[name]} onChange={event => update(discount.key, name, event.target.value)} aria-invalid={Boolean(problems[name])} aria-describedby={problems[name] ? `${field(name)}-error` : undefined} className={controlClass} {...more} />
          {problems[name] && <p id={`${field(name)}-error`} role="alert" className="mt-1 text-xs text-red-600">{problems[name]}</p>}
        </div>;
        return <div key={discount.key} data-discount-row className="grid grid-cols-[minmax(0,1fr)_8.5rem_2.75rem] items-start gap-2">
          {input('descricao', `Descrição do desconto ${index + 1}`, 'Ex.: ajuste comercial', { maxLength: 100 })}
          {input('valor', `Valor do desconto ${index + 1} (R$)`, '0,00', { inputMode: 'numeric' })}
          <button type="button" onClick={() => remove(discount.key)} aria-label={`Remover desconto ${index + 1}`} className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Trash2 size={16} aria-hidden="true" /></button>
        </div>;
      })}
      <button ref={addRef} type="button" onClick={add} disabled={discounts.length >= 100} className="-ml-2 flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"><Plus size={15} aria-hidden="true" />Adicionar desconto</button>
    </div>
    <div aria-label="Cálculo da comissão" aria-live="polite" className="space-y-1.5 text-sm">
      <Line label="Comissão bruta">{formatClientCommission(breakdown.gross)}</Line>
      {breakdown.discounts.map((discount, index) => <Line key={`${index}-${discount.descricao}`} label={discount.descricao}>− {formatClientCommission(discount.valor)}</Line>)}
      <Line label="Comissão líquida estimada" strong><strong data-net className={`text-base font-semibold ${review ? 'text-red-600' : 'text-primary'}`}>{formatClientCommission(breakdown.net)}</strong></Line>
    </div>
    {review && <p id="commission-review-error" role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Os descontos passam da comissão bruta em {formatClientCommission(breakdown.excess)}. Revise os valores antes de salvar.</p>}
  </section>;
}
