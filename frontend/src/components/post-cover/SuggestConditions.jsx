import { useId, useState } from 'react';
import { maskMoney } from '../../utils/moneyInput';
import { INITIAL_FORM, money, simulate, tooOld } from '../../utils/simulatorForm';
import { suggestedConditions, suggestionForm } from '../../utils/postCoverConditions';
import Button from '../ui/Button';
import Popover from '../ui/Popover';
import { compactControlClass, formLabelClass, optionClass } from '../ui/styles';

const LINES = [{ value: 'MCMV', label: 'Minha Casa, Minha Vida' }, { value: 'SBPE', label: 'SBPE' }];

/** Entrada e parcela calculadas pelo simulador do sistema para um perfil de comprador. Nada entra na capa sem o botão. */
export default function SuggestConditions({ property, anchorRef, onClose, onUse }) {
  const id = useId();
  const [profile, setProfile] = useState({ income: '', age: '30', modality: INITIAL_FORM.modality });
  const change = key => value => setProfile(current => ({ ...current, [key]: value }));
  const form = suggestionForm(property, profile);
  const result = form.error ? null : simulate(form.form);
  const blocked = result && (tooOld(result) || result.fatal || !(result.financed > 0));
  const conditions = result && !blocked ? suggestedConditions(result) : null;
  const warning = result?.alerts.find(alert => alert.type !== 'info')?.message;
  return <Popover anchorRef={anchorRef} label="Calcular entrada e parcela" onClose={onClose} align="right" className="w-[22rem]">
    <div className="space-y-4 p-4">
      <div>
        <h3 className="text-base font-semibold text-slate-900 font-wide">Calcular pelo simulador</h3>
        <p className="mt-1 text-[13px] leading-5 text-slate-600">Imóvel de {money(property.price)}, tabela Price, no maior prazo. Diga para qual comprador é o anúncio.</p>
      </div>
      <div className="grid grid-cols-[1fr_5.5rem] gap-3">
        <div><label htmlFor={`${id}-income`} className={formLabelClass}>Renda familiar</label>
          <input id={`${id}-income`} data-autofocus type="text" inputMode="numeric" autoComplete="off" placeholder="R$ 0,00" value={profile.income ? `R$ ${profile.income}` : ''} onChange={event => { const masked = maskMoney(event.target.value.replace('R$ ', ''), 9); if (masked !== null) change('income')(masked); }} className={compactControlClass} /></div>
        <div><label htmlFor={`${id}-age`} className={formLabelClass}>Idade</label>
          <input id={`${id}-age`} type="text" inputMode="numeric" autoComplete="off" value={profile.age} onChange={event => change('age')(event.target.value.replace(/\D/g, '').slice(0, 2))} className={compactControlClass} /></div>
      </div>
      <div role="group" aria-label="Linha de crédito" className="grid grid-cols-[1fr_5.5rem] gap-2">
        {LINES.map(line => <button key={line.value} type="button" aria-pressed={profile.modality === line.value} onClick={() => change('modality')(line.value)} className={`${optionClass(profile.modality === line.value)} min-h-10 px-3 text-sm font-medium text-slate-800`}>{line.label}</button>)}
      </div>
      <div role="status" className="border-t border-slate-200 pt-3 text-sm leading-6 text-slate-700">
        {form.error || (blocked ? 'Com esses dados o simulador não encontra financiamento.' : <>
          <p>Entrada mínima de <b className="tabular-nums text-slate-900">{money(result.requiredEntry)}</b></p>
          <p>1ª parcela de <b className="tabular-nums text-slate-900">{money(result.installment.total)}</b> em {result.term} meses</p>
        </>)}
        {!form.error && warning && <p className="mt-1 text-[13px] leading-5 text-amber-700">{warning}</p>}
      </div>
      <Button disabled={!conditions} onClick={() => { onUse(conditions); onClose(); }} className="w-full">{conditions ? `Usar R$ ${conditions.entrada} e R$ ${conditions.parcelas}` : 'Usar na capa'}</Button>
      <p className="text-xs leading-5 text-slate-500">É uma simulação, arredondada para cima. Confira as condições com o banco antes de publicar.</p>
    </div>
  </Popover>;
}
