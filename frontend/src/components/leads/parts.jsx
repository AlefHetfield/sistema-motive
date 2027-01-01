import { MessageCircle } from 'lucide-react';
import { contactChoices } from '../../utils/leadList';
import { OPEN_STAGES, STAGE_LABELS } from '../../utils/leadOptions';
import { whatsappUrl } from '../../utils/phone';
import { taskToday } from '../../utils/taskDates';
import { controlClass, formLabelClass, optionClass } from '../ui/styles';

const choiceClass = pressed => `${optionClass(pressed)} min-h-10 px-3 text-sm text-slate-900 max-lg:min-h-11`;
const fullDay = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

/** Abre a conversa no WhatsApp, em outra aba. `text`: o que já vai escrito, e `hint` diz o que é. */
export function WhatsAppLink({ lead, className = '', label = '', text = '', hint = '' }) {
  if (!lead.phone) return null;
  return <a href={whatsappUrl(lead.phone, text)} target="_blank" rel="noreferrer" aria-label={hint || `Abrir o WhatsApp de ${lead.name}`} title={hint || 'Abrir o WhatsApp'} className={className}><MessageCircle size={18} aria-hidden="true" className="shrink-0" />{label}</a>;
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
