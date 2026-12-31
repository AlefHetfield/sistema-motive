import { useState } from 'react';
import { ChevronDown, Copy, MapPin, Plus, Route } from 'lucide-react';
import { countLabel, dayMessage, eventHeadline, eventHours, eventLabel, isPast, occursOn, routeUrl, stripsFirst } from '../../utils/agendaEvents';
import { longDayLabel, lowerFirst, monthGrid, nearDayLabel, parseDateKey, WEEKDAYS } from '../../utils/agendaDates';
import { eventCategoryIndex } from '../../utils/calendarEventTypes';
import { eventBroker, isAllDay } from '../../utils/calendarRules';
import BrokerAvatar from './BrokerAvatar';
import copyText from './copyText';
import { AllDayStrip } from './Lot';
import PropertyShot from './PropertyShot';
import { faceOf, TONES, toneOf } from './tones';
import WeatherTag from './WeatherTag';
import './phone.css';

const iconButton = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

function PhoneCard({ event, property, now, onOpen }) {
  const { main, detail } = eventHeadline(event);
  const broker = eventBroker(event);
  const past = isPast(event, now);
  return <button type="button" aria-label={eventLabel(event)} title={eventLabel(event)} data-lot="" data-past={past || undefined} onClick={() => onOpen(event)} className={`phone-card ${faceOf(event, past)}`}>
    <span aria-hidden="true" className={`phone-card-bar ${toneOf(event).dot}`} />
    {property && <PropertyShot property={property} className="phone-card-shot" />}
    <span className="min-w-0 flex-1 px-3 py-2.5">
      <span className="flex items-center justify-between gap-2 text-[13px] font-semibold leading-5 tabular-nums">{eventHours(event)}{broker && <BrokerAvatar name={broker} size="xs" />}</span>
      <span className="line-clamp-2 break-words text-[15px] font-semibold leading-5">{main}</span>
      {detail && <span className="block truncate text-sm leading-5">{detail}</span>}
      {event.location && <span className="block truncate text-[13px] leading-5 opacity-80">{event.location}</span>}
    </span>
  </button>;
}

function PhoneDay({ day, today, events, weather, now, propertyOf, onOpen, onCreate }) {
  const [strips, timed] = stripsFirst(events);
  const route = routeUrl(timed);
  return <section id={`agenda-day-${day}`} aria-label={longDayLabel(day)} className="scroll-mt-2">
    <header className="flex min-h-12 items-center gap-1 pl-1">
      <h3 className={`font-wide min-w-0 flex-1 truncate text-base font-semibold ${day === today ? 'text-primary' : 'text-slate-900'}`}>{nearDayLabel(day, today)}<WeatherTag day={weather} className="ml-2.5 font-normal text-slate-600" /></h3>
      {route && timed.length > 1 && <a href={route} target="_blank" rel="noreferrer" aria-label={`Percurso de ${lowerFirst(longDayLabel(day))} no Maps`} className={iconButton}><Route size={18} aria-hidden="true" /></a>}
      {timed.length > 0 && <button type="button" aria-label={`Copiar ${lowerFirst(longDayLabel(day))} para WhatsApp`} onClick={() => copyText(dayMessage(day, events, { route: timed.length > 1 ? route : '' }), 'Dia copiado. É só colar no WhatsApp.')} className={iconButton}><Copy size={17} aria-hidden="true" /></button>}
      <button type="button" aria-label={`Agendar em ${longDayLabel(day)}`} onClick={() => onCreate(day)} className={iconButton}><Plus size={20} aria-hidden="true" /></button>
    </header>
    <div className="grid gap-2">
      {strips.map(event => <AllDayStrip key={event.id} event={event} now={now} onOpen={onOpen} className="phone-strip" />)}
      {timed.map(event => <PhoneCard key={event.id} event={event} property={propertyOf(event)} now={now} onOpen={onOpen} />)}
      {!events.length && <p className="pb-2 pl-1 text-sm text-slate-600">Livre</p>}
    </div>
  </section>;
}

const dots = events => [...new Set(events.filter(event => !isAllDay(event)).map(eventCategoryIndex))].sort();

/** Os sete dias na faixa azul: tocar leva até o dia na lista. */
export function PhoneWeekStrip({ days, today, events, onPick }) {
  return <div role="group" aria-label="Dias da semana" className="phone-week">{days.map(day => {
    const own = events.filter(event => occursOn(event, day));
    const timed = own.filter(event => !isAllDay(event));
    return <button key={day} type="button" aria-label={`${longDayLabel(day)}: ${own.length ? countLabel(own.length) : 'livre'}`} aria-current={day === today ? 'date' : undefined} onClick={() => onPick(day)} className="phone-week-day">
      <span className="text-xs leading-4 text-marca-200">{WEEKDAYS[parseDateKey(day).getDay()]}</span>
      <span className="phone-week-number">{parseDateKey(day).getDate()}</span>
      <span aria-hidden="true" className="flex h-1.5 gap-0.5">{timed.slice(0, 4).map(event => <span key={event.id} className={`h-1.5 w-1.5 rounded-sm ${toneOf(event).band}`} />)}</span>
    </button>;
  })}</div>;
}

/** A semana em lista. Na semana de hoje, os dias que já passaram começam recolhidos. */
export function PhoneWeek({ days, today, events, forecast, ...rest }) {
  const [showEarlier, setShowEarlier] = useState(false);
  const earlier = days.includes(today) ? days.filter(day => day < today) : [];
  const shown = showEarlier ? days : days.filter(day => !earlier.includes(day));
  const count = events.filter(event => earlier.some(day => occursOn(event, day))).length;
  return <div className="grid gap-3">
    {earlier.length > 0 && <button type="button" aria-expanded={showEarlier} onClick={() => setShowEarlier(current => !current)} className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-1 text-left text-sm font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      {showEarlier ? 'Ocultar os dias que passaram' : `Dias que passaram (${count ? countLabel(count) : 'nenhum compromisso'})`}<ChevronDown size={17} aria-hidden="true" className={`shrink-0 transition-transform ${showEarlier ? 'rotate-180' : ''}`} />
    </button>}
    {shown.map(day => <PhoneDay key={day} day={day} today={today} events={events.filter(event => occursOn(event, day))} weather={forecast.get(day)} {...rest} />)}
  </div>;
}

/** O mês em pontos coloridos e, embaixo, os compromissos do dia tocado. */
export function PhoneMonth({ cursor, today, events, forecast, onSelect, ...rest }) {
  const selected = events.filter(event => occursOn(event, cursor));
  return <>
    <div className="phone-month">
      {WEEKDAYS.map(day => <span key={day} aria-hidden="true" className="pb-1 text-center text-xs leading-5 text-slate-600">{day.slice(0, 1)}</span>)}
      {monthGrid(cursor).map(day => {
        const own = events.filter(event => occursOn(event, day));
        return <button key={day} type="button" aria-label={`${longDayLabel(day)}: ${own.length ? countLabel(own.length) : 'livre'}`} aria-pressed={day === cursor} aria-current={day === today ? 'date' : undefined} data-outside={day.slice(0, 7) !== cursor.slice(0, 7) || undefined} onClick={() => onSelect(day)} className="phone-month-day">
          <span>{parseDateKey(day).getDate()}</span>
          <span aria-hidden="true" className="flex h-1.5 gap-0.5">{own.some(isAllDay) && <span className={`h-1.5 w-1.5 rounded-sm ${TONES[3].dot}`} />}{dots(own).map(index => <span key={index} className={`h-1.5 w-1.5 rounded-sm ${TONES[index].dot}`} />)}</span>
        </button>;
      })}
    </div>
    <div className="mt-3"><PhoneDay day={cursor} today={today} events={selected} weather={forecast.get(cursor)} {...rest} /></div>
  </>;
}
