import { useRef, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { ArrowDown, ArrowUp, CalendarDays, Check, ChevronDown, Contact, Hourglass, ListChecks, LockKeyhole, Megaphone, MoreHorizontal, Star, StickyNote, Trash2 } from 'lucide-react';
import PropertyPhoto from '../properties/PropertyPhoto';
import Popover from '../ui/Popover';
import { taskDueBadge } from '../../utils/taskDates';
import { taskDay } from '../../utils/taskBoard';
import DayPicker from './DayPicker';
import TaskPropertyLine from './TaskPropertyLine';

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
// Botões baixos na tela, com 44px de altura para o toque.
const touchArea = "relative before:absolute before:inset-x-0 before:content-['']";
const toneClass = { overdue: 'font-semibold text-amber-700', today: 'font-semibold text-primary', soon: 'text-slate-700', later: 'text-slate-700', none: 'text-slate-500' };
const menuItem = `flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40 ${focusRing} focus-visible:ring-inset`;

function whenLabel(task, today) {
  const badge = taskDueBadge(task.dueDate, today);
  const planned = task.myDay?.slice(0, 10) === today;
  if (badge) return { tone: badge.tone, title: badge.title, text: planned && ['soon', 'later'].includes(badge.tone) ? `Hoje, com prazo ${badge.label.toLowerCase()}` : badge.label };
  return planned ? { tone: 'today', title: 'No dia de hoje, sem prazo', text: 'Hoje' } : { tone: 'none', title: 'Sem prazo', text: 'Marcar dia' };
}

// O dia da tarefa: diz qual é e, ao clicar, deixa trocar.
function WhenButton({ task, today, days, actions }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const { tone, title, text } = whenLabel(task, today);
  const day = taskDay(task, today);
  const pick = target => { setOpen(false); actions.move(task, { day: target }); };
  return <>
    <button ref={buttonRef} type="button" data-task-meta disabled={task.saving} title={title} aria-haspopup="dialog" aria-expanded={open} aria-label={`Dia de ${task.title}: ${tone === 'none' ? 'sem prazo' : text}`} onClick={() => setOpen(value => !value)}
      className={`${touchArea} before:-inset-y-2 -ml-1.5 inline-flex min-h-7 items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[13px] transition-colors hover:bg-slate-100 ${focusRing} ${toneClass[tone]}`}>
      <CalendarDays size={14} aria-hidden="true" className="shrink-0" />{text}
    </button>
    {open && <Popover anchorRef={buttonRef} label={`Dia de ${task.title}`} onClose={() => setOpen(false)} className="w-80 p-3">
      <DayPicker days={days} value={day === 'today' ? 'today' : task.dueDate?.slice(0, 10) || ''} onPick={pick} dateLabel="Outra data para a tarefa" />
      {day !== 'none' && <button type="button" onClick={() => pick('none')} className={`${menuItem} mt-1`}>Deixar sem prazo</button>}
    </Popover>}
  </>;
}

function TaskMenu({ task, people, position, actions }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const act = run => () => { setOpen(false); run(); };
  const waiting = task.status === 'WAITING';
  const others = people.filter(person => person.isActive && person.id !== task.assigneeId);
  return <>
    <button ref={buttonRef} type="button" data-task-meta disabled={task.saving} aria-haspopup="dialog" aria-expanded={open} aria-label={`Ações de ${task.title}`} onClick={() => setOpen(value => !value)} className={`${touchArea} before:-inset-y-1.5 flex h-8 w-8 max-lg:w-11 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 ${focusRing}`}><MoreHorizontal size={18} aria-hidden="true" /></button>
    {open && <Popover anchorRef={buttonRef} align="right" label={`Ações de ${task.title}`} onClose={() => setOpen(false)} className="w-60 p-1.5">
      {position && <>
        <button type="button" disabled={!position.up} onClick={act(() => actions.shift(task, 'up'))} className={menuItem}><ArrowUp size={16} aria-hidden="true" />Subir na fila</button>
        <button type="button" disabled={!position.down} onClick={act(() => actions.shift(task, 'down'))} className={menuItem}><ArrowDown size={16} aria-hidden="true" />Descer na fila</button>
      </>}
      <button type="button" onClick={act(() => actions.change(task, { important: !task.important }))} className={menuItem}><Star size={16} aria-hidden="true" fill={task.important ? 'currentColor' : 'none'} />{task.important ? 'Tirar das importantes' : 'Marcar como importante'}</button>
      {task.category !== 'SOCIAL' && <button type="button" onClick={act(() => (waiting ? actions.change(task, { status: 'TODO' }, { message: 'Não está mais aguardando retorno.', undo: { status: 'WAITING' } }) : actions.move(task, { column: 'waiting' })))} className={menuItem}><Hourglass size={16} aria-hidden="true" />{waiting ? 'Não está mais aguardando' : 'Aguardando retorno'}</button>}
      {others.length > 0 && <div role="group" aria-label="Passar para" className="my-1 border-y border-slate-200 py-1">
        <p className="px-2.5 pb-0.5 pt-1 text-xs text-slate-600">Passar para</p>
        <div className="max-h-44 overflow-y-auto">{others.map(person => <button key={person.id} type="button" onClick={act(() => actions.move(task, { person: person.id }))} className={menuItem}><span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-marca-200 text-xs font-semibold text-marca-800">{person.nome.charAt(0).toUpperCase()}</span><span className="truncate">{person.nome}</span></button>)}</div>
      </div>}
      <button type="button" onClick={act(() => actions.remove(task))} className={`${menuItem} !text-red-600 hover:!bg-red-50`}><Trash2 size={16} aria-hidden="true" />Excluir tarefa</button>
    </Popover>}
  </>;
}

function Steps({ task, actions }) {
  return <ul aria-label={`Subtarefas de ${task.title}`} className="relative z-10 mt-0.5">
    {task.steps.map((step, index) => <li key={index}>
      <label className={`flex min-h-8 items-start gap-2 py-1.5 text-[13px] leading-5 ${task.saving ? 'cursor-wait opacity-60' : 'cursor-pointer'}`}>
        <input type="checkbox" aria-label={`${step.done ? 'Reabrir' : 'Concluir'} subtarefa ${step.title}`} checked={step.done} disabled={task.saving} onChange={event => actions.change(task, { steps: task.steps.map((item, position) => (position === index ? { ...item, done: event.target.checked } : item)) })} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-primary" />
        <span className={`min-w-0 break-words ${step.done ? 'text-slate-500 line-through' : 'text-slate-700'}`}>{step.title}</span>
      </label>
    </li>)}
  </ul>;
}

/**
 * Uma tarefa. O clique em qualquer ponto livre abre os detalhes; arrastar muda o dia, a coluna ou a pessoa.
 * `cover`: publicação, com a foto do imóvel em destaque. `position`: { number, up, down } na fila de publicações.
 * `actions`: { open, complete, change, move, remove, shift }.
 */
export default function TaskCard({ task, today, days, people, actions, cover = false, position = null, showAssignee = false, showWaiting = true, draggable = false }) {
  const [stepsOpen, setStepsOpen] = useState(false);
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: task.id, data: { task }, disabled: !draggable || task.saving || task.leaving });
  const steps = task.steps || [];
  const doneSteps = steps.filter(step => step.done).length;
  const note = task.notes?.trim().split('\n').find(line => line.trim())?.trim();
  const busy = task.saving || task.leaving;
  const waitingText = task.status === 'WAITING' && (taskDay(task, today) === 'today' ? 'Cobrar retorno' : showWaiting && 'Aguardando retorno');

  return <article ref={setNodeRef} {...listeners} aria-busy={task.saving || undefined} className={`task-card group/card relative rounded-xl bg-white transition-shadow ${draggable ? 'lg:cursor-grab' : ''} ${isDragging ? 'opacity-40' : 'hover:shadow-[0_2px_10px_rgba(16,53,82,0.12)]'} ${task.leaving ? 'task-leaving' : ''}`}>
    <span role="status" aria-live="polite" className="sr-only">{task.saving ? `${task.title}: salvando…` : ''}</span>
    {cover && <div className="relative aspect-[3/2] overflow-hidden rounded-t-xl bg-slate-200">
      {task.property ? <PropertyPhoto property={task.property} /> : <span className="flex h-full flex-col items-center justify-center gap-1 text-xs text-slate-500"><Megaphone size={20} aria-hidden="true" />Sem imóvel vinculado</span>}
      {position && <span className="absolute left-2 top-2 rounded-md bg-marca-800 px-2 py-0.5 text-sm font-semibold tabular-nums text-white">{position.number}º<span className="sr-only"> da fila</span></span>}
    </div>}
    <div className="flex items-start gap-2.5 px-3 py-2">
      {/* O círculo tem 20px, mas a área de toque chega a 44px. */}
      <button type="button" data-task-meta disabled={busy} aria-label={`Concluir ${task.title}`} onClick={() => actions.complete(task)} className={`group/check relative z-10 mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full before:absolute before:-inset-3 before:content-[''] ${focusRing} focus-visible:ring-offset-2`}>
        {task.finished
          ? <span className="task-check-pop flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white"><Check size={13} strokeWidth={3} aria-hidden="true" /></span>
          : <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-slate-400 text-primary transition-colors group-hover/check:border-primary"><Check size={11} strokeWidth={3} aria-hidden="true" className="opacity-0 transition-opacity group-hover/check:opacity-70" /></span>}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1">
          <button type="button" data-task-meta onClick={() => actions.open(task)} className="min-w-0 flex-1 rounded-md py-0.5 text-left before:absolute before:inset-0 before:rounded-xl before:content-[''] focus-visible:outline-none focus-visible:before:ring-2 focus-visible:before:ring-primary">
            <span className={`block break-words text-[15px] font-semibold leading-6 ${task.finished ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
              {task.title}
              {task.isPrivate && showAssignee && <span title="Pessoal: só você vê" className="ml-1.5 inline-block align-[-1px] text-slate-500"><LockKeyhole size={13} aria-hidden="true" /><span className="sr-only">Pessoal</span></span>}
              {task.isNew && <> <span className="inline-block rounded bg-marca-200 px-1.5 text-xs font-semibold leading-5 text-marca-800">Nova</span></>}
            </span>
            {note && <span className="flex min-w-0 items-center gap-1.5 text-[13px] leading-5 text-slate-600"><StickyNote size={13} aria-hidden="true" className="shrink-0 text-slate-400" /><span className="truncate"><span className="sr-only">Anotação: </span>{note}</span></span>}
          </button>
          <div className="relative z-10 -mr-1.5 flex shrink-0 items-center">
            {task.important && <button type="button" data-task-meta disabled={busy} title="Tirar das importantes" aria-label={`Tirar ${task.title} das importantes`} onClick={() => actions.change(task, { important: false })} className={`${touchArea} before:-inset-y-1.5 flex h-8 w-8 max-lg:w-11 items-center justify-center rounded-md text-primary transition-colors hover:bg-slate-100 ${focusRing}`}><Star size={17} aria-hidden="true" fill="currentColor" /></button>}
            <TaskMenu task={task} people={people} position={position} actions={actions} />
          </div>
        </div>
        {task.property && <div className="relative z-10 flex flex-wrap items-center gap-x-3 text-[13px] text-slate-600"><TaskPropertyLine property={task.property} thumb={!cover} /></div>}
        <div className="flex flex-wrap items-center gap-x-3 text-[13px] text-slate-600">
          <span className="relative z-10 inline-flex"><WhenButton task={task} today={today} days={days} actions={actions} /></span>
          {waitingText && <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-slate-700"><Hourglass size={13} aria-hidden="true" />{waitingText}</span>}
          {steps.length > 0 && <button type="button" data-task-meta aria-expanded={stepsOpen} aria-label={`Subtarefas de ${task.title}: ${doneSteps} de ${steps.length}`} onClick={() => setStepsOpen(value => !value)} className={`${touchArea} before:-inset-y-2 z-10 inline-flex min-h-7 items-center gap-1 whitespace-nowrap rounded-md hover:text-primary ${focusRing}`}>
            <ListChecks size={15} aria-hidden="true" /><span className="tabular-nums">{doneSteps} de {steps.length}</span><ChevronDown size={14} aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${stepsOpen ? 'rotate-180' : ''}`} />
          </button>}
          {task.client && <span className="inline-flex min-w-0 items-center gap-1" title={`Cliente: ${task.client.nome}`}><Contact size={14} aria-hidden="true" className="shrink-0 text-slate-400" /><span className="truncate"><span className="sr-only">Cliente: </span>{task.client.nome}</span></span>}
          {showAssignee && task.assignee && <span className="min-w-0 truncate" title={`Responsável: ${task.assignee.nome}`}><span className="sr-only">Responsável: </span>{task.assignee.nome}</span>}
        </div>
        {stepsOpen && steps.length > 0 && <Steps task={task} actions={actions} />}
      </div>
    </div>
  </article>;
}

// O que acompanha o mouse enquanto a tarefa é arrastada.
export const DraggedTask = ({ task }) => <div className="app-floating w-64 cursor-grabbing rounded-xl px-3 py-2.5 text-[15px] font-semibold leading-6 text-slate-900"><span className="line-clamp-2">{task.title}</span></div>;
