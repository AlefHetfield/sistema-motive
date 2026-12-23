import useMobileLayout from '../hooks/useMobileLayout';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import TaskPropertyCard from '../components/TaskPropertyCard';
import { Check, Star, Sun, ListTodo, CalendarDays, Clock, Plus, Trash2, Users, ArrowLeft, ArrowRight, ArrowUp, ArrowDown, MoreHorizontal, StickyNote, LockKeyhole, PanelLeftClose, PanelLeftOpen, LayoutList, LayoutGrid, LoaderCircle, AlertCircle, Contact, Megaphone, Send, Hourglass, SearchX, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { taskApi } from '../services/api';
import TaskEditor from '../components/TaskEditor';
import FancySelect from '../components/FancySelect';
import SearchInput from '../components/SearchInput';
import ConfirmModal from '../components/ConfirmModal';
import { taskToday, taskDueBadge } from '../utils/taskDates';
import { balanceColumns, estimateTaskHeight, groupTasks } from '../utils/taskGroups';

const views = [['all','Tarefas',ListTodo],['day','Meu dia',Sun],['important','Importantes',Star],['overdue','Atrasadas',Clock],['planned','Planejadas',CalendarDays],['waiting','Aguardando retorno',Hourglass],['social','Redes Sociais',Megaphone],['delegated','Delegadas por mim',Send],['done','Concluídas',Check]];
const today = taskToday;
const inputClass = 'rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-primary';
const summaryKey = { all: 'all', day: 'myDay', important: 'important', overdue: 'overdue', planned: 'planned', waiting: 'waiting', social: 'social', delegated: 'delegated', done: 'done' };
const focusRefreshInterval = 30000;
// Tempo da animação de saída do cartão (concluir, excluir, tirar da visualização). Igual ao .task-leaving do CSS.
const leaveAnimationMs = 420;
const chipClass = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium';
const dueChipClass = {
  overdue: `${chipClass} bg-rose-50 text-rose-700`,
  today: `${chipClass} bg-amber-50 text-amber-800`,
  soon: `${chipClass} bg-sky-50 text-sky-800`,
  later: `${chipClass} bg-slate-100 text-slate-600`,
  muted: 'inline-flex items-center gap-1 text-[11px] text-slate-400',
};
// Ações do cartão: no computador aparecem ao passar o mouse (ver .task-quiet-action no CSS).
const quietActionClass = 'task-quiet-action flex h-8 w-8 items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30';
const groupTitleClass = { overdue: 'text-rose-700', today: 'text-primary' };
// Celular: visualizações e listas em chips com rolagem lateral, no lugar do menu lateral.
const mobileChipClass = 'inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-semibold transition';

export default function Tasks() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const mobile = useMobileLayout();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const mobileChipsRef = useRef(null);
  const [taskLayout, setTaskLayout] = useState(() => typeof window !== 'undefined' && window.localStorage.getItem('motive-task-layout') === 'list' ? 'list' : 'grid');
  const [openActionTaskId, setOpenActionTaskId] = useState(null);
  useEffect(() => {
    if (openActionTaskId == null) return undefined;
    const closeOutside = event => {
      const actions = document.getElementById(`task-actions-trigger-${openActionTaskId}`)?.closest('[data-task-actions]');
      if (!actions?.contains(event.target)) setOpenActionTaskId(null);
    };
    const closeOnEscape = event => {
      if (event.key !== 'Escape') return;
      setOpenActionTaskId(null);
      document.getElementById(`task-actions-trigger-${openActionTaskId}`)?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [openActionTaskId]);
  const clientId = params.get('client') || '';
  const linkedTaskId = params.get('task') || '';
  const [options, setOptions] = useState(null);
  const [view, setView] = useState(() => views.some(item => item[0] === params.get('view')) ? params.get('view') : 'all');
  const [socialOrder, setSocialOrder] = useState('date');
  const [socialDone, setSocialDone] = useState(false);
  const [initialProperty, setInitialProperty] = useState(null);
  const newPropertyId = params.get('newProperty') || '';
  useEffect(() => {
    if (!newPropertyId) return;
    const controller = new AbortController();
    setView('social'); setInitialProperty(null); setEditor(null);
    taskApi(`/properties?id=${encodeURIComponent(newPropertyId)}`, { signal: controller.signal }).then(items => {
      if (!items.length) throw new Error('Imóvel não encontrado.');
      setInitialProperty(items[0]); setEditor({ new: true });
    }).catch(err => { if (!controller.signal.aborted) toast.error(err.message); });
    return () => controller.abort();
  }, [newPropertyId]);
  const [delegatedStatus, setDelegatedStatus] = useState('pending');
  const [listId, setListId] = useState('');
  const [chosenAssigneeId, setAssigneeId] = useState(() => params.get('mine') === '1' && user?.id ? String(user.id) : '');
  // "Meu dia" é sempre o próprio: o responsável escolhido em outra visualização não vale ali.
  const assigneeId = view === 'day' ? '' : chosenAssigneeId;
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const term = query.trim();
    if (term === search) return undefined;
    const timer = setTimeout(() => { setSearch(term); setPage(1); }, 250);
    return () => clearTimeout(timer);
  }, [query, search]);
  const [revision, setRevision] = useState(0);
  const [optionsRevision, setOptionsRevision] = useState(0);
  const pendingChanges = useRef(new Map());
  const reloadAfterConflict = useRef(false);
  const mutationRevision = useRef(0);
  const lastRefreshAt = useRef(0);
  const activeListRequest = useRef(null);
  const loadedQueryKey = useRef(null);
  const pauseFocusRefresh = useRef(false);
  const mounted = useRef(true);
  const [optimisticChanges, setOptimisticChanges] = useState(new Map());
  // Cartões saindo da lista com animação: id → versão salva (já concluída/excluída).
  const leavingRef = useRef(new Map());
  const [leaving, setLeaving] = useState(new Map());
  // Tarefas criadas pelo campo rápido ficam no topo ("Adicionadas agora") até trocar a visualização.
  const [recentlyAdded, setRecentlyAdded] = useState({ key: '', ids: [] });
  const [stepSaveFeedback, setStepSaveFeedback] = useState(new Map());
  const stepFeedbackTimers = useRef(new Map());
  useEffect(() => {
    const feedbackTimers = stepFeedbackTimers.current;
    mounted.current = true;
    return () => {
      mounted.current = false;
      feedbackTimers.forEach(timer => window.clearTimeout(timer));
      feedbackTimers.clear();
    };
  }, []);
  useEffect(() => {
    const refresh = () => {
      if (document.hidden || pendingChanges.current.size || pauseFocusRefresh.current || activeListRequest.current || Date.now() - lastRefreshAt.current < focusRefreshInterval) return;
      lastRefreshAt.current = Date.now();
      setRevision(value => value + 1);
      setOptionsRevision(value => value + 1);
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const [currentDay, setCurrentDay] = useState(taskToday);
  useEffect(() => { const timer = setInterval(() => setCurrentDay(taskToday()), 60000); return () => clearInterval(timer); }, []);
  const [data, setData] = useState(null);
  const [summary, setSummary] = useState(null);
  const [summaryRevision, setSummaryRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState(null);
  const [newTitle, setNewTitle] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);
  const [busy, setBusy] = useState(false);
  pauseFocusRefresh.current = busy || creatingTask;
  const [newList, setNewList] = useState('');
  const [shared, setShared] = useState(false);
  const [listForm, setListForm] = useState(false);
  const [listMenuOpen, setListMenuOpen] = useState(false);
  const [confirmDeleteList, setConfirmDeleteList] = useState(false);
  useEffect(() => {
    if (!listMenuOpen) return undefined;
    const closeOutside = event => { if (!event.target.closest?.('[data-list-menu]')) setListMenuOpen(false); };
    const closeOnEscape = event => { if (event.key === 'Escape') setListMenuOpen(false); };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [listMenuOpen]);
  const [initialClient, setInitialClient] = useState(null);
  const taskViewRef = useRef(null);
  const queryKeyRef = useRef('');
  taskViewRef.current = { view, socialDone, delegatedStatus, assigneeId, clientId, listId, search, userId: options?.userId };
  const queryKey = JSON.stringify([view, socialDone, socialOrder, delegatedStatus, assigneeId, clientId, listId, search, page]);
  queryKeyRef.current = queryKey;
  useEffect(() => {
    if (!linkedTaskId) return;
    const controller = new AbortController();
    setEditor(null);
    taskApi(`/${encodeURIComponent(linkedTaskId)}`, { signal: controller.signal }).then(async task => {
      setEditor({ ...task, isNew: false });
      await taskApi(`/notifications/task/${task.id}/read`, { method: 'PATCH' }).catch(() => {});
      window.dispatchEvent(new Event('motive:task-notifications-changed'));
    }).catch(err => {
      if (!controller.signal.aborted) toast.error(err.message);
    });
    return () => controller.abort();
  }, [linkedTaskId]);
  const closeEditor = () => {
    setEditor(null);
    setInitialProperty(null);
    if (linkedTaskId || newPropertyId) setParams(current => { const next = new URLSearchParams(current); next.delete('task'); next.delete('newProperty'); return next; }, { replace: true });
  };
  const reload = () => setRevision(value => value + 1);
  useEffect(() => {
    const controller = new AbortController();
    taskApi('/options', { signal: controller.signal }).then(setOptions).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [optionsRevision]);
  useEffect(() => {
    // A refresh must not replace a pending change with an older server snapshot.
    // The last mutation triggers one refresh for the whole batch.
    if (pendingChanges.current.size) return;
    // Keep the current cards mounted when revalidating the same view.
    setLoading(loadedQueryKey.current !== queryKey);
    const controller = new AbortController();
    activeListRequest.current = controller;
    lastRefreshAt.current = Date.now();
    const startedAtRevision = mutationRevision.current;
    const filters = new URLSearchParams({ view, ...(view === 'social' ? { status: socialDone ? 'done' : 'pending', order: socialOrder } : {}), ...(view === 'delegated' ? { status: delegatedStatus } : {}), page: String(page), ...(listId ? { listId } : {}), ...(assigneeId ? { assigneeId } : {}), ...(clientId ? { clientId } : {}), ...(search ? { q:search } : {}) });
    const isCurrent = () => !controller.signal.aborted && startedAtRevision === mutationRevision.current;
    taskApi(`?${filters}`, { signal:controller.signal }).then(result => {
      if (isCurrent()) { loadedQueryKey.current = queryKey; setData(result); setError(''); }
    }).catch(err => { if (isCurrent()) setError(err.message); }).finally(() => {
      if (activeListRequest.current === controller) activeListRequest.current = null;
      if (isCurrent()) setLoading(false);
    });
    return () => {
      controller.abort();
      if (activeListRequest.current === controller) activeListRequest.current = null;
    };
  }, [view, listId, assigneeId, clientId, search, page, revision, currentDay, delegatedStatus, socialDone, socialOrder, queryKey]);
  useEffect(() => {
    const controller = new AbortController();
    const selection = new URLSearchParams({ ...(chosenAssigneeId ? { assigneeId: chosenAssigneeId } : {}), ...(clientId ? { clientId } : {}) }).toString();
    taskApi(`/summary${selection ? `?${selection}` : ''}`, { signal: controller.signal }).then(setSummary).catch(() => {});
    return () => controller.abort();
  }, [revision, currentDay, optionsRevision, summaryRevision, chosenAssigneeId, clientId]);
  useEffect(() => {
    if (!clientId || !options?.canReadClients) return;
    const controller = new AbortController();
    taskApi(`/clients?id=${clientId}`, { signal:controller.signal }).then(clients => setInitialClient(clients[0] || null)).catch(() => {});
    return () => controller.abort();
  }, [clientId, options?.canReadClients]);
  const filter = (nextView, nextList = '') => {
    setListMenuOpen(false);
    if (nextView === view && nextList === listId && page === 1) return;
    setView(nextView); setListId(nextList); setPage(1); setLoading(true);
  };
  // No celular, o chip escolhido fica visível (centralizado) na faixa de chips, sem mexer na rolagem da página.
  const listsLoaded = Boolean(options);
  useEffect(() => {
    const container = mobileChipsRef.current;
    const chip = container?.querySelector('[data-active]');
    if (!mobile || !container || !chip) return;
    const chipBox = chip.getBoundingClientRect();
    const left = container.scrollLeft + chipBox.left - container.getBoundingClientRect().left - (container.clientWidth - chipBox.width) / 2;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    container.scrollTo?.({ left: Math.max(0, left), behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [mobile, view, listId, listsLoaded]);
  const taskIsVisible = task => {
    if (!task || task.deletedAt) return false;
    const { view: currentView, socialDone: showSocialDone, delegatedStatus: currentDelegatedStatus, assigneeId: currentAssigneeId, clientId: currentClientId, listId: currentListId, search: currentSearch, userId } = taskViewRef.current;
    const taskAssigneeId = String(task.assigneeId ?? task.assignee?.id ?? '');
    if (currentAssigneeId && taskAssigneeId !== currentAssigneeId) return false;
    if (currentClientId && String(task.clientId ?? task.client?.id ?? '') !== currentClientId) return false;
    if (currentListId && String(task.listId ?? task.list?.id ?? '') !== currentListId) return false;
    if (currentSearch && !`${task.title} ${task.notes || ''}`.toLocaleLowerCase('pt-BR').includes(currentSearch.toLocaleLowerCase('pt-BR'))) return false;
    if (currentView === 'social') return task.category === 'SOCIAL' && (showSocialDone ? task.status === 'DONE' : task.status !== 'DONE');
    if (currentView === 'done') return task.status === 'DONE';
    if (currentView === 'delegated') {
      if (String(task.delegatedById ?? '') !== String(userId ?? '') || taskAssigneeId === String(userId ?? '')) return false;
      return currentDelegatedStatus === 'all' || (currentDelegatedStatus === 'done' ? task.status === 'DONE' : task.status !== 'DONE');
    }
    if (task.status === 'DONE') return false;
    if (currentView === 'day') return (task.myDay?.slice(0, 10) === today() || Boolean(task.dueDate && task.dueDate.slice(0, 10) <= today())) && taskAssigneeId === String(userId ?? '');
    if (currentView === 'important') return task.important;
    if (currentView === 'overdue') return Boolean(task.dueDate && task.dueDate.slice(0, 10) < today());
    if (currentView === 'planned') return Boolean(task.dueDate);
    if (currentView === 'waiting') return task.status === 'WAITING';
    return true;
  };
  const reconcileTask = saved => {
    setData(current => {
      if (!current) return current;
      const existed = current.tasks.some(item => item.id === saved.id);
      const visible = taskIsVisible(saved);
      const tasks = visible
        ? existed ? current.tasks.map(item => item.id === saved.id ? saved : item) : [saved, ...current.tasks]
        : current.tasks.filter(item => item.id !== saved.id);
      const total = Math.max(0, current.total + (visible && !existed ? 1 : !visible && existed ? -1 : 0));
      return { ...current, tasks, total, pages: Math.ceil(total / 50) };
    });
  };
  const openTask = task => {
    setEditor({ ...task, isNew: false });
    if (!task.isNew) return;
    setData(current => current ? { ...current, tasks: current.tasks.map(item => item.id === task.id ? { ...item, isNew: false } : item) } : current);
    taskApi(`/notifications/task/${task.id}/read`, { method: 'PATCH' }).then(() => {
      setSummaryRevision(value => value + 1);
      window.dispatchEvent(new Event('motive:task-notifications-changed'));
    }).catch(() => {});
  };
  const showStepFeedback = (taskId, feedback) => {
    window.clearTimeout(stepFeedbackTimers.current.get(taskId));
    stepFeedbackTimers.current.delete(taskId);
    setStepSaveFeedback(current => {
      const next = new Map(current);
      if (feedback) next.set(taskId, feedback);
      else next.delete(taskId);
      return next;
    });
    if (!feedback) return;
    const timer = window.setTimeout(() => {
      stepFeedbackTimers.current.delete(taskId);
      if (mounted.current) setStepSaveFeedback(current => {
        const next = new Map(current);
        next.delete(taskId);
        return next;
      });
    }, feedback === 'saved' ? 2500 : 5000);
    stepFeedbackTimers.current.set(taskId, timer);
  };
  const syncLeaving = () => setLeaving(new Map(leavingRef.current));
  // O cartão some com uma animação curta; só depois sai dos dados (e do total).
  const leaveTask = (saved, startedQueryKey) => {
    leavingRef.current.set(saved.id, saved);
    syncLeaving();
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => {
      if (!mounted.current || leavingRef.current.get(saved.id) !== saved) return;
      leavingRef.current.delete(saved.id);
      syncLeaving();
      if (startedQueryKey === queryKeyRef.current) reconcileTask(saved);
    }, reduceMotion ? 0 : leaveAnimationMs);
  };
  const changeTask = async (task, patch, undo = false) => {
    if (busy || pendingChanges.current.has(task.id)) return;
    if (leavingRef.current.delete(task.id)) syncLeaving();
    const updatesSteps = Array.isArray(patch.steps);
    if (updatesSteps) showStepFeedback(task.id, null);
    const startedQueryKey = queryKeyRef.current;
    mutationRevision.current += 1;
    pendingChanges.current.set(task.id, patch);
    setOptimisticChanges(new Map(pendingChanges.current));
    try {
      const saved = await taskApi(`/${task.id}`, { method:'PATCH', body:{...patch,version:task.version} });
      window.dispatchEvent(new Event('motive:task-notifications-changed'));
      if (!mounted.current) return;
      if (updatesSteps) showStepFeedback(task.id, 'saved');
      setSummaryRevision(value => value + 1);
      if (startedQueryKey !== queryKeyRef.current) reload();
      else if (taskIsVisible(saved)) reconcileTask(saved);
      else leaveTask(saved, startedQueryKey);
      if (undo) toast.success(patch.remove ? 'Tarefa removida.' : 'Tarefa concluída.', { action:{label:'Desfazer',onClick:async () => {
        if (!mounted.current) return;
        await changeTask(saved, patch.remove ? {restore:true} : {status:task.status});
      } } });
    } catch(err) {
      if (mounted.current) {
        if (updatesSteps) showStepFeedback(task.id, 'error');
        toast.error(err.message);
        if (err.status === 409) reloadAfterConflict.current = true;
      }
    } finally {
      pendingChanges.current.delete(task.id);
      if (mounted.current) {
        setOptimisticChanges(new Map(pendingChanges.current));
        if (reloadAfterConflict.current && !pendingChanges.current.size) {
          reloadAfterConflict.current = false;
          reload();
        }
      }
    }
  };
  const quickCreate = async event => {
    event.preventDefault(); if (!newTitle.trim() || !options || creatingTask) return;
    const startedQueryKey = queryKeyRef.current;
    setCreatingTask(true);
    try {
      const body = { title:newTitle.trim(), ...(view === 'social' ? { category: 'SOCIAL' } : {}), assigneeId: Number(assigneeId) || options.userId,
        ...(listId ? {listId:Number(listId)} : {}), ...(clientId ? {clientId:Number(clientId)} : {}),
        ...(view === 'day' ? {myDay:today(),assigneeId:options.userId} : {}), ...(view === 'important' ? {important:true} : {}), ...(view === 'waiting' ? {status:'WAITING'} : {}) };
      const created = await taskApi('',{method:'POST',body});
      setSummaryRevision(value => value + 1);
      if (startedQueryKey === queryKeyRef.current) {
        reconcileTask(created);
        setRecentlyAdded(current => ({ key: startedQueryKey, ids: [created.id, ...(current.key === startedQueryKey ? current.ids : [])] }));
      } else reload();
      setNewTitle(''); toast.success(view === 'social' ? 'Publicação criada.' : 'Tarefa criada.');
    } catch(err) {toast.error(err.message);} finally {setCreatingTask(false);}
  };
  const createList = async event => {
    event.preventDefault(); if (busy) return; setBusy(true);
    try { const list=await taskApi('/lists',{method:'POST',body:{name:newList,shared}}); setNewList('');setListForm(false);setOptionsRevision(value => value + 1);reload();filter('all',String(list.id)); }
    catch(err){toast.error(err.message);}finally{setBusy(false);}
  };
  const activeList = options?.lists.find(list=>String(list.id)===listId);
  const compactSidebar = sidebarCollapsed && !mobile;
  const viewTitle = activeList?.name || views.find(item => item[0] === view)?.[1];
  // Grupos por prazo (ou por conclusão em "Concluídas"); a fila manual de publicações fica sem grupos.
  const groupMode = view === 'done' ? 'done'
    : (view === 'social' && (socialOrder === 'manual' || socialDone)) || (view === 'delegated' && delegatedStatus !== 'pending') ? 'none' : 'due';
  const taskGroups = groupTasks(data?.tasks || [], { mode: groupMode, today: currentDay, recentIds: recentlyAdded.key === queryKey ? recentlyAdded.ids : [], noDateLabel: view === 'social' ? 'Sem data prevista' : 'Sem prazo' });
  const showGroupTitles = taskGroups.length > 1;
  // Na grade, cada grupo vira duas colunas equilibradas pela altura estimada; no celular a ordem original volta pelo "order".
  const groupColumns = items => {
    const positioned = items.map((item, position) => ({ ...item, position }));
    return taskLayout === 'grid' ? balanceColumns(positioned, item => estimateTaskHeight(item.task, { userId: options?.userId })) : [positioned];
  };
  // O campo rápido só aparece onde a tarefa nova continua visível depois de criada.
  const canQuickAdd = !['done', 'overdue', 'planned', 'delegated'].includes(view) && !(view === 'social' && socialDone);
  const quickAddPlaceholder = view === 'social' ? 'Adicionar publicação' : activeList ? `Adicionar tarefa em ${activeList.name}` : view === 'day' ? 'Adicionar tarefa ao Meu dia' : view === 'important' ? 'Adicionar tarefa importante' : view === 'waiting' ? 'Adicionar tarefa aguardando retorno' : 'Adicionar tarefa';
  const countNoun = view === 'social' ? ['publicação', 'publicações'] : ['tarefa', 'tarefas'];
  const newTaskLabel = view === 'social' ? 'Nova publicação' : 'Nova tarefa';
  const changeTaskLayout = layout => {
    setTaskLayout(layout);
    window.localStorage.setItem('motive-task-layout', layout);
  };
  const canReorder = view === 'social' && socialOrder === 'manual' && !socialDone && options?.canManageAll && !assigneeId && !clientId && !search;
  const movePublication = async (task, direction) => {
    if (busy || pendingChanges.current.size) return;
    setBusy(true);
    try { await taskApi(`/${task.id}/social-order`, { method: 'PATCH', body: { version: task.version, direction } }); }
    catch (err) { toast.error(err.message); }
    finally { setBusy(false); reload(); }
  };
  const renderTask = ({ task: originalTask, position }) => {
    const patch = optimisticChanges.get(originalTask.id);
    const leavingTask = leaving.get(originalTask.id);
    const task = { ...originalTask, ...leavingTask, ...patch };
    const taskBusy = busy || Boolean(patch) || Boolean(leavingTask);
    const done = task.status === 'DONE';
    const justCompleted = done && (patch?.status === 'DONE' || Boolean(leavingTask));
    const inMyDay = task.myDay?.slice(0, 10) === today();
    const savingSteps = Array.isArray(patch?.steps);
    const stepFeedback = savingSteps ? 'saving' : stepSaveFeedback.get(task.id);
    const completedSteps = task.steps.filter(step => step.done).length;
    const due = taskDueBadge(task.dueDate, currentDay, { done });
    const showAssignee = Boolean(task.assignee) && (task.assigneeId ?? task.assignee.id) !== options?.userId;
    const note = task.notes?.trim().split('\n').find(line => line.trim())?.trim();
    const hasMeta = due || task.status === 'WAITING' || task.isPrivate || showAssignee || task.client || note;
    return <article key={task.id} style={taskLayout === 'grid' ? { order: position } : undefined} aria-busy={Boolean(patch)} className={`task-card group relative grid grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-x-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-slate-300 hover:shadow-md sm:px-3.5 ${leavingTask ? 'task-leaving' : ''}`}>
      <span role="status" aria-live="polite" className="sr-only">{patch && !savingSteps ? `${task.title}: ${patch.remove ? 'removendo…' : 'salvando…'}` : ''}</span>
      <button type="button" disabled={taskBusy} aria-label={done ? `Reabrir ${task.title}` : `Concluir ${task.title}`} onClick={() => changeTask(task, { status: done ? 'TODO' : 'DONE' }, !done)} className="group/check relative mt-[3px] flex h-[22px] w-[22px] items-center justify-start rounded-full before:absolute before:-inset-[11px] before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
        {done
          ? <span className={`flex h-[22px] w-[22px] items-center justify-center rounded-full bg-emerald-500 text-white ${justCompleted ? 'task-check-pop' : ''}`}><Check size={14} strokeWidth={3} aria-hidden="true" /></span>
          : <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-slate-400 text-primary transition group-hover/check:border-primary"><Check size={12} strokeWidth={3} aria-hidden="true" className="opacity-0 transition group-hover/check:opacity-70" /></span>}
      </button>
      <div className="min-w-0">
        <div className="flex items-start gap-2">
          <button type="button" disabled={taskBusy} onClick={() => openTask(task)} className="min-w-0 flex-1 rounded-md py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
            <span className={`break-words text-[15px] font-semibold leading-6 transition-colors ${done ? 'text-slate-500 line-through' : 'text-slate-800'}`}>
              {task.title}{task.isNew && <span className="ml-2 inline-block rounded-full bg-sky-100 px-2 py-0.5 align-middle text-[10px] font-extrabold uppercase leading-4 tracking-wide text-sky-700 no-underline">Nova</span>}
            </span>
          </button>
          <div data-task-actions className="relative -my-0.5 flex shrink-0 items-center gap-0.5">
            {canReorder && <div className="hidden items-center lg:flex">
              <button type="button" disabled={busy || optimisticChanges.size > 0 || (data.page === 1 && data.tasks[0]?.id === task.id)} aria-label={`Subir ${task.title} na fila`} onClick={() => movePublication(task, 'up')} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-30"><ArrowUp size={17} /></button>
              <button type="button" disabled={busy || optimisticChanges.size > 0 || (data.page === data.pages && data.tasks.at(-1)?.id === task.id)} aria-label={`Descer ${task.title} na fila`} onClick={() => movePublication(task, 'down')} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-30"><ArrowDown size={17} /></button>
            </div>}
            <button type="button" disabled={taskBusy} aria-label={`Importância de ${task.title}`} aria-pressed={task.important} data-active={task.important || undefined} onClick={() => changeTask(task, { important: !task.important })} className={`${quietActionClass} hover:bg-amber-50 ${task.important ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'}`}><Star size={18} fill={task.important ? 'currentColor' : 'none'} /></button>
            <button type="button" disabled={taskBusy} aria-label={`${inMyDay ? 'Remover' : 'Adicionar'} ${task.title} ${inMyDay ? 'do' : 'ao'} meu dia`} data-active={inMyDay || undefined} onClick={() => changeTask(task, { myDay: inMyDay ? null : today() })} className={`${quietActionClass} hidden hover:bg-primary/5 sm:flex ${inMyDay ? 'text-primary' : 'text-slate-400 hover:text-primary'}`}><Sun size={18} /></button>
            <button id={`task-actions-trigger-${task.id}`} type="button" disabled={taskBusy} aria-label={`Ações de ${task.title}`} aria-expanded={openActionTaskId === task.id} aria-controls={`task-actions-${task.id}`} onClick={() => setOpenActionTaskId(current => current === task.id ? null : task.id)} className={`${quietActionClass} text-slate-400 hover:bg-slate-100 hover:text-slate-600`}><MoreHorizontal size={19} /></button>
            {openActionTaskId === task.id && <div id={`task-actions-${task.id}`} role="group" aria-label={`Ações de ${task.title}`} className="absolute right-0 top-9 z-20 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
              {canReorder && <div className="lg:hidden">
                <button type="button" disabled={busy || optimisticChanges.size > 0 || (data.page === 1 && data.tasks[0]?.id === task.id)} onClick={() => { setOpenActionTaskId(null); movePublication(task, 'up'); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-40"><ArrowUp size={17} />Subir na fila</button>
                <button type="button" disabled={busy || optimisticChanges.size > 0 || (data.page === data.pages && data.tasks.at(-1)?.id === task.id)} onClick={() => { setOpenActionTaskId(null); movePublication(task, 'down'); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-40"><ArrowDown size={17} />Descer na fila</button>
              </div>}
              <button type="button" disabled={taskBusy} onClick={() => { setOpenActionTaskId(null); changeTask(task, { myDay: inMyDay ? null : today() }); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-slate-600 hover:bg-slate-50 sm:hidden"><Sun size={17} />{inMyDay ? 'Remover do meu dia' : 'Adicionar ao meu dia'}</button>
              <button type="button" disabled={taskBusy} aria-label={`Excluir ${task.title}`} onClick={() => { setOpenActionTaskId(null); changeTask(task, { remove: true }, true); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-red-600 hover:bg-red-50"><Trash2 size={17} />Excluir tarefa</button>
            </div>}
          </div>
        </div>
        {hasMeta && <button type="button" data-task-meta disabled={taskBusy} onClick={() => openTask(task)} className="mt-1 block w-full rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            {due && <span title={due.title} className={dueChipClass[due.tone]}><CalendarDays size={12} aria-hidden="true" />{due.label}</span>}
            {task.status === 'WAITING' && <span className={`${chipClass} bg-orange-50 text-orange-800`}><Hourglass size={12} aria-hidden="true" />Aguardando retorno</span>}
            {task.isPrivate && <span className={`${chipClass} bg-violet-50 text-violet-700`}><LockKeyhole size={11} aria-hidden="true" />Pessoal</span>}
            {showAssignee && <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 font-medium text-slate-600" title={`Responsável: ${task.assignee.nome}`}><span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700">{task.assignee.nome.charAt(0)}</span><span className="truncate"><span className="sr-only">Responsável: </span>{task.assignee.nome}</span></span>}
            {task.client && <span className="inline-flex min-w-0 max-w-full items-center gap-1" title={`Cliente: ${task.client.nome}`}><Contact size={12} aria-hidden="true" className="shrink-0 text-slate-400" /><span className="truncate"><span className="sr-only">Cliente: </span>{task.client.nome}</span></span>}
          </span>
          {note && <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-slate-500"><StickyNote size={12} aria-hidden="true" className="shrink-0 text-slate-400" /><span className="truncate"><span className="sr-only">Anotação: </span>{note}</span></span>}
        </button>}
        {task.steps.length > 0 && <section aria-label={`Subtarefas de ${task.title}`} className="mt-2 rounded-lg bg-slate-50 px-2.5 py-2">
          <div className="flex min-h-4 items-center gap-2.5">
            <p className="shrink-0 text-[11px] font-semibold text-slate-500">Subtarefas <span aria-hidden="true" className="px-0.5 text-slate-400">·</span> {completedSteps} de {task.steps.length}</p>
            <div role="progressbar" aria-label={`Progresso das subtarefas de ${task.title}`} aria-valuemin={0} aria-valuemax={task.steps.length} aria-valuenow={completedSteps} className="h-1 min-w-8 flex-1 overflow-hidden rounded-full bg-slate-200">
              <div className={`h-full rounded-full transition-[width] ${completedSteps === task.steps.length ? 'bg-emerald-500' : 'bg-primary/70'}`} style={{ width: `${completedSteps / task.steps.length * 100}%` }} />
            </div>
            <span role="status" aria-live="polite" aria-atomic="true" className={`inline-flex shrink-0 items-center gap-1 text-[10px] font-medium ${stepFeedback === 'error' ? 'text-red-600' : stepFeedback === 'saved' ? 'text-emerald-700' : 'text-slate-500'}`}>
              {stepFeedback && <span className="sr-only">{task.title}: </span>}
              {stepFeedback === 'saving' && <><LoaderCircle aria-hidden="true" size={12} className="motion-safe:animate-spin" />Salvando…</>}
              {stepFeedback === 'saved' && <><Check aria-hidden="true" size={12} />Salvo</>}
              {stepFeedback === 'error' && <><AlertCircle aria-hidden="true" size={12} />Não salvo</>}
            </span>
          </div>
          <ul className="mt-1.5 space-y-0.5">
            {task.steps.map((step, index) => <li key={index}>
              <label className={`flex min-h-8 items-start gap-2 rounded-md px-1 py-1 text-[13px] leading-5 transition ${taskBusy ? 'cursor-wait opacity-60' : 'cursor-pointer hover:bg-white'}`}>
                <input type="checkbox" aria-label={`${step.done ? 'Reabrir' : 'Concluir'} subtarefa ${step.title}`} checked={step.done} disabled={taskBusy} onChange={event => changeTask(task, { steps: task.steps.map((item, itemIndex) => itemIndex === index ? { ...item, done: event.target.checked } : item) })} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-wait" />
                <span className={`min-w-0 break-words ${step.done ? 'text-slate-500 line-through' : 'text-slate-700'}`}>{step.title}</span>
              </label>
            </li>)}
          </ul>
        </section>}
        {task.property && <div className="mt-2.5"><TaskPropertyCard property={task.property} compact /></div>}
      </div>
    </article>;
  };
  const listFormNode = <form onSubmit={createList} className="space-y-2 p-2"><input required maxLength={80} aria-label="Nome da lista" value={newList} onChange={e=>setNewList(e.target.value)} placeholder="Nome da lista" className={`${inputClass} w-full`}/>{options?.canManageAll&&<label className="flex gap-2 text-xs"><input type="checkbox" checked={shared} onChange={e=>setShared(e.target.checked)}/> Compartilhar com a equipe</label>}<button disabled={busy} className="rounded-lg bg-primary px-3 py-2 text-xs text-white">Criar</button></form>;
  // Lista aberta: menu "…" ao lado do título com a opção de excluir (as tarefas ficam, sem lista).
  const canDeleteList = Boolean(activeList && (options?.canManageAll || (!activeList.shared && activeList.ownerId === options?.userId)));
  const deleteActiveList = async () => {
    const list = activeList;
    try {
      await taskApi(`/lists/${list.id}`, { method: 'DELETE' });
      setOptionsRevision(value => value + 1);
      filter('all');
      reload();
      toast.success(`Lista “${list.name}” excluída. As tarefas continuam em Tarefas.`);
    } catch (err) { toast.error(err.message); }
  };
  // No computador o menu abre embaixo do "…"; no celular, alinhado ao título para não sair da tela.
  const listMenu = canDeleteList && <span className="flex shrink-0 lg:relative">
    <button type="button" aria-label={`Opções da lista ${activeList.name}`} aria-expanded={listMenuOpen} aria-controls="task-list-menu" onClick={() => setListMenuOpen(value => !value)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"><MoreHorizontal size={19} /></button>
    {listMenuOpen && <div id="task-list-menu" role="group" aria-label={`Opções da lista ${activeList.name}`} className="absolute left-0 top-full z-30 mt-1 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
      <p className="flex items-center gap-2 px-3 py-2 text-xs text-slate-500">{activeList.shared ? <Users size={14} aria-hidden="true" /> : <ListTodo size={14} aria-hidden="true" />}{activeList.shared ? 'Lista da equipe' : 'Lista pessoal'}</p>
      <button type="button" onClick={() => { setListMenuOpen(false); setConfirmDeleteList(true); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-red-600 hover:bg-red-50"><Trash2 size={17} aria-hidden="true" />Excluir lista</button>
    </div>}
  </span>;
  const navViews = views.filter(item => item[0] !== 'delegated' || options?.canManageAll);
  // Lista vazia: uma mensagem própria para cada visualização (e para pesquisa sem resultado).
  const filtered = Boolean(search || assigneeId);
  const addHint = canQuickAdd ? ' ou adicione uma pelo campo acima' : '';
  const empty = filtered
    ? { icon: SearchX, title: 'Nada encontrado', text: search ? `Nenhuma tarefa com “${search}” nesta visualização.` : 'Nenhuma tarefa deste responsável nesta visualização.' }
    : clientId ? { icon: Contact, title: 'Nenhuma tarefa deste cliente aqui', text: `Crie uma tarefa para o cliente pelo botão ${newTaskLabel}${addHint}.` }
    : activeList ? { icon: ListTodo, title: 'Esta lista está vazia', text: 'Adicione tarefas a ela pelo campo acima.' }
    : {
      all: { icon: ListTodo, title: 'Nenhuma tarefa pendente', text: 'Tudo em dia por aqui. Adicione uma tarefa pelo campo acima.' },
      day: { icon: Sun, title: 'Seu dia está livre', text: mobile ? 'Nada vence hoje. Use “Adicionar ao meu dia” no menu “…” de uma tarefa para trazê-la para cá.' : 'Nada vence hoje. Use o ícone de sol de uma tarefa para trazê-la para cá.' },
      important: { icon: Star, title: 'Nenhuma tarefa importante', text: 'Marque a estrela de uma tarefa para ela aparecer aqui.' },
      overdue: { icon: CheckCircle2, title: 'Nada atrasado', text: 'Todas as tarefas estão dentro do prazo.', success: true },
      planned: { icon: CalendarDays, title: 'Nenhuma tarefa com prazo', text: 'Quando uma tarefa tiver data, ela aparece aqui, organizada por dia.' },
      waiting: { icon: Hourglass, title: 'Nenhuma tarefa aguardando retorno', text: 'Marque “Aguardando retorno” numa tarefa quando ela depender de outra pessoa.' },
      social: socialDone ? { icon: Megaphone, title: 'Nenhuma publicação concluída', text: 'As publicações concluídas aparecem aqui.' } : { icon: Megaphone, title: 'Nenhuma publicação na fila', text: 'Adicione uma publicação pelo campo acima ou pela página do imóvel.' },
      delegated: { icon: Send, ...{ pending: { title: 'Nenhuma tarefa delegada pendente', text: 'Tarefas que você atribuir a outras pessoas aparecem aqui até serem concluídas.' }, done: { title: 'Nenhuma tarefa delegada concluída', text: 'Quando alguém concluir uma tarefa que você delegou, ela aparece aqui.' }, all: { title: 'Nenhuma tarefa delegada', text: `Use ${newTaskLabel} e escolha outra pessoa como responsável.` } }[delegatedStatus] },
      done: { icon: Check, title: 'Nenhuma tarefa concluída', text: 'As tarefas que você concluir aparecem aqui.' },
    }[view];
  const EmptyIcon = empty.icon;
  const clearFilters = () => { setQuery(''); setSearch(''); setAssigneeId(''); setPage(1); setLoading(true); };
  // Enquanto carrega: cartões de esqueleto no lugar do texto (o texto continua para leitores de tela).
  const loadingSkeleton = <div role="status" className={taskLayout === 'grid' ? 'grid gap-2 xl:grid-cols-2 xl:gap-3' : 'space-y-2'}>
    {['62%', '45%', '70%', '38%'].map(width => <div key={width} aria-hidden="true" className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-x-2.5 rounded-xl border border-slate-200 bg-white px-3 py-3 sm:px-3.5">
      <span className="mt-0.5 h-[22px] w-[22px] rounded-full border-2 border-slate-200" />
      <span className="block space-y-2.5 py-0.5 motion-safe:animate-pulse"><span className="block h-4 rounded-md bg-slate-200" style={{ width }} /><span className="block h-3 w-28 rounded-full bg-slate-100" /></span>
    </div>)}
    <span className="sr-only">Carregando tarefas…</span>
  </div>;
  return <div className="task-page mx-auto max-w-[1500px] p-3 sm:p-4 md:p-7">
    {mobile && <div className="mb-3 flex items-center justify-between gap-3"><div data-list-menu className="relative flex min-w-0 items-center gap-1"><div className="min-w-0"><h2 className="truncate text-base font-semibold text-slate-900">{viewTitle}</h2>{!loading && data && <p className="text-xs text-slate-500">{data.total} {data.total === 1 ? countNoun[0] : countNoun[1]}</p>}</div>{listMenu}</div><button type="button" disabled={!options} onClick={()=>setEditor({new:true})} className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-40"><Plus size={18}/> {newTaskLabel}</button></div>}
    {mobile && <div ref={mobileChipsRef} role="group" aria-label="Visualizações e listas de tarefas" className="no-scrollbar -mx-3 mb-3 flex gap-2 overflow-x-auto px-3 pb-0.5 [-webkit-mask-image:linear-gradient(to_right,#000_calc(100%-1.5rem),transparent)] [mask-image:linear-gradient(to_right,#000_calc(100%-1.5rem),transparent)] sm:-mx-4 sm:px-4">
      {navViews.map(item => {
        const [key, label, Icon] = item;
        const active = view === key && !listId;
        const count = summary?.[summaryKey[key]];
        return <button key={key} type="button" aria-pressed={active} data-active={active || undefined} onClick={() => filter(key)} className={`${mobileChipClass} ${active ? 'border-primary bg-primary text-white shadow-sm' : 'border-slate-200 bg-white text-slate-600'}`}>
          <Icon size={15} aria-hidden="true" className="shrink-0" />{label}
          {count > 0 && <span className={`rounded-full px-1.5 text-[11px] font-bold leading-5 ${active ? 'bg-white/20 text-white' : key === 'overdue' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500'}`}>{count}</span>}
        </button>;
      })}
      {options?.lists.map(list => {
        const active = listId === String(list.id);
        return <button key={`list-${list.id}`} type="button" aria-pressed={active} data-active={active || undefined} onClick={() => filter('all', String(list.id))} className={`${mobileChipClass} max-w-[14rem] ${active ? 'border-primary bg-primary text-white shadow-sm' : 'border-slate-200 bg-white text-slate-600'}`}>
          {list.shared ? <Users size={15} aria-hidden="true" className="shrink-0" /> : <ListTodo size={15} aria-hidden="true" className="shrink-0" />}<span className="truncate">{list.name}</span>
        </button>;
      })}
      <button type="button" aria-expanded={listForm} onClick={() => setListForm(value => !value)} className={`${mobileChipClass} border-dashed border-slate-300 bg-transparent text-primary`}><Plus size={15} aria-hidden="true" />Nova lista</button>
    </div>}
    {mobile && listForm && <div className="mb-3 rounded-2xl border border-slate-200 bg-white p-1">{listFormNode}</div>}
    <div className={`grid gap-5 ${compactSidebar ? 'lg:grid-cols-[72px_minmax(0,1fr)]' : 'lg:grid-cols-[248px_minmax(0,1fr)]'}`}>
      <aside id="task-lists" hidden={mobile} className={`self-start rounded-2xl border border-gray-200 bg-white transition-all ${compactSidebar ? 'p-2' : 'p-3'}`}>
        <nav aria-label="Listas de tarefas" className="space-y-1">{views.filter(item => item[0] !== 'delegated' || options?.canManageAll).map(item=>{const [key,label,Icon]=item; const count=summary?.[summaryKey[key]]; return <button key={key} type="button" title={compactSidebar?label:undefined} onClick={()=>filter(key)} className={`flex w-full items-center rounded-xl py-3 text-sm ${compactSidebar?'justify-center px-2':'gap-3 px-3'} ${view===key&&!listId?'bg-primary/10 font-semibold text-primary':'text-gray-600 hover:bg-gray-50'}`}><Icon size={18} className="shrink-0"/>{!compactSidebar&&<><span className="min-w-0 flex-1 truncate text-left">{label}</span>{count>0&&<span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${key==='overdue'?'bg-red-100 text-red-700':'bg-slate-100 text-slate-500'}`}>{count}</span>}</>}</button>;})}</nav>
        {!compactSidebar&&<div className="mt-4 border-t pt-4"><p className="mb-2 px-3 text-xs font-semibold uppercase text-gray-400">Suas listas</p>{options?.lists.map(list=><button key={list.id} type="button" onClick={()=>filter('all',String(list.id))} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ${listId===String(list.id)?'bg-primary/10 text-primary':'text-gray-600'}`}>{list.shared?<Users size={15}/>:<ListTodo size={15}/>}<span className="truncate">{list.name}</span></button>)}<button type="button" onClick={()=>setListForm(!listForm)} className="mt-2 flex items-center gap-2 px-3 py-2 text-sm font-semibold text-primary"><Plus size={16}/> Criar lista</button>{listForm&&listFormNode}</div>}
      </aside>
      <main className="min-w-0 space-y-4">
        {!mobile && <div className="flex min-h-10 items-center justify-between gap-3"><div data-list-menu className="relative flex min-w-0 items-center gap-1.5"><button type="button" onClick={() => setSidebarCollapsed(value => !value)} aria-controls="task-lists" aria-expanded={!sidebarCollapsed} aria-label={sidebarCollapsed ? 'Expandir painel de tarefas' : 'Recolher painel de tarefas'} title={sidebarCollapsed ? 'Mostrar o menu de tarefas' : 'Recolher o menu de tarefas'} className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">{sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button><h3 className="min-w-0 truncate text-xl font-bold text-slate-800">{viewTitle} <span className="text-sm font-normal text-gray-400">{!loading&&data?`(${data.total})`:''}</span></h3>{listMenu}</div><div className="flex shrink-0 items-center gap-2"><div className="hidden items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm xl:flex" role="group" aria-label="Visualização das tarefas"><button type="button" onClick={()=>changeTaskLayout('list')} aria-pressed={taskLayout==='list'} className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${taskLayout==='list'?'bg-primary text-white shadow-sm':'text-slate-500 hover:bg-slate-50'}`}><LayoutList size={15}/>Lista</button><button type="button" onClick={()=>changeTaskLayout('grid')} aria-pressed={taskLayout==='grid'} className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${taskLayout==='grid'?'bg-primary text-white shadow-sm':'text-slate-500 hover:bg-slate-50'}`}><LayoutGrid size={15}/>Grade</button></div><button type="button" disabled={!options} onClick={()=>setEditor({new:true})} className="flex min-h-10 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm disabled:opacity-40"><Plus size={18}/> {newTaskLabel}</button></div></div>}
        {view === 'social' && <div className="space-y-3 rounded-xl bg-primary/5 p-3"><p className="text-sm text-gray-600">Organize a fila de publicações e as datas previstas.</p><div className="flex flex-wrap gap-3"><FancySelect className="min-w-48" size="compact" ariaLabel="Ordenar publicações" value={socialOrder} onChange={value => { setSocialOrder(value); setPage(1); setLoading(true); }} options={[{ value: 'date', label: 'Data prevista' }, { value: 'manual', label: 'Ordem da fila' }]} /><button type="button" aria-expanded={socialDone} onClick={() => { setSocialDone(value => !value); setPage(1); setLoading(true); }} className="text-sm font-semibold text-primary">{socialDone ? 'Voltar às pendentes' : 'Mostrar concluídas'}</button></div>{socialOrder === 'manual' && options?.canManageAll && !socialDone && <p className="text-xs text-gray-500">Use as setas para ordenar a fila da equipe. Remova os filtros para habilitar a ordenação.</p>}</div>}
        {view === 'delegated' && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary/5 p-3"><p className="text-sm text-gray-600">Demandas que você atribuiu a outras pessoas.</p><FancySelect className="min-w-44" size="compact" ariaLabel="Situação das tarefas delegadas" value={delegatedStatus} onChange={value => { setDelegatedStatus(value); setPage(1); setLoading(true); }} options={[{ value: 'pending', label: 'Pendentes' }, { value: 'done', label: 'Concluídas' }, { value: 'all', label: 'Todas' }]} /></div>}
        {clientId&&<div className="flex items-center justify-between rounded-xl bg-blue-50 p-3 text-sm text-blue-800"><span>Tarefas do cliente {initialClient?.nome||`#${clientId}`}</span><button type="button" onClick={()=>{setParams({});setInitialClient(null);setPage(1);}}>Remover filtro</button></div>}
        <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
          <SearchInput className="flex-1" label="Pesquisar tarefas" placeholder="Pesquisar por título ou anotação" value={query} onChange={setQuery} onClear={() => { setQuery(''); setSearch(''); setPage(1); }} onSubmit={() => { setSearch(query.trim()); setPage(1); }} />
          {options?.canManageAll && view !== 'day' && <FancySelect className={mobile ? 'w-full' : 'min-w-52 border-l border-slate-100 pl-2'} size="compact" ariaLabel="Filtrar responsável" value={String(assigneeId)} onChange={value => { setAssigneeId(value); setPage(1); setLoading(true); }} placeholder="Toda a equipe" options={[{ value: '', label: 'Toda a equipe' }, ...options.users.map(user => ({ value: String(user.id), label: `${user.id === options.userId ? 'Minhas tarefas' : user.nome}${!user.isActive ? ' (inativo)' : ''}` }))]} />}
        </div>
        {error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error} <button type="button" onClick={() => { if (!options) setOptionsRevision(value => value + 1); reload(); }} className="underline">Tentar novamente</button></p>}
        {canQuickAdd && <form onSubmit={quickCreate} className="flex items-center gap-2.5 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-1 transition focus-within:border-solid focus-within:border-primary/50 focus-within:shadow-sm sm:px-3.5">
          <span aria-hidden="true" className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Plus size={15} strokeWidth={2.5} /></span>
          <input required disabled={creatingTask} maxLength={250} value={newTitle} onChange={e=>setNewTitle(e.target.value)} placeholder={quickAddPlaceholder} aria-label={view === 'social' ? 'Título da nova publicação' : 'Título da nova tarefa'} className="min-h-10 min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-500 disabled:opacity-60" />
          {newTitle.trim() && <button disabled={creatingTask||!options} className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">{creatingTask ? 'Adicionando…' : 'Adicionar'}</button>}
        </form>}
        {loading?loadingSkeleton:<div className="space-y-5">
          {taskGroups.map(group => <section key={group.key} aria-labelledby={showGroupTitles ? `task-group-${group.key}` : undefined}>
            {showGroupTitles && <h4 id={`task-group-${group.key}`} className={`mb-2 flex items-center gap-2 px-1 text-[13px] font-semibold ${groupTitleClass[group.tone] || 'text-slate-600'}`}><span>{group.label}</span><span className="rounded-full bg-slate-100 px-1.5 text-[11px] font-semibold leading-5 text-slate-500"><span className="sr-only">: </span>{group.items.length}</span><span aria-hidden="true" className="h-px flex-1 bg-slate-200" /></h4>}
            <div className={taskLayout==='grid'?'flex flex-col gap-2 xl:grid xl:grid-cols-2 xl:items-start xl:gap-3':''}>
              {groupColumns(group.items).map((column, columnIndex) => <div key={columnIndex} className={taskLayout==='grid'?'contents xl:block xl:space-y-3':'space-y-2'}>{column.map(renderTask)}</div>)}
            </div>
          </section>)}
          {!data?.tasks.length&&!error&&<div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-10 text-center">
            <span aria-hidden="true" className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full ${empty.success ? 'bg-emerald-50 text-emerald-600' : 'bg-primary/10 text-primary'}`}><EmptyIcon size={22} /></span>
            <h4 className="font-semibold text-slate-800">{empty.title}</h4>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-6 text-slate-500">{empty.text}</p>
            {filtered && <button type="button" onClick={clearFilters} className="mt-3 rounded-lg px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/5">Limpar pesquisa e filtros</button>}
          </div>}
        </div>}
        {data?.pages>1&&<div className="flex items-center justify-center gap-4"><button disabled={loading||data.page<=1} onClick={()=>{setPage(data.page-1);setLoading(true);}} aria-label="Página anterior"><ArrowLeft size={18}/></button><span className="text-sm">{data.page}/{data.pages}</span><button disabled={loading||data.page>=data.pages} onClick={()=>{setPage(data.page+1);setLoading(true);}} aria-label="Próxima página"><ArrowRight size={18}/></button></div>}
      </main>
    </div>
    <ConfirmModal isOpen={confirmDeleteList && canDeleteList} onClose={() => setConfirmDeleteList(false)} onConfirm={deleteActiveList} title="Excluir lista?" message={`A lista “${activeList?.name || ''}” será excluída. As tarefas dela não são apagadas: continuam em Tarefas, sem lista.`} confirmText="Excluir lista" confirmColor="red" />
    {editor&&options&&<TaskEditor key={editor.id||'new'} task={editor.new?null:editor} options={options} initialClient={initialClient} initialList={listId} initialDay={view === 'day'} initialSocial={view === 'social'} initialProperty={initialProperty} requireDelegation={Boolean(editor.new && view === 'delegated')} onClose={closeEditor} onSaved={reload}/>}
  </div>;
}
