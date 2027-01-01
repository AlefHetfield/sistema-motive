import { useEffect, useState } from 'react';
import SearchInput from '../SearchInput';
import { fetchCalendarEvents } from '../../services/api';
import { addDaysKey, dateKey, parseDateKey, shortDateLabel } from '../../utils/agendaDates';
import { eventHeadline, eventLabel, eventTime, eventType, isPast, searchEvents } from '../../utils/agendaEvents';
import { eventBroker, eventStart } from '../../utils/calendarRules';
import BrokerAvatar from './BrokerAvatar';
import Drawer from './Drawer';
import { toneOf } from './tones';

const REACH = 180;
const SHOWN = 60;

function Result({ event, now, onOpen }) {
  const { main, detail } = eventHeadline(event);
  const broker = eventBroker(event);
  return <li><button type="button" title={eventLabel(event)} onClick={() => onOpen(event)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
    <span aria-hidden="true" className={`month-mark !h-7 ${toneOf(event).dot} ${isPast(event, now) ? 'opacity-45' : ''}`} />
    <span className="w-24 shrink-0 text-[13px] leading-5 text-slate-700"><span className="block font-semibold text-slate-900">{shortDateLabel(dateKey(eventStart(event)), now)}</span>{eventTime(event)}</span>
    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold leading-5 text-slate-900">{main}</span><span className="block truncate text-[13px] leading-5 text-slate-600">{[eventType(event).label, detail].filter(Boolean).join(', ')}</span></span>
    {broker && <BrokerAvatar name={broker} className="!bg-slate-100 dark:!bg-slate-700" />}
  </button></li>;
}

/** Busca nos compromissos dos últimos e dos próximos seis meses: cliente, imóvel, corretor, endereço ou observação. O texto fica com a tela: voltar da ficha de um resultado encontra a busca feita. */
export default function AgendaSearch({ agenda, now, query, onQuery, onClose, onOpen }) {
  const [found, setFound] = useState({ status: 'loading', events: [] });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const today = dateKey(new Date());
    fetchCalendarEvents(parseDateKey(addDaysKey(today, -REACH)).toISOString(), parseDateKey(addDaysKey(today, REACH)).toISOString())
      .then(({ events }) => { if (active) setFound({ status: 'ready', events: Array.isArray(events) ? events : [] }); })
      .catch(() => { if (active) setFound({ status: 'error', events: [] }); });
    return () => { active = false; };
  }, [attempt]);
  const results = searchEvents(found.events, query, agenda.propertyOf);
  const groups = [
    { title: 'Por vir', events: results.filter(event => !isPast(event, now)) },
    { title: 'Já passaram', events: results.filter(event => isPast(event, now)).reverse() },
  ].filter(group => group.events.length);

  return <Drawer id="search" title="Buscar na agenda" onClose={onClose}>
    <div className="px-5 pb-3 pt-1"><SearchInput label="Buscar na agenda" placeholder="Cliente, imóvel, corretor ou endereço" value={query} onChange={onQuery} onClear={() => onQuery('')} /></div>
    <div className="px-2 pb-6" aria-live="polite">
      {found.status === 'loading' && <p className="px-3 text-sm text-slate-600">Carregando os compromissos…</p>}
      {found.status === 'error' && <p role="alert" className="px-3 text-sm text-slate-800">Não foi possível carregar os compromissos. <button type="button" onClick={() => { setFound({ status: 'loading', events: [] }); setAttempt(value => value + 1); }} className="font-semibold text-primary hover:underline">Tentar novamente</button></p>}
      {found.status === 'ready' && !query.trim() && <p className="px-3 text-sm leading-6 text-slate-600">Quando foi a visita da Ana? Quem já viu aquele apartamento? A busca olha seis meses para trás e seis para a frente.</p>}
      {found.status === 'ready' && query.trim() && !results.length && <p className="px-3 text-sm text-slate-600">Nenhum compromisso com “{query.trim()}”.</p>}
      {groups.map(group => <section key={group.title} className="mt-2" aria-label={group.title}>
        <h3 className="px-3 py-1 text-[13px] text-slate-600">{group.title} <span className="tabular-nums">({group.events.length})</span></h3>
        <ul>{group.events.slice(0, SHOWN).map(event => <Result key={event.id} event={event} now={now} onOpen={onOpen} />)}</ul>
        {group.events.length > SHOWN && <p className="px-3 text-[13px] text-slate-600">Mostrando os {SHOWN} mais próximos de hoje. Escreva mais uma palavra para afinar.</p>}
      </section>)}
    </div>
  </Drawer>;
}
