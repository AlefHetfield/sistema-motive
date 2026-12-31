import { Star } from 'lucide-react';

/**
 * Os números que pedem atenção, cada um com a cor do andar que ele tem nos prédios. Clicar mostra só aquelas tarefas.
 * `figures`: { key, label, short?, count }.
 */
export default function TaskFigures({ figures, focus, onFocus, className = '' }) {
  return <div role="group" aria-label="Mostrar só" className={`task-figures ${className}`}>
    {figures.map(({ key, label, short, count }) => {
      const pressed = focus === key;
      return <button key={key} type="button" aria-pressed={pressed} aria-label={`${label}: ${count}`} onClick={() => onFocus(pressed ? '' : key)}
        className={`flex min-w-0 flex-col rounded-lg px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white lg:px-3 ${pressed ? 'bg-marca-200 text-marca-800' : 'text-white hover:bg-white/10'}`}>
        <span className={`flex w-full items-center text-xs leading-5 lg:text-[13px] ${pressed ? '' : 'text-marca-200'}`}>
          {['late', 'waiting'].includes(key) && <span className="floor-swatch shrink-0 max-lg:hidden" data-state={key} aria-hidden="true" style={pressed ? { '--floor-open': '#15466a' } : undefined} />}
          {key === 'important' && <Star size={12} fill="currentColor" aria-hidden="true" className="mr-1.5 shrink-0 max-lg:hidden" />}
          <span className="truncate">{short ? <><span className="lg:hidden">{short}</span><span className="max-lg:hidden">{label}</span></> : label}</span>
        </span>
        <span className={`font-display text-[1.375rem] font-semibold leading-7 tabular-nums ${count || pressed ? '' : 'text-marca-300'}`}>{count}</span>
      </button>;
    })}
  </div>;
}
