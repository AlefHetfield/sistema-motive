import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react';
import Popover from '../ui/Popover';
import { controlClass } from '../ui/styles';
import { addDaysKey, clock, dateKey, longDayLabel, monthTitle, parseDateKey, shortDateLabel } from '../../utils/agendaDates';

const LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const shiftMonth = (key, amount) => { const day = parseDateKey(key); return dateKey(new Date(day.getFullYear(), day.getMonth() + amount, 1)); };
const arrow = 'flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:h-11 max-lg:w-11';

/** Mês pequeno para escolher um dia. `min`: o primeiro dia permitido. */
export function MonthPicker({ value, min = '', onPick }) {
  const [view, setView] = useState(value);
  const today = dateKey(new Date());
  const first = parseDateKey(shiftMonth(view, 0));
  const start = addDaysKey(dateKey(first), -first.getDay());
  return <div className="w-[17.5rem] p-3">
    <div className="mb-2 flex items-center justify-between">
      <p aria-live="polite" className="pl-2 text-sm font-semibold text-slate-900">{monthTitle(view)}</p>
      <div className="flex">
        <button type="button" aria-label="Voltar um mês" onClick={() => setView(shiftMonth(view, -1))} className={arrow}><ChevronLeft size={18} aria-hidden="true" /></button>
        <button type="button" aria-label="Avançar um mês" onClick={() => setView(shiftMonth(view, 1))} className={arrow}><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
    </div>
    <div aria-hidden="true" className="grid grid-cols-7">{LETTERS.map((letter, index) => <span key={index} className="py-1 text-center text-xs text-slate-600">{letter}</span>)}</div>
    <div className="grid grid-cols-7">
      {Array.from({ length: 42 }, (_, index) => {
        const day = addDaysKey(start, index);
        const selected = day === value;
        const outside = day.slice(0, 7) !== view.slice(0, 7);
        return <button key={day} type="button" disabled={min && day < min} aria-label={longDayLabel(day)} aria-pressed={selected} aria-current={day === today ? 'date' : undefined} data-autofocus={selected ? '' : undefined} onClick={() => onPick(day)}
          className={`flex h-9 items-center justify-center rounded-lg text-[13px] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-30 ${selected ? 'bg-primary font-semibold text-white' : day === today ? 'bg-primary/10 font-semibold text-primary' : outside ? 'text-slate-500 hover:bg-slate-100' : 'text-slate-900 hover:bg-slate-100'}`}>{parseDateKey(day).getDate()}</button>;
      })}
    </div>
    <button type="button" disabled={min && today < min} onClick={() => onPick(today)} className="mt-1 min-h-9 rounded-lg px-2 text-[13px] font-semibold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40">Hoje</button>
  </div>;
}

const field = `${controlClass} flex items-center justify-between gap-2 text-left font-semibold`;

export function DateField({ label, value, min, onChange }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  return <>
    <button ref={buttonRef} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${shortDateLabel(value)}`} onClick={() => setOpen(current => !current)} className={field}>
      <span className="truncate">{shortDateLabel(value)}</span><CalendarDays size={16} aria-hidden="true" className="shrink-0 text-slate-500" />
    </button>
    {open && <Popover anchorRef={buttonRef} label="Escolher data" onClose={() => setOpen(false)} className=""><MonthPicker value={value} min={min} onPick={day => { onChange(day); setOpen(false); buttonRef.current?.focus(); }} /></Popover>}
  </>;
}

const TIMES = Array.from({ length: 96 }, (_, index) => index * 15);

/** Horário, em minutos do dia, de 15 em 15. `after`: só depois desse horário, com a duração ao lado. */
export function TimeField({ label, value, after, onChange }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const selectedRef = useRef(null);
  useEffect(() => { if (open) selectedRef.current?.scrollIntoView({ block: 'center' }); }, [open]);
  const options = TIMES.filter(minutes => after === undefined || minutes > after);
  const length = minutes => { const total = minutes - after; return total < 60 ? `${total} min` : `${Math.floor(total / 60)}h${total % 60 ? String(total % 60).padStart(2, '0') : ''}`; };
  return <>
    <button ref={buttonRef} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${clock(value)}`} onClick={() => setOpen(current => !current)} className={field}>
      <span className="tabular-nums">{clock(value)}</span><Clock3 size={16} aria-hidden="true" className="shrink-0 text-slate-500" />
    </button>
    {open && <Popover anchorRef={buttonRef} label="Escolher horário" onClose={() => setOpen(false)} className="!max-h-64 w-40 p-1.5">
      {options.map(minutes => {
        const selected = minutes === value;
        return <button key={minutes} ref={selected ? selectedRef : null} type="button" aria-pressed={selected} data-autofocus={selected ? '' : undefined} onClick={() => { onChange(minutes); setOpen(false); buttonRef.current?.focus(); }}
          className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selected ? 'bg-primary text-white' : 'text-slate-900 hover:bg-slate-100'}`}>{clock(minutes)}{after !== undefined && <span className={`text-xs ${selected ? 'text-white' : 'text-slate-600'}`}>{length(minutes)}</span>}</button>;
      })}
    </Popover>}
  </>;
}
