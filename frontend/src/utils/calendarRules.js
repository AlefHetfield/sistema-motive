// Regras da agenda sem tela: horários, corretor do compromisso e conflitos.
export const CONFLICT_MINUTES = 90;
const MINUTE = 60 * 1000;

const localDay = value => {
  const [year, month, day] = String(value || '').split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
};

export const eventStart = event => (event.start?.dateTime ? new Date(event.start.dateTime) : localDay(event.start?.date));
export const eventEnd = event => (event.end?.dateTime ? new Date(event.end.dateTime) : localDay(event.end?.date));
export const isAllDay = event => Boolean(event.start?.date);

export const isDayOff = event => (event.eventType
  ? event.eventType === 'folga'
  : String(event.title || '').toLocaleLowerCase('pt-BR').includes('folga'));
export const isTimeExemptEvent = event => isAllDay(event) || isDayOff(event);

// Corretor do compromisso: o campo salvo pelo sistema ou o nome entre parênteses no fim do título; nas folgas, o nome depois de "Folga".
export const eventBroker = event => {
  if (event.brokerName) return String(event.brokerName).trim();
  const title = String(event.title || '').trim();
  const inParentheses = title.match(/\(([^()]+)\)\s*$/);
  if (inParentheses) return inParentheses[1].trim();
  const dayOff = title.match(/^folga\s*(?:[-–:]\s*)?(.+)$/i);
  return dayOff ? dayOff[1].trim() : '';
};

export const brokerKey = name => String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim().replace(/\s+/g, ' ');

/**
 * Junta os nomes da equipe com os que já aparecem na agenda. "Paula" e "Paula Reis" são a mesma pessoa
 * quando só existe uma Paula; com duas, os nomes ficam separados, porque não dá para saber qual é.
 * `keyOf(nome)` devolve a chave da pessoa; `people` são as opções, em ordem alfabética.
 */
export const brokerDirectory = names => {
  const labels = new Map();
  for (const name of names) {
    const key = brokerKey(name);
    if (key && !labels.has(key)) labels.set(key, String(name).trim());
  }
  const keyOf = name => {
    const key = brokerKey(name);
    if (!key) return '';
    const longer = [...labels.keys()].filter(other => other.startsWith(`${key} `));
    return longer.length === 1 ? longer[0] : key;
  };
  const people = [...labels]
    .filter(([key]) => keyOf(key) === key)
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  return { people, keyOf };
};

// Dois compromissos com horário se atrapalham quando se cruzam ou começam com menos de 1h30 de diferença.
// Corretores diferentes não se atrapalham; sem corretor informado, vale avisar.
export const tooClose = (event, other, keyOf = brokerKey) => {
  if (isTimeExemptEvent(event) || isTimeExemptEvent(other)) return false;
  const [broker, otherBroker] = [keyOf(eventBroker(event)), keyOf(eventBroker(other))];
  if (broker && otherBroker && broker !== otherBroker) return false;
  const overlaps = eventStart(event) < eventEnd(other) && eventStart(other) < eventEnd(event);
  return overlaps || Math.abs(eventStart(event) - eventStart(other)) < CONFLICT_MINUTES * MINUTE;
};

// O que atrapalha um compromisso: outros muito perto, folga do corretor no dia e, ao marcar folga, o que ele já tem.
export const findConflicts = (candidate, events, keyOf = brokerKey) => {
  const broker = keyOf(eventBroker(candidate));
  const [start, end] = [eventStart(candidate), eventEnd(candidate)];
  const sameBroker = events.filter(item => item.id !== candidate.id && broker && keyOf(eventBroker(item)) === broker && eventStart(item) < end && eventEnd(item) > start);
  if (isDayOff(candidate)) return { nearby: [], dayOff: false, booked: sameBroker.filter(item => !isDayOff(item)) };
  return {
    nearby: events.filter(item => item.id !== candidate.id && tooClose(candidate, item, keyOf)),
    dayOff: sameBroker.some(isDayOff),
    booked: [],
  };
};
