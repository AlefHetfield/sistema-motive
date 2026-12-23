import { useState } from 'react';
import { Plus } from 'lucide-react';
import FancySelect from '../FancySelect';
import { addTaskDays, taskToday } from '../../utils/taskDates';

const chip = pressed => `min-h-10 rounded-lg border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${pressed ? 'border-primary bg-primary/10 text-primary' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`;

/**
 * Criação rápida: só o título é obrigatório. Ao digitar, aparecem prazo e (para quem gerencia) responsável.
 * `onCreate({ title, dueDate, assigneeId })` devolve true quando a tarefa foi criada.
 */
export default function TaskQuickAdd({ placeholder, label, dateLabel = 'Prazo', people = [], defaultPerson = '', disabled = false, onCreate }) {
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [chosenPerson, setChosenPerson] = useState(null);
  const [saving, setSaving] = useState(false);
  const person = chosenPerson ?? defaultPerson;
  const today = taskToday();

  const submit = async event => {
    event.preventDefault();
    if (!title.trim() || saving || disabled) return;
    setSaving(true);
    const created = await onCreate({ title: title.trim(), dueDate, assigneeId: person });
    setSaving(false);
    if (created) { setTitle(''); setDueDate(''); setChosenPerson(null); }
  };

  return <form onSubmit={submit} className="rounded-xl border border-slate-200 bg-white transition-colors has-[input[maxlength]:focus]:border-primary has-[input[maxlength]:focus]:ring-1 has-[input[maxlength]:focus]:ring-primary">
    <div className="flex items-center gap-2.5 px-3 py-1 sm:px-4">
      <Plus size={18} aria-hidden="true" className="shrink-0 text-primary" />
      <input disabled={saving} maxLength={250} value={title} onChange={event => setTitle(event.target.value)} placeholder={placeholder} aria-label={label} className="min-h-11 min-w-0 flex-1 border-0 bg-transparent p-0 text-[15px] text-slate-900 outline-none focus:ring-0 placeholder:text-slate-500 disabled:opacity-60" />
    </div>
    {title.trim() && <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-3 py-2 sm:px-4">
      <div role="group" aria-label={dateLabel} className="flex flex-wrap items-center gap-2">
        {[['Hoje', today], ['Amanhã', addTaskDays(today, 1)]].map(([name, value]) => <button key={name} type="button" aria-pressed={dueDate === value} onClick={() => setDueDate(current => (current === value ? '' : value))} className={chip(dueDate === value)}>{name}</button>)}
        <input type="date" aria-label={`${dateLabel}: escolher data`} value={dueDate} onChange={event => setDueDate(event.target.value)} className={`${chip(false)} font-normal`} />
      </div>
      {people.length > 1 && <FancySelect className="min-w-44" size="compact" ariaLabel="Responsável pela nova tarefa" value={person} onChange={setChosenPerson} options={people} />}
      <button disabled={saving || disabled} className="ml-auto min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary/90 disabled:opacity-40">{saving ? 'Adicionando…' : 'Adicionar'}</button>
    </div>}
  </form>;
}
