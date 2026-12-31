import { clock } from '../../utils/agendaDates';
import { eventLabel } from '../../utils/agendaEvents';
import { hoursOf, layoutStreet, share, snapMinutes, timelineRange } from '../../utils/agendaTimeline';
import { eventBroker, isAllDay } from '../../utils/calendarRules';
import { toneOf } from './tones';

/**
 * A rua do dia em miniatura, dentro do formulário: o que já está marcado e onde o novo compromisso entra. Os
 * compromissos de outros corretores ficam claros. Clicar muda o início; quem usa teclado tem os botões de horário.
 */
export default function DayRuler({ day, events, broker, keyOf, start, end, onPick }) {
  const range = timelineRange(events, [day]);
  const bounds = { start: Math.min(range.start, Math.floor(start / 60) * 60), end: Math.max(range.end, Math.ceil(end / 60) * 60) };
  const { lanes, items } = layoutStreet(events.filter(event => !isAllDay(event)), day, bounds);
  const mine = event => !broker || !eventBroker(event) || keyOf(eventBroker(event)) === keyOf(broker);
  const pick = event => {
    const box = event.currentTarget.getBoundingClientRect();
    onPick(snapMinutes(bounds.start + ((event.clientX - box.left) / box.width) * (bounds.end - bounds.start), bounds));
  };
  return <div aria-hidden="true" className="day-ruler">
    <div className="day-ruler-ground" onClick={pick}>
      {hoursOf(bounds).slice(1).map(hour => <span key={hour} className="street-hour" style={{ left: `${share(hour * 60, bounds)}%` }} />)}
      {items.map(({ event, lane, left, span }) => <span key={event.id} title={eventLabel(event)} className={`day-ruler-event ${toneOf(event).dot}`} data-other={!mine(event) || undefined} style={{ left: `${left}%`, width: `${span}%`, top: `${(lane / lanes) * 100}%`, height: `${100 / lanes}%` }} />)}
      <span className="day-ruler-new" style={{ left: `${share(start, bounds)}%`, width: `${share(end, bounds) - share(start, bounds)}%` }}><span>{clock(start)}</span></span>
    </div>
    <div className="day-ruler-hours">{hoursOf(bounds).filter((_, index) => index % 2 === 0).map(hour => <span key={hour} style={{ left: `${share(hour * 60, bounds)}%` }}>{hour}h</span>)}</div>
  </div>;
}
