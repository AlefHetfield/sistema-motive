import { useDraggable } from '@dnd-kit/core';
import { AlertTriangle } from 'lucide-react';
import { eventHeadline, eventLabel, eventTime, isPast } from '../../utils/agendaEvents';
import { eventBroker } from '../../utils/calendarRules';
import BrokerAvatar from './BrokerAvatar';
import PropertyShot from './PropertyShot';
import { faceOf, toneOf } from './tones';

const NEAR = 'Menos de 1h30 de outro compromisso';

// O que aparece no cartão da rua: foto do imóvel, hora, lugar e cliente. As partes somem conforme falta espaço (CSS).
export function LotFace({ event, property, conflict = false, showBroker = true, now }) {
  const { main, detail } = eventHeadline(event);
  const broker = showBroker ? eventBroker(event) : '';
  return <>
    {property && <PropertyShot property={property} className="lot-shot" />}
    <span className="lot-text">
      <span className={`flex items-center gap-1.5 ${broker ? 'pr-6' : ''}`}>
        <span className="text-xs font-semibold tabular-nums leading-4">{eventTime(event)}</span>
        {conflict && <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:!text-amber-400" />}
        {broker && <BrokerAvatar name={broker} size="xs" className={`absolute right-1.5 top-2 ${isPast(event, now) ? 'opacity-70' : ''}`} />}
      </span>
      <span className="lot-main">{main}</span>
      {detail && <span className="lot-detail">{detail}</span>}
    </span>
  </>;
}

/** Um compromisso na rua do dia. `place` vem de layoutStreet; a barra de cima tem a duração exata. */
export function Lot({ place, lanes, property, conflict, showBroker, draggable, now, onOpen }) {
  const { event, lane, left, span, room } = place;
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `lot-${event.id}`, data: { event }, disabled: !draggable });
  const past = isPast(event, now);
  const label = `${eventLabel(event)}${conflict ? `. ${NEAR}` : ''}`;
  const style = { '--left': `${left}%`, '--span': `${span}%`, '--room': `${room}%`, '--lane-top': `${(lane / lanes) * 100}%` };
  return <>
    <button ref={setNodeRef} type="button" title={label} aria-label={label} data-lot="" data-conflict={conflict ? '' : undefined} data-past={past || undefined} data-dragging={isDragging || undefined} onClick={() => onOpen(event)} {...listeners} className={`lot ${faceOf(event, past)}`} style={style}>
      <LotFace event={event} property={property} conflict={conflict} showBroker={showBroker} now={now} />
    </button>
    <span aria-hidden="true" className={`lot-bar ${toneOf(event).dot}`} data-past={past || undefined} data-dragging={isDragging || undefined} style={style} />
  </>;
}

// Folgas e compromissos de dia inteiro: uma faixa ao longo da rua toda.
export function AllDayStrip({ event, now, onOpen, className = '' }) {
  const label = eventLabel(event);
  const past = isPast(event, now);
  return <button type="button" title={label} aria-label={label} data-all-day="" data-past={past || undefined} onClick={() => onOpen(event)} className={`all-day-strip ${faceOf(event, past)} ${className}`}>
    <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${toneOf(event).dot} ${past ? 'opacity-50' : ''}`} />
    <span className="truncate">{event.title}</span>
  </button>;
}
