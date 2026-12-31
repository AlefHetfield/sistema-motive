import { useDroppable } from '@dnd-kit/core';
import { Plus } from 'lucide-react';

/** Um dia dentro de "Próximos dias", que também recebe tarefas soltas em cima. */
export function DayGroup({ group, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: `day-${group.key}`, data: { day: group.key }, disabled: group.key === 'later' });
  return <section ref={setNodeRef} aria-label={group.title} className={`rounded-xl ${isOver ? 'bg-marca-200/60' : ''}`}>
    <h4 className="px-1 pb-1.5 pt-1 text-[13px] text-slate-600">{group.title}</h4>
    <div className="space-y-2">{children}</div>
  </section>;
}

/**
 * Uma coluna do quadro. `target`: o que muda ao soltar uma tarefa nela ({ column } ou { person }).
 * `onAdd` põe o campo de nova tarefa já com o dia ou a pessoa da coluna. `tone` é o traço de cima, igual ao do prédio.
 */
export default function TaskColumn({ id, target, title, heading, count, tone, addLabel, onAdd, empty, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: `column-${id}`, data: target || undefined, disabled: !target });
  return <section ref={setNodeRef} aria-labelledby={`column-title-${id}`} data-over={isOver || undefined} className="task-column">
    <header className="task-column-head" data-tone={tone}>
      <h3 id={`column-title-${id}`} className="flex min-w-0 flex-1 items-baseline gap-2">{heading || <><span className="font-wide truncate text-[15px] font-semibold text-slate-900">{title}</span>{' '}{count > 0 && <span className="text-sm tabular-nums text-slate-600">{count}</span>}</>}</h3>
      {onAdd && <button type="button" aria-label={addLabel} title={addLabel} onClick={onAdd} className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-white hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Plus size={18} aria-hidden="true" /></button>}
    </header>
    <div className="space-y-2">
      {children}
      {empty && <p className="px-1 py-2 text-sm leading-5 text-slate-600">{empty}</p>}
    </div>
  </section>;
}
