import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigationType, useSearchParams } from 'react-router-dom';
import { DndContext, DragOverlay, MouseSensor, pointerWithin, useSensor, useSensors } from '@dnd-kit/core';
import { ArrowLeft, ListTodo, MoreHorizontal, Plus, Trash2, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmModal from '../components/ConfirmModal';
import FancySelect from '../components/FancySelect';
import SearchInput from '../components/SearchInput';
import TodayAgenda from '../components/dashboard/TodayAgenda';
import DayDropBar from '../components/tasks/DayDropBar';
import DoneLog from '../components/tasks/DoneLog';
import TaskCard, { DraggedTask } from '../components/tasks/TaskCard';
import TaskColumn, { DayGroup } from '../components/tasks/TaskColumn';
import TaskEditor from '../components/tasks/TaskEditor';
import TaskFigures from '../components/tasks/TaskFigures';
import TaskQuickAdd from '../components/tasks/TaskQuickAdd';
import WeekTowers from '../components/tasks/WeekTowers';
import Band, { BandTabs, BandToggle } from '../components/ui/Band';
import Button from '../components/ui/Button';
import DiscardPrompt from '../components/ui/DiscardPrompt';
import Popover from '../components/ui/Popover';
import { useAuth } from '../context/AuthContext';
import useDoneTasks from '../hooks/useDoneTasks';
import useLayers from '../hooks/useLayers';
import useMobileLayout from '../hooks/useMobileLayout';
import useTaskBoard from '../hooks/useTaskBoard';
import { taskApi } from '../services/api';
import {
  dayTitle, doneDay, doneTitle, doneTowers, FOCUS, focusTest, groupDone, isLate, moveMessage, movePatch, orderTasks, peopleColumns, searchTasks, taskDay, timeColumns, undoPatch, weekDays, weekTowers,
} from '../utils/taskBoard';
import { taskDateLabel, taskToday } from '../utils/taskDates';
import { readTaskView, TASK_TABS, taskViewParams } from '../utils/taskViews';
import { loadView, savedChoice, savedText, saveView } from '../utils/savedView';
import '../components/tasks/tasks.css';

const lower = text => text.charAt(0).toLowerCase() + text.slice(1);
const FIGURES = {
  mine: ['late', 'waiting', 'none', 'important'],
  team: ['late', 'waiting', 'none', 'important', 'delegated'],
  social: ['late', 'none', 'important'],
};
const SHORT = { waiting: 'Aguardando', delegated: 'Delegadas' };
const DONE_KINDS = [{ value: '', label: 'Todas' }, { value: 'social', label: 'Publicações' }, { value: 'delegated', label: 'Delegadas por mim', manager: true }];

const VIEW_KEY = 'motive-tasks-list';
const QUEUE_ORDERS = [{ value: 'date', label: 'Por data' }, { value: 'manual', label: 'Ordem da fila' }];
const cleanView = saved => ({
  query: savedText(saved.query), listId: savedText(saved.listId),
  queueOrder: savedChoice(saved.queueOrder, QUEUE_ORDERS.map(item => item.value), 'date'), doneKind: savedChoice(saved.doneKind, DONE_KINDS.map(item => item.value), ''),
});

// Um dia fica dentro de "Próximos dias": vale o menor lugar embaixo do mouse.
const smallestUnderPointer = args => {
  const area = id => { const rect = args.droppableRects.get(id); return rect ? rect.width * rect.height : Infinity; };
  return pointerWithin(args).sort((a, b) => area(a.id) - area(b.id)).slice(0, 1);
};

function useToday() {
  const [today, setToday] = useState(taskToday);
  useEffect(() => { const timer = setInterval(() => setToday(taskToday()), 60000); return () => clearInterval(timer); }, []);
  return today;
}

function useDebounced(value, delay) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setSettled(value), delay); return () => clearTimeout(timer); }, [value, delay]);
  return settled;
}

const Skeleton = () => <div role="status" className="task-board" style={{ '--columns': 3 }}>
  {[3, 2, 4].map((cards, column) => <div key={column} aria-hidden="true" className="space-y-2">
    <div className="mb-3 h-6 w-28 rounded bg-slate-200 motion-safe:animate-pulse" />
    {Array.from({ length: cards }, (_, card) => <div key={card} className="h-20 rounded-xl bg-white motion-safe:animate-pulse" />)}
  </div>)}
  <span className="sr-only">Carregando tarefas…</span>
</div>;

// Menu da lista escolhida: por enquanto, só excluir (as tarefas ficam, sem lista).
function ListMenu({ list, onDelete }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  return <>
    <button ref={buttonRef} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`Opções da lista ${list.name}`} onClick={() => setOpen(value => !value)} className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><MoreHorizontal size={19} aria-hidden="true" /></button>
    {open && <Popover anchorRef={buttonRef} align="right" label={`Opções da lista ${list.name}`} onClose={() => setOpen(false)} className="w-56 p-1.5">
      <p className="flex items-center gap-2 px-2.5 py-1.5 text-[13px] text-slate-600">{list.shared ? <Users size={14} aria-hidden="true" /> : <ListTodo size={14} aria-hidden="true" />}{list.shared ? 'Lista da equipe' : 'Lista pessoal'}</p>
      <button type="button" onClick={() => { setOpen(false); onDelete(); }} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-red-600 hover:bg-red-50"><Trash2 size={16} aria-hidden="true" />Excluir lista</button>
    </Popover>}
  </>;
}

const PersonHeading = ({ column, own, onOpen }) => <button type="button" onClick={onOpen} title={`Ver o quadro de ${column.title}`} className="-ml-1.5 flex min-w-0 items-center gap-2 rounded-lg py-1 pl-1.5 pr-2 text-left transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
  <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-marca-200 text-[13px] font-semibold text-marca-800">{column.title.charAt(0).toUpperCase()}</span>
  <span className="min-w-0">
    <span className="font-wide block truncate text-[15px] font-semibold leading-5 text-slate-900">{column.title}{own && <span className="font-normal text-slate-600"> (você)</span>}{!column.user.isActive && <span className="font-normal text-slate-600"> (inativo)</span>}</span>
    <span className="block text-[13px] font-normal leading-4 text-slate-600">{column.tasks.length || 'Nada pendente'}{column.tasks.length > 0 && (column.tasks.length === 1 ? ' tarefa' : ' tarefas')}{column.late > 0 && <span className="font-semibold text-amber-700">, {column.late} {column.late === 1 ? 'atrasada' : 'atrasadas'}</span>}</span>
  </span>
</button>;

export default function Tasks() {
  const [params, setParams] = useSearchParams();
  // No endereço: `task` (a tarefa aberta). Janela por cima: { kind: 'new', initial } ou { kind: 'list' }.
  const layers = useLayers();
  const { dialog, back: goBack } = layers;
  const { user } = useAuth();
  const mobile = useMobileLayout();
  const today = useToday();
  const board = useTaskBoard();
  const { options, tasks } = board;
  const isManager = user?.role === 'ADM';
  const userId = user?.id ?? options?.userId;

  const place = readTaskView(params, isManager);
  const { tab, focus, person } = place;
  const goTo = next => { setParams(current => taskViewParams(current, next), { replace: true }); setAdding({ key: 0 }); };
  const setFocus = next => goTo({ ...place, focus: next });
  const clientId = Number(params.get('client')) || null;
  const linkedTaskId = params.get('task') || '';
  const newPropertyId = params.get('newProperty') || '';

  // Quem volta de outra tela encontra a busca e a lista que escolheu; pelo menu, a tela começa do zero.
  const returning = useNavigationType() === 'POP';
  const [startView] = useState(() => (returning ? loadView(sessionStorage, VIEW_KEY, user?.id, cleanView) : cleanView({})));
  const [query, setQuery] = useState(startView.query);
  const doneQuery = useDebounced(query.trim(), 250);
  const [listId, setListId] = useState(startView.listId);
  const [queueOrder, setQueueOrder] = useState(startView.queueOrder);
  const [doneKind, setDoneKind] = useState(startView.doneKind);
  useEffect(() => saveView(sessionStorage, VIEW_KEY, user?.id, { query, listId, queueOrder, doneKind }), [user?.id, query, listId, queueOrder, doneKind]);
  // Com que dia e pessoa o campo de nova tarefa abre; muda pelo "+" das colunas.
  const [adding, setAdding] = useState({ key: 0 });
  // O que o endereço pede e já chegou: a tarefa aberta e o imóvel da publicação nova.
  const [opened, setOpened] = useState(null);
  const [publishing, setPublishing] = useState(null);
  const [initialClient, setInitialClient] = useState(null);
  const [reordering, setReordering] = useState(false);
  const [reopening, setReopening] = useState(null);

  const done = useDoneTasks({ active: tab === 'done', person, kind: doneKind, query: doneQuery, version: board.saves });

  // Tarefa pedida pelo endereço (avisos, Dashboard, ficha do cliente).
  const { markSeen } = board;
  const openTask = opened && String(opened.id) === linkedTaskId ? opened : null;
  const wantedTaskId = openTask ? '' : linkedTaskId;
  useEffect(() => {
    if (!wantedTaskId) return undefined;
    const controller = new AbortController();
    taskApi(`/${encodeURIComponent(wantedTaskId)}`, { signal: controller.signal })
      .then(task => { setOpened(task); return markSeen(task.id); })
      .catch(failure => { if (!controller.signal.aborted) { toast.error(failure.message); goBack({ task: null }); } });
    return () => controller.abort();
  }, [wantedTaskId, markSeen, goBack]);
  // Fechada, a tarefa é buscada de novo se for reaberta pelo "avançar": ela pode ter mudado.
  useEffect(() => { if (!linkedTaskId) setOpened(null); }, [linkedTaskId]);
  // Publicação pedida pela página do imóvel.
  useEffect(() => {
    if (!newPropertyId) return undefined;
    const controller = new AbortController();
    taskApi(`/properties?id=${encodeURIComponent(newPropertyId)}`, { signal: controller.signal }).then(items => {
      if (!items.length) throw new Error('Imóvel não encontrado.');
      setPublishing(items[0]);
    }).catch(failure => { if (!controller.signal.aborted) toast.error(failure.message); });
    return () => controller.abort();
  }, [newPropertyId]);
  useEffect(() => {
    if (!clientId || !options?.canReadClients) return undefined;
    const controller = new AbortController();
    taskApi(`/clients?id=${clientId}`, { signal: controller.signal }).then(clients => setInitialClient(clients[0] || null)).catch(() => {});
    return () => controller.abort();
  }, [clientId, options?.canReadClients]);
  const client = initialClient?.id === clientId ? initialClient : null;

  // Painel de detalhes: { task } mostra uma, { initial } cria.
  const editor = dialog?.kind === 'new' ? { initial: dialog.initial } : openTask ? { task: openTask }
    : publishing && String(publishing.id) === newPropertyId ? { initial: { property: publishing, social: true } } : null;
  const closeEditor = () => { if (dialog) layers.closeDialog(); else goBack({ task: null, newProperty: null, ...(newPropertyId ? { view: 'social' } : {}) }); };

  // Do conjunto maior ao que aparece: a aba, depois cliente, lista e pesquisa, e por fim o recorte do topo.
  const view = useMemo(() => {
    if (!tasks || !options) return null;
    const mine = tasks.filter(task => task.assigneeId === userId);
    const social = tasks.filter(task => task.category === 'SOCIAL');
    const byTab = { mine, team: person ? tasks.filter(task => task.assigneeId === person) : tasks, social, done: [] }[tab];
    const chosen = searchTasks(byTab.filter(task => (!clientId || task.clientId === clientId) && (!listId || String(task.listId ?? '') === listId)), tab === 'done' ? '' : query);
    const context = { today, userId };
    const shown = focus ? chosen.filter(task => focusTest(focus)(task, context)) : chosen;
    return {
      counts: { mine: mine.length, team: tasks.length, social: social.length },
      chosen, shown, towers: weekTowers(chosen, today), days: weekDays(today, mine),
      figures: (FIGURES[person ? 'mine' : tab] || []).map(key => ({ key, label: FOCUS[key].title, short: SHORT[key], count: chosen.filter(task => FOCUS[key].test(task, context)).length })),
    };
  }, [tasks, options, userId, tab, person, clientId, listId, query, focus, today]);

  const open = task => { setOpened(task); layers.push({ task: task.id }); if (task.isNew) markSeen(task.id); };
  const move = (task, target) => {
    const patch = movePatch(task, target, { today, lists: options.lists });
    if (!patch) return;
    const fields = patch.assigneeId ? { ...patch, assignee: options.users.find(item => item.id === patch.assigneeId) } : patch;
    board.change(task, patch, { fields, message: moveMessage(task, patch, { today, users: options.users }), undo: undoPatch(task, patch) });
  };
  const shift = async (task, direction) => {
    if (reordering) return;
    setReordering(true);
    try { await taskApi(`/${task.id}/social-order`, { method: 'PATCH', body: { version: task.version, direction } }); }
    catch (failure) { toast.error(failure.message); }
    finally { setReordering(false); board.reload(); }
  };
  const actions = { open, move, shift, change: board.change, complete: board.complete, remove: board.remove };
  const reopen = async task => {
    setReopening(task.id);
    await board.change(task, { status: 'TODO' }, { fields: {}, message: 'Tarefa reaberta.', undo: { status: 'DONE' } });
    setReopening(null);
  };

  const describeCreated = created => {
    const day = taskDay(created, today);
    const when = day === 'none' ? 'sem prazo' : `para ${lower(day === 'later' ? taskDateLabel(created.dueDate, today) : dayTitle(day, today))}`;
    const noun = created.category === 'SOCIAL' ? 'Publicação criada' : 'Tarefa criada';
    return `${noun}${created.assigneeId === userId ? '' : ` com ${created.assignee?.nome}`}, ${when}.`;
  };
  const announceCreated = created => toast.success(describeCreated(created), { action: { label: 'Abrir', onClick: () => open(created) } });
  const quickCreate = async ({ title, dueDate, assigneeId }) => {
    try {
      announceCreated(await board.create({
        title, assigneeId: Number(assigneeId) || options.userId, ...(dueDate ? { dueDate } : {}),
        ...(tab === 'social' ? { category: 'SOCIAL' } : {}), ...(listId ? { listId: Number(listId) } : {}), ...(clientId && options.canReadClients ? { clientId } : {}),
        ...(focus === 'important' ? { important: true } : {}), ...(focus === 'waiting' && tab !== 'social' ? { status: 'WAITING' } : {}),
      }));
      return true;
    } catch (failure) { toast.error(failure.message); return false; }
  };

  // Arrastar: só com mouse. No celular, o dia e a pessoa se trocam pelo próprio cartão.
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }));
  const [dragged, setDragged] = useState(null);
  const bandRef = useRef(null);
  const [bandHidden, setBandHidden] = useState(false);
  const drop = ({ active, over }) => {
    setDragged(null);
    if (over?.data.current) move(active.data.current.task, over.data.current);
  };

  const people = options?.canManageAll ? options.users : [];
  const newTaskLabel = tab === 'social' ? 'Nova publicação' : 'Nova tarefa';
  const focusDate = /^\d{4}/.test(focus) ? focus : focus === 'today' ? 'today' : '';
  const start = { day: focusDate, person: String(person || userId || ''), ...adding };
  const addWith = preset => () => setAdding(current => ({ ...preset, focus: true, key: current.key + 1 }));
  const openNew = () => layers.openDialog({ kind: 'new', initial: { social: tab === 'social', assigneeId: person, client, listId, dueDate: focusDate === 'today' ? today : focusDate } });

  const card = (task, more) => <TaskCard key={task.id} task={task} today={today} days={view.days} people={people} actions={actions} draggable={!mobile} showAssignee={task.assigneeId !== userId && !person} {...more} />;
  const cards = (items, more) => items.map(task => card(task, more));

  const renderTime = () => {
    const columns = timeColumns(view.shown, today).filter(column => column.key !== 'waiting' || column.tasks.length);
    const nothing = !view.chosen.length && !query && !clientId && !listId;
    const empty = {
      today: nothing ? 'Nada para hoje. Escreva a primeira tarefa no campo acima.' : 'Nada para hoje.',
      next: 'Nenhuma tarefa com dia marcado.',
      none: 'Nenhuma tarefa sem prazo.',
    };
    return <div className="task-board" style={{ '--columns': columns.length }}>
      {columns.map(column => <TaskColumn key={column.key} id={column.key} target={{ column: column.key }} title={column.title} count={column.tasks.length} tone={column.key === 'today' && column.tasks.some(task => isLate(task, today)) ? 'late' : column.key}
        addLabel={{ today: 'Nova tarefa para hoje', next: 'Nova tarefa para amanhã', none: 'Nova tarefa sem prazo' }[column.key]}
        onAdd={column.key === 'waiting' ? null : addWith({ day: { today: 'today', next: view.days[1].key, none: '' }[column.key] })}
        empty={column.tasks.length ? null : empty[column.key]}>
        {column.key === 'today' && tab === 'mine' && user?.role !== 'CORRETOR' && !query && <TodayAgenda inline />}
        {column.groups ? column.groups.map(group => <DayGroup key={group.key} group={group}>{cards(group.tasks)}</DayGroup>) : cards(column.tasks, { showWaiting: false })}
      </TaskColumn>)}
    </div>;
  };
  const renderPeople = () => {
    const columns = peopleColumns(view.shown, options.users, today).filter(column => column.tasks.length || !(focus || query || clientId || listId));
    return <div className="task-board task-board-wide kanban-scroll" style={{ '--columns': columns.length }}>
      {columns.map(column => <TaskColumn key={column.key} id={`person-${column.key}`} target={column.user.isActive ? { person: column.user.id } : null} tone={column.late ? 'late' : column.tasks.length ? 'today' : 'none'}
        heading={<PersonHeading column={column} own={column.user.id === userId} onOpen={() => goTo({ tab: 'team', person: column.user.id })} />}
        addLabel={`Nova tarefa para ${column.title}`} onAdd={column.user.isActive ? addWith({ person: column.key, day: focusDate }) : null}>
        {cards(column.tasks, { showAssignee: false })}
      </TaskColumn>)}
    </div>;
  };
  const renderQueue = () => {
    const manual = queueOrder === 'manual';
    const ordered = manual ? [...view.shown].sort((a, b) => a.socialOrder - b.socialOrder || a.id - b.id) : orderTasks(view.shown);
    // A fila só muda de ordem inteira: com filtro, "subir" trocaria com uma publicação que não está à vista.
    const whole = view.shown.length === view.counts.social && options.canManageAll;
    return <div className="task-gallery">
      {ordered.map((task, index) => card(task, { cover: true, draggable: !mobile && !manual, position: manual ? { number: index + 1, up: whole && !reordering && index > 0, down: whole && !reordering && index < ordered.length - 1 } : null }))}
    </div>;
  };

  const focusTitle = focus && (tab === 'done' ? doneTitle(focus, today) : FOCUS[focus]?.title || dayTitle(focus, today));
  const lastWeek = tab === 'done' ? doneTowers(done.tasks || [], today) : null;
  const doneTasks = tab === 'done' && done.tasks ? (focus ? done.tasks.filter(task => doneDay(task) === focus) : done.tasks) : null;
  const shownCount = tab === 'done' ? doneTasks?.length : view?.shown.length;
  const scoped = Boolean(focus || query || clientId || listId);
  const activeList = options?.lists.find(list => String(list.id) === listId);
  const canDeleteList = Boolean(activeList && (options.canManageAll || (!activeList.shared && activeList.ownerId === options.userId)));
  const deleteList = async () => {
    try {
      await taskApi(`/lists/${activeList.id}`, { method: 'DELETE' });
      toast.success(`Lista “${activeList.name}” excluída. As tarefas dela continuam aqui.`);
      setListId('');
      board.reload();
    } catch (failure) { toast.error(failure.message); }
  };
  const chosenPerson = person && options?.users.find(item => item.id === person);
  const error = tab === 'done' ? done.error || board.error : board.error;
  const tabs = TASK_TABS.filter(item => !item.manager || isManager).map(item => ({ value: item.key, label: item.label, count: view?.counts[item.key] || undefined }));

  // No celular, com dois seletores, a busca fica em uma linha e eles na de baixo.
  const twoRows = tab === 'done' ? options?.canManageAll : tab === 'social' && options?.lists.length > 0;
  const search = <SearchInput className={`min-w-0 flex-1 lg:w-40 lg:flex-none xl:w-60 ${!twoRows ? '' : tab === 'done' ? 'max-lg:order-first max-lg:basis-full' : 'max-lg:basis-[calc(100%-4rem)]'}`} label="Pesquisar tarefas" placeholder="Pesquisar" value={query} onChange={setQuery} onClear={() => setQuery('')} />;

  let content;
  if (tab === 'done') {
    content = !doneTasks ? !error && <Skeleton /> : doneTasks.length ? <>
      <DoneLog groups={groupDone(doneTasks, today)} busy={reopening} showAssignee={isManager && !person} onOpen={open} onReopen={reopen} />
      {done.hasMore && !focus && <div className="mt-5 text-center"><Button variant="secondary" loading={done.loadingMore} onClick={done.more}>Mostrar mais antigas</Button></div>}
    </> : <Empty title={scoped || doneKind || person ? 'Nada concluído com esses filtros' : 'Nada concluído ainda'} text={scoped || doneKind || person ? '' : 'O que você concluir fica guardado aqui, por dia.'} />;
  } else if (!view) content = !error && <Skeleton />;
  else if (scoped && !view.shown.length && !dragged) content = <Empty title={query ? `Nenhuma tarefa com “${query.trim()}”` : focus === 'late' ? 'Nada atrasado' : 'Nenhuma tarefa aqui'} text={focusDate ? 'Use o campo acima para criar uma já neste dia.' : ''} />;
  else if (tab === 'social') content = view.shown.length ? renderQueue() : <Empty title="Nenhuma publicação na fila" text="Crie uma pelo campo acima ou pelo botão Publicação, na página do imóvel." />;
  else if (tab === 'team' && !person) content = renderPeople();
  else if (focus) content = <div className="task-gallery">{cards(orderTasks(view.shown))}</div>;
  else content = renderTime();

  return <DndContext sensors={sensors} collisionDetection={smallestUnderPointer} accessibility={{ screenReaderInstructions: { draggable: '' } }}
    onDragStart={({ active }) => { setDragged(active.data.current.task); setBandHidden((bandRef.current?.getBoundingClientRect().bottom ?? 999) < 200); }} onDragEnd={drop} onDragCancel={() => setDragged(null)}>
    <div className="task-page min-h-full">
      <div ref={bandRef}><Band
        tabs={<BandTabs label="Tarefas" value={tab} onChange={next => goTo({ tab: next })} tabs={tabs} />}
        actions={!mobile && <Button variant="band" disabled={!options} onClick={openNew}><Plus size={18} aria-hidden="true" />{newTaskLabel}</Button>}
      >
        {chosenPerson && <p className="flex items-center gap-1 pt-2 text-sm text-marca-200 lg:pt-3">
          <button type="button" onClick={() => goTo({ tab })} className="-ml-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><ArrowLeft size={16} aria-hidden="true" />Toda a equipe</button>
          <span>{tab === 'done' ? 'Concluídas por' : 'Quadro de'} <strong className="font-semibold text-white">{chosenPerson.nome}</strong></span>
        </p>}
        <div className="mt-2 grid gap-x-10 gap-y-3 lg:mt-4 xl:grid-cols-[minmax(0,1fr)_20rem] compact:mt-3 xl:compact:grid-cols-[minmax(0,1fr)_23.5rem]">
          {tab === 'done' ? <WeekTowers done towers={lastWeek} focus={focus} onFocus={setFocus} empty={done.tasks ? 'Nada concluído nesta semana.' : ''} />
            : view ? <WeekTowers towers={view.towers} focus={focus} onFocus={setFocus} dragging={Boolean(dragged)} empty={mobile || !view.chosen.length ? 'Nenhum dia marcado nesta semana.' : 'Nenhum dia marcado. Arraste uma tarefa até aqui e solte no dia em que ela vai ser feita.'} /> : <div className={`h-40 rounded-lg lg:h-[11.25rem] ${error ? '' : 'bg-white/5'}`} />}
          {view && tab !== 'done' && <TaskFigures figures={view.figures} focus={focus} onFocus={setFocus} className="grid gap-1 self-end max-xl:auto-cols-fr max-xl:grid-flow-col xl:grid-cols-2" />}
          {tab === 'done' && done.tasks && <p className="self-end px-3 pb-1.5 max-lg:px-2"><span className="block text-[13px] leading-5 text-marca-200">Concluídas nos últimos sete dias</span><span className="font-display block text-[1.375rem] font-semibold leading-7 tabular-nums">{lastWeek.reduce((sum, day) => sum + day.count, 0)}</span></p>}
        </div>
      </Band></div>

      <div className="mx-auto max-w-[1600px] px-3 py-3 lg:px-7 lg:pb-8 lg:pt-4 compact:px-4 compact:pt-3">
        <div className="flex flex-wrap items-start gap-2">
          {tab === 'done' ? <div className="flex min-w-0 max-lg:flex-1 lg:mr-auto">
            <FancySelect className="w-52 max-lg:min-w-0 max-lg:flex-1" ariaLabel="Mostrar" value={doneKind} onChange={setDoneKind} options={DONE_KINDS.filter(kind => !kind.manager || isManager)} />
          </div> : <div className="min-w-0 flex-1 max-lg:basis-full">
            <TaskQuickAdd key={`${tab}-${person}-${focus}-${adding.key}`} today={today} days={view?.days || []} people={people.filter(item => item.isActive).map(item => ({ value: String(item.id), label: item.id === userId ? `${item.nome} (você)` : item.nome }))}
              start={start} disabled={!view} onCreate={quickCreate} label={tab === 'social' ? 'Título da nova publicação' : 'Título da nova tarefa'} placeholder={tab === 'social' ? 'Nova publicação' : mobile ? 'Ligar para o cartório amanhã' : 'Nova tarefa. Pode dizer o dia: “Ligar para o cartório amanhã”'} />
          </div>}
          {search}
          {tab === 'done' && options?.canManageAll && <FancySelect className="w-52 max-lg:min-w-0 max-lg:flex-1" ariaLabel="Concluídas por" value={String(person || '')} onChange={value => goTo({ tab, focus, person: Number(value) || null })} options={[{ value: '', label: 'Toda a equipe' }, ...options.users.map(item => ({ value: String(item.id), label: item.nome }))]} />}
          {tab === 'social' && <FancySelect className={`w-36 max-lg:min-w-0 max-lg:flex-1 xl:w-44 ${twoRows ? 'max-lg:order-1 max-lg:basis-[40%]' : ''}`} ariaLabel="Ordenar publicações" value={queueOrder} onChange={setQueueOrder} options={QUEUE_ORDERS} />}
          {tab !== 'done' && options?.lists.length > 0 && <div className={`flex max-lg:min-w-0 max-lg:flex-1 ${twoRows ? 'max-lg:order-1 max-lg:basis-[40%]' : ''}`}><FancySelect className="w-40 max-lg:min-w-0 max-lg:flex-1 xl:w-44" ariaLabel="Lista" value={listId} onChange={setListId} options={[{ value: '', label: 'Todas as listas' }, ...options.lists.map(list => ({ value: String(list.id), label: `${list.name}${list.shared ? ' (equipe)' : ''}` }))]} />{canDeleteList && <ListMenu list={activeList} onDelete={() => layers.openDialog({ kind: 'list' })} />}</div>}
          {mobile && tab !== 'done' && <Button size="touch" disabled={!options} onClick={openNew} aria-label={`${newTaskLabel} com detalhes`} title={newTaskLabel}><Plus size={20} aria-hidden="true" /></Button>}
        </div>

        {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error} <button type="button" onClick={() => { board.reload(); done.retry(); }} className="font-semibold underline">Tentar novamente</button></p>}
        {board.hidden > 0 && <p className="mt-3 text-sm text-slate-600">São muitas tarefas pendentes: {board.hidden} mais distantes não aparecem aqui.</p>}

        {(focus || clientId) && <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="font-display text-lg font-semibold leading-7 text-slate-900">{focusTitle || 'Tarefas do cliente'}{shownCount > 0 && <span className="ml-2 text-base font-normal tabular-nums tracking-normal text-slate-600 [font-stretch:100%]">{shownCount}</span>}</h2>
          {clientId && <span className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-primary/10 pl-3 text-sm text-primary">{client?.nome || 'Cliente'}<button type="button" aria-label="Mostrar tarefas de todos os clientes" onClick={() => setParams(current => { const next = new URLSearchParams(current); next.delete('client'); if (tab !== 'mine') next.set('view', tab); return next; }, { replace: true })} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X size={15} aria-hidden="true" /></button></span>}
          {focus && <button type="button" onClick={() => setFocus('')} className="min-h-9 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Mostrar todas</button>}
        </div>}

        <div className={focus || clientId ? 'mt-2' : 'mt-5 compact:mt-4'}>{content}</div>
      </div>
    </div>

    {dragged && bandHidden && <DayDropBar days={view.days} />}
    <DragOverlay dropAnimation={null}>{dragged && <DraggedTask task={dragged} />}</DragOverlay>
    <ConfirmModal isOpen={dialog?.kind === 'list' && canDeleteList} onClose={layers.closeDialog} onConfirm={deleteList} title="Excluir lista?" message={`A lista “${activeList?.name || ''}” será excluída. As tarefas dela não são apagadas: continuam em Tarefas, sem lista.`} confirmText="Excluir lista" confirmColor="red" />
    {editor && options && view && <TaskEditor key={editor.task?.id || 'new'} task={editor.task || null} initial={editor.initial} options={options} days={view.days} onClose={closeEditor} onUnsaved={layers.setUnsaved} onOpenTask={id => layers.replace({ view: 'social', task: id, newProperty: null }, { dialog: undefined, top: undefined })} onConflict={board.reload} onListsChanged={board.reload} onRemove={board.remove}
      onSaved={(saved, { created }) => { board.accept(saved); if (created && saved.status !== 'DONE') announceCreated(saved); }} />}
    <DiscardPrompt asking={layers.asking} message={editor?.task ? 'As mudanças nesta tarefa ainda não foram salvas.' : 'A tarefa ainda não foi salva.'} />
  </DndContext>;
}

const Empty = ({ title, text }) => <div className="px-1 py-6">
  <p className="font-semibold text-slate-900">{title}</p>
  {text && <p className="mt-1 max-w-md text-sm leading-6 text-slate-600">{text}</p>}
</div>;
