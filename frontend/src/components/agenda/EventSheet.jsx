import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarSearch, Copy, ExternalLink, MapPin, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import Button from '../ui/Button';
import { addDaysKey, dateKey, longDayLabel, lowerFirst, minutesOfDay } from '../../utils/agendaDates';
import { eventHeadline, eventHours, eventType, isPast, lastDayKey, mapsUrl, messageOf, propertyLabel, startsIn, titlePeople } from '../../utils/agendaEvents';
import { eventBroker, eventEnd, eventStart, isAllDay, isDayOff } from '../../utils/calendarRules';
import copyText from './copyText';
import Drawer from './Drawer';
import PropertyShot from './PropertyShot';
import { toneOf } from './tones';

const linkClass = 'inline-flex min-h-9 items-center gap-1 rounded-md text-[13px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:min-h-11';
const chipClass = 'min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-[13px] font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:min-h-11';

const Row = ({ label, children }) => <div className="grid gap-0.5 py-3 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-4">
  <dt className="text-[13px] leading-6 text-slate-600">{label}</dt>
  <dd className="min-w-0 break-words text-[15px] leading-6 text-slate-900">{children}</dd>
</div>;

/** Ficha de um compromisso: consultar sem risco de alterar nada; editar só pelo botão. */
export default function EventSheet({ event, property, now, onClose, onEdit, onMove, onFind, onRemove }) {
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const type = eventType(event);
  const { main } = eventHeadline(event);
  const people = titlePeople(event, property);
  const broker = people.brokerName || eventBroker(event);
  const allDay = isAllDay(event);
  const past = isPast(event, now);
  const [first, last] = [dateKey(eventStart(event)), lastDayKey(event)];
  const today = dateKey(now);
  const soon = past || allDay ? '' : first <= today ? lowerFirst(startsIn(event, now)) : first === addDaysKey(today, 1) ? 'amanhã' : '';
  const minutes = minutesOfDay(eventStart(event));
  const duration = (eventEnd(event) - eventStart(event)) / 60000;
  const remove = async () => {
    setRemoving(true);
    try {
      await onRemove(event);
      toast.success('Compromisso excluído do Google Agenda.');
      onClose();
    } catch (failure) {
      toast.error(failure.message);
      setRemoving(false);
    }
  };
  const move = target => { onClose(); onMove(event, target); };
  // Só cabe mais tarde no mesmo dia se ainda terminar antes da meia-noite.
  const later = [[30, '30 min depois'], [60, '1 hora depois']].filter(([amount]) => !allDay && minutes + amount + duration < 24 * 60);

  return <Drawer id="event" title={`${type.label}${past ? ', já passou' : ''}`} onClose={onClose} busy={removing}
    footer={<>
      <Button variant="secondary" onClick={() => copyText(messageOf(event, property))}><Copy size={16} aria-hidden="true" /><span>Copiar<span className="max-sm:sr-only"> para WhatsApp</span></span></Button>
      <Button variant="ghost" className="!text-red-700" onClick={() => setConfirming(true)}><Trash2 size={16} aria-hidden="true" />Excluir</Button>
      <Button className="ml-auto" onClick={() => onEdit(event)}><Pencil size={16} aria-hidden="true" />Editar</Button>
    </>}>
    {property && <PropertyShot property={property} className="h-52 w-full" />}
    <span aria-hidden="true" className={`block h-1 w-full ${toneOf(event).dot} ${past ? 'opacity-45' : ''}`} />
    <div className="px-5 pb-6 pt-4">
      <h3 className="font-display break-words text-2xl font-semibold leading-8 text-slate-900" title={event.title}>{main}</h3>
      <p className="mt-2 text-base font-semibold leading-6 text-slate-900">{longDayLabel(first)}{last !== first && ` a ${lowerFirst(longDayLabel(last))}`}</p>
      <p className="text-[15px] leading-6 text-slate-700">{eventHours(event)}{soon && <span className="text-slate-600">, {soon}</span>}</p>

      {confirming && <div role="alert" className="mt-4 rounded-lg bg-red-50 p-3">
        <p className="text-sm font-semibold text-red-700">Excluir este compromisso do Google Agenda?</p>
        <p className="mt-0.5 text-sm text-red-700">{event.recurringEventId ? 'Só este dia sai; os outros da série continuam.' : 'Ele some para toda a equipe e não dá para desfazer.'}</p>
        <div className="mt-3 flex gap-2"><Button variant="danger" size="sm" loading={removing} onClick={remove}>Excluir compromisso</Button><Button variant="secondary" size="sm" disabled={removing} onClick={() => setConfirming(false)}>Manter</Button></div>
      </div>}

      <dl className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
        {people.clientName && <Row label={type.person || 'Cliente'}>{people.clientName}</Row>}
        {broker && <Row label={isDayOff(event) ? 'De folga' : 'Corretor'}>{broker}</Row>}
        {event.location && <Row label="Local">{event.location}<br /><a href={mapsUrl(event.location)} target="_blank" rel="noreferrer" className={linkClass}><MapPin size={14} aria-hidden="true" />Abrir no Maps</a></Row>}
        {property && <Row label="Imóvel">{propertyLabel(property)}<span className="flex flex-wrap gap-x-5"><Link to={`/properties-map?property=${property.id}`} className={linkClass}>Ver ficha do imóvel</Link>{property.sourceUrl && <a href={property.sourceUrl} target="_blank" rel="noreferrer" className={linkClass}>Ver anúncio<ExternalLink size={13} aria-hidden="true" /></a>}</span></Row>}
        {event.description && <Row label="Observações"><span className="whitespace-pre-line">{event.description}</span></Row>}
      </dl>

      {!past && <section aria-labelledby="event-move" className="mt-4">
        <h4 id="event-move" className="text-[13px] leading-6 text-slate-600">Remarcar</h4>
        <div className="mt-1 flex flex-wrap gap-2">
          {later.map(([amount, label]) => <button key={amount} type="button" className={chipClass} onClick={() => move({ minutes: minutes + amount })}>{label}</button>)}
          <button type="button" className={chipClass} onClick={() => move({ day: addDaysKey(first, 1) })}>Um dia depois</button>
          <button type="button" className={chipClass} onClick={() => move({ day: addDaysKey(first, 7) })}>Uma semana depois</button>
          {!allDay && <button type="button" className={`${chipClass} inline-flex items-center gap-1.5`} onClick={() => onFind(event)}><CalendarSearch size={15} aria-hidden="true" />Achar outro horário</button>}
        </div>
      </section>}
    </div>
  </Drawer>;
}
