const DAY_MS = 86400000;
const todayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
});

// Dates are calendar days. UTC is only used for arithmetic, never for choosing today.
function calendarDate(value) {
  const source = value instanceof Date && Number.isFinite(value.getTime()) ? value.toISOString() : value;
  if (typeof source !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(source)) return null;
  const day = source.slice(0, 10);
  const parsed = new Date(`${day}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day ? parsed : null;
}

export function engineeringToday(now = new Date()) {
  const parts = Object.fromEntries(todayFormatter.formatToParts(now).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function addEngineeringDays(value, days) {
  const date = calendarDate(value);
  if (!date || !Number.isInteger(days)) return null;
  date.setUTCDate(date.getUTCDate() + days);
  if (!Number.isFinite(date.getTime())) return null;
  const iso = date.toISOString();
  return /^\d{4}-/.test(iso) ? iso.slice(0, 10) : null;
}

export function engineeringValidity(dataPedido, today = engineeringToday()) {
  const expiresOn = addEngineeringDays(dataPedido, 180);
  const expiryDate = calendarDate(expiresOn);
  const currentDate = calendarDate(today);
  if (!expiryDate || !currentDate) return { expiresOn: null, daysRemaining: null, state: 'undefined' };
  const daysRemaining = Math.round((expiryDate.getTime() - currentDate.getTime()) / DAY_MS);
  return { expiresOn, daysRemaining, state: daysRemaining < 0 ? 'expired' : daysRemaining <= 30 ? 'soon' : 'valid' };
}

// A partir deste prazo, um pedido sem avaliação passa a pedir atenção.
export const PENDING_ATTENTION_DAYS = 15;
const dayCount = count => `${count} ${count === 1 ? 'dia' : 'dias'}`;

// O que a equipe precisa saber de cada engenharia. Sem avaliação, importa há quanto tempo ela é aguardada;
// com avaliação, quanto falta para vencer.
export function engineeringSituation(item, today = engineeringToday()) {
  const pending = item.valorAvaliado === null || item.valorAvaliado === undefined || item.valorAvaliado === '';
  const { expiresOn, daysRemaining, state } = engineeringValidity(item.dataPedido, today);
  if (item.archivedAt) return { tone: 'muted', label: 'Arquivada', ...(expiresOn ? { detail: 'Pedida em', date: addEngineeringDays(item.dataPedido, 0) } : {}) };
  if (!expiresOn) return { tone: 'muted', label: pending ? 'Aguardando avaliação' : 'Sem vencimento', detail: 'Sem data do pedido' };
  if (state === 'expired') return { tone: 'expired', label: `Vencida há ${dayCount(-daysRemaining)}`, detail: pending ? 'Sem avaliação, venceu em' : 'Venceu em', date: expiresOn };
  const requestedOn = addEngineeringDays(item.dataPedido, 0);
  const expiry = daysRemaining === 0 ? 'Vence hoje' : daysRemaining === 1 ? 'Vence amanhã' : `Vence em ${dayCount(daysRemaining)}`;
  if (!pending) return { tone: state === 'soon' ? 'attention' : 'neutral', label: expiry, detail: 'Válida até', date: expiresOn };
  const waiting = 180 - daysRemaining;
  if (waiting < 0) return { tone: 'neutral', label: 'Pedido ainda não feito', detail: 'Previsto para', date: requestedOn };
  return {
    tone: waiting >= PENDING_ATTENTION_DAYS ? 'attention' : 'neutral',
    label: waiting === 0 ? 'Pedida hoje' : `Aguardando há ${dayCount(waiting)}`,
    ...(state === 'soon' ? { detail: `${expiry},`, date: expiresOn } : { detail: 'Pedida em', date: requestedOn }),
  };
}
