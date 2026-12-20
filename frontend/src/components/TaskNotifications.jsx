import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, X, ArrowRight, ListTodo } from 'lucide-react';
import { toast } from 'sonner';
import { taskApi } from '../services/api';
import { taskDateLabel } from '../utils/taskDates';

export default function TaskNotifications({ userId, suppressPrompts = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [view, setView] = useState('new');
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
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
      onClick={() => { setOpen(value => !value); if (!open) { setView('new'); refresh(); } }} className="relative rounded-xl p-3 text-gray-500 hover:bg-primary/5 hover:text-primary">
      <Bell size={21} />{data?.unreadCount > 0 && <span className="absolute -right-1 top-0 min-w-5 rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-5 text-white">{data.unreadCount > 99 ? '99+' : data.unreadCount}</span>}
    </button>
    {loginPrompt && !suppressPrompts && <section role="status" aria-label="Novas tarefas recebidas" className="fixed right-3 top-[76px] z-[90] w-[min(25rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-2xl">
      <div className="flex items-start gap-3 bg-gradient-to-r from-sky-50 to-white px-4 py-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700"><ListTodo size={20}/></span><div className="min-w-0 flex-1"><h2 className="font-bold text-slate-900">Você recebeu {loginPrompt.count} {loginPrompt.count === 1 ? 'nova tarefa' : 'novas tarefas'}</h2><p className="mt-1 text-xs text-slate-500">Confira o que foi atribuído a você desde o último acesso.</p></div><button type="button" onClick={()=>setLoginPrompt(null)} aria-label="Fechar aviso de novas tarefas" className="rounded-lg p-1 text-slate-400 hover:bg-white"><X size={18}/></button></div>
      {loginPrompt.items.length>0&&<div className="divide-y divide-slate-100">{loginPrompt.items.map(item=><button key={item.id} type="button" onClick={()=>read(item)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50"><span className="h-2 w-2 shrink-0 rounded-full bg-sky-500"/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{item.task.title}</span><span className="mt-0.5 block text-xs text-slate-500">Delegada por {item.actorName}{item.task.dueDate?` · ${taskDateLabel(item.task.dueDate)}`:''}</span></span><ArrowRight size={16} className="shrink-0 text-slate-300"/></button>)}</div>}
      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-3"><button type="button" onClick={()=>setLoginPrompt(null)} className="text-xs font-semibold text-slate-500">Agora não</button><button type="button" onClick={()=>{setLoginPrompt(null);navigate('/tasks');}} className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">Ver minhas tarefas <ArrowRight size={14}/></button></div>
    </section>}
    {open && !suppressPrompts && <section id="task-notifications" aria-label="Notificações" className="fixed right-3 top-[72px] z-[90] w-[min(20rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl lg:right-5">
      <header className="flex items-center justify-between border-b px-4 py-3"><h2 className="font-semibold text-gray-800">Notificações</h2><button type="button" aria-label="Fechar notificações" onClick={() => { setOpen(false); buttonRef.current?.focus(); }} className="rounded-lg p-1 text-gray-400"><X size={18} /></button></header>
      <div className="flex gap-1 border-b px-4 py-2" aria-label="Visualização das notificações">{[['new', 'Novas'], ['history', 'Histórico']].map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => { setView(key); setError(''); }} className={`rounded-lg px-3 py-2 text-xs font-semibold ${view === key ? 'bg-primary/10 text-primary' : 'text-gray-500 hover:bg-gray-50'}`}>{label}{key === 'new' && data?.unreadCount > 0 ? ` (${data.unreadCount})` : ''}</button>)}</div>
      <p className="px-4 py-3 text-xs text-gray-500">Ler um aviso não conclui a tarefa. Ao concluir, o aviso de atribuição vai para o histórico.</p>
      {view === 'new' && data?.unreadCount > 0 && <button type="button" disabled={busy} onClick={readAll} className="px-4 py-2 text-xs font-semibold text-primary disabled:opacity-50">Marcar todas como lidas</button>}
      {error && <p role="alert" className="px-4 py-3 text-sm text-red-600">{error} <button type="button" onClick={refresh} className="underline">Tentar novamente</button></p>}
      <div className="max-h-[52vh] overflow-y-auto">
        {!page && !error && <p role="status" className="p-5 text-sm text-gray-500">Carregando…</p>}
        {page && !page.items.length && <p className="p-5 text-sm text-gray-500">{view === 'new' ? 'Tudo em dia. Nenhum aviso novo.' : 'Nenhuma notificação no histórico por enquanto.'}</p>}
        {page?.items.map(item => <button key={item.id} type="button" disabled={busy} onClick={() => read(item)} className={`block w-full border-t border-gray-100 px-4 py-3 text-left hover:bg-gray-50 disabled:opacity-50 ${!item.readAt ? 'bg-primary/5' : ''}`}>
          <span className={`block text-xs font-semibold ${!item.readAt ? 'text-primary' : 'text-gray-500'}`}>{item.kind === 'COMPLETED' ? 'Tarefa concluída' : 'Tarefa atribuída'} · {item.kind === 'ASSIGNED' && item.task.status === 'DONE' ? 'Resolvida' : item.readAt ? 'Lida' : '● Não lida'}</span>
          <span className="mt-1 block break-words text-sm font-semibold text-gray-800">{item.task.title}</span>
          <span className="mt-1 block text-xs text-gray-500">{item.kind === 'COMPLETED' ? 'Concluída' : 'Atribuída'} por {item.actorName}</span>
          {item.task.client && <span className="mt-1 block break-words text-xs text-gray-500">Cliente: {item.task.client.nome}</span>}
          {item.task.dueDate && <span className="mt-1 block text-xs text-gray-500">Prazo: {taskDateLabel(item.task.dueDate)}</span>}
          <time dateTime={item.createdAt} className="mt-2 block text-[11px] text-gray-400">{new Date(item.createdAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}</time>
        </button>)}
        {page?.nextCursor && <button type="button" disabled={loadingMore} onClick={more} className="w-full p-3 text-sm text-primary">{loadingMore ? 'Carregando…' : 'Ver anteriores'}</button>}
      </div>
    </section>}
  </div>;
}
