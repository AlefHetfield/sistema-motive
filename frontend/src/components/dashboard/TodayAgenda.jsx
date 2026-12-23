import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, RefreshCw } from 'lucide-react';
import { fetchCalendarEvents, fetchCalendarStatus } from '../../services/api';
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
    <Link to="/agenda" className={`flex items-center gap-3 px-4 py-2.5 transition hover:bg-gray-50 ${past ? 'opacity-55' : ''}`}>
      <span className="w-[3.25rem] shrink-0 whitespace-nowrap text-xs font-semibold tabular-nums text-slate-600">{allDay ? 'Dia todo' : timeFormat.format(start)}</span>
      <span className={`h-2 w-2 shrink-0 rounded-full ${CALENDAR_TYPE_DOTS[category]}`} title={CALENDAR_TYPE_LABELS[category]} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-slate-900">{event.title}</span>
          {ongoing && <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-emerald-700">Agora</span>}
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-slate-500">{detail}</span>
      </span>
    </Link>
  );
}

// Compromissos de hoje do Google Agenda (os mesmos da tela de Agenda). Some quando a agenda não está configurada.
// `inline`: só a lista do que ainda falta hoje, sem quadro nem avisos (Meu dia, em Tarefas).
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
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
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
    <div className="app-card overflow-hidden rounded-2xl border bg-white">
      <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 py-4">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays size={18} className="text-primary" />
            <h2 className="font-bold text-gray-900">Agenda de hoje</h2>
            {agenda.status === 'ready' && today.length > 0 && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">{today.length}</span>}
          </div>
          <p className="mt-1 text-xs text-gray-500">Visitas e compromissos do Google Agenda</p>
        </div>
        <Link to="/agenda" aria-label="Abrir a agenda" className="rounded-lg p-1.5 text-primary hover:bg-primary/5"><ArrowRight size={17} /></Link>
      </div>

      {agenda.status === 'loading' && (
        <div className="space-y-3 px-4 py-4" aria-busy="true">
          {[1, 2, 3].map(item => <div key={item} className="h-8 animate-pulse rounded-lg bg-gray-100" />)}
        </div>
      )}

      {agenda.status === 'error' && (
        <div className="px-4 py-6 text-center text-sm text-gray-500">
          Não foi possível carregar a agenda.
          <button type="button" onClick={retry} className="mx-auto mt-2 flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"><RefreshCw size={13} />Tentar novamente</button>
        </div>
      )}

      {agenda.status === 'ready' && (today.length > 0 ? (
        <div className="divide-y divide-gray-100">
          {today.slice(0, VISIBLE).map(event => <EventRow key={`${event.id}-${event.start?.dateTime || event.start?.date}`} event={event} now={now} />)}
          {today.length > VISIBLE && <Link to="/agenda" className="block px-4 py-2.5 text-center text-xs font-semibold text-primary hover:bg-gray-50">+{today.length - VISIBLE} {today.length - VISIBLE === 1 ? 'compromisso' : 'compromissos'} hoje</Link>}
        </div>
      ) : (
        <div className="px-4 py-6 text-center">
          <p className="text-sm font-semibold text-slate-800">Nenhum compromisso hoje</p>
          {next ? (
            <Link to="/agenda" className="mt-1 block truncate text-xs text-gray-500 hover:text-primary">
              Próximo: {dayFormat.format(moment(next.start))}{next.start?.dateTime ? ` às ${timeFormat.format(moment(next.start))}` : ''} · {next.title}
            </Link>
          ) : <p className="mt-1 text-xs text-gray-500">Nada marcado para os próximos dias.</p>}
        </div>
      ))}
    </div>
  );
}
