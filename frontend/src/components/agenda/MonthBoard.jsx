import { useDraggable, useDroppable } from '@dnd-kit/core';
import { Plus } from 'lucide-react';
import { countLabel, eventHeadline, eventLabel, eventTime, isPast, occursOn, stripsFirst } from '../../utils/agendaEvents';
import { isWeekend, longDayLabel, monthGrid, parseDateKey, WEEKDAYS } from '../../utils/agendaDates';
import { eventBroker } from '../../utils/calendarRules';
import BrokerAvatar from './BrokerAvatar';
import { AllDayStrip } from './Lot';
import { toneOf } from './tones';
import './month.css';

const VISIBLE = 3;

export function MonthAxis() {
  return <div className="month-row month-axis" aria-hidden="true">{WEEKDAYS.map(day => <span key={day}>{day}</span>)}</div>;
}

// Uma linha por compromisso: a barra na cor do tipo, a hora e o lugar.
export function MonthLineFace({ event }) {
  const { main, detail } = eventHeadline(event);
  const broker = eventBroker(event);
  return <>
    <span aria-hidden="true" className={`month-mark ${toneOf(event).dot}`} />
    <span className="shrink-0 tabular-nums text-slate-600">{eventTime(event)}</span>
    <span className="min-w-0 flex-1 truncate font-semibold">{main}{detail && <span className="font-normal">, {detail}</span>}</span>
    {broker && <BrokerAvatar name={broker} size="xs" className="!bg-transparent text-slate-600" />}
  </>;
}

function MonthLine({ event, now, draggable, onOpen }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `line-${event.id}`, data: { event }, disabled: !draggable });
  return <button ref={setNodeRef} type="button" title={eventLabel(event)} aria-label={eventLabel(event)} data-lot="" data-past={isPast(event, now) || undefined} data-dragging={isDragging || undefined} onClick={() => onOpen(event)} {...listeners} className="month-line text-slate-900"><MonthLineFace event={event} /></button>;
}

function MonthDay({ day, month, today, events, now, draggable, over, onOpen, onCreate, onDay }) {
  const { setNodeRef } = useDroppable({ id: `day-${day}`, data: { day } });
  const [strips, timed] = stripsFirst(events);
  const shownStrips = strips.slice(0, 2);
  const lines = timed.slice(0, Math.max(1, VISIBLE - shownStrips.length + 1));
  const hidden = events.length - shownStrips.length - lines.length;
  const number = parseDateKey(day).getDate();
  return <div ref={setNodeRef} data-day={day} className="month-day" data-outside={day.slice(0, 7) !== month || undefined} data-today={day === today || undefined} data-past={day < today || undefined} data-weekend={isWeekend(day) || undefined} data-over={over || undefined}>
    <button type="button" className="month-free" aria-label={`Agendar em ${longDayLabel(day)}`} onClick={() => onCreate(day)}><Plus size={16} aria-hidden="true" /></button>
    <button type="button" className="month-number" aria-label={`${longDayLabel(day)}: ${events.length ? countLabel(events.length) : 'livre'}. Ver o dia`} onClick={() => onDay(day)}>{number}</button>
    <div className="month-events">
      {shownStrips.map(event => <AllDayStrip key={event.id} event={event} now={now} onOpen={onOpen} />)}
      {lines.map(event => <MonthLine key={event.id} event={event} now={now} draggable={draggable} onOpen={onOpen} />)}
      {hidden > 0 && <button type="button" className="month-more" aria-label={`Ver os ${countLabel(events.length)} de ${longDayLabel(day)}`} onClick={() => onDay(day)}>Mais {hidden}</button>}
    </div>
  </div>;
}

/** O mês: uma rua por semana, com sete quadras. O número do dia abre as ruas dos corretores; o vazio agenda. */
export default function MonthBoard({ cursor, today, events, now, dropDay, draggable, onOpen, onCreate, onDay }) {
  const days = monthGrid(cursor);
  return <div className="month-board">
    {Array.from({ length: days.length / 7 }, (_, week) => <div key={days[week * 7]} className="month-row month-week">
      {days.slice(week * 7, week * 7 + 7).map(day => <MonthDay key={day} day={day} month={cursor.slice(0, 7)} today={today} events={events.filter(event => occursOn(event, day))} now={now} draggable={draggable} over={dropDay === day} onOpen={onOpen} onCreate={onCreate} onDay={onDay} />)}
    </div>)}
  </div>;
}
