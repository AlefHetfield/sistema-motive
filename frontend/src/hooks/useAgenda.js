import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  createCalendarEvent, deleteCalendarEvent, fetchCalendarBrokers, fetchCalendarEvents, fetchCalendarStatus, fetchProperties, updateCalendarEvent,
} from '../services/api';
import { addDaysKey, dateKey, parseDateKey } from '../utils/agendaDates';
import { eventPayload, withPayload } from '../utils/agendaEvents';
import { brokerDirectory, eventBroker, eventEnd, eventStart } from '../utils/calendarRules';

const UPCOMING_DAYS = 30;
const AUTO_REFRESH_MS = 2 * 60 * 1000;
const FOCUS_REFRESH_MS = 30 * 1000;

const byStart = (a, b) => eventStart(a) - eventStart(b);
const fetchDays = async (from, to) => {
  const { events } = await fetchCalendarEvents(parseDateKey(from).toISOString(), parseDateKey(to).toISOString());
  return Array.isArray(events) ? events : [];
};
// A resposta é a verdade para aquele período: o que não veio foi apagado ou mudou de dia.
const merge = (agenda, from, to, list) => {
  const [start, end] = [parseDateKey(from), parseDateKey(to)];
  const events = new Map([...agenda.events].filter(([, event]) => eventEnd(event) <= start || eventStart(event) >= end));
  for (const event of list) events.set(event.id, event);
  return { events, loaded: [...agenda.loaded.filter(period => period.from < from || period.to > to), { from, to }] };
};

/**
 * Compromissos do Google Agenda. `from` e `to` (dias; o último fica de fora) são o período na tela; os próximos 30
 * dias são buscados sempre. Mudanças feitas no celular ou por outra pessoa entram sozinhas, ao voltar para a tela e a
 * cada 2 minutos; com `paused` a atualização espera, para não atropelar o que está sendo feito.
 */
export default function useAgenda({ from, to, paused }) {
  const [agenda, setAgenda] = useState({ events: new Map(), loaded: [] });
  const [configured, setConfigured] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [upcomingStatus, setUpcomingStatus] = useState('loading');
  const [revision, setRevision] = useState(0);
  const [properties, setProperties] = useState(null);
  const [propertiesFailed, setPropertiesFailed] = useState(false);
  const [team, setTeam] = useState([]);
  // Gravações começadas e terminadas: uma busca que cruzou com uma gravação pode trazer dado velho e é refeita.
  const writes = useRef(0);
  const latest = useRef(new Map());
  const quiet = useRef(false);
  const pausedRef = useRef(paused);
  useEffect(() => { pausedRef.current = paused; }, [paused]);

  const load = useCallback(async (first, last, isCurrent) => {
    const mark = writes.current;
    const list = await fetchDays(first, last);
    if (!isCurrent()) return;
    if (mark !== writes.current) { quiet.current = true; setRevision(value => value + 1); return; }
    setAgenda(current => merge(current, first, last, list));
  }, []);

  const loadProperties = useCallback(() => fetchProperties()
    .then(list => { setProperties(Array.isArray(list) ? list : []); setPropertiesFailed(false); })
    .catch(() => setPropertiesFailed(true)), []);
  useEffect(() => {
    loadProperties();
    fetchCalendarStatus().then(status => { if (!status.configured) setConfigured(false); }).catch(() => {});
    // Sem a lista da equipe, ficam os nomes já usados na agenda.
    fetchCalendarBrokers().then(setTeam).catch(() => {});
  }, [loadProperties]);

  useEffect(() => {
    let active = true;
    // Falha numa atualização automática não cobre a tela: os compromissos já carregados continuam.
    const silent = quiet.current;
    quiet.current = false;
    load(from, to, () => active)
      .then(() => { if (active) { setError(''); setConfigured(true); } })
      .catch(failure => {
        if (!active || silent) return;
        setError(failure.message);
        if (/configure/i.test(failure.message)) setConfigured(false);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [from, to, revision, load]);
  useEffect(() => {
    let active = true;
    const today = dateKey(new Date());
    load(today, addDaysKey(today, UPCOMING_DAYS), () => active)
      .then(() => { if (active) setUpcomingStatus('ready'); })
      .catch(() => { if (active) setUpcomingStatus(current => (current === 'ready' ? 'ready' : 'error')); });
    return () => { active = false; };
  }, [revision, load]);

  useEffect(() => {
    let last = Date.now();
    const refreshAfter = minimum => {
      if (document.hidden || pausedRef.current || Date.now() - last < minimum) return;
      last = Date.now();
      quiet.current = true;
      setRevision(value => value + 1);
    };
    const onReturn = () => refreshAfter(FOCUS_REFRESH_MS);
    const timer = setInterval(() => refreshAfter(0), AUTO_REFRESH_MS);
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, []);

  const put = event => setAgenda(current => ({ ...current, events: new Map(current.events).set(event.id, event) }));
  const writing = async action => {
    writes.current += 1;
    try { return await action(); } finally { writes.current += 1; }
  };

  // Muda na tela na hora e grava em seguida; se o Google recusar, volta como estava. Duas mudanças seguidas no mesmo
  // compromisso são gravadas em ordem, e só a última vale na tela.
  async function change(event, payload, { message, note, undone = 'Compromisso de volta ao que era.' } = {}) {
    const previous = latest.current.get(event.id)?.done;
    const turn = {};
    latest.current.set(event.id, turn);
    const isLatest = () => latest.current.get(event.id) === turn;
    put(withPayload(event, payload));
    turn.done = writing(async () => {
      await previous;
      return updateCalendarEvent(event.id, payload);
    }).then(saved => {
      if (isLatest()) put(saved);
      toast.success(message, {
        description: note,
        action: undone ? { label: 'Desfazer', onClick: () => change(saved, eventPayload(event), { message: undone, undone: '' }) } : undefined,
      });
    }, failure => {
      if (isLatest()) put(event);
      toast.error(failure.message);
    });
    await turn.done;
  }
  const save = async (event, payload) => {
    const saved = await writing(async () => {
      if (!event) return createCalendarEvent(payload);
      // Uma mudança ainda sendo gravada termina antes e não vale mais na tela.
      const previous = latest.current.get(event.id)?.done;
      latest.current.set(event.id, {});
      await previous;
      return updateCalendarEvent(event.id, payload);
    });
    put(saved);
    return saved;
  };
  const remove = async event => {
    await writing(() => deleteCalendarEvent(event.id));
    setAgenda(current => {
      const events = new Map(current.events);
      events.delete(event.id);
      return { ...current, events };
    });
  };
  const reload = () => {
    setLoading(true);
    if (propertiesFailed) loadProperties();
    setRevision(value => value + 1);
  };

  const events = useMemo(() => [...agenda.events.values()].sort(byStart), [agenda.events]);
  const brokers = useMemo(() => brokerDirectory([...team, ...events.map(eventBroker).filter(Boolean)]), [team, events]);
  const propertyById = useMemo(() => new Map((properties || []).map(property => [String(property.id), property])), [properties]);
  const propertyOf = useCallback(event => propertyById.get(String(event?.propertyId || '')), [propertyById]);

  return {
    events, brokers, team, properties: properties || [], propertiesReady: properties !== null, propertiesFailed, propertyOf,
    // O período já veio alguma vez: aparece na hora, enquanto atualiza por trás.
    ready: agenda.loaded.some(period => period.from <= from && period.to >= to),
    upcomingStatus, loading, configured, error, reload, change, save, remove,
  };
}
