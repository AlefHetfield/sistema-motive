import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, X, ArrowRight, Check, CheckCheck, CheckCircle2, ListTodo, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { taskApi } from '../services/api';
import { taskDateLabel } from '../utils/taskDates';

const TIME_ZONE = 'America/Sao_Paulo';
const dayKey = value => new Date(value).toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
const timeLabel = value => new Date(value).toLocaleTimeString('pt-BR', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' });
const dayLabel = key => {
  const now = new Date();
  if (key === dayKey(now)) return 'Hoje';
  if (key === dayKey(now.getTime() - 86400000)) return 'Ontem';
  const year = key.slice(0, 4) === dayKey(now).slice(0, 4) ? undefined : 'numeric';
  return new Date(`${key}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC', day: 'numeric', month: 'long', year });
};
// Os avisos já chegam do mais novo para o mais antigo.
const groupByDay = items => items.reduce((groups, item) => {
  const key = dayKey(item.createdAt);
  if (groups.at(-1)?.key === key) groups.at(-1).items.push(item);
  else groups.push({ key, items: [item] });
  return groups;
}, []);

function NotificationRow({ item, history, disabled, onOpen, onDismiss }) {
  const completed = item.kind === 'COMPLETED';
  const Icon = completed ? CheckCircle2 : ListTodo;
  const DismissIcon = history ? X : Check;
  const dismissLabel = history ? 'Remover do histórico' : 'Marcar como lida';
  const details = [
    item.task.client && `Cliente: ${item.task.client.nome}`,
    item.task.dueDate && `Prazo: ${taskDateLabel(item.task.dueDate)}`,
    !completed && item.task.status === 'DONE' && 'Tarefa já concluída',
  ].filter(Boolean);
  return <li className="flex items-start gap-1 pr-2 transition-colors hover:bg-gray-50">
    <button type="button" disabled={disabled} onClick={() => onOpen(item)} className="flex min-w-0 flex-1 items-start gap-3 py-3 pl-4 pr-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50 disabled:opacity-50">
      <Icon size={18} aria-hidden="true" className={`mt-px shrink-0 ${history ? 'text-gray-400' : completed ? 'text-emerald-600' : 'text-primary'}`} />
      <span className="min-w-0 flex-1">
        <span className={`block break-words text-sm leading-5 ${history ? 'font-medium text-gray-700' : 'font-semibold text-gray-900'}`}>{item.task.title}</span>
        <span className="mt-0.5 block text-xs leading-4 text-gray-500">{completed ? 'Concluída' : 'Atribuída'} por {item.actorName} às <time dateTime={item.createdAt}>{timeLabel(item.createdAt)}</time></span>
        {details.map(detail => <span key={detail} className="mt-0.5 block break-words text-xs leading-4 text-gray-500">{detail}</span>)}
      </span>
    </button>
    <button type="button" disabled={disabled} onClick={() => onDismiss(item)} title={dismissLabel} aria-label={`${dismissLabel}: ${item.task.title}`} className="mt-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-primary/10 hover:text-primary disabled:opacity-50"><DismissIcon size={17} aria-hidden="true" /></button>
  </li>;
}

export default function TaskNotifications({ userId, suppressPrompts = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const panelRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [view, setView] = useState('new');
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loginPrompt, setLoginPrompt] = useState(null);
  const latest = useRef(null);
  const toastIds = useRef([]);
  const promptsSuppressed = useRef(suppressPrompts);
  useEffect(() => { promptsSuppressed.current = suppressPrompts; }, [suppressPrompts]);
  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    let disposed = false;
    let fetching = false;
    let controller;
    const load = async () => {
      if (document.hidden || fetching) return;
      // Ao abrir o sistema o aviso começa suprimido (checagem de novidades da versão) e é liberado logo depois,
      // o que refaz este efeito: a primeira carga espera a liberação para não buscar duas vezes seguidas.
      if (latest.current === null && promptsSuppressed.current) return;
      fetching = true;
      controller = new AbortController();
      try {
        const result = await taskApi('/notifications?view=new', { signal: controller.signal });
        if (disposed) return;
        const newest = result.items[0]?.id || 0;
        if (latest.current === null) {
          let justLoggedIn = false;
          try {
            justLoggedIn = sessionStorage.getItem('motive_just_logged_in') === String(userId);
            sessionStorage.removeItem('motive_just_logged_in');
          } catch { /* armazenamento indisponível */ }
          if (justLoggedIn && result.unreadAssignedCount > 0) setLoginPrompt({ count: result.unreadAssignedCount, items: result.items.filter(item => item.kind === 'ASSIGNED' && !item.readAt).slice(0, 3) });
        }
        if (latest.current !== null) {
          const fresh = result.items.filter(item => item.id > latest.current && !item.readAt);
          if (fresh.length && !promptsSuppressed.current) {
            const item = fresh[0];
            const toastId = toast.info(fresh.length === 1 ? (item.kind === 'COMPLETED' ? 'Tarefa concluída' : 'Nova tarefa para você') : `${fresh.length} novas notificações`, {
              description: item.kind === 'COMPLETED' ? `${item.actorName} concluiu “${item.task.title}”.` : `${item.actorName} atribuiu “${item.task.title}” a você.`,
              action: { label: 'Ver tarefa', onClick: async () => {
                try {
                  await taskApi(`/notifications/${item.id}/read`, { method: 'PATCH' });
                  setRevision(value => value + 1); setOpen(false); navigate(`/tasks?task=${item.taskId}`);
                } catch (err) { toast.error(err.message); }
              } },
              duration: 8000,
            });
            toastIds.current.push(toastId);
            if (toastIds.current.length > 50) toast.dismiss(toastIds.current.shift());
          }
        }
        if (latest.current === null || !promptsSuppressed.current) {
          latest.current = Math.max(latest.current || 0, newest);
        }
        setData(result);
        setLoginPrompt(current => current && result.unreadAssignedCount > 0 ? { count: result.unreadAssignedCount, items: result.items.filter(item => item.kind === 'ASSIGNED').slice(0, 3) } : null);
        setError('');
      } catch (err) {
        if (!disposed && err.name !== 'AbortError') setError('Não foi possível atualizar as notificações.');
      } finally { fetching = false; }
    };
    load();
    const timer = setInterval(load, 30000);
    document.addEventListener('visibilitychange', load);
    window.addEventListener('focus', load);
    return () => { disposed = true; clearInterval(timer); controller?.abort(); document.removeEventListener('visibilitychange', load); window.removeEventListener('focus', load); };
  }, [navigate, revision, userId, suppressPrompts]);

  useEffect(() => {
    if (!open || view !== 'history') return;
    const controller = new AbortController();
    setHistory(null);
    taskApi('/notifications?view=history', { signal: controller.signal }).then(setHistory).catch(err => {
      if (err.name !== 'AbortError') setError('Não foi possível carregar o histórico.');
    });
    return () => controller.abort();
  }, [open, view, revision]);

  useEffect(() => {
    const changed = () => refresh();
    window.addEventListener('motive:task-notifications-changed', changed);
    return () => window.removeEventListener('motive:task-notifications-changed', changed);
  }, []);

  useEffect(() => () => toastIds.current.forEach(id => toast.dismiss(id)), []);
  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') { setOpen(false); buttonRef.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  useEffect(() => { setOpen(false); }, [location.pathname, location.search]);
  useEffect(() => { setConfirmingClear(false); }, [open, view]);

  const read = async item => {
    if (busy) return;
    setBusy(true);
    try {
      await taskApi(`/notifications/${item.id}/read`, { method: 'PATCH' });
      setOpen(false); setLoginPrompt(null); refresh(); navigate(`/tasks?task=${item.taskId}`);
    } catch (err) { toast.error(err.message); refresh(); } finally { setBusy(false); }
  };
  const readAll = async () => {
    if (!data?.items.length || busy) return;
    setBusy(true);
    try { await taskApi('/notifications/read-all', { method: 'PATCH', body: { through: data.items[0].id } }); refresh(); }
    catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  // Tira das novas sem abrir a tarefa; no histórico, apaga o aviso.
  const dismiss = async item => {
    if (busy) return;
    const fromHistory = view === 'history';
    const without = current => current && ({ ...current, items: current.items.filter(other => other.id !== item.id) });
    setBusy(true);
    try {
      await taskApi(fromHistory ? `/notifications/${item.id}` : `/notifications/${item.id}/read`, { method: fromHistory ? 'DELETE' : 'PATCH' });
      if (fromHistory) setHistory(without);
      else { setData(without); refresh(); }
      panelRef.current?.focus();
    } catch (err) { toast.error(err.message); refresh(); } finally { setBusy(false); }
  };
  const clearHistory = async () => {
    if (!history?.items.length || busy) return;
    setBusy(true);
    try {
      await taskApi('/notifications/history', { method: 'DELETE', body: { through: history.items[0].id } });
      setHistory(current => ({ ...current, items: [], nextCursor: null }));
      panelRef.current?.focus();
    } catch (err) { toast.error(err.message); refresh(); } finally { setBusy(false); setConfirmingClear(false); }
  };
  const more = async () => {
    const currentPage = view === 'history' ? history : data;
    if (!currentPage?.nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await taskApi(`/notifications?view=${view}&before=${currentPage.nextCursor}`);
      const setter = view === 'history' ? setHistory : setData;
      setter(current => current === currentPage ? ({ ...result, items: [...new Map([...current.items, ...result.items].map(item => [item.id, item])).values()] }) : current);
    } catch (err) { toast.error(err.message); } finally { setLoadingMore(false); }
  };
  const page = view === 'history' ? history : data;
  return <div ref={rootRef} className="relative shrink-0">
    <button ref={buttonRef} type="button" disabled={suppressPrompts} aria-label={`Notificações${data?.unreadCount ? `: ${data.unreadCount} não lidas` : ''}`} aria-expanded={open && !suppressPrompts} aria-controls="task-notifications"
      onClick={() => { setOpen(value => !value); if (!open) { setView('new'); refresh(); } }} className="relative rounded-lg p-2.5 text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:p-3">
      <Bell size={21} />{data?.unreadCount > 0 && <span className="absolute -right-1 top-0 min-w-5 rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-5 text-white">{data.unreadCount > 99 ? '99+' : data.unreadCount}</span>}
    </button>
    {loginPrompt && !suppressPrompts && <section role="status" aria-label="Novas tarefas recebidas" className="app-floating fixed right-3 top-[calc(var(--topbar)+6px)] z-[90] w-[min(25rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl">
      <div className="flex items-start gap-3 px-4 py-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-marca-200 text-marca-800"><ListTodo size={20}/></span><div className="min-w-0 flex-1"><h2 className="font-semibold text-slate-900">Você recebeu {loginPrompt.count} {loginPrompt.count === 1 ? 'nova tarefa' : 'novas tarefas'}</h2><p className="mt-1 text-xs text-slate-500">Confira o que foi atribuído a você desde o último acesso.</p></div><button type="button" onClick={()=>setLoginPrompt(null)} aria-label="Fechar aviso de novas tarefas" className="rounded-lg p-1 text-slate-400 hover:bg-white"><X size={18}/></button></div>
      {loginPrompt.items.length>0&&<div className="divide-y divide-slate-100">{loginPrompt.items.map(item=><button key={item.id} type="button" onClick={()=>read(item)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50"><span className="h-2 w-2 shrink-0 rounded-full bg-primary"/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{item.task.title}</span><span className="mt-0.5 block text-xs text-slate-500">Delegada por {item.actorName}{item.task.dueDate?` · ${taskDateLabel(item.task.dueDate)}`:''}</span></span><ArrowRight size={16} className="shrink-0 text-slate-300"/></button>)}</div>}
      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-3"><button type="button" onClick={()=>setLoginPrompt(null)} className="text-xs font-semibold text-slate-500">Agora não</button><button type="button" onClick={()=>{setLoginPrompt(null);navigate('/tasks');}} className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">Ver minhas tarefas <ArrowRight size={14}/></button></div>
    </section>}
    {open && !suppressPrompts && <section ref={panelRef} tabIndex={-1} id="task-notifications" aria-label="Notificações" className="app-floating fixed right-3 top-[calc(var(--topbar)+6px)] z-[90] flex max-h-[min(38rem,calc(100dvh-5.5rem))] w-[min(24rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl outline-none focus-visible:ring-0 lg:right-5">
      <header className="flex items-center justify-between pb-1 pl-4 pr-2 pt-2"><h2 className="font-semibold text-gray-900">Notificações</h2><button type="button" aria-label="Fechar notificações" onClick={() => { setOpen(false); buttonRef.current?.focus(); }} className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"><X size={18} /></button></header>
      <div className="flex gap-5 border-b border-gray-200 px-4" role="group" aria-label="Visualização das notificações">{[['new', 'Novas'], ['history', 'Histórico']].map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => { setView(key); setError(''); }} className={`-mb-px border-b-2 py-2.5 text-sm font-semibold transition-colors ${view === key ? 'border-primary text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>{label}{key === 'new' && data?.unreadCount > 0 && <span className="ml-1.5 font-normal tabular-nums text-gray-500">{data.unreadCount}</span>}</button>)}</div>
      {error && <p role="alert" className="px-4 py-3 text-sm text-red-600">{error} <button type="button" onClick={refresh} className="underline">Tentar novamente</button></p>}
      <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {!page && !error && <p role="status" className="px-4 py-8 text-center text-sm text-gray-500">Carregando…</p>}
        {page && !page.items.length && !page.nextCursor && <div className="px-6 py-9 text-center">
          <p className="text-sm font-semibold text-gray-800">{view === 'new' ? 'Tudo em dia' : 'Histórico vazio'}</p>
          <p className="mt-1 text-xs leading-5 text-gray-500">{view === 'new' ? 'Quando alguém atribuir uma tarefa a você, o aviso aparece aqui.' : 'Os avisos que você já leu ficam guardados aqui.'}</p>
        </div>}
        {page && groupByDay(page.items).map(group => <section key={group.key} aria-label={dayLabel(group.key)}>
          <h3 className="px-4 pb-1 pt-3 text-xs font-medium text-gray-500">{dayLabel(group.key)}</h3>
          <ul>{group.items.map(item => <NotificationRow key={item.id} item={item} history={view === 'history'} disabled={busy} onOpen={read} onDismiss={dismiss} />)}</ul>
        </section>)}
        {page?.nextCursor && <button type="button" disabled={loadingMore} onClick={more} className="w-full p-3 text-sm font-semibold text-primary hover:bg-gray-50">{loadingMore ? 'Carregando…' : 'Ver anteriores'}</button>}
      </div>
      {view === 'new' && data?.unreadCount > 0 && <footer className="border-t border-gray-200 p-2">
        <button type="button" disabled={busy} onClick={readAll} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-primary transition-colors hover:bg-primary/10 disabled:opacity-50"><CheckCheck size={17} aria-hidden="true" />Marcar todas como lidas</button>
      </footer>}
      {view === 'history' && history?.items.length > 0 && <footer className="border-t border-gray-200 p-2">
        {confirmingClear ? <div role="group" aria-label="Confirmar limpeza do histórico" className="px-2 pb-1 pt-1.5">
          <p className="text-sm font-semibold text-gray-900">Limpar todo o histórico?</p>
          <p className="mt-0.5 text-xs leading-5 text-gray-500">Só os avisos são apagados. As tarefas continuam na sua lista.</p>
          <div className="mt-2.5 flex justify-end gap-2">
            <button type="button" autoFocus disabled={busy} onClick={() => setConfirmingClear(false)} className="min-h-10 rounded-lg px-3 text-sm font-semibold text-gray-600 transition-colors hover:bg-gray-100">Cancelar</button>
            <button type="button" disabled={busy} onClick={clearHistory} className="min-h-10 rounded-lg bg-red-600 px-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50">{busy ? 'Limpando…' : 'Limpar histórico'}</button>
          </div>
        </div> : <button type="button" onClick={() => setConfirmingClear(true)} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"><Trash2 size={16} aria-hidden="true" />Limpar histórico</button>}
      </footer>}
    </section>}
  </div>;
}
