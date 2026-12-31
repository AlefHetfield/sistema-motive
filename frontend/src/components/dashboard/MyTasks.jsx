import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import { taskApi } from '../../services/api';
import { taskDateLabel, taskToday } from '../../utils/taskDates';

const VISIBLE = 4;

function TaskRow({ task, busy, onComplete }) {
  const overdue = task.dueDate && task.dueDate.slice(0, 10) < taskToday();
  const detail = overdue ? 'Atrasada'
    : task.status === 'WAITING' ? 'Aguardando retorno'
      : task.dueDate ? taskDateLabel(task.dueDate)
        : task.delegatedBy ? `Por ${task.delegatedBy.nome}` : 'Sem prazo';
  return (
    <li className="flex items-center gap-1 pl-2 pr-4">
      {/* Área de toque de 44px em volta do círculo. */}
      <button type="button" disabled={busy} onClick={() => onComplete(task)} aria-label={`Concluir ${task.title}`} className="group flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40">
        <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-slate-300 text-transparent group-hover:border-emerald-500 group-hover:text-emerald-600"><Check size={14} strokeWidth={3} /></span>
      </button>
      <Link to={`/tasks?task=${task.id}`} className="min-w-0 flex-1 py-2.5">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-slate-900">{task.title}</span>
          {task.isNew && <span className="shrink-0 rounded bg-marca-200 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-marca-800">Nova</span>}
        </span>
        <span className={`mt-0.5 block truncate text-xs ${overdue ? 'font-semibold text-amber-700' : 'text-slate-600'}`}>{detail}</span>
      </Link>
    </li>
  );
}

// Tarefas de quem está logado; `data` é a resposta de /tasks/dashboard.
export default function MyTasks({ data, onChange }) {
  const [busyId, setBusyId] = useState(null);

  const complete = async task => {
    if (busyId) return;
    setBusyId(task.id);
    try {
      await taskApi(`/${task.id}`, { method: 'PATCH', body: { version: task.version, status: 'DONE' } });
      onChange(await taskApi('/dashboard'));
      window.dispatchEvent(new Event('motive:task-notifications-changed'));
      toast.success('Tarefa concluída.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
  };

  const totals = [
    { label: 'Meu dia', count: data.dueToday, to: '/tasks?view=day' },
    { label: 'Atrasadas', count: data.overdue, to: '/tasks?view=overdue&mine=1', alert: data.overdue > 0 },
    { label: 'Aguardando', count: data.waiting, to: '/tasks?view=waiting&mine=1' },
  ];

  return (
    <section aria-labelledby="my-tasks-title" className="app-card overflow-hidden rounded-2xl border bg-white">
      <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 pb-3 pt-4">
        <div>
          <h2 id="my-tasks-title" className="text-base font-semibold text-gray-900">Minhas tarefas</h2>
          <p className="mt-0.5 text-[13px] text-gray-600">{data.total} {data.total === 1 ? 'pendente' : 'pendentes'}{data.unread > 0 && `, ${data.unread} ${data.unread === 1 ? 'nova' : 'novas'}`}</p>
        </div>
        <Link to="/tasks" aria-label="Ver todas as tarefas" className="-mr-2 shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-primary hover:bg-primary/5">Ver todas</Link>
      </div>
      {data.tasks.length > 0 ? (
        <ul className="divide-y divide-gray-100">{data.tasks.slice(0, VISIBLE).map(task => <TaskRow key={task.id} task={task} busy={busyId === task.id} onComplete={complete} />)}</ul>
      ) : <p className="px-5 py-8 text-center text-sm text-slate-600">Nenhuma tarefa pendente.</p>}
      <div className="flex border-t border-gray-100">
        {totals.map(({ label, count, to, alert }) => (
          <Link key={label} to={to} className="flex min-h-11 flex-1 items-center justify-center gap-1.5 text-[13px] text-slate-600 transition-colors hover:bg-gray-50">
            {label} <strong className={`font-semibold tabular-nums ${alert ? 'text-amber-700' : 'text-slate-900'}`}>{count}</strong>
          </Link>
        ))}
      </div>
    </section>
  );
}
