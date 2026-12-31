import { useEffect, useRef, useState } from 'react';
import { taskApi } from '../services/api';
import { addTaskDays, taskToday } from '../utils/taskDates';
import { doneDay } from '../utils/taskBoard';

const MAX_FIRST_PAGES = 6;

/**
 * Concluídas, da mais recente para a mais antiga. A primeira busca vai até cobrir os últimos sete dias, para os
 * prédios do topo mostrarem o número certo; `more` traz a página seguinte.
 */
export default function useDoneTasks({ active, person, kind, query, version }) {
  const key = JSON.stringify([person, kind, query]);
  const [state, setState] = useState({ key: '', tasks: [], page: 0, pages: 0, total: 0 });
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const latest = useRef(key);
  latest.current = key;

  const fetchPage = (page, signal) => taskApi(`?${new URLSearchParams({
    view: 'done', page: String(page), ...(person ? { assigneeId: String(person) } : {}), ...(query ? { q: query } : {}),
    ...(kind === 'social' ? { category: 'SOCIAL' } : kind === 'delegated' ? { delegated: '1' } : {}),
  })}`, { signal });

  useEffect(() => {
    if (!active) return undefined;
    const controller = new AbortController();
    const start = addTaskDays(taskToday(), -6);
    const load = async () => {
      let result = await fetchPage(1, controller.signal);
      let tasks = result.tasks;
      while (result.page < Math.min(result.pages, MAX_FIRST_PAGES) && doneDay(tasks.at(-1)) >= start) {
        result = await fetchPage(result.page + 1, controller.signal);
        tasks = [...tasks, ...result.tasks];
      }
      if (!controller.signal.aborted) { setState({ key, tasks, page: result.page, pages: result.pages, total: result.total }); setError(''); }
    };
    load().catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  // fetchPage só depende do que está em key.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key, version, attempt]);

  const more = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await fetchPage(state.page + 1);
      if (latest.current !== key) return;
      setState(current => ({ ...current, page: result.page, pages: result.pages, total: result.total, tasks: [...new Map([...current.tasks, ...result.tasks].map(task => [task.id, task])).values()] }));
    } catch (failure) { setError(failure.message); } finally { setLoadingMore(false); }
  };

  const ready = state.key === key;
  return { tasks: ready ? state.tasks : null, total: state.total, hasMore: ready && state.page < state.pages, more, loadingMore, error, retry: () => setAttempt(value => value + 1) };
}
