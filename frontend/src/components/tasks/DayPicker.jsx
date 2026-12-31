import { useState } from 'react';
import { controlClass } from '../ui/styles';

/**
 * Escolher o dia num toque: a semana a partir de hoje, com um traço por tarefa que já está em cada dia, e um campo
 * para outra data. `value`: 'today', AAAA-MM-DD ou vazio. `onPick` recebe 'today' ou a data.
 */
export default function DayPicker({ days, value, onPick, dateLabel = 'Outra data' }) {
  const [custom, setCustom] = useState(value && value !== 'today' && !days.some(day => day.key === value) ? value : '');
  return <div>
    <div role="group" aria-label="Dias da semana" className="grid grid-cols-7 gap-1">
      {days.map(day => {
        const pressed = value === day.key;
        return <button key={day.key} type="button" aria-pressed={pressed} aria-label={`${day.title}${day.count ? `, já com ${day.count} ${day.count === 1 ? 'tarefa' : 'tarefas'}` : ''}`} onClick={() => onPick(day.key)}
          className={`flex h-14 flex-col items-center rounded-lg pt-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${pressed ? 'bg-primary text-white' : day.weekend ? 'text-gray-500 hover:bg-gray-100' : 'text-gray-800 hover:bg-gray-100'}`}>
          <span className="text-xs leading-4">{day.name}</span>
          <span className="text-sm font-semibold leading-5 tabular-nums">{day.number}</span>
          <span aria-hidden="true" className="mt-0.5 flex w-4 flex-col-reverse gap-px">{Array.from({ length: Math.min(day.count, 4) }, (_, index) => <span key={index} className={`h-0.5 ${pressed ? 'bg-white' : 'bg-marca-400'}`} />)}</span>
        </button>;
      })}
    </div>
    <div className="mt-2 flex items-center gap-2">
      <input type="date" aria-label={dateLabel} value={custom} onChange={event => setCustom(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && custom) { event.preventDefault(); onPick(custom); } }} className={`${controlClass} !h-10 min-w-0 flex-1`} />
      <button type="button" disabled={!custom || custom === value} onClick={() => onPick(custom)} className="h-10 shrink-0 rounded-lg px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:text-gray-400 disabled:hover:bg-transparent">Marcar</button>
    </div>
  </div>;
}
