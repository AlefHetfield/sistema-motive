import { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { atMinutes, clock, dateKey, minutesOfDay } from '../../utils/agendaDates';
import { isPast, stripsFirst } from '../../utils/agendaEvents';
import { hoursOf, layoutStreet, share, snapMinutes, sunsetMinutes } from '../../utils/agendaTimeline';
import { tooClose } from '../../utils/calendarRules';
import { AllDayStrip, Lot } from './Lot';
import './timeline.css';

const NEW_EVENT = 90;

/** A régua das horas, na faixa azul. `nowKey`: o dia de hoje, quando ele está entre as ruas. */
export function TimelineAxis({ range, now, showNow }) {
  const minutes = minutesOfDay(now);
  const current = showNow && minutes > range.start && minutes < range.end;
  // O relógio cobre o nome da hora vizinha: em telas estreitas, também o da seguinte.
  const covered = hour => {
    const distance = Math.abs(minutes - hour * 60 - 11);
    return !current || distance >= 36 ? undefined : distance < 28 ? 'full' : 'close';
  };
  return <div className="timeline-row timeline-axis" aria-hidden="true">
    <span />
    <div className="relative">
      {hoursOf(range).map(hour => <span key={hour} className="timeline-hour" data-under={covered(hour)} style={{ left: `${share(hour * 60, range)}%` }}>{hour}h</span>)}
      {current && <span className="timeline-clock" style={{ left: `${share(minutes, range)}%` }}>{clock(minutes)}</span>}
    </div>
  </div>;
}

/**
 * Uma rua: os compromissos de um dia (ou de um corretor no dia), da esquerda para a direita. Clicar num trecho vazio
 * agenda naquele horário. `drop`: o horário em que o compromisso arrastado vai cair aqui.
 */
export function Street({ id, day, target, events, name, range, now, drop, dragging, hint, off = false, highlight = true, showBroker = true, draggable, propertyOf, keyOf, onOpen, onCreate }) {
  const { setNodeRef } = useDroppable({ id: `street-${id}`, data: { ...target, ruler: true } });
  const [hover, setHover] = useState(null);
  const [strips, timed] = stripsFirst(events);
  const { lanes, items } = layoutStreet(timed, day, range);
  const today = dateKey(now) === day;
  const sunset = sunsetMinutes(day);
  const minutes = minutesOfDay(now);
  const minutesAt = event => {
    if (event.target.closest('button')) return null;
    const box = event.currentTarget.getBoundingClientRect();
    return snapMinutes(range.start + ((event.clientX - box.left) / box.width) * (range.end - range.start) - 15, range, 30);
  };
  const near = event => !isPast(event, now) && timed.some(other => other.id !== event.id && tooClose(event, other, keyOf));
  const shadow = drop || (!dragging && hover !== null ? { minutes: hover, duration: NEW_EVENT, adding: true } : null);
  return <div className="timeline-row street" data-street={id} data-today={(today && highlight) || undefined} data-busy={lanes > 1 || undefined} data-past={atMinutes(day, 24 * 60) <= now || undefined} data-off={off || undefined} data-over={drop ? '' : undefined} style={{ '--lanes': lanes, '--strips': strips.length }}>
    <div className="street-name">{name}</div>
    <div ref={setNodeRef} className="street-ground" onMouseMove={event => { const next = minutesAt(event); if (next !== hover) setHover(next); }} onMouseLeave={() => setHover(null)}
      onClick={event => { const start = minutesAt(event); if (start !== null) onCreate(start); }}>
      {hoursOf(range).slice(1).map(hour => <span key={hour} aria-hidden="true" className="street-hour" style={{ left: `${share(hour * 60, range)}%` }} />)}
      {sunset < range.end && <span aria-hidden="true" className="street-night" style={{ left: `${share(sunset, range)}%` }} />}
      {strips.length > 0 && <div className="street-strips">{strips.map(event => <AllDayStrip key={event.id} event={event} now={now} onOpen={onOpen} />)}</div>}
      <div className="street-lots">
        {shadow && <span aria-hidden="true" className="street-shadow" data-adding={shadow.adding || undefined} style={{ left: `${share(shadow.minutes, range)}%`, width: `${Math.min(share(shadow.minutes + shadow.duration, range), 100) - share(shadow.minutes, range)}%` }}><span>{shadow.adding ? '+ ' : ''}{clock(shadow.minutes)}</span></span>}
        {!shadow && hint && !items.length && <p className="street-hint">{hint}</p>}
        {items.map(place => <Lot key={place.event.id} place={place} lanes={lanes} property={propertyOf(place.event)} conflict={near(place.event)} showBroker={showBroker} draggable={draggable} now={now} onOpen={onOpen} />)}
      </div>
      {today && minutes > range.start && minutes < range.end && <span aria-hidden="true" className="street-now" style={{ left: `${share(minutes, range)}%` }} />}
    </div>
  </div>;
}
