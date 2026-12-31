import { Check, Contact } from 'lucide-react';

const timeFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });

// O que foi concluído, por dia, com a hora. O círculo reabre; o clique na linha abre os detalhes.
export default function DoneLog({ groups, busy, showAssignee, onOpen, onReopen }) {
  return <div className="space-y-6">
    {groups.map(group => <section key={group.key} aria-label={group.title} className="lg:grid lg:grid-cols-[12.5rem_minmax(0,1fr)] lg:gap-5">
      <h3 className="mb-2 flex items-baseline gap-2 px-1 lg:mb-0 lg:pt-2.5"><span className="font-wide text-[15px] font-semibold text-slate-900">{group.title}</span><span className="text-sm tabular-nums text-slate-600">{group.tasks.length}</span></h3>
      <ul className="divide-y divide-slate-100 rounded-xl bg-white">
        {group.tasks.map(task => <li key={task.id} className="relative flex items-start gap-3 px-3 py-2 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-slate-50 lg:px-4">
          <button type="button" data-task-meta disabled={busy === task.id} title="Reabrir" aria-label={`Reabrir ${task.title}`} onClick={() => onReopen(task)} className="relative z-10 mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-white transition-colors before:absolute before:-inset-3 before:content-[''] hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-40"><Check size={13} strokeWidth={3} aria-hidden="true" /></button>
          <span className="min-w-0 flex-1 lg:flex lg:items-center lg:gap-4">
            <button type="button" data-task-meta onClick={() => onOpen(task)} className="min-w-0 flex-1 rounded-md py-0.5 text-left text-[15px] font-medium leading-6 text-slate-900 before:absolute before:inset-0 before:content-[''] focus-visible:outline-none focus-visible:before:ring-2 focus-visible:before:ring-inset focus-visible:before:ring-primary"><span className="break-words">{task.title}</span></button>
            <span className="flex min-w-0 flex-wrap items-center gap-x-4 text-[13px] text-slate-600 lg:shrink-0">
              {task.property?.code && <span>{task.property.code}</span>}
              {task.client && <span className="inline-flex min-w-0 items-center gap-1"><Contact size={14} aria-hidden="true" className="shrink-0 text-slate-400" /><span className="truncate">{task.client.nome}</span></span>}
              {showAssignee && task.assignee && <span>{task.assignee.nome}</span>}
              {task.completedAt && <time dateTime={task.completedAt} className="tabular-nums lg:w-11 lg:text-right">{timeFormat.format(new Date(task.completedAt))}</time>}
            </span>
          </span>
        </li>)}
      </ul>
    </section>)}
  </div>;
}
