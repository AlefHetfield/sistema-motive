// Datas da agenda. Um dia é sempre a chave "AAAA-MM-DD", no horário local de quem usa.
export const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const SHORT_MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const LONG_WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const two = value => String(value).padStart(2, '0');

export const sentenceCase = text => (text ? `${text.charAt(0).toLocaleUpperCase('pt-BR')}${text.slice(1)}` : '');
export const lowerFirst = text => (text ? `${text.charAt(0).toLocaleLowerCase('pt-BR')}${text.slice(1)}` : '');

export const dateKey = date => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
export const parseDateKey = value => {
  const [year, month, day] = String(value || '').split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
};
export const addDays = (date, amount) => {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
};
export const addDaysKey = (key, amount) => dateKey(addDays(parseDateKey(key), amount));
export const daysBetween = (from, to) => Math.round((parseDateKey(to) - parseDateKey(from)) / 86400000);
export const isWeekend = key => [0, 6].includes(parseDateKey(key).getDay());

// Um dia com um horário (minutos desde a meia-noite); passar de 24h cai no dia seguinte.
export const atMinutes = (key, minutes) => {
  const day = parseDateKey(key);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
};
export const minutesOfDay = date => date.getHours() * 60 + date.getMinutes();
export const clock = minutes => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
export const timeValue = date => clock(minutesOfDay(date));
// "9h", "14h30": como se fala o horário numa mensagem.
export const spokenTime = minutes => `${Math.floor(minutes / 60)}h${minutes % 60 ? two(minutes % 60) : ''}`;

// "Quarta-feira, 2 de dezembro": só a primeira letra em maiúscula.
export const longDayLabel = key => sentenceCase(parseDateKey(key).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
export const weekdayName = key => LONG_WEEKDAYS[parseDateKey(key).getDay()];
// "Qui, 3 dez"; o ano só aparece quando não é o atual.
export const shortDateLabel = (key, now = new Date()) => {
  const day = parseDateKey(key);
  const year = day.getFullYear() === now.getFullYear() ? '' : ` ${day.getFullYear()}`;
  return `${WEEKDAYS[day.getDay()]}, ${day.getDate()} ${SHORT_MONTHS[day.getMonth()]}${year}`;
};
// "Hoje, 2 dez", "Amanhã, 3 dez", "Sexta, 4 dez".
export const nearDayLabel = (key, today) => {
  const day = parseDateKey(key);
  const name = { 0: 'Hoje', 1: 'Amanhã' }[daysBetween(today, key)] || weekdayName(key);
  return `${name}, ${day.getDate()} ${SHORT_MONTHS[day.getMonth()]}`;
};

export const weekOf = key => {
  const start = addDays(parseDateKey(key), -parseDateKey(key).getDay());
  return Array.from({ length: 7 }, (_, index) => dateKey(addDays(start, index)));
};
// Só as semanas que o mês ocupa (4 a 6 linhas).
export const monthGrid = key => {
  const day = parseDateKey(key);
  const first = new Date(day.getFullYear(), day.getMonth(), 1);
  const daysInMonth = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
  const total = Math.ceil((first.getDay() + daysInMonth) / 7) * 7;
  return Array.from({ length: total }, (_, index) => dateKey(addDays(first, index - first.getDay())));
};

// "29 nov – 5 dez 2026", "6 – 12 dez 2026" ou "27 dez 2026 – 2 jan 2027".
export const weekTitle = (days, short = false) => {
  const [first, last] = [parseDateKey(days[0]), parseDateKey(days.at(-1))];
  const sameYear = first.getFullYear() === last.getFullYear();
  const sameMonth = sameYear && first.getMonth() === last.getMonth();
  const start = sameMonth ? `${first.getDate()}` : `${first.getDate()} ${SHORT_MONTHS[first.getMonth()]}${sameYear ? '' : ` ${first.getFullYear()}`}`;
  // No celular o ano não cabe: "27 dez – 2 jan".
  if (short) return `${first.getDate()}${sameMonth ? '' : ` ${SHORT_MONTHS[first.getMonth()]}`} – ${last.getDate()} ${SHORT_MONTHS[last.getMonth()]}`;
  return `${start} – ${last.getDate()} ${SHORT_MONTHS[last.getMonth()]} ${last.getFullYear()}`;
};
export const monthTitle = (key, short = false) => {
  const day = parseDateKey(key);
  return `${MONTHS[day.getMonth()]} ${short ? '' : 'de '}${day.getFullYear()}`;
};
