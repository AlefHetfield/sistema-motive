export function taskToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function addTaskDays(date, days) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
export function taskDateLabel(date, today = taskToday()) {
  const value = date?.slice(0, 10);
  if (!value) return 'Adicionar prazo';
  if (value === today) return 'Hoje';
  if (value === addTaskDays(today, 1)) return 'Amanhã';
  return new Date(`${value}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

const DAY_MS = 86400000;
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const noon = value => Date.parse(`${value}T12:00:00Z`);

// Dias entre hoje e a data (negativo = passou). Datas no formato AAAA-MM-DD.
export function taskDayDiff(date, today = taskToday()) {
  const value = date?.slice(0, 10);
  if (!value) return null;
  return Math.round((noon(value) - noon(today)) / DAY_MS);
}

// "17 set"; o ano só entra quando a data está a mais de seis meses ("17 set 2027").
export function taskShortDate(date, today = taskToday()) {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}${Math.abs(taskDayDiff(date, today)) <= 183 ? '' : ` ${year}`}`;
}

const fullDate = value => new Date(noon(value)).toLocaleDateString('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Prazo como aparece no cartão: tom da cor, texto curto e a data por extenso para a dica.
export function taskDueBadge(date, today = taskToday(), { done = false } = {}) {
  const diff = taskDayDiff(date, today);
  if (diff == null) return null;
  const value = date.slice(0, 10);
  const title = `Prazo: ${fullDate(value)}`;
  if (done) return { tone: 'muted', label: taskShortDate(value, today), title };
  if (diff < 0) return { tone: 'overdue', label: diff === -1 ? 'Venceu ontem' : `Atrasada há ${-diff} dias`, title };
  if (diff === 0) return { tone: 'today', label: 'Hoje', title };
  if (diff === 1) return { tone: 'soon', label: 'Amanhã', title };
  if (diff < 7) return { tone: 'soon', label: WEEKDAYS[new Date(noon(value)).getUTCDay()], title };
  return { tone: 'later', label: taskShortDate(value, today), title };
}
