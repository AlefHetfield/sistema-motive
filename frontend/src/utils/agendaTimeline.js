// A rua do dia: o tempo corre da esquerda para a direita. Aqui ficam as contas (posição, encaixe, horários livres e
// pôr do sol); o desenho está em components/agenda.
import { addDaysKey, atMinutes, dateKey, longDayLabel, minutesOfDay, parseDateKey, spokenTime } from './agendaDates.js';
import { brokerKey, eventEnd, eventStart, findConflicts, isAllDay } from './calendarRules.js';
import { occursOn } from './agendaEvents.js';

const DAY = 24 * 60;
const OPENS = 8 * 60;
const CLOSES = 21 * 60;
// Espaço mínimo, em minutos, para o cartão de um compromisso curto (ou do último do dia) caber.
const CARD = 75;
const LAST_CARD = 90;

const within = (event, key) => {
  const start = parseDateKey(key);
  return {
    start: eventStart(event) < start ? 0 : minutesOfDay(eventStart(event)),
    end: eventEnd(event) >= atMinutes(key, DAY) ? DAY : minutesOfDay(eventEnd(event)),
  };
};

// Das 8h às 21h; cresce em horas cheias quando algum compromisso começa antes ou termina depois.
export const timelineRange = (events, keys) => {
  let [start, end] = [OPENS, CLOSES];
  for (const event of events) {
    if (isAllDay(event)) continue;
    for (const key of keys) {
      if (!occursOn(event, key)) continue;
      const place = within(event, key);
      start = Math.min(start, Math.floor(place.start / 60) * 60);
      end = Math.max(end, Math.min(DAY, Math.ceil(Math.max(place.end, place.start + LAST_CARD) / 60) * 60));
    }
  }
  return { start, end };
};
export const hoursOf = range => Array.from({ length: (range.end - range.start) / 60 }, (_, index) => range.start / 60 + index);
export const share = (minutes, range) => ((minutes - range.start) / (range.end - range.start)) * 100;

/**
 * Onde fica cada compromisso na rua de um dia, em % da largura: `left`, `span` (a duração) e `room` (até onde o cartão
 * pode crescer sem cobrir o próximo). Os que se cruzam vão para outra faixa (`lane`).
 */
export const layoutStreet = (events, key, range) => {
  const placed = events.filter(event => !isAllDay(event) && occursOn(event, key))
    .map(event => ({ event, ...within(event, key) }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const lanes = [];
  for (const item of placed) {
    let lane = lanes.findIndex(row => row.freeAt <= item.start);
    if (lane < 0) lane = lanes.push({ freeAt: 0, last: null }) - 1;
    if (lanes[lane].last) lanes[lane].last.next = item.start;
    lanes[lane] = { freeAt: Math.max(item.end, item.start + CARD), last: item };
    item.lane = lane;
  }
  const left = item => share(Math.max(item.start, range.start), range);
  return {
    lanes: Math.max(1, lanes.length),
    items: placed.map(item => ({
      event: item.event, lane: item.lane, left: left(item),
      span: share(Math.min(item.end, range.end), range) - left(item),
      room: share(Math.min(item.next ?? range.end, range.end), range) - left(item),
    })),
  };
};

// Horário mais próximo de onde o mouse está, de `step` em `step` minutos, sem sair da rua.
export const snapMinutes = (minutes, range, step = 15) => Math.min(Math.max(Math.round(minutes / step) * step, range.start), range.end - 30);

// ---------- Horários livres ----------
export const VISIT_FROM = 9 * 60;
export const VISIT_UNTIL = 20 * 60;
export const PERIODS = {
  any: { label: 'Qualquer horário', from: 0, to: DAY },
  morning: { label: 'De manhã', from: 0, to: 12 * 60 },
  afternoon: { label: 'À tarde', from: 12 * 60, to: 18 * 60 },
  evening: { label: 'Depois das 17h', from: 17 * 60, to: DAY },
};

/**
 * Horários de um dia em que dá para começar, de meia em meia hora: `{ minutes, people }`. Vale a regra da agenda (1h30
 * entre um início e outro) e a folga do corretor. Sem `broker`, basta um da equipe (`team`) estar livre.
 */
export const freeStarts = ({ day, events, broker = '', team = [], duration = 90, period = 'any', keyOf = brokerKey, now = new Date(), ignoreId }) => {
  const near = events.filter(event => event.id !== ignoreId && eventStart(event) < atMinutes(day, DAY * 2) && eventEnd(event) > atMinutes(day, -DAY));
  const people = broker ? [broker] : team.length ? team : [''];
  const { from, to } = PERIODS[period];
  const starts = [];
  for (let minutes = VISIT_FROM; minutes + duration <= VISIT_UNTIL; minutes += 30) {
    const start = atMinutes(day, minutes);
    if (minutes < from || minutes >= to || start <= now) continue;
    const free = people.filter(name => {
      const candidate = { eventType: 'visita', title: '', brokerName: name, start: { dateTime: start }, end: { dateTime: atMinutes(day, minutes + duration) } };
      const conflicts = findConflicts(candidate, near, keyOf);
      return !conflicts.dayOff && !conflicts.nearby.length;
    });
    if (free.length) starts.push({ minutes, people: free.filter(Boolean) });
  }
  return starts;
};
// Só as horas cheias e o começo de cada intervalo livre: menos botões, sem esconder um horário quebrado.
export const mainStarts = starts => starts.filter((slot, index) => slot.minutes % 60 === 0 || starts[index - 1]?.minutes !== slot.minutes - 30);
const freeWindows = (starts, duration) => starts.reduce((windows, { minutes }) => {
  const last = windows.at(-1);
  if (last?.lastStart === minutes - 30) Object.assign(last, { lastStart: minutes, to: minutes + duration });
  else windows.push({ from: minutes, lastStart: minutes, to: minutes + duration });
  return windows;
}, []);
export const freeDays = ({ from, count = 7, ...options }) => Array.from({ length: count }, (_, index) => {
  const day = addDaysKey(from, index);
  const starts = freeStarts({ ...options, day });
  return { day, starts, windows: freeWindows(starts, options.duration ?? 90) };
});

const either = list => (list.length > 1 ? `${list.slice(0, -1).join(', ')} ou ${list.at(-1)}` : list[0]);
/** Mensagem para o cliente escolher: os horários marcados (`chosen`: "AAAA-MM-DD|minutos") ou, sem nenhum, tudo que está livre. */
export const slotsMessage = (days, chosen = new Set()) => {
  const lines = days.map(({ day, starts, windows }) => {
    const times = chosen.size
      ? starts.filter(slot => chosen.has(`${day}|${slot.minutes}`)).map(slot => spokenTime(slot.minutes))
      : windows.map(window => `das ${spokenTime(window.from)} às ${spokenTime(window.to)}`);
    return times.length ? `▪️ ${longDayLabel(day)}: ${either(times)}` : '';
  }).filter(Boolean);
  return lines.length ? ['Tenho estes horários para a visita:', ...lines, 'Qual fica melhor para você?'].join('\n') : '';
};

// Sugestão de início para um novo compromisso: nunca no passado e dentro do horário de visitas.
const LAST_SUGGESTION = 19 * 60;
export const suggestedStart = (day, now = new Date()) => {
  const today = dateKey(now);
  if (day && day !== today) return { day, minutes: VISIT_FROM };
  const next = Math.max((now.getHours() + 1) * 60, VISIT_FROM);
  return next > LAST_SUGGESTION ? { day: addDaysKey(today, 1), minutes: VISIT_FROM } : { day: today, minutes: next };
};

// ---------- Pôr do sol ----------
const LATITUDE = -22.82;
const LONGITUDE = -47.27;
const rad = degrees => degrees * Math.PI / 180;
/** Pôr do sol em Sumaré, em minutos do dia (fórmula da NOAA, com erro de um ou dois minutos). */
export const sunsetMinutes = key => {
  const day = parseDateKey(key);
  const turn = 2 * Math.PI / 365 * ((Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) - Date.UTC(day.getFullYear(), 0, 1)) / 86400000);
  const equation = 229.18 * (0.000075 + 0.001868 * Math.cos(turn) - 0.032077 * Math.sin(turn) - 0.014615 * Math.cos(2 * turn) - 0.040849 * Math.sin(2 * turn));
  const tilt = 0.006918 - 0.399912 * Math.cos(turn) + 0.070257 * Math.sin(turn) - 0.006758 * Math.cos(2 * turn) + 0.000907 * Math.sin(2 * turn) - 0.002697 * Math.cos(3 * turn) + 0.00148 * Math.sin(3 * turn);
  const angle = Math.acos(Math.cos(rad(90.833)) / (Math.cos(rad(LATITUDE)) * Math.cos(tilt)) - Math.tan(rad(LATITUDE)) * Math.tan(tilt)) * 180 / Math.PI;
  return minutesOfDay(new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), 0, Math.round(720 - 4 * (LONGITUDE - angle) - equation))));
};
