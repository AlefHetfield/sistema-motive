// O que a agenda sabe de um compromisso: tipo, título, pessoas, imóvel, textos para enviar e links. Sem tela.
import { eventCategoryIndex } from './calendarEventTypes.js';
import { brokerKey, eventBroker, eventEnd, eventStart, isAllDay } from './calendarRules.js';
import { addDays, addDaysKey, atMinutes, dateKey, daysBetween, longDayLabel, lowerFirst, parseDateKey, sentenceCase, SHORT_MONTHS, timeValue, WEEKDAYS } from './agendaDates.js';

// Tipos do formulário. "person" é o rótulo da pessoa envolvida; "auto" diz se o título é montado sozinho.
export const EVENT_TYPES = [
  { value: 'visita', label: 'Visita', plural: 'visitas', person: 'Cliente', auto: true },
  { value: 'captacao', label: 'Captação', plural: 'captações', person: 'Proprietário', auto: true },
  { value: 'engenharia', label: 'Engenharia', plural: 'engenharias', person: 'Cliente', auto: true },
  { value: 'folga', label: 'Folga', plural: 'folgas', person: '', auto: true },
  { value: 'outro', label: 'Outro', plural: 'outros', person: 'Cliente', auto: false },
];
export const eventTypeInfo = value => EVENT_TYPES.find(type => type.value === value) || EVENT_TYPES[0];
export const eventType = event => EVENT_TYPES[eventCategoryIndex(event)];

export const countLabel = count => `${count} ${count === 1 ? 'compromisso' : 'compromissos'}`;
export const isPast = (event, now = new Date()) => eventEnd(event) <= now;
export const occursOn = (event, key) => {
  const start = parseDateKey(key);
  return eventStart(event) < addDays(start, 1) && eventEnd(event) > start;
};
// As faixas de dia inteiro primeiro, depois o que tem horário.
export const stripsFirst = events => [events.filter(isAllDay), events.filter(event => !isAllDay(event))];
export const eventTime = event => (isAllDay(event) ? 'Dia inteiro' : timeValue(eventStart(event)));
export const eventHours = event => (isAllDay(event) ? 'Dia inteiro' : `${timeValue(eventStart(event))} às ${timeValue(eventEnd(event))}`);
// "10:00, Visita - Alfa, Rua X": texto completo ao passar o mouse e para leitores de tela.
export const eventLabel = event => [eventTime(event), event.title, event.location].filter(Boolean).join(', ');
export const lastDayKey = event => (isAllDay(event) ? dateKey(addDays(eventEnd(event), -1)) : dateKey(eventEnd(event)));

// ---------- Imóvel ----------
export const propertyPrice = value => (Number.isFinite(Number(value))
  ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(Number(value))
  : 'Valor não informado');
const cleanPropertyTitle = value => String(value || '')
  .replace(/^\s*\d+(?:[.,]\d+)?\s*[-–]\s*/i, '')
  .replace(/\s*[-–]\s*\d+\s*(?:dorm(?:it[oó]rios?)?|quartos?).*$/i, '')
  .replace(/\s*,?\s*R\$\s*[\d.\s]+(?:,\d{2})?\s*$/i, '')
  .replace(/\s+/g, ' ')
  .trim();
// Como o lugar é chamado na agenda: o condomínio, quando é um; senão o bairro.
export const propertyPlace = property => {
  const type = String(property?.propertyType || '').toLocaleLowerCase('pt-BR');
  const condominium = cleanPropertyTitle(property?.title);
  const neighborhood = String(property?.neighborhood || '').trim();
  const clues = [property?.title, property?.address, property?.description, property?.additionalInformation].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');
  const isCondominium = type.includes('apartamento') || type.includes('condom') || /condom[ií]nio|\bcond\b/.test(clues);
  return isCondominium ? condominium || neighborhood : neighborhood || condominium;
};
export const propertyLabel = property => [
  property.code || property.propertyType || 'Imóvel',
  propertyPlace(property) || 'Bairro/condomínio não informado',
  String(property.ownerName || '').trim(),
  propertyPrice(property.price),
].filter(Boolean).join(' - ');

// ---------- Título ----------
// Título montado pelo tipo: "Visita - Residencial X - Ana - (Bia)", "Folga Bia". "Outro" é escrito à mão (null).
export const autoTitle = ({ eventType: value, clientName = '', brokerName = '' }, property) => {
  const type = eventTypeInfo(value);
  const broker = String(brokerName).trim();
  if (type.value === 'folga') return ['Folga', broker].filter(Boolean).join(' ');
  if (!type.auto) return null;
  return [type.label, propertyPlace(property), String(clientName).trim(), broker ? `(${broker})` : ''].filter(Boolean).join(' - ');
};
export const TITLE_TYPE_PREFIX = /^\s*(?:visita|capta[çc][ãa]o|engenharia|folga)(?=$|[\s\-–:])\s*(?:[-–:]\s*)?/i;
// Título escrito à mão: ao trocar o tipo, troca só a palavra do começo.
export const swapTitleType = (title, value) => {
  if (!TITLE_TYPE_PREFIX.test(title)) return title;
  const rest = title.replace(TITLE_TYPE_PREFIX, '').trim();
  const type = eventTypeInfo(value);
  if (type.value === 'outro') return rest || title;
  if (!rest) return type.label;
  return type.value === 'folga' ? `${type.label} ${rest}` : `${type.label} - ${rest}`;
};
// Cliente e corretor: os gravados pelo sistema ou, nos compromissos antigos, os que estão escritos no título.
export const titlePeople = (event, property) => {
  if (event?.clientName || event?.brokerName) return { clientName: event.clientName || '', brokerName: event.brokerName || '' };
  const title = String(event?.title || '').trim();
  const prefix = title.match(/^(Visita|Capta[çc][ãa]o|Engenharia)(?:\s|\s*-)/i);
  if (!prefix) return { clientName: '', brokerName: '' };

  const brokerMatch = title.match(/\s*(?:-\s*)?\(([^()]*)\)\s*$/);
  const brokerName = brokerMatch?.[1]?.trim() || '';
  let remainder = brokerMatch ? title.slice(0, brokerMatch.index).trim() : title;
  remainder = remainder.replace(/^(?:Visita|Capta[çc][ãa]o|Engenharia)\s*(?:-\s*)?/i, '').trim();
  const place = propertyPlace(property);
  if (place && remainder.toLocaleLowerCase('pt-BR').startsWith(place.toLocaleLowerCase('pt-BR'))) {
    remainder = remainder.slice(place.length).replace(/^\s*-\s*/, '').trim();
  } else if (remainder.includes(' - ')) {
    remainder = remainder.slice(remainder.lastIndexOf(' - ') + 3).trim();
  } else if (!/^Visita/i.test(prefix[1])) {
    // "Engenharia - SALERNO": um trecho só é o local, não o cliente.
    remainder = '';
  }
  return { clientName: remainder, brokerName };
};
const TYPE_PREFIX = /^(?:visita|capta[çc][ãa]o|engenharia)(?=$|[\s\-–:])\s*(?:[-–:]\s*)?/i;
const BROKER_SUFFIX = /\s*(?:-\s*)?\(([^()]+)\)\s*$/;
const withoutBroker = (title, broker) => {
  const match = broker && title.match(BROKER_SUFFIX);
  return match && brokerKey(match[1]) === brokerKey(broker) ? title.slice(0, match.index).trim() || title : title;
};
/**
 * O compromisso em duas linhas: o lugar em cima, a pessoa embaixo. O tipo (que a cor mostra) e o corretor (que as
 * iniciais mostram) saem do título: "Visita - Alfa - Ana - (Bia)" vira "Alfa" e "Ana".
 */
export const eventHeadline = event => {
  const full = String(event.title || '').trim();
  const title = withoutBroker(full.replace(TYPE_PREFIX, '').trim() || full, eventBroker(event));
  const { clientName } = titlePeople(event);
  const suffix = ` - ${clientName}`;
  const named = clientName && title.toLocaleLowerCase('pt-BR').endsWith(suffix.toLocaleLowerCase('pt-BR'));
  const main = sentenceCase(named ? title.slice(0, -suffix.length).trim() : title);
  return { main: main || full, detail: named || (clientName && brokerKey(main) !== brokerKey(clientName)) ? clientName : '' };
};
// Ao passar para outro corretor, o nome no título acompanha; o resto do que foi escrito fica como está.
export const retitleBroker = (title, from, to) => {
  const text = String(title || '').trim();
  const next = String(to || '').trim();
  if (/^folga\b/i.test(text)) return from && brokerKey(text.replace(/^folga\s*(?:[-–:]\s*)?/i, '')) === brokerKey(from) ? `Folga ${next}`.trim() : text;
  const match = text.match(BROKER_SUFFIX);
  if (match && brokerKey(match[1]) === brokerKey(from)) {
    const base = text.slice(0, match.index).trim();
    return next ? `${base} - (${next})` : base || text;
  }
  return next && !match && TITLE_TYPE_PREFIX.test(text) ? `${text} - (${next})` : text;
};
// Título escrito à mão, quando o cliente, o corretor ou o imóvel muda: troca só o trecho que é igual ao que mudou.
// `written`: { title, clientName, brokerName, place } de quando ele foi escrito.
export const followTitle = (written, { clientName = '', brokerName = '', place = '' }) => {
  const swaps = [[written.place, place], [written.clientName, clientName]].filter(([before, after]) => brokerKey(before || '') && brokerKey(before) !== brokerKey(after));
  const parts = String(written.title).split(' - ').map(part => {
    const swap = swaps.find(([before]) => brokerKey(before) === brokerKey(part));
    return swap ? swap[1].trim() : part;
  });
  const title = swaps.length ? parts.filter(Boolean).join(' - ') : written.title;
  return brokerKey(written.brokerName || '') === brokerKey(brokerName) ? title : retitleBroker(title, written.brokerName, brokerName);
};

// ---------- Gravar ----------
// O Google pede o compromisso inteiro a cada mudança: aqui ele sai igual ao que já estava, com o que mudou.
export const eventPayload = (event, changes = {}) => ({
  eventType: event.eventType || '', title: event.title, propertyId: event.propertyId || null,
  clientName: event.clientName || '', brokerName: event.brokerName || '',
  location: event.location || '', description: event.description || '',
  allDay: isAllDay(event), start: event.start?.dateTime || event.start?.date, end: event.end?.dateTime || event.end?.date,
  ...changes,
});
// O mesmo compromisso em outro dia, horário ou corretor. Sem horário novo, mantém o que tinha; a duração não muda.
export const movedPayload = (event, { day, minutes, broker } = {}) => {
  const changes = {};
  const start = eventStart(event);
  const from = dateKey(start);
  if (isAllDay(event)) {
    if (day && day !== from) Object.assign(changes, { start: day, end: addDaysKey(dateKey(eventEnd(event)), daysBetween(from, day)) });
  } else {
    const next = atMinutes(day || from, minutes ?? start.getHours() * 60 + start.getMinutes());
    if (next.getTime() !== start.getTime()) Object.assign(changes, { start: next.toISOString(), end: new Date(next.getTime() + (eventEnd(event) - start)).toISOString() });
  }
  if (broker !== undefined && brokerKey(broker) !== brokerKey(eventBroker(event))) {
    Object.assign(changes, { brokerName: broker, title: retitleBroker(event.title, eventBroker(event), broker) });
  }
  return Object.keys(changes).length ? eventPayload(event, changes) : null;
};
// Como o compromisso fica na tela enquanto o Google não responde.
export const withPayload = (event, payload) => ({
  ...event, title: payload.title, brokerName: payload.brokerName, clientName: payload.clientName, location: payload.location,
  description: payload.description, propertyId: payload.propertyId, eventType: payload.eventType,
  start: payload.allDay ? { date: payload.start } : { dateTime: payload.start },
  end: payload.allDay ? { date: payload.end } : { dateTime: payload.end },
});

// ---------- Mensagens e links ----------
export const mapsUrl = location => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;
// Percurso com as paradas na ordem do dia; a mesma parada seguida conta uma vez. O Google aceita até 9 no meio do caminho.
export const routeUrl = events => {
  const stops = events.filter(event => !isAllDay(event) && event.location).sort((a, b) => eventStart(a) - eventStart(b))
    .map(event => event.location).filter((location, index, list) => location !== list[index - 1]);
  if (!stops.length) return '';
  if (stops.length === 1) return mapsUrl(stops[0]);
  const query = new URLSearchParams({ api: '1', travelmode: 'driving', destination: stops.at(-1) });
  const middle = stops.slice(0, -1).slice(-9);
  return `https://www.google.com/maps/dir/?${query}&waypoints=${middle.map(encodeURIComponent).join('%7C')}`;
};

export const eventMessage = ({ title, date, allDay, startTime, endTime, location, description, sourceUrl }) => {
  const day = parseDateKey(date).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  return [
    `📅 *${title || 'Compromisso'}*`,
    `🗓️ ${day}`,
    `⏰ ${allDay ? 'Dia inteiro' : `${startTime} às ${endTime}`}`,
    location ? `📍 ${location}` : '',
    description ? `📝 ${description}` : '',
    sourceUrl ? `🌐 Link do imóvel: ${sourceUrl}` : '',
  ].filter(Boolean).join('\n');
};
export const messageOf = (event, property) => eventMessage({
  title: event.title, date: dateKey(eventStart(event)), allDay: isAllDay(event), startTime: timeValue(eventStart(event)),
  endTime: timeValue(eventEnd(event)), location: event.location, description: event.description, sourceUrl: property?.sourceUrl,
});
// O dia inteiro numa mensagem só, na ordem, para mandar a quem vai fazer as visitas.
export const dayMessage = (key, events, { broker = '', route = '' } = {}) => {
  const ordered = [...events].sort((a, b) => Number(isAllDay(b)) - Number(isAllDay(a)) || eventStart(a) - eventStart(b));
  const lines = ordered.map(event => {
    if (isAllDay(event)) return `▪️ ${event.title}`;
    const { main, detail } = eventHeadline(event);
    const who = broker ? '' : eventBroker(event);
    return [`⏰ *${eventHours(event)}*`, `${eventType(event).value === 'outro' ? main : `${eventType(event).label}: ${main}`}${detail ? `, ${detail}` : ''}${who ? ` (${who})` : ''}`, event.location ? `📍 ${event.location}` : ''].filter(Boolean).join('\n');
  });
  return [`📅 *${longDayLabel(key)}${broker ? `: agenda de ${broker}` : ''}*`, ...lines, route ? `🗺️ Percurso: ${route}` : ''].filter(Boolean).join('\n\n');
};

// "Em 35 min", "Em 2h10", "Amanhã às 09:00"; durante o compromisso, "Agora, até 10:30".
export const startsIn = (event, now = new Date()) => {
  const start = eventStart(event);
  if (start <= now) return `Agora, até ${timeValue(eventEnd(event))}`;
  const minutes = Math.max(1, Math.round((start - now) / 60000));
  if (minutes < 60) return `Em ${minutes} min`;
  const days = daysBetween(dateKey(now), dateKey(start));
  if (days === 0 && minutes < 6 * 60) return `Em ${Math.floor(minutes / 60)}h${minutes % 60 ? String(minutes % 60).padStart(2, '0') : ''}`;
  if (days === 0) return `Hoje às ${timeValue(start)}`;
  if (days === 1) return `Amanhã às ${timeValue(start)}`;
  return `${WEEKDAYS[start.getDay()]}, ${start.getDate()} ${SHORT_MONTHS[start.getMonth()]} às ${timeValue(start)}`;
};

// Para onde foi, no aviso depois de remarcar: "sexta, 4 dez, às 14:30, com Bia".
export const placeInTime = (payload, broker) => {
  const day = payload.allDay ? payload.start : dateKey(new Date(payload.start));
  const date = parseDateKey(day);
  const when = `${lowerFirst(longDayLabel(day).split('-')[0].split(',')[0])}, ${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}${payload.allDay ? '' : `, às ${timeValue(new Date(payload.start))}`}`;
  return broker ? `${when}, com ${broker}` : when;
};

// ---------- Busca ----------
const plain = brokerKey;
export const searchEvents = (events, query, propertyOf = () => null) => {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return events.filter(event => {
    const property = propertyOf(event);
    const text = plain([event.title, event.clientName, event.brokerName, event.location, event.description, property?.code, property?.neighborhood, property?.title, property?.ownerName].join(' '));
    return words.every(word => text.includes(word));
  });
};
