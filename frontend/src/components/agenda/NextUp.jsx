import { Copy, MapPin } from 'lucide-react';
import { eventHeadline, eventHours, mapsUrl, messageOf, startsIn } from '../../utils/agendaEvents';
import { eventBroker } from '../../utils/calendarRules';
import copyText from './copyText';
import PropertyShot from './PropertyShot';
import { toneOf } from './tones';

const iconButton = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-marca-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white max-lg:h-11 max-lg:w-11';

/** O próximo compromisso, com o que se usa na hora de sair: Maps e a mensagem pronta. `status`: loading, ready ou error. */
export default function NextUp({ event, status, filtered, property, now, onOpen }) {
  if (!event) {
    return <p data-next-event="" className="min-w-0 flex-1 text-sm leading-10 text-marca-200">{{ loading: 'Conferindo o próximo compromisso…', error: 'Não foi possível conferir o próximo compromisso.', ready: filtered ? 'Nada por vir com esses filtros nos próximos 30 dias.' : 'Nada com horário marcado nos próximos 30 dias.' }[status]}</p>;
  }
  const { main, detail } = eventHeadline(event);
  const broker = eventBroker(event);
  return <div data-next-event="" className="flex min-w-0 flex-1 items-center gap-1">
    <button type="button" onClick={() => onOpen(event)} title={event.title} className="flex min-w-0 items-center gap-3 rounded-lg pr-2 text-left transition-colors hover:bg-white/[.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white">
      {property ? <PropertyShot property={property} className="h-14 w-16 shrink-0 lg:h-12 lg:w-[4.75rem] rounded-l-md [clip-path:polygon(0_0,100%_0,calc(100%_-_14px)_100%,0_100%)]" /> : <span aria-hidden="true" className={`my-1 h-10 w-1 shrink-0 rounded-sm ${toneOf(event).band}`} />}
      <span className="min-w-0">
        <span className="text-[15px] leading-5 text-white max-lg:line-clamp-2 lg:block lg:truncate"><span data-next-when="" className="font-semibold">{startsIn(event, now)}:</span> {main}{detail && `, ${detail}`}</span>
        <span className="block truncate text-[13px] leading-5 text-marca-200">{eventHours(event)}{broker && `, com ${broker}`}</span>
      </span>
    </button>
    {event.location && <a href={mapsUrl(event.location)} target="_blank" rel="noreferrer" aria-label="Abrir o próximo endereço no Maps" title="Abrir no Maps" className={iconButton}><MapPin size={18} aria-hidden="true" /></a>}
    <button type="button" onClick={() => copyText(messageOf(event, property))} aria-label="Copiar o próximo compromisso para WhatsApp" title="Copiar para WhatsApp" className={iconButton}><Copy size={17} aria-hidden="true" /></button>
  </div>;
}
