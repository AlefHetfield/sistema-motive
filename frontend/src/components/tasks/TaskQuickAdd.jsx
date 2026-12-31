import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Plus, X } from 'lucide-react';
import FancySelect from '../FancySelect';
import Popover from '../ui/Popover';
import { dayTitle, readQuickTask } from '../../utils/taskBoard';
import DayPicker from './DayPicker';

/**
 * Nova tarefa numa linha: "Ligar para o cartório amanhã" já cria com o dia. O dia lido no texto aparece ao lado e pode
 * ser trocado ou tirado. `start`: { day, person, focus } com que o campo abre; trocar a `key` recomeça.
 * `onCreate({ title, dueDate, assigneeId })` devolve true quando a tarefa foi criada.
 */
export default function TaskQuickAdd({ today, days, people = [], start = {}, placeholder, label, disabled = false, onCreate }) {
  const [text, setText] = useState('');
  const [day, setDay] = useState(start.day || '');
  const [person, setPerson] = useState(start.person || '');
  // O trecho que a pessoa disse que não é data.
  const [ignored, setIgnored] = useState('');
  const [saving, setSaving] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const inputRef = useRef(null);
  const dayRef = useRef(null);
  const shouldFocus = start.focus;
  useEffect(() => { if (shouldFocus) inputRef.current?.focus({ preventScroll: true }); }, [shouldFocus]);

  const read = readQuickTask(text, today);
  const recognized = read.date && read.words !== ignored;
  const title = recognized ? read.title : text.trim();
  const chosen = day || (recognized ? (read.date === today ? 'today' : read.date) : '');
  const chosenTitle = days.some(item => item.key === chosen) ? dayTitle(chosen, today) : chosen && chosen.split('-').reverse().join('/');

  const clearDay = () => { setDay(''); setIgnored(read.words); inputRef.current?.focus(); };
  const submit = async event => {
    event.preventDefault();
    if (!title || saving || disabled) return;
    setSaving(true);
    const created = await onCreate({ title, dueDate: chosen === 'today' ? today : chosen, assigneeId: person });
    setSaving(false);
    if (created) { setText(''); setIgnored(''); setDay(start.day || ''); setPerson(start.person || ''); inputRef.current?.focus({ preventScroll: true }); }
  };

  return <form onSubmit={submit} className="task-quick-add flex flex-wrap items-center rounded-xl bg-white transition-shadow has-[input[maxlength]:focus]:ring-2 has-[input[maxlength]:focus]:ring-primary">
    <span className="flex min-w-0 flex-1 basis-48 items-center gap-2.5 pl-3">
      <Plus size={18} aria-hidden="true" className="shrink-0 text-primary" />
      <input ref={inputRef} readOnly={saving} maxLength={250} value={text} onChange={event => setText(event.target.value)} placeholder={placeholder} aria-label={label} className="h-11 min-w-0 flex-1 border-0 text-ellipsis bg-transparent p-0 text-[15px] text-slate-900 outline-none focus:ring-0 placeholder:text-slate-500" />
    </span>
    <span className={`flex items-center gap-1 px-1.5 max-lg:w-full max-lg:border-t max-lg:border-slate-100 max-lg:py-1 ${text ? '' : 'max-lg:hidden'}`}>
      <span className={`inline-flex items-center rounded-lg ${chosen ? 'bg-primary/10 text-primary' : 'text-slate-600'}`}>
        <button ref={dayRef} type="button" aria-haspopup="dialog" aria-expanded={choosing} aria-label={`Dia da nova tarefa: ${chosen ? chosenTitle : 'sem prazo'}`} onClick={() => setChoosing(value => !value)} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-semibold transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><CalendarDays size={15} aria-hidden="true" />{chosen ? chosenTitle : 'Sem prazo'}</button>
        {chosen && <button type="button" aria-label="Deixar sem prazo" onClick={clearDay} className="flex h-9 w-8 items-center justify-center rounded-lg transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X size={14} aria-hidden="true" /></button>}
      </span>
      {choosing && <Popover anchorRef={dayRef} label="Dia da nova tarefa" onClose={() => setChoosing(false)} className="w-80 p-3">
        <DayPicker days={days} value={chosen} onPick={value => { setDay(value); setChoosing(false); inputRef.current?.focus(); }} dateLabel="Outra data para a nova tarefa" />
      </Popover>}
      {people.length > 1 && <FancySelect className="w-36 max-lg:min-w-0 max-lg:flex-1 xl:w-44" size="compact" ariaLabel="Responsável pela nova tarefa" value={person} onChange={setPerson} options={people} />}
      <button disabled={!title || saving || disabled} className={`ml-auto h-9 shrink-0 rounded-lg px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${!title || saving || disabled ? 'bg-slate-200 text-slate-600' : 'bg-primary text-white hover:bg-primary-hover'}`}>{saving ? 'Adicionando…' : 'Adicionar'}</button>
    </span>
  </form>;
}
