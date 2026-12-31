import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { taskApi } from '../services/api';

const REFRESH_INTERVAL = 30000;
// Tempo da animação de saída (concluir, excluir). Igual ao .task-leaving do CSS.
const LEAVE_MS = 420;
const MAX_PAGES = 20;

const notificationsChanged = () => window.dispatchEvent(new Event('motive:task-notifications-changed'));

// Todas as pendentes que a pessoa pode ver, de uma vez: trocar de aba, filtrar e pesquisar não volta ao servidor.
async function fetchOpenTasks(signal) {
  const first = await taskApi('?page=1', { signal });
  const others = Array.from({ length: Math.max(0, Math.min(first.pages, MAX_PAGES) - 1) }, (_, index) => taskApi(`?page=${index + 2}`, { signal }));
  const pages = [first, ...await Promise.all(others)];
  const tasks = [...new Map(pages.flatMap(page => page.tasks).map(task => [task.id, task])).values()];
  return { tasks, hidden: first.pages > MAX_PAGES ? first.total - tasks.length : 0 };
}

/**
 * Tarefas pendentes e o que se faz com elas. `tasks` já vem com as mudanças ainda não gravadas; cada uma pode trazer
 * `saving` (gravando), `finished` (concluída agora) e `leaving` (saindo da tela).
 */
export default function useTaskBoard() {
  const [options, setOptions] = useState(null);
  const [loaded, setLoaded] = useState(null);
  const [errors, setErrors] = useState({ options: '', tasks: '' });
  const [attempt, setAttempt] = useState(0);
  // Cresce a cada gravação, para quem precisa buscar de novo o que já foi concluído.
  const [saves, setSaves] = useState(0);
  // Por cima do que veio do servidor: o que a pessoa acabou de mudar. id → campos mostrados.
  const [overlay, setOverlay] = useState(new Map());
  const pending = useRef(new Set());
  const leavingNow = useRef(new Map());
  const mutation = useRef(0);
  const request = useRef(null);
  const refreshedAt = useRef(0);
  const reloadAfterConflict = useRef(false);
  const paused = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const reload = useCallback(() => setAttempt(value => value + 1), []);

  useEffect(() => {
    // Uma leitura não pode trocar uma mudança em andamento por uma versão mais antiga.
    if (pending.current.size) return undefined;
    const controller = new AbortController();
    request.current = controller;
    refreshedAt.current = Date.now();
    const startedAt = mutation.current;
    const current = () => !controller.signal.aborted && startedAt === mutation.current;
    const report = (part, message) => setErrors(known => ({ ...known, [part]: message }));
    taskApi('/options', { signal: controller.signal })
      .then(result => { setOptions(result); report('options', ''); })
      .catch(failure => { if (!controller.signal.aborted) report('options', failure.message); });
    fetchOpenTasks(controller.signal)
      .then(result => { if (current()) { setLoaded(result); report('tasks', ''); } })
      .catch(failure => { if (current()) report('tasks', failure.message); })
      .finally(() => { if (request.current === controller) request.current = null; });
    return () => {
      controller.abort();
      if (request.current === controller) request.current = null;
    };
  }, [attempt]);

  // Ao voltar para a janela, busca o que a equipe mudou.
  useEffect(() => {
    const refresh = () => {
      if (document.hidden || pending.current.size || paused.current || request.current || Date.now() - refreshedAt.current < REFRESH_INTERVAL) return;
      reload();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload]);

  const show = (id, fields) => setOverlay(current => {
    const next = new Map(current);
    if (fields) next.set(id, fields); else next.delete(id);
    return next;
  });
  const put = saved => setLoaded(current => {
    if (!current) return current;
    const known = current.tasks.some(task => task.id === saved.id);
    return { ...current, tasks: known ? current.tasks.map(task => (task.id === saved.id ? { ...saved, isNew: task.isNew } : task)) : [saved, ...current.tasks] };
  });
  const drop = id => setLoaded(current => current && { ...current, tasks: current.tasks.filter(task => task.id !== id) });

  // A tarefa some com uma animação curta e só depois sai dos dados (e dos números).
  const leave = saved => {
    leavingNow.current.set(saved.id, saved);
    show(saved.id, { finished: saved.status === 'DONE' && !saved.deletedAt, leaving: true });
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => {
      // Quem desfez antes do fim da animação continua na tela.
      if (!mounted.current || leavingNow.current.get(saved.id) !== saved) return;
      leavingNow.current.delete(saved.id);
      show(saved.id, null);
      drop(saved.id);
    }, still ? 0 : LEAVE_MS);
  };

  /** Grava uma mudança. `fields`: o que mostrar enquanto grava; `message` e `undo`: o aviso com "Desfazer". */
  const change = async (task, patch, { fields = patch, message, undo } = {}) => {
    if (pending.current.has(task.id)) return null;
    leavingNow.current.delete(task.id);
    mutation.current += 1;
    pending.current.add(task.id);
    show(task.id, { ...fields, saving: true });
    try {
      const saved = await taskApi(`/${task.id}`, { method: 'PATCH', body: { ...patch, version: task.version } });
      notificationsChanged();
      if (!mounted.current) return saved;
      if (saved.deletedAt || saved.status === 'DONE') leave(saved);
      else { put(saved); show(task.id, null); }
      setSaves(value => value + 1);
      if (message) toast.success(message, undo ? { action: { label: 'Desfazer', onClick: () => { if (mounted.current) change(saved, undo, { fields: {} }); } } } : undefined);
      return saved;
    } catch (failure) {
      if (mounted.current) {
        show(task.id, null);
        toast.error(failure.message);
        if (failure.status === 409) reloadAfterConflict.current = true;
      }
      return null;
    } finally {
      pending.current.delete(task.id);
      if (mounted.current && reloadAfterConflict.current && !pending.current.size) {
        reloadAfterConflict.current = false;
        reload();
      }
    }
  };

  const complete = task => change(task, { status: 'DONE' }, { fields: { finished: true }, message: 'Tarefa concluída.', undo: { status: task.status } });
  const remove = task => change(task, { remove: true }, { fields: {}, message: 'Tarefa excluída.', undo: { restore: true } });
  const create = async body => {
    paused.current = true;
    try {
      const created = await taskApi('', { method: 'POST', body });
      mutation.current += 1;
      notificationsChanged();
      if (mounted.current && created.status !== 'DONE') put(created);
      return created;
    } finally { paused.current = false; }
  };
  // Uma tarefa gravada fora daqui (no painel de detalhes) entra com a versão que o servidor devolveu.
  const accept = saved => {
    mutation.current += 1;
    if (saved.status === 'DONE' || saved.deletedAt) drop(saved.id); else put(saved);
    setSaves(value => value + 1);
    notificationsChanged();
  };
  // Abrir a tarefa já tira o "Nova" dela e o aviso do sino.
  const markSeen = useCallback(async id => {
    setLoaded(current => current && { ...current, tasks: current.tasks.map(task => (task.id === id ? { ...task, isNew: false } : task)) });
    await taskApi(`/notifications/task/${id}/read`, { method: 'PATCH' }).catch(() => {});
    notificationsChanged();
  }, []);

  const tasks = useMemo(() => loaded && loaded.tasks.map(task => (overlay.has(task.id) ? { ...task, ...overlay.get(task.id) } : task)), [loaded, overlay]);
  return { options, tasks, hidden: loaded?.hidden || 0, error: errors.tasks || errors.options, saves, reload, change, complete, remove, create, accept, markSeen };
}
