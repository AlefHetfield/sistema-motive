import { useId, useRef, useState } from 'react';
import { SBPE_RATES } from '../../utils/housingSimulator';
import { maskMoney } from '../../utils/moneyInput';
import { money, moneyField, parseCurrency, rate, yearsText } from '../../utils/simulatorForm';
import { controlClass, optionClass } from '../ui/styles';

const TERMS = [240, 300, 360, 420];
const RELATIONSHIPS = [
  { value: 'none', label: 'Sem relacionamento' },
  { value: 'b1', label: 'Bonificação 1' },
  { value: 'b2', label: 'Bonificação 2 / Plus' },
];
const noteClass = 'mt-1.5 text-[13px] leading-[1.125rem]';

function Group({ label, optional = false, children }) {
  const id = useId();
  return <div role="group" aria-labelledby={id}>
    <p id={id} className="mb-1.5 text-[13px] font-medium text-slate-700">{label}{optional && <span className="ml-1.5 font-normal text-slate-500">opcional</span>}</p>
    {children}
  </div>;
}

function MoneyInput({ id, label, value, onType, onClear, note, error, attention = false }) {
  return <div>
    <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-slate-700">{label}<span className="ml-1.5 font-normal text-slate-500">opcional</span></label>
    <div className="relative">
      <span aria-hidden="true" className="absolute inset-y-0 left-3.5 flex items-center text-sm text-slate-500">R$</span>
      <input id={id} inputMode="numeric" autoComplete="off" value={value} aria-invalid={error ? true : undefined} aria-describedby={`${id}-note`} className={`${controlClass} pl-10 font-semibold tabular-nums ${error ? '!border-red-400' : ''}`}
        onChange={event => onType(maskMoney(event.target.value, 13) ?? value)} onBlur={() => { if (value && !moneyField(value)) onClear(); }} />
    </div>
    <p id={`${id}-note`} role={error ? 'alert' : undefined} className={`${noteClass} ${error ? 'font-medium text-red-700' : attention ? 'font-medium text-amber-700' : 'text-slate-500'}`}>{error || note}</p>
  </div>;
}

const Choice = ({ selected, className = '', children, ...props }) => <button type="button" aria-pressed={selected} className={`${optionClass(selected)} ${selected ? 'text-primary' : 'text-slate-800'} ${className}`} {...props}>{children}</button>;

function systemNote(result, ready) {
  if (!ready || result.fatal || !(result.financed > 0)) return `até ${result.quotaLimit}%`;
  return money(result.installment.total);
}

function TermChoice({ value, maxTerm, onChoose, onType }) {
  const [custom, setCustom] = useState(false);
  const inputRef = useRef(null);
  const term = Number(value) || 0;
  const typed = custom || (term > 0 && !TERMS.includes(term));
  const choose = next => { setCustom(false); onChoose(next); };
  return <Group label="Prazo em meses">
    <div className="grid grid-cols-3 gap-1.5">
      <Choice selected={!typed && !term} className="h-10 text-center text-sm font-semibold" onClick={() => choose('')}>Máximo</Choice>
      {TERMS.map(option => <Choice key={option} selected={!typed && term === option} disabled={option > maxTerm} title={option > maxTerm ? `O prazo máximo aqui é de ${maxTerm} meses` : yearsText(option)} className="h-10 text-center text-sm font-semibold tabular-nums" onClick={() => choose(String(option))}>{option}</Choice>)}
      <Choice selected={typed} className="h-10 text-center text-sm font-semibold" onClick={() => { setCustom(true); window.requestAnimationFrame(() => inputRef.current?.focus()); }}>Outro</Choice>
    </div>
    {typed && <input ref={inputRef} id="sim-term" aria-label="Prazo em meses" inputMode="numeric" autoComplete="off" value={value} className={`${controlClass} mt-1.5 tabular-nums`} onChange={event => onType(event.target.value.replace(/\D/g, '').slice(0, 3))} />}
    <p className={`${noteClass} text-slate-500`}>{maxTerm > 0 ? `O máximo é ${maxTerm} meses (${yearsText(maxTerm)}).` : 'A idade não permite financiar.'}</p>
  </Group>;
}

/** O que dá para negociar: entrada, sistema, prazo, parcela e relacionamento com o banco. */
export default function Adjustments({ form, result, tools, fieldError, onChange }) {
  const wanted = parseCurrency(form.downPayment);
  const possible = result && !result.fatal;
  const gap = possible && wanted > 0 ? tools.entry - wanted : 0;
  const entryNote = !possible ? 'Vazia, vale a menor entrada possível.' : gap > .01 ? `Faltam ${money(gap)}: a menor é ${money(tools.entry)}.` : wanted ? `A menor é ${money(tools.entry)}.` : 'Vazia, vale a menor entrada possível.';
  const { SAC, PRICE } = tools.systems;
  return <section aria-label="Ajustes do financiamento" className="adjustments">
    <MoneyInput id="sim-down-payment" label="Entrada" value={form.downPayment} error={fieldError('downPayment')} note={entryNote} attention={gap > .01} onType={downPayment => onChange({ downPayment }, { typing: true })} onClear={() => onChange({ downPayment: '' })} />
    <Group label="Sistema">
      <div className="grid grid-cols-2 gap-1.5">
        {[['SAC', SAC, 'cai todo mês'], ['PRICE', PRICE, 'quase fixa']].map(([system, option, text]) => <Choice key={system} selected={form.system === system} aria-label={system} aria-describedby={`system-${system}`} className="px-2.5 py-2 xl:px-3" onClick={() => onChange({ system })}>
          <span className="block text-sm font-semibold">{system}</span>
          <span id={`system-${system}`} className="block text-[13px] leading-[1.125rem] tabular-nums text-slate-600">{systemNote(option, possible)}<span className="block whitespace-nowrap text-xs leading-[1.125rem] xl:text-[13px]">{text}</span></span>
        </Choice>)}
      </div>
    </Group>
    <TermChoice value={form.term} maxTerm={tools.termLimit} onChoose={term => onChange({ term })} onType={term => onChange({ term }, { typing: true })} />
    <MoneyInput id="sim-target-installment" label="Parcela desejada" value={form.targetInstallment} note="Limita o financiamento a esta parcela." onType={targetInstallment => onChange({ targetInstallment }, { typing: true })} onClear={() => onChange({ targetInstallment: '' })} />
    {form.bank === 'CAIXA' && !['MCMV', 'PROCOTISTA'].includes(form.modality) && <Group label="Relacionamento com a CAIXA">
      <div className="grid gap-1.5">
        {RELATIONSHIPS.map(option => <Choice key={option.value} selected={form.relationship === option.value} className="flex min-h-10 items-center justify-between gap-2 px-3 text-sm font-medium max-lg:min-h-11" onClick={() => onChange({ relationship: option.value })}>
          {option.label}<span className="font-normal tabular-nums text-slate-600">{rate(SBPE_RATES[option.value].effective)}</span>
        </Choice>)}
      </div>
    </Group>}
  </section>;
}
