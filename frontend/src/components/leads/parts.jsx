import { useId, useRef } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { contactChoices, whatsappUrl } from '../../utils/leadList';
import { OPEN_STAGES, STAGE_LABELS } from '../../utils/leadOptions';
import { taskToday } from '../../utils/taskDates';
import Button from '../ui/Button';
import { controlClass, formLabelClass, optionClass } from '../ui/styles';
import useDialog from '../ui/useDialog';

const choiceClass = pressed => `${optionClass(pressed)} min-h-10 px-3 text-sm text-slate-900 max-lg:min-h-11`;
const fullDay = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

/** Abre a conversa no WhatsApp, em outra aba. */
export function WhatsAppLink({ lead, className = '', label = '' }) {
  if (!lead.phone) return null;
  return <a href={whatsappUrl(lead.phone)} target="_blank" rel="noreferrer" aria-label={`Abrir o WhatsApp de ${lead.name}`} title="Abrir o WhatsApp" className={className}><MessageCircle size={18} aria-hidden="true" className="shrink-0" />{label}</a>;
}

/** Até onde a pessoa já chegou: um traço por etapa. */
export function StageMark({ stage }) {
  const index = OPEN_STAGES.findIndex(item => item.value === stage);
  return <span className="flex items-center gap-2 text-[13px] leading-5 text-slate-700">
    <span aria-hidden="true" className="flex shrink-0 gap-0.5">{OPEN_STAGES.map((item, position) => <span key={item.value} className={`h-1.5 w-3 -skew-x-[20deg] ${position <= index ? 'bg-primary' : 'bg-slate-200'}`} />)}</span>{STAGE_LABELS[stage]}
  </span>;
}

export function Choices({ label, options, value, onChange }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)} className={choiceClass(value === option.value)}>{option.label}</button>)}</div>;
}
/** Várias opções ao mesmo tempo. */
export function ManyChoices({ label, options, value, onChange }) {
  const toggle = item => onChange(value.includes(item) ? value.filter(other => other !== item) : [...value, item]);
  return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{options.map(item => <button key={item} type="button" aria-pressed={value.includes(item)} onClick={() => toggle(item)} className={choiceClass(value.includes(item))}>{item}</button>)}</div>;
}

/** Quando falar de novo. `value`: o dia (o que já passou continua valendo), null para não marcar ou undefined enquanto ninguém escolheu. */
export function NextContact({ value, onChange, withToday = false, problem = '' }) {
  const today = taskToday();
  return <div>
    <p className={formLabelClass}>Próximo contato</p>
    <Choices label="Próximo contato" options={[...contactChoices(undefined, { withToday }), { value: null, label: 'Não marcar' }].map(option => ({ ...option, value: option.value ?? 'none' }))} value={value === null ? 'none' : value} onChange={next => onChange(next === 'none' ? null : next)} />
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <input type="date" aria-label="Outro dia" min={value && value < today ? value : today} value={value || ''} onChange={event => onChange(event.target.value || null)} className={`${controlClass} !w-44`} />
      <p role={problem ? 'alert' : undefined} className={`text-[13px] leading-5 ${problem ? 'font-medium text-red-700' : 'text-slate-600'}`}>{problem || (value ? fullDay.format(new Date(`${value}T12:00:00Z`)) : value === null ? 'Aparece em "Sem próximo contato marcado".' : '')}</p>
    </div>
  </div>;
}

/** Janela pequena; no celular encosta embaixo. `action`: { label, loading } do botão principal. */
export function LeadWindow({ title, children, action, busy, failure, onSubmit, onClose }) {
  const ref = useRef(null);
  const id = useId();
  useDialog(ref, { onClose, busy, escape: 'pristine' });
  return <div className="mobile-safe-overlay fixed inset-0 z-[80] flex items-end justify-center bg-gray-950/50 sm:items-center sm:p-4" role="presentation">
    <form ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} onSubmit={event => { event.preventDefault(); if (!busy) onSubmit(); }} className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
      <header className="flex shrink-0 items-center justify-between gap-3 py-2.5 pl-5 pr-3">
        <h2 id={id} className="font-wide min-w-0 truncate text-base font-semibold text-slate-900">{title}</h2>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Fechar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X size={20} aria-hidden="true" /></button>
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-5 pt-1">{children}</div>
      <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
        {failure && <p role="alert" className="w-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{failure}</p>}
        <Button variant="ghost" className="max-lg:h-11" disabled={busy} onClick={onClose}>Cancelar</Button>
        <Button type="submit" className="max-lg:h-11 max-lg:flex-1" loading={busy} loadingLabel="Salvando…">{action}</Button>
      </footer>
    </form>
  </div>;
}
