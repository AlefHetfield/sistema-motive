import { useState } from 'react';
import { Copy } from 'lucide-react';
import FancySelect from '../FancySelect';
import Button from '../ui/Button';
import { formLabelClass } from '../ui/styles';
import { clock, dateKey, nearDayLabel } from '../../utils/agendaDates';
import { eventHeadline } from '../../utils/agendaEvents';
import { freeDays, mainStarts, PERIODS, slotsMessage } from '../../utils/agendaTimeline';
import { eventBroker, eventEnd, eventStart, isDayOff } from '../../utils/calendarRules';
import copyText from './copyText';
import Drawer from './Drawer';

const LENGTHS = [30, 60, 90, 120];
const lengthLabel = minutes => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h${minutes % 60 || ''}`);
const WEEK = 7;
const LAST = 28;

/**
 * Horários livres dos próximos dias. Marque os que quer oferecer e copie a mensagem para o cliente, ou escolha um e
 * agende. Com `event`, procura outro horário para um compromisso que já existe.
 */
export default function SlotFinder({ event, broker: initialBroker = '', agenda, now, onClose, onPick }) {
  const { brokers, team, events, upcomingStatus } = agenda;
  const own = event ? Math.round((eventEnd(event) - eventStart(event)) / 60000) : 90;
  const [broker, setBroker] = useState(() => (event ? eventBroker(event) : initialBroker));
  const [duration, setDuration] = useState(own);
  const [period, setPeriod] = useState('any');
  const [count, setCount] = useState(WEEK);
  const [chosen, setChosen] = useState(() => new Set());
  const today = dateKey(now);
  const days = freeDays({ from: today, count, events, broker, team, duration, period, keyOf: brokers.keyOf, now, ignoreId: event?.id });
  const names = brokers.people.map(person => person.label);
  if (broker && !names.includes(broker)) names.unshift(broker);

  // Mudar o filtro desmarca tudo: um horário marcado podia não estar mais livre.
  const filter = change => value => { change(value); setChosen(new Set()); };
  const toggle = key => setChosen(current => {
    const next = event ? new Set() : new Set(current);
    if (current.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const pick = () => {
    const [day, minutes] = [...chosen][0].split('|');
    const slot = days.find(item => item.day === day).starts.find(item => item.minutes === Number(minutes));
    onPick({ day, minutes: Number(minutes), duration, broker: broker || (slot.people.length === 1 ? slot.people[0] : '') });
  };
  const message = slotsMessage(days, chosen);
  const off = day => broker && events.some(item => isDayOff(item) && brokers.keyOf(eventBroker(item)) === brokers.keyOf(broker) && dateKey(eventStart(item)) <= day && eventEnd(item) > new Date(`${day}T12:00`));

  return <Drawer id="slots" title={event ? 'Achar outro horário' : 'Achar horário'} onClose={onClose}
    footer={<>
      <p aria-live="polite" className="w-full text-[13px] leading-5 text-slate-600">{event ? 'Escolha o novo horário.' : chosen.size === 0 ? 'Marque um horário para agendar, ou copie todos os livres para o cliente escolher.' : chosen.size === 1 ? '1 horário marcado.' : `${chosen.size} horários marcados para copiar. Para agendar, deixe só um.`}</p>
      {!event && <Button variant="secondary" disabled={!message} onClick={() => copyText(message, chosen.size ? 'Horários marcados copiados. É só colar no WhatsApp.' : 'Horários livres copiados. É só colar no WhatsApp.')}><Copy size={16} aria-hidden="true" />{chosen.size ? 'Copiar marcados' : 'Copiar livres'}</Button>}
      <Button className="ml-auto" disabled={chosen.size !== 1} onClick={pick}>{event ? 'Remarcar' : 'Agendar'}</Button>
    </>}>
    <div className="grid gap-4 px-5 pb-4 pt-1">
      {event && <p className="text-[15px] leading-6 text-slate-900">Para <strong className="font-semibold">{eventHeadline(event).main}</strong>, com {lengthLabel(own)}.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {!event && <div><span className={formLabelClass}>Corretor</span><FancySelect ariaLabel="Corretor" value={broker} onChange={filter(setBroker)} options={[{ value: '', label: 'Qualquer um livre' }, ...names.map(name => ({ value: name, label: name }))]} /></div>}
        <div><span className={formLabelClass}>Período</span><FancySelect ariaLabel="Período do dia" value={period} onChange={filter(setPeriod)} options={Object.entries(PERIODS).map(([value, { label }]) => ({ value, label }))} /></div>
      </div>
      {!event && <div role="group" aria-label="Duração" className="flex items-center gap-1.5">
        <span className="mr-1 text-[13px] text-slate-600">Duração</span>
        {LENGTHS.map(minutes => <button key={minutes} type="button" aria-pressed={minutes === duration} onClick={() => filter(setDuration)(minutes)} className={`min-h-9 rounded-lg px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:min-h-11 ${minutes === duration ? 'bg-primary text-white' : 'text-slate-800 hover:bg-slate-100'}`}>{lengthLabel(minutes)}</button>)}
      </div>}
    </div>
    {upcomingStatus === 'loading' && <p role="status" className="px-5 text-sm text-slate-600">Conferindo a agenda…</p>}
    {upcomingStatus === 'error' && <p role="alert" className="px-5 text-sm text-slate-800">Não foi possível conferir a agenda. <button type="button" onClick={agenda.reload} className="font-semibold text-primary hover:underline">Tentar novamente</button></p>}
    {upcomingStatus === 'ready' && <div className="px-5 pb-6">
      <ul className="divide-y divide-slate-200 border-t border-slate-200">
        {days.map(({ day, starts }) => <li key={day} data-slot-day={day} className="grid gap-2 py-3 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
          <h3 className="text-sm font-semibold leading-8 text-slate-900 max-sm:leading-5">{nearDayLabel(day, today)}</h3>
          {starts.length ? <div className="flex flex-wrap gap-1.5">{mainStarts(starts).map(({ minutes, people }) => {
            const key = `${day}|${minutes}`;
            const pressed = chosen.has(key);
            return <button key={key} type="button" aria-pressed={pressed} title={!broker && people.length ? `Livres: ${people.join(', ')}` : undefined} onClick={() => toggle(key)} className={`min-h-8 min-w-[3.25rem] rounded-md px-2 text-[13px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 max-lg:min-h-11 max-lg:min-w-[3.75rem] ${pressed ? 'bg-primary text-white' : 'bg-primary/10 text-primary hover:bg-primary/20'}`}>{clock(minutes)}</button>;
          })}</div> : <p className="text-sm leading-8 text-slate-600 max-sm:leading-5">{off(day) ? 'De folga' : 'Nenhum horário livre'}</p>}
        </li>)}
      </ul>
      {count < LAST && <Button variant="secondary" size="sm" className="mt-3" onClick={() => setCount(count + WEEK)}>Mostrar mais uma semana</Button>}
    </div>}
  </Drawer>;
}
