import { useRef, useState } from 'react';
import { Check, ChevronDown, UserRound, UsersRound } from 'lucide-react';
import Popover from '../ui/Popover';
import { EVENT_TYPES } from '../../utils/agendaEvents';
import BrokerAvatar from './BrokerAvatar';
import { TONES } from './tones';

const LEGEND = ['Visita', 'Captação', 'Engenharia', 'Folga', 'Outros'];
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white';

function BrokerFilter({ value, people, onChange }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const selected = people.find(person => person.value === value);
  const choose = next => { onChange(next); setOpen(false); buttonRef.current?.focus(); };
  // As setas andam pela lista.
  const move = event => {
    const options = [...event.currentTarget.querySelectorAll('button')];
    const next = { ArrowDown: options.indexOf(document.activeElement) + 1, ArrowUp: options.indexOf(document.activeElement) - 1, Home: 0, End: options.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    options[Math.min(Math.max(next, 0), options.length - 1)]?.focus();
  };
  return <>
    <button ref={buttonRef} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`Filtrar por corretor: ${selected?.label || 'todos'}`} onClick={() => setOpen(current => !current)} className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold transition-colors max-lg:h-11 ${focus} ${selected ? 'bg-marca-200 text-marca-800' : 'text-marca-200 hover:bg-white/10 hover:text-white'}`}>
      <UserRound size={15} aria-hidden="true" /><span className="max-w-[9rem] truncate">{selected?.label || 'Corretores'}</span><ChevronDown size={14} aria-hidden="true" />
    </button>
    {open && <Popover anchorRef={buttonRef} align="right" label="Corretores" onClose={() => setOpen(false)} className="w-60 p-1.5">
      <div onKeyDown={move}>{[{ value: '', label: 'Todos os corretores' }, ...people].map(person => {
        const active = person.value === value;
        return <button key={person.value} type="button" aria-pressed={active} data-autofocus={active ? '' : undefined} onClick={() => choose(person.value)} className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary max-lg:min-h-11 ${active ? 'font-semibold text-primary' : 'text-slate-900 hover:bg-slate-100'}`}>
          {person.value ? <BrokerAvatar name={person.label} className="!bg-slate-100 dark:!bg-slate-700" /> : <span className="flex h-6 w-6 shrink-0 items-center justify-center text-slate-600"><UsersRound size={16} aria-hidden="true" /></span>}
          <span className="min-w-0 flex-1 truncate">{person.label}</span>{active && <Check size={16} aria-hidden="true" className="shrink-0" />}
        </button>;
      })}</div>
    </Popover>}
  </>;
}

/** A legenda das cores é também o filtro: clicar num tipo mostra só ele (dois ou mais somam). `counts`: quantos há no período. */
export default function AgendaFilters({ types, counts, broker, people, onType, onBroker, onClear }) {
  const active = types.size > 0 || Boolean(broker);
  return <div role="group" aria-label="Filtros da agenda" className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto">
    {active && <button type="button" onClick={onClear} className={`mr-1 h-9 shrink-0 rounded-lg px-2 text-[13px] font-semibold text-white underline underline-offset-2 hover:bg-white/10 max-lg:h-11 ${focus}`}>Limpar</button>}
    {LEGEND.map((label, index) => {
      const pressed = types.has(index);
      return <button key={label} type="button" aria-pressed={pressed} title={pressed ? `Tirar o filtro: ${EVENT_TYPES[index].plural}` : `Mostrar só ${EVENT_TYPES[index].plural}`} onClick={() => onType(index)} className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold transition-colors max-lg:h-11 ${focus} ${pressed ? 'bg-marca-200 text-marca-800' : `hover:bg-white/10 hover:text-white ${types.size ? 'text-marca-300' : 'text-marca-200'}`}`}>
        <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${pressed ? TONES[index].dot : TONES[index].band}`} />{label}{counts[index] > 0 && <span className="font-normal tabular-nums">{counts[index]}</span>}
      </button>;
    })}
    {people.length > 0 && <BrokerFilter value={broker} people={people} onChange={onBroker} />}
  </div>;
}
