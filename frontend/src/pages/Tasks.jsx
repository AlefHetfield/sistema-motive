import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CalendarCheck, Check, CheckCircle2, Contact, Hourglass, LayoutGrid, List, ListTodo, Megaphone, MoreHorizontal, Plus, SearchX, Send, Star, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmModal from '../components/ConfirmModal';
import FancySelect from '../components/FancySelect';
import SearchInput from '../components/SearchInput';
import TaskEditor from '../components/TaskEditor';
import TodayAgenda from '../components/dashboard/TodayAgenda';
import TaskItem from '../components/tasks/TaskItem';
import TaskQuickAdd from '../components/tasks/TaskQuickAdd';
import TeamStrip from '../components/tasks/TeamStrip';
import { useAuth } from '../context/AuthContext';
import useMobileLayout from '../hooks/useMobileLayout';
import { taskApi } from '../services/api';
import { taskDateLabel, taskToday } from '../utils/taskDates';
import { balanceColumns, estimateTaskHeight, groupTasks } from '../utils/taskGroups';
import { readTaskView, TASK_FILTERS, TASK_TABS } from '../utils/taskViews';

const today = taskToday;
const NEW_LIST = '__nova';
const inputClass = 'rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-primary';
const focusRefreshInterval = 30000;
// Tempo da animação de saída da tarefa (concluir, excluir, tirar da visualização). Igual ao .task-leaving do CSS.
const leaveAnimationMs = 420;
const groupTitleClass = { overdue: 'text-rose-700', today: 'text-primary' };

export default function Tasks() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const mobile = useMobileLayout();
  const isManager = user?.role === 'ADM';
  const tabsRef = useRef(null);
  const [taskLayout, setTaskLayout] = useState(() => typeof window !== 'undefined' && window.localStorage.getItem('motive-task-layout') === 'grid' ? 'grid' : 'list');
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
  const [{ tab, filter: quickFilter }, setPlace] = useState(() => readTaskView(params, isManager));
  const [person, setPerson] = useState('');
  // O que a API recebe: a visualização e o responsável saem da aba, do filtro rápido e da pessoa escolhida.
  const ownId = user?.id ?? options?.userId;
  const inLists = tab === 'mine' || tab === 'team';
  const view = inLists ? quickFilter || 'all' : tab;
  const assigneeId = tab === 'mine' ? String(ownId ?? '') : tab === 'day' ? '' : person;
  const [socialOrder, setSocialOrder] = useState('date');
  const [socialDone, setSocialDone] = useState(false);
  const [initialProperty, setInitialProperty] = useState(null);
  const newPropertyId = params.get('newProperty') || '';
  useEffect(() => {
    if (!newPropertyId) return;
    const controller = new AbortController();
    setPlace({ tab: 'social', filter: '' }); setInitialProperty(null); setEditor(null);
    taskApi(`/properties?id=${encodeURIComponent(newPropertyId)}`, { signal: controller.signal }).then(items => {
      if (!items.length) throw new Error('Imóvel não encontrado.');
      setInitialProperty(items[0]); setEditor({ new: true });
    }).catch(err => { if (!controller.signal.aborted) toast.error(err.message); });
    return () => controller.abort();
  }, [newPropertyId]);
  const [delegatedStatus, setDelegatedStatus] = useState('pending');
  const [listId, setListId] = useState('');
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
    const selection = new URLSearchParams({ ...(assigneeId ? { assigneeId } : {}), ...(listId ? { listId } : {}), ...(clientId ? { clientId } : {}) }).toString();
    taskApi(`/summary${selection ? `?${selection}` : ''}`, { signal: controller.signal }).then(setSummary).catch(() => {});
    return () => controller.abort();
  }, [revision, currentDay, optionsRevision, summaryRevision, assigneeId, listId, clientId]);
  useEffect(() => {
    if (!clientId || !options?.canReadClients) return;
    const controller = new AbortController();
    taskApi(`/clients?id=${clientId}`, { signal:controller.signal }).then(clients => setInitialClient(clients[0] || null)).catch(() => {});
    return () => controller.abort();
  }, [clientId, options?.canReadClients]);
  // Toda mudança do que a lista mostra volta para a primeira página.
  const restart = () => { setListMenuOpen(false); setPage(1); setLoading(true); };
  const openTab = next => {
    if (next === tab) return;
    setPlace({ tab: next, filter: '' }); setPerson(''); setListId(''); setListForm(false); restart();
  };
  const chooseFilter = next => { setPlace({ tab, filter: next === quickFilter ? '' : next }); restart(); };
  const choosePerson = next => { setPerson(next); restart(); };
  const chooseList = next => {
    if (next === NEW_LIST) { setListForm(true); return; }
    setListForm(false); setListId(next); restart();
  };
  // No celular, a aba escolhida fica visível (centralizada) na faixa, sem mexer na rolagem da página.
  useEffect(() => {
    const container = tabsRef.current;
    const selected = container?.querySelector('[aria-selected="true"]');
    if (!mobile || !selected) return;
    const box = selected.getBoundingClientRect();
    const left = container.scrollLeft + box.left - container.getBoundingClientRect().left - (container.clientWidth - box.width) / 2;
    container.scrollTo?.({ left: Math.max(0, left) });
  }, [mobile, tab]);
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
  const quickCreate = async ({ title, dueDate, assigneeId: chosen }) => {
    const startedQueryKey = queryKeyRef.current;
    const responsible = Number(chosen) || options.userId;
    setCreatingTask(true);
    try {
      const created = await taskApi('', { method: 'POST', body: {
        title, assigneeId: responsible,
        ...(dueDate ? { dueDate } : {}),
        ...(view === 'social' ? { category: 'SOCIAL' } : {}),
        ...(listId ? { listId: Number(listId) } : {}),
        ...(clientId ? { clientId: Number(clientId) } : {}),
        // No Meu dia, a tarefa nova é para hoje, a não ser que a pessoa escolha outra data.
        ...(view === 'day' && !dueDate ? { myDay: today() } : {}),
        ...(view === 'important' ? { important: true } : {}),
        ...(view === 'waiting' ? { status: 'WAITING' } : {}),
      } });
      setSummaryRevision(value => value + 1);
      const visible = startedQueryKey === queryKeyRef.current && taskIsVisible(created);
      if (startedQueryKey === queryKeyRef.current) {
        reconcileTask(created);
        setRecentlyAdded(current => ({ key: startedQueryKey, ids: [created.id, ...(current.key === startedQueryKey ? current.ids : [])] }));
      } else reload();
      const noun = view === 'social' ? 'Publicação criada' : 'Tarefa criada';
      // Se a tarefa não aparece nesta lista, o aviso diz para onde foi e abre a tarefa.
      if (visible) toast.success(`${noun}.`);
      else toast.success(`${noun} para ${responsible !== options.userId ? created.assignee?.nome : dueDate ? taskDateLabel(dueDate).toLocaleLowerCase('pt-BR') : 'você'}.`, { action: { label: 'Abrir', onClick: () => { if (mounted.current) openTask(created); } } });
      return true;
    } catch (err) { toast.error(err.message); return false; }
    finally { setCreatingTask(false); }
  };
  const createList = async event => {
    event.preventDefault(); if (busy) return; setBusy(true);
    try { const list=await taskApi('/lists',{method:'POST',body:{name:newList,shared}}); setNewList('');setListForm(false);setOptionsRevision(value => value + 1);reload();if(!inLists)setPlace({tab:'mine',filter:''});chooseList(String(list.id)); }
    catch(err){toast.error(err.message);}finally{setBusy(false);}
  };
  const activeList = options?.lists.find(list => String(list.id) === listId);
  // Grupos por prazo, por dia ou por conclusão; a fila manual de publicações fica sem grupos.
  const groupMode = view === 'done' || view === 'day' || view === 'waiting' ? view
    : (view === 'social' && (socialOrder === 'manual' || socialDone)) || (view === 'delegated' && delegatedStatus !== 'pending') ? 'none' : 'due';
  const taskGroups = groupTasks(data?.tasks || [], { mode: groupMode, today: currentDay, recentIds: recentlyAdded.key === queryKey ? recentlyAdded.ids : [], noDateLabel: view === 'social' ? 'Sem data prevista' : 'Sem prazo' });
  // Um grupo só dispensa título, menos quando ele diz algo que a aba não diz ("Atrasadas", "Aguardando retorno").
  const showGroupTitles = taskGroups.length > 1 || (view !== quickFilter && ['overdue', 'waiting'].includes(taskGroups[0]?.key));
  const grid = taskLayout === 'grid' && !mobile;
  // Na grade, cada grupo vira duas colunas equilibradas pela altura estimada; no celular a ordem original volta pelo "order".
  const groupColumns = items => balanceColumns(items.map((item, position) => ({ ...item, position })), item => estimateTaskHeight(item.task, { userId: options?.userId }));
  // O campo rápido só aparece onde a tarefa nova faz sentido.
  const canQuickAdd = !['done', 'overdue', 'delegated'].includes(view) && !(view === 'social' && socialDone);
  const quickAddPlaceholder = view === 'social' ? 'Adicionar publicação' : activeList ? `Adicionar tarefa em ${activeList.name}` : view === 'day' ? 'Adicionar tarefa para hoje' : view === 'important' ? 'Adicionar tarefa importante' : view === 'waiting' ? 'Adicionar tarefa aguardando retorno' : 'Adicionar tarefa';
  const newTaskLabel = view === 'social' ? 'Nova publicação' : 'Nova tarefa';
  const userOptions = (options?.users || []).map(item => ({ value: String(item.id), label: `${item.id === options.userId ? `${item.nome} (você)` : item.nome}${item.isActive ? '' : ' (inativo)'}`, disabled: !item.isActive }));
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
  const renderTask = ({ task: originalTask, position }, groupKey) => {
    const patch = optimisticChanges.get(originalTask.id);
    const leavingTask = leaving.get(originalTask.id);
    const task = { ...originalTask, ...leavingTask, ...patch };
    const reorderBlocked = busy || optimisticChanges.size > 0;
    return <TaskItem key={task.id} task={task} position={position} today={currentDay} wide={!grid && !mobile} card={grid}
      busy={busy || Boolean(patch) || Boolean(leavingTask)} saving={Boolean(patch)} leaving={Boolean(leavingTask)}
      justCompleted={task.status === 'DONE' && (patch?.status === 'DONE' || Boolean(leavingTask))}
      showAssignee={Boolean(task.assignee) && (task.assigneeId ?? task.assignee.id) !== options?.userId}
      showWaiting={task.status === 'WAITING' && groupKey !== 'waiting' && view !== 'waiting'}
      stepFeedback={Array.isArray(patch?.steps) ? 'saving' : stepSaveFeedback.get(task.id)}
      reorder={canReorder ? { move: movePublication, up: !reorderBlocked && !(data.page === 1 && data.tasks[0]?.id === task.id), down: !reorderBlocked && !(data.page === data.pages && data.tasks.at(-1)?.id === task.id) } : null}
      menuOpen={openActionTaskId === task.id} onMenu={setOpenActionTaskId} onOpen={openTask} onChange={changeTask} />;
  };
  // Lista aberta: menu "…" ao lado do seletor com a opção de excluir (as tarefas ficam, sem lista).
  const canDeleteList = Boolean(activeList && (options?.canManageAll || (!activeList.shared && activeList.ownerId === options?.userId)));
  const deleteActiveList = async () => {
    const list = activeList;
    try {
      await taskApi(`/lists/${list.id}`, { method: 'DELETE' });
      setOptionsRevision(value => value + 1);
      chooseList('');
      reload();
      toast.success(`Lista “${list.name}” excluída. As tarefas dela continuam aqui.`);
    } catch (err) { toast.error(err.message); }
  };
  const listMenu = canDeleteList && <span data-list-menu className="relative flex shrink-0">
    <button type="button" aria-label={`Opções da lista ${activeList.name}`} aria-expanded={listMenuOpen} aria-controls="task-list-menu" onClick={() => setListMenuOpen(value => !value)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"><MoreHorizontal size={19} /></button>
    {listMenuOpen && <div id="task-list-menu" role="group" aria-label={`Opções da lista ${activeList.name}`} className="absolute right-0 top-full z-30 mt-1 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
      <p className="flex items-center gap-2 px-3 py-2 text-xs text-slate-500">{activeList.shared ? <Users size={14} aria-hidden="true" /> : <ListTodo size={14} aria-hidden="true" />}{activeList.shared ? 'Lista da equipe' : 'Lista pessoal'}</p>
      <button type="button" onClick={() => { setListMenuOpen(false); setConfirmDeleteList(true); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-red-600 hover:bg-red-50"><Trash2 size={17} aria-hidden="true" />Excluir lista</button>
    </div>}
  </span>;
  // Lista vazia: uma mensagem própria para cada visualização (e para pesquisa sem resultado).
  const filtered = Boolean(search || person);
  const mineCount = summary?.tabs?.mine;
  const empty = filtered
    ? { icon: SearchX, title: 'Nada encontrado', text: search ? `Nenhuma tarefa com “${search}” aqui.` : 'Nenhuma tarefa desta pessoa aqui.' }
    : clientId ? { icon: Contact, title: 'Nenhuma tarefa deste cliente aqui', text: `Crie uma tarefa para o cliente pelo botão ${newTaskLabel}.` }
    : activeList ? { icon: ListTodo, title: 'Esta lista está vazia', text: canQuickAdd ? 'Adicione tarefas a ela pelo campo acima.' : 'Nenhuma tarefa desta lista com o filtro escolhido.' }
    : {
      all: { icon: ListTodo, title: 'Nenhuma tarefa pendente', text: 'Adicione uma tarefa pelo campo acima.' },
      day: { icon: CalendarCheck, title: 'Nada para hoje', text: 'Aqui aparecem as tarefas atrasadas, as que vencem hoje e as que você marcar para o seu dia.' },
      important: { icon: Star, title: 'Nenhuma tarefa importante', text: 'Marque a estrela de uma tarefa para ela aparecer aqui.' },
      overdue: { icon: CheckCircle2, title: 'Nada atrasado', text: 'Todas as tarefas estão dentro do prazo.', success: true },
      waiting: { icon: Hourglass, title: 'Nenhuma tarefa aguardando retorno', text: 'Abra uma tarefa e marque “Aguardando retorno” quando ela depender de outra pessoa.' },
      social: socialDone ? { icon: Megaphone, title: 'Nenhuma publicação concluída', text: 'As publicações concluídas aparecem aqui.' } : { icon: Megaphone, title: 'Nenhuma publicação na fila', text: 'Adicione uma publicação pelo campo acima ou pela página do imóvel.' },
      delegated: { icon: Send, ...{ pending: { title: 'Nenhuma tarefa delegada pendente', text: 'Tarefas que você atribuir a outras pessoas aparecem aqui até serem concluídas.' }, done: { title: 'Nenhuma tarefa delegada concluída', text: 'Quando alguém concluir uma tarefa que você delegou, ela aparece aqui.' }, all: { title: 'Nenhuma tarefa delegada', text: `Use ${newTaskLabel} e escolha outra pessoa como responsável.` } }[delegatedStatus] },
      done: { icon: Check, title: 'Nenhuma tarefa concluída', text: 'As tarefas concluídas aparecem aqui.' },
    }[view];
  const EmptyIcon = empty.icon;
  const clearFilters = () => { setQuery(''); setSearch(''); setPerson(''); restart(); };
  const loadingSkeleton = <div role="status" className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
    {['42%', '30%', '55%', '26%'].map(width => <div key={width} aria-hidden="true" className="flex h-12 items-center gap-3 px-4">
      <span className="h-[22px] w-[22px] rounded-full border-2 border-slate-200" />
      <span className="block h-4 rounded-md bg-slate-200 motion-safe:animate-pulse" style={{ width }} />
    </div>)}
    <span className="sr-only">Carregando tarefas…</span>
  </div>;

  const tabs = TASK_TABS.filter(item => !item.manager || isManager);
  const filters = TASK_FILTERS.filter(item => !item.tab || item.tab === tab);
  const chipClass = pressed => `flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${pressed ? 'border-primary bg-primary/10 text-primary' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`;
  const newTaskButton = <button type="button" disabled={!options} onClick={() => setEditor({ new: true })} aria-label={mobile ? newTaskLabel : undefined} title={mobile ? newTaskLabel : undefined} className={`flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-40 ${mobile ? 'w-11' : 'px-4'}`}><Plus size={mobile ? 20 : 18} aria-hidden="true" />{!mobile && newTaskLabel}</button>;
  const listOptions = [{ value: '', label: 'Todas as listas' }, ...(options?.lists || []).map(list => ({ value: String(list.id), label: `${list.name}${list.shared ? ' (equipe)' : ''}` })), { value: NEW_LIST, label: '+ Criar lista' }];

  return <div className="task-page mx-auto max-w-[1600px] space-y-4 p-3 sm:px-7 sm:pb-7 sm:pt-3">
    <div className="flex items-center justify-between gap-4">
      <div ref={tabsRef} role="tablist" aria-label="Tarefas" className={`no-scrollbar flex min-w-0 gap-5 overflow-x-auto sm:gap-7 ${mobile ? '-mx-3 flex-1 border-b border-gray-200 px-3 sm:-mx-7 sm:px-7' : ''}`}>
        {tabs.map(item => {
          const count = summary?.tabs?.[item.key];
          return <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} onClick={() => openTab(item.key)} className={`shrink-0 whitespace-nowrap border-b-2 px-0.5 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${mobile ? 'min-h-11 text-[15px]' : 'pb-2 pt-1.5 text-base'} ${tab === item.key ? 'border-primary text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
            {item.label}{count > 0 && <span className="font-normal tabular-nums text-gray-500"> {count}</span>}
          </button>;
        })}
      </div>
      {!mobile && <div className="flex shrink-0 items-center gap-2">
        <div role="group" aria-label="Modo de visualização" className="flex items-center rounded-lg border border-gray-200 bg-gray-50 p-1">
          {[['list', 'Lista', List], ['grid', 'Grade', LayoutGrid]].map(([key, label, icon]) => { const Icon = icon; return <button key={key} type="button" aria-pressed={taskLayout === key} onClick={() => changeTaskLayout(key)} className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${taskLayout === key ? 'bg-white text-primary shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}><Icon size={16} aria-hidden="true" />{label}</button>; })}
        </div>
        {newTaskButton}
      </div>}
    </div>

    {tab === 'team' && options && <TeamStrip users={options.users} people={summary?.people} total={summary?.tabs?.team} value={person} onChange={choosePerson} />}

    {clientId && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary/5 px-4 py-2 text-sm text-gray-700"><span>Só as tarefas de <strong className="font-semibold text-gray-900">{initialClient?.nome || `cliente #${clientId}`}</strong></span><button type="button" className="min-h-9 font-semibold text-primary hover:underline" onClick={() => { setParams({}); setInitialClient(null); restart(); }}>Mostrar todas</button></div>}

    <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <SearchInput className="flex-1" label="Pesquisar tarefas" placeholder={mobile ? 'Pesquisar tarefas' : 'Pesquisar por título ou anotação'} value={query} onChange={setQuery} onClear={() => { setQuery(''); setSearch(''); setPage(1); }} onSubmit={() => { setSearch(query.trim()); setPage(1); }} />
        {mobile && newTaskButton}
      </div>
      {inLists && <>
        <div role="group" aria-label="Filtros rápidos" className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:px-0">
          {filters.map(item => {
            const count = summary?.[item.key];
            const pressed = quickFilter === item.key;
            return <button key={item.key} type="button" aria-pressed={pressed} onClick={() => chooseFilter(item.key)} className={chipClass(pressed)}>{item.label}{count > 0 && <span className={`font-normal tabular-nums ${item.key === 'overdue' && !pressed ? 'text-rose-700' : ''}`}>{count}</span>}</button>;
          })}
        </div>
        <div className="flex items-center gap-1"><FancySelect className="min-w-0 flex-1 lg:w-44 lg:flex-none" ariaLabel="Lista" value={listId} onChange={chooseList} options={listOptions} />{listMenu}</div>
      </>}
      {view === 'delegated' && <FancySelect className="lg:w-40" ariaLabel="Situação das tarefas delegadas" value={delegatedStatus} onChange={value => { setDelegatedStatus(value); restart(); }} options={[{ value: 'pending', label: 'Pendentes' }, { value: 'done', label: 'Concluídas' }, { value: 'all', label: 'Todas' }]} />}
      {view === 'social' && <div className="flex gap-2">
        <FancySelect className="min-w-0 flex-1 lg:w-44 lg:flex-none" ariaLabel="Ordenar publicações" value={socialOrder} onChange={value => { setSocialOrder(value); restart(); }} options={[{ value: 'date', label: 'Por data prevista' }, { value: 'manual', label: 'Ordem da fila' }]} />
        <button type="button" aria-pressed={socialDone} onClick={() => { setSocialDone(value => !value); restart(); }} className={chipClass(socialDone)}>Concluídas</button>
      </div>}
      {(tab === 'social' || tab === 'done') && options?.canManageAll && <FancySelect className="lg:w-52" ariaLabel="Filtrar responsável" value={person} onChange={choosePerson} options={[{ value: '', label: 'Toda a equipe' }, ...userOptions.map(option => ({ ...option, disabled: false }))]} />}
    </div>
    {listForm && <form onSubmit={createList} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <input required autoFocus maxLength={80} aria-label="Nome da lista" value={newList} onChange={event => setNewList(event.target.value)} placeholder="Nome da lista" className={`${inputClass} min-w-48 flex-1`} />
      {options?.canManageAll && <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={shared} onChange={event => setShared(event.target.checked)} />Compartilhar com a equipe</label>}
      <div className="flex gap-2"><button type="button" onClick={() => setListForm(false)} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancelar</button><button disabled={busy} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-white disabled:opacity-40">Criar lista</button></div>
    </form>}
    {view === 'social' && socialOrder === 'manual' && options?.canManageAll && !socialDone && <p className="px-1 text-[13px] text-gray-600">{canReorder ? 'Para mudar a ordem, use “Subir na fila” e “Descer na fila” no menu “…” de cada publicação.' : 'Limpe a pesquisa e os filtros para mudar a ordem da fila.'}</p>}

    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error} <button type="button" onClick={() => { if (!options) setOptionsRevision(value => value + 1); reload(); }} className="font-semibold underline">Tentar novamente</button></p>}
    {canQuickAdd && <TaskQuickAdd key={tab} placeholder={quickAddPlaceholder} label={view === 'social' ? 'Título da nova publicação' : 'Título da nova tarefa'} dateLabel={view === 'social' ? 'Data prevista' : 'Prazo'} people={options?.canManageAll ? userOptions : []} defaultPerson={person || String(options?.userId ?? '')} disabled={!options} onCreate={quickCreate} />}

    <div className="space-y-5">
      {tab === 'day' && user?.role !== 'CORRETOR' && !search && <TodayAgenda inline />}
      {loading ? loadingSkeleton : <>
        {taskGroups.map(group => <section key={group.key} aria-labelledby={showGroupTitles ? `task-group-${group.key}` : undefined}>
          {/* Com mais de uma página, a contagem do grupo seria só a desta página: fica de fora. */}
          {showGroupTitles && <h3 id={`task-group-${group.key}`} className={`mb-2 flex items-baseline gap-1.5 px-1 text-[13px] font-semibold ${groupTitleClass[group.tone] || 'text-slate-600'}`}>{group.label}{!(data?.pages > 1) && <span className="font-normal tabular-nums">{group.items.length}</span>}</h3>}
          {grid
            ? <div className="flex flex-col gap-2 xl:grid xl:grid-cols-2 xl:items-start xl:gap-3">{groupColumns(group.items).map((column, index) => <div key={index} className="contents xl:block xl:space-y-3">{column.map(item => renderTask(item, group.key))}</div>)}</div>
            : <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">{group.items.map((item, position) => renderTask({ ...item, position }, group.key))}</div>}
        </section>)}
        {data && !data.tasks.length && !error && <div className="px-6 py-12 text-center">
          <EmptyIcon size={26} aria-hidden="true" className={`mx-auto mb-3 ${empty.success ? 'text-emerald-600' : 'text-primary'}`} />
          <p className="font-semibold text-slate-900">{empty.title}</p>
          <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-600">{empty.text}</p>
          {filtered && <button type="button" onClick={clearFilters} className="mt-2 min-h-11 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary/5">Limpar pesquisa e filtros</button>}
          {!filtered && view === 'day' && mineCount > 0 && <button type="button" onClick={() => openTab('mine')} className="mt-2 min-h-11 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary/5">{mineCount === 1 ? 'Ver sua tarefa pendente' : `Ver suas ${mineCount} tarefas pendentes`}</button>}
        </div>}
      </>}
    </div>
    {data?.pages > 1 && <div className="flex items-center justify-center gap-2 text-sm text-slate-700">
      <button type="button" disabled={loading || data.page <= 1} onClick={() => { setPage(data.page - 1); setLoading(true); }} aria-label="Página anterior" className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-slate-100 disabled:opacity-40"><ArrowLeft size={18} /></button>
      <span className="tabular-nums">Página {data.page} de {data.pages}</span>
      <button type="button" disabled={loading || data.page >= data.pages} onClick={() => { setPage(data.page + 1); setLoading(true); }} aria-label="Próxima página" className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-slate-100 disabled:opacity-40"><ArrowRight size={18} /></button>
    </div>}
    <ConfirmModal isOpen={confirmDeleteList && canDeleteList} onClose={() => setConfirmDeleteList(false)} onConfirm={deleteActiveList} title="Excluir lista?" message={`A lista “${activeList?.name || ''}” será excluída. As tarefas dela não são apagadas: continuam em Tarefas, sem lista.`} confirmText="Excluir lista" confirmColor="red" />
    {editor && options && <TaskEditor key={editor.id || 'new'} task={editor.new ? null : editor} options={options} initialClient={initialClient} initialList={listId} initialDay={view === 'day'} initialSocial={view === 'social'} initialProperty={initialProperty} requireDelegation={Boolean(editor.new && view === 'delegated')} onClose={closeEditor} onSaved={reload} />}
  </div>;
}
