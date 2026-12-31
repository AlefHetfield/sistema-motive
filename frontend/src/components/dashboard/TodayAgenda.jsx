import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { fetchCalendarEvents, fetchCalendarStatus } from '../../services/api';
import { dateKey } from '../../utils/agendaDates';
import { CALENDAR_TYPE_DOTS, CALENDAR_TYPE_LABELS, eventCategoryIndex } from '../../utils/calendarEventTypes';

const DAY = 24 * 60 * 60 * 1000;
const VISIBLE = 5;
const timeFormat = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });

// Início e fim de um compromisso: com horário (dateTime) ou de dia inteiro (date, lida no horário local).
const moment = value => (value?.dateTime ? new Date(value.dateTime) : value?.date ? new Date(`${value.date}T00:00:00`) : null);
const startOfToday = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
};

// Busca hoje e a próxima semana: se hoje estiver livre, o quadro mostra o próximo compromisso.
async function loadAgenda() {
  const status = await fetchCalendarStatus();
  if (!status?.configured) return { status: 'off', events: [] };
  const start = startOfToday();
  const { events } = await fetchCalendarEvents(start.toISOString(), new Date(start.getTime() + 8 * DAY).toISOString());
  return { status: 'ready', events: Array.isArray(events) ? events : [] };
}

function EventRow({ event, now }) {
  const start = moment(event.start);
  const end = moment(event.end) || start;
  const category = eventCategoryIndex(event);
  const allDay = !event.start?.dateTime;
  const past = end <= now;
  const ongoing = !allDay && start <= now && now < end;
  const detail = event.location || event.clientName || CALENDAR_TYPE_LABELS[category];
  return (
    <Link to={`/agenda?date=${dateKey(now)}&event=${encodeURIComponent(event.id)}`} className={`flex items-center gap-3 px-4 py-2.5 transition hover:bg-gray-50 ${past ? 'opacity-55' : ''}`}>
      <span className="w-[3.25rem] shrink-0 whitespace-nowrap text-xs font-semibold tabular-nums text-slate-600">{allDay ? 'Dia todo' : timeFormat.format(start)}</span>
      <span className={`h-2 w-2 shrink-0 rounded-full ${CALENDAR_TYPE_DOTS[category]}`} title={CALENDAR_TYPE_LABELS[category]} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-slate-900">{event.title}</span>
          {ongoing && <span className="shrink-0 rounded bg-marca-200 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-marca-800">Agora</span>}
        </span>
        <span className="mt-0.5 block truncate text-xs text-slate-600">{detail}</span>
      </span>
    </Link>
  );
}

// Compromissos de hoje do Google Agenda (os mesmos da tela de Agenda), na folha "Seu dia" do Dashboard. Some quando
// a agenda não está configurada. `inline`: só a lista do que ainda falta hoje, sem avisos (Meu dia, em Tarefas).
export default function TodayAgenda({ inline = false }) {
  const [agenda, setAgenda] = useState({ status: 'loading', events: [] });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadAgenda()
      .then(result => { if (active) setAgenda(result); })
      .catch(() => { if (active) setAgenda({ status: 'error', events: [] }); });
    return () => { active = false; };
  }, [attempt]);

  if (agenda.status === 'off') return null;

  const now = new Date();
  const todayStart = startOfToday();
  const tomorrowStart = new Date(todayStart.getTime() + DAY);
  const today = agenda.events.filter(event => {
    const start = moment(event.start);
    const end = moment(event.end) || start;
    return start && start < tomorrowStart && end > todayStart;
  });
  if (inline) {
    const remaining = agenda.status === 'ready' ? today.filter(event => (moment(event.end) || moment(event.start)) > now) : [];
    if (!remaining.length) return null;
    return (
      <section aria-labelledby="day-agenda">
        <h3 id="day-agenda" className="mb-2 px-1 text-[13px] font-semibold text-slate-600">Agenda</h3>
        <div className="divide-y divide-slate-100 rounded-xl bg-white">
          {remaining.map(event => <EventRow key={`${event.id}-${event.start?.dateTime || event.start?.date}`} event={event} now={now} />)}
        </div>
      </section>
    );
  }
  const next = agenda.events.find(event => moment(event.start) >= tomorrowStart);
  const retry = () => {
    setAgenda({ status: 'loading', events: [] });
    setAttempt(current => current + 1);
  };

  return (
    <section aria-labelledby="today-agenda">
      <div className="flex min-h-9 items-center justify-between gap-3 px-3 lg:px-5">
        <h3 id="today-agenda" className="text-sm font-semibold text-gray-900">Compromissos{agenda.status === 'ready' && today.length > 0 && <span className="ml-1.5 font-normal tabular-nums text-gray-600">{today.length}</span>}</h3>
        <Link to="/agenda" className="-mr-2 shrink-0 rounded-lg px-2 py-1 text-[13px] font-semibold text-primary hover:bg-primary/5">Abrir a agenda</Link>
      </div>

      {agenda.status === 'loading' && (
        <div className="space-y-3 px-3 py-3 lg:px-5" aria-busy="true">
          {[1, 2].map(item => <div key={item} className="h-9 animate-pulse rounded-lg bg-gray-100" />)}
        </div>
      )}

      {agenda.status === 'error' && (
        <p className="px-3 pb-3 text-sm text-gray-600 lg:px-5">
          Não foi possível carregar a agenda.
          <button type="button" onClick={retry} className="mt-1 flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline"><RefreshCw size={14} aria-hidden="true" />Tentar novamente</button>
        </p>
      )}

      {agenda.status === 'ready' && (today.length > 0 ? (
        <div className="max-lg:-mx-1 lg:px-1">
          {today.slice(0, VISIBLE).map(event => <EventRow key={`${event.id}-${event.start?.dateTime || event.start?.date}`} event={event} now={now} />)}
          {today.length > VISIBLE && <Link to="/agenda" className="block px-4 py-2.5 text-[13px] font-semibold text-primary hover:bg-gray-50">Mais {today.length - VISIBLE} {today.length - VISIBLE === 1 ? 'compromisso' : 'compromissos'} hoje</Link>}
        </div>
      ) : (
        <p className="px-3 pb-2 text-sm leading-5 text-gray-600 lg:px-5">
          Nenhum compromisso hoje.{' '}
          {next
            ? <Link to="/agenda" className="hover:text-primary">O próximo é {dayFormat.format(moment(next.start))}{next.start?.dateTime ? ` às ${timeFormat.format(moment(next.start))}` : ''}: {next.title}</Link>
            : 'Nada marcado para os próximos dias.'}
        </p>
      ))}
    </section>
  );
}
