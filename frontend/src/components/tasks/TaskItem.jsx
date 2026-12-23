import { useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, Check, ChevronDown, Contact, Hourglass, ListChecks, LoaderCircle, LockKeyhole, MoreHorizontal, StickyNote, Star, Sun, Trash2 } from 'lucide-react';
import { taskDueBadge } from '../../utils/taskDates';
import TaskPropertyLine from './TaskPropertyLine';

const dueClass = { overdue: 'font-semibold text-rose-700', today: 'font-semibold text-primary', soon: 'text-slate-700', later: 'text-slate-600', muted: 'text-slate-500' };
// Estrela e Meu dia: no computador, desligados só aparecem ao passar o mouse (.task-quiet-action no CSS).
const iconClass = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30';
const actionClass = `task-quiet-action ${iconClass}`;
const menuItemClass = 'flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-40';

function StepFeedback({ state }) {
  const [Icon, text, tone] = { saving: [LoaderCircle, 'Salvando…', 'text-slate-500'], saved: [Check, 'Salvo', 'text-emerald-700'], error: [AlertCircle, 'Não salvo', 'text-red-600'] }[state] || [];
  return <span role="status" aria-live="polite" className={Icon ? `inline-flex items-center gap-1 text-xs font-medium ${tone}` : 'sr-only'}>{Icon && <><Icon aria-hidden="true" size={12} className={state === 'saving' ? 'motion-safe:animate-spin' : ''} />{text}</>}</span>;
}

/**
 * Uma tarefa. `wide`: linha única com colunas (lista no computador); senão, título em cima e detalhes embaixo.
 * `card`: com moldura própria (grade); senão, faz parte do painel da lista.
 * No celular a estrela só ocupa espaço quando marcada; marcar e desmarcar também fica no menu "…".
 */
export default function TaskItem({ task, position, today, wide, card, busy, saving, leaving, justCompleted, showAssignee, showWaiting, stepFeedback, reorder, menuOpen, onMenu, onOpen, onChange }) {
  const [stepsOpen, setStepsOpen] = useState(false);
  const compact = !wide && !card;
  const done = task.status === 'DONE';
  const due = taskDueBadge(task.dueDate, today, { done });
  const marked = task.myDay?.slice(0, 10) === today;
  // Vencida ou de hoje já está no Meu dia: marcar com o sol não mudaria nada.
  const canMark = !done && !(task.dueDate && task.dueDate.slice(0, 10) <= today);
  const completedSteps = task.steps.filter(step => step.done).length;
  const note = task.notes?.trim().split('\n').find(line => line.trim())?.trim();
  const dueText = due && <span title={due.title} className={`whitespace-nowrap text-[13px] ${dueClass[due.tone]}`}><span className="sr-only">Prazo: </span>{due.label}</span>;
  const hasMeta = task.property || task.steps.length > 0 || task.client || showAssignee || showWaiting || (!wide && due);

  const star = <button type="button" disabled={busy} aria-label={`Importância de ${task.title}`} aria-pressed={task.important} data-active={task.important || undefined} onClick={() => onChange(task, { important: !task.important })} className={`${actionClass} hover:bg-amber-50 ${task.important ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'}`}><Star size={18} fill={task.important ? 'currentColor' : 'none'} /></button>;
  const menu = <div data-task-actions className="relative shrink-0">
    <button id={`task-actions-trigger-${task.id}`} type="button" disabled={busy} aria-label={`Ações de ${task.title}`} aria-expanded={menuOpen} aria-controls={`task-actions-${task.id}`} onClick={() => onMenu(menuOpen ? null : task.id)} className={`${iconClass} text-slate-500 hover:bg-slate-100`}><MoreHorizontal size={19} /></button>
    {menuOpen && <div id={`task-actions-${task.id}`} role="group" aria-label={`Ações de ${task.title}`} className="absolute right-0 top-10 z-20 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
      {reorder && <>
        <button type="button" disabled={!reorder.up} onClick={() => { onMenu(null); reorder.move(task, 'up'); }} className={menuItemClass}><ArrowUp size={17} />Subir na fila</button>
        <button type="button" disabled={!reorder.down} onClick={() => { onMenu(null); reorder.move(task, 'down'); }} className={menuItemClass}><ArrowDown size={17} />Descer na fila</button>
      </>}
      {compact && <button type="button" onClick={() => { onMenu(null); onChange(task, { important: !task.important }); }} className={menuItemClass}><Star size={17} />{task.important ? 'Remover importância' : 'Marcar como importante'}</button>}
      {canMark && !wide && <button type="button" onClick={() => { onMenu(null); onChange(task, { myDay: marked ? null : today }); }} className={menuItemClass}><Sun size={17} />{marked ? 'Remover do meu dia' : 'Adicionar ao meu dia'}</button>}
      <button type="button" aria-label={`Excluir ${task.title}`} onClick={() => { onMenu(null); onChange(task, { remove: true }, true); }} className={`${menuItemClass} !text-red-600 hover:!bg-red-50`}><Trash2 size={17} />Excluir tarefa</button>
    </div>}
  </div>;

  const meta = hasMeta && <div data-task-meta className={`flex min-w-0 items-center gap-x-4 gap-y-1 text-[13px] text-slate-600 ${wide ? 'max-w-[56%] shrink-0 justify-end' : 'mt-0.5 flex-wrap'}`}>
    {!wide && dueText}
    {showWaiting && <span className="inline-flex items-center gap-1 whitespace-nowrap text-amber-800"><Hourglass size={13} aria-hidden="true" />Aguardando retorno</span>}
    {task.steps.length > 0 && <button type="button" aria-expanded={stepsOpen} aria-label={`Subtarefas de ${task.title}: ${completedSteps} de ${task.steps.length}`} onClick={() => setStepsOpen(open => !open)} className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-md outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/30 ${completedSteps === task.steps.length ? 'text-emerald-700' : ''}`}>
      <ListChecks size={15} aria-hidden="true" /><span className="tabular-nums">{completedSteps} de {task.steps.length}</span><ChevronDown size={14} aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${stepsOpen ? 'rotate-180' : ''}`} />
    </button>}
    {task.property && <TaskPropertyLine property={task.property} />}
    {task.client && <span className="inline-flex min-w-0 items-center gap-1" title={`Cliente: ${task.client.nome}`}><Contact size={14} aria-hidden="true" className="shrink-0 text-slate-400" /><span className="truncate"><span className="sr-only">Cliente: </span>{task.client.nome}</span></span>}
    {showAssignee && <span className="min-w-0 truncate" title={`Responsável: ${task.assignee.nome}`}><span className="sr-only">Responsável: </span>{task.assignee.nome}</span>}
  </div>;

  return <article style={card ? { order: position } : undefined} aria-busy={saving} className={`task-card relative flex items-start gap-3 px-3 sm:px-4 ${card ? 'rounded-xl border border-slate-200 bg-white py-1.5' : 'py-1 first:rounded-t-xl last:rounded-b-xl hover:bg-slate-50/70'} ${leaving ? 'task-leaving' : ''}`}>
    <span role="status" aria-live="polite" className="sr-only">{saving && stepFeedback !== 'saving' ? `${task.title}: salvando…` : ''}</span>
    {/* O círculo tem 22px, mas a área de toque chega a 44px. */}
    <button type="button" data-task-meta disabled={busy} aria-label={done ? `Reabrir ${task.title}` : `Concluir ${task.title}`} onClick={() => onChange(task, { status: done ? 'TODO' : 'DONE' }, !done)} className="group/check relative mt-[9px] flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full before:absolute before:-inset-[11px] before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
      {done
        ? <span className={`flex h-[22px] w-[22px] items-center justify-center rounded-full bg-emerald-500 text-white ${justCompleted ? 'task-check-pop' : ''}`}><Check size={14} strokeWidth={3} aria-hidden="true" /></span>
        : <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-slate-400 text-primary transition group-hover/check:border-primary"><Check size={12} strokeWidth={3} aria-hidden="true" className="opacity-0 transition group-hover/check:opacity-70" /></span>}
    </button>
    <div className="min-w-0 flex-1">
      <div className={`flex min-h-10 gap-x-2 ${wide ? 'items-center' : 'items-start'}`}>
        <button type="button" disabled={busy} onClick={() => onOpen(task)} className="min-w-0 flex-1 rounded-md py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
          <span className={`block break-words text-[15px] font-semibold leading-6 ${done ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
            {task.title}
            {task.isPrivate && <span title="Pessoal: só você vê" className="ml-1.5 inline-block align-[-1px] text-slate-400"><LockKeyhole size={13} aria-hidden="true" /><span className="sr-only">Pessoal</span></span>}
            {task.isNew && <span className="ml-2 inline-block rounded-full bg-sky-100 px-2 text-xs font-semibold leading-5 text-sky-700">Nova</span>}
          </span>
          {note && <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-slate-500"><StickyNote size={13} aria-hidden="true" className="shrink-0 text-slate-400" /><span className="truncate"><span className="sr-only">Anotação: </span>{note}</span></span>}
        </button>
        {wide && meta}
        {wide && <span className="w-32 shrink-0 text-right">{dueText}</span>}
        {wide && canMark && <button type="button" disabled={busy} title={marked ? 'Remover do meu dia' : 'Adicionar ao meu dia'} aria-label={`${marked ? 'Remover' : 'Adicionar'} ${task.title} ${marked ? 'do' : 'ao'} meu dia`} data-active={marked || undefined} onClick={() => onChange(task, { myDay: marked ? null : today })} className={`${actionClass} hover:bg-primary/5 ${marked ? 'text-primary' : 'text-slate-400 hover:text-primary'}`}><Sun size={18} /></button>}
        {wide && !canMark && <span className="w-9 shrink-0" />}
        {(!compact || task.important) && star}
        {menu}
      </div>
      {!wide && meta && <div className="pb-1.5">{meta}</div>}
      {stepsOpen && task.steps.length > 0 && <section aria-label={`Subtarefas de ${task.title}`} className="pb-2">
        <ul className={wide ? 'max-w-2xl' : ''}>
          {task.steps.map((step, index) => <li key={index}>
            <label className={`flex min-h-10 items-start gap-2.5 rounded-md py-2 text-sm leading-6 ${busy ? 'cursor-wait opacity-60' : 'cursor-pointer'}`}>
              <input type="checkbox" aria-label={`${step.done ? 'Reabrir' : 'Concluir'} subtarefa ${step.title}`} checked={step.done} disabled={busy} onChange={event => onChange(task, { steps: task.steps.map((item, itemIndex) => itemIndex === index ? { ...item, done: event.target.checked } : item) })} className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 accent-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-wait" />
              <span className={`min-w-0 break-words ${step.done ? 'text-slate-500 line-through' : 'text-slate-700'}`}>{step.title}</span>
            </label>
          </li>)}
        </ul>
        <StepFeedback state={stepFeedback} />
      </section>}
    </div>
  </article>;
}
