import { addTaskDays, taskDateLabel, taskDayDiff, taskShortDate, taskToday } from './taskDates.js';

// Regras da tela de Tarefas: em que dia e em que coluna cada tarefa aparece e o que muda ao soltá-la em outro lugar.

const WEEK_DAYS = 7;
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const dateOf = value => value?.slice(0, 10) || '';
const weekday = date => new Date(`${date}T12:00:00Z`).getUTCDay();
const plain = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const isLate = (task, today) => Boolean(task.dueDate) && dateOf(task.dueDate) < today;

// O dia em que a tarefa conta: 'today' (venceu, vence hoje ou foi posta no dia de hoje, a mesma regra da API),
// um dos próximos seis dias (AAAA-MM-DD), 'later' ou 'none'.
export function taskDay(task, today) {
  const due = dateOf(task.dueDate);
  if ((due && due <= today) || dateOf(task.myDay) === today) return 'today';
  if (!due) return 'none';
  return taskDayDiff(due, today) < WEEK_DAYS ? due : 'later';
}

// Quem espera resposta fica à parte até o dia chegar: aí volta para Hoje, porque é hora de cobrar.
export function taskColumn(task, today) {
  const day = taskDay(task, today);
  if (day === 'today') return 'today';
  if (task.status === 'WAITING') return 'waiting';
  return day === 'none' ? 'none' : 'next';
}

// Prazo mais antigo primeiro e sem prazo por último; depois as importantes e as mais novas.
export const orderTasks = tasks => [...tasks].sort((a, b) =>
  (dateOf(a.dueDate) || '9999').localeCompare(dateOf(b.dueDate) || '9999') || Number(b.important) - Number(a.important) || b.id - a.id);

const floorState = (task, today) => (isLate(task, today) ? 'late' : task.status === 'WAITING' ? 'waiting' : 'open');

// "Segunda, 4 jan": os próximos dias por extenso.
export function dayTitle(day, today = taskToday()) {
  const known = { today: 'Hoje', later: 'Depois', none: 'Sem prazo' }[day];
  if (known) return known;
  if (day === addTaskDays(today, 1)) return 'Amanhã';
  const name = WEEKDAYS[weekday(day)];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}, ${taskShortDate(day, today)}`;
}

// Os sete dias a partir de hoje, para marcar o dia de uma tarefa. `count`: quantas já estão em cada um.
export function weekDays(today, tasks = []) {
  return Array.from({ length: WEEK_DAYS }, (_, index) => {
    const date = addTaskDays(today, index);
    const key = index ? date : 'today';
    return {
      key, date, title: dayTitle(key, today), name: index ? WEEKDAYS[weekday(date)].slice(0, 3) : 'hoje',
      number: Number(date.slice(8)), weekend: [0, 6].includes(weekday(date)), count: tasks.filter(task => taskDay(task, today) === key).length,
    };
  });
}

// A semana como prédios: um por dia, um andar por tarefa, com as atrasadas na base.
export function weekTowers(tasks, today) {
  const later = { key: 'later', title: 'Depois desta semana', name: 'depois', number: null, weekend: false };
  return [...weekDays(today), later].map(tower => {
    const floors = orderTasks(tasks.filter(task => taskDay(task, today) === tower.key)).map(task => ({ id: task.id, state: floorState(task, today) }));
    return { ...tower, count: floors.length, late: floors.filter(floor => floor.state === 'late').length, floors };
  });
}

// Os últimos sete dias, do mais antigo a hoje, com o que foi concluído em cada um.
export function doneTowers(tasks, today) {
  return Array.from({ length: WEEK_DAYS }, (_, index) => {
    const date = addTaskDays(today, index - WEEK_DAYS + 1);
    const floors = tasks.filter(task => doneDay(task) === date).map(task => ({ id: task.id, state: 'done' }));
    return {
      key: date, date, name: date === today ? 'hoje' : WEEKDAYS[weekday(date)].slice(0, 3), number: Number(date.slice(8)), weekend: [0, 6].includes(weekday(date)),
      title: doneTitle(date, today), count: floors.length, late: 0, floors,
    };
  });
}

export const doneDay = task => (task.completedAt ? taskToday(new Date(task.completedAt)) : '');
export function doneTitle(date, today) {
  if (!date) return 'Sem data de conclusão';
  if (date === today) return 'Hoje';
  if (date === addTaskDays(today, -1)) return 'Ontem';
  return dayTitle(date, today);
}
// As concluídas já chegam da mais recente para a mais antiga.
export function groupDone(tasks, today) {
  const groups = new Map();
  tasks.forEach(task => {
    const date = doneDay(task);
    groups.set(date, [...(groups.get(date) || []), task]);
  });
  return [...groups].map(([key, items]) => ({ key: key || 'none', title: doneTitle(key, today), tasks: items }));
}

const COLUMNS = [['today', 'Hoje'], ['next', 'Próximos dias'], ['none', 'Sem prazo'], ['waiting', 'Aguardando retorno']];

// O quadro de uma pessoa, por quando fazer. Só "Próximos dias" se divide, um grupo por dia.
export function timeColumns(tasks, today) {
  return COLUMNS.map(([key, title]) => {
    const items = orderTasks(tasks.filter(task => taskColumn(task, today) === key));
    if (key !== 'next') return { key, title, tasks: items };
    const days = [...new Set(items.map(task => taskDay(task, today)))];
    return { key, title, tasks: items, groups: days.map(day => ({ key: day, title: dayTitle(day, today), tasks: items.filter(task => taskDay(task, today) === day) })) };
  });
}

// O quadro da equipe: uma coluna por pessoa, primeiro quem tem mais atraso. Sem tarefas, só quem está ativo.
export function peopleColumns(tasks, users, today) {
  return users.map(user => {
    const items = orderTasks(tasks.filter(task => task.assigneeId === user.id));
    return { key: String(user.id), user, title: user.nome, tasks: items, late: items.filter(task => isLate(task, today)).length };
  }).filter(column => column.user.isActive || column.tasks.length)
    .sort((a, b) => b.late - a.late || b.tasks.length - a.tasks.length || a.title.localeCompare(b.title, 'pt-BR'));
}

// Recortes que os números e os prédios do topo abrem.
export const FOCUS = {
  late: { title: 'Atrasadas', test: (task, { today }) => isLate(task, today) },
  waiting: { title: 'Aguardando retorno', test: task => task.status === 'WAITING' },
  none: { title: 'Sem prazo', test: (task, { today }) => taskColumn(task, today) === 'none' },
  important: { title: 'Importantes', test: task => task.important },
  delegated: { title: 'Delegadas por mim', test: (task, { userId }) => task.delegatedById === userId && task.assigneeId !== userId },
};
export const focusTest = focus => FOCUS[focus]?.test || ((task, { today }) => taskDay(task, today) === focus);

// Pesquisa sem diferença de acento, em tudo o que o cartão mostra.
export function searchTasks(tasks, query) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return tasks;
  return tasks.filter(task => {
    const text = plain([task.title, task.notes, task.client?.nome, task.assignee?.nome, task.property?.code, task.property?.title, task.property?.neighborhood, task.list?.name, ...(task.steps || []).map(step => step.title)].join(' '));
    return words.every(word => text.includes(word));
  });
}

/**
 * O que gravar quando a tarefa vai para outro lugar; null quando nada muda.
 * `target`: { day } põe num dia e só mexe na data; { column } muda de coluna (e deixa de aguardar, se for o caso);
 * { person } passa para outra pessoa, saindo da lista pessoal de quem a tinha.
 */
export function movePatch(task, target, { today, lists = [] }) {
  if (target.person) {
    if (target.person === task.assigneeId) return null;
    const list = lists.find(item => item.id === task.listId);
    return { assigneeId: target.person, ...(list && !list.shared && list.ownerId !== target.person ? { listId: null } : {}) };
  }
  const patch = {};
  const day = target.day || { today: 'today', next: addTaskDays(today, 1), none: 'none' }[target.column];
  if (target.column === 'waiting') {
    if (task.status !== 'WAITING') patch.status = 'WAITING';
  } else if (target.column === taskColumn(task, today)) {
    return null;
  } else {
    if (target.column && task.status === 'WAITING') patch.status = 'TODO';
    const due = dateOf(task.dueDate);
    const inMyDay = dateOf(task.myDay) === today;
    if (day === 'today') {
      // Quem tem prazo mais adiante entra no dia de hoje sem perder o prazo.
      if (due > today) { if (!inMyDay) patch.myDay = today; } else if (due !== today) patch.dueDate = today;
    } else {
      // "Próximos dias" não troca um prazo que já está mais adiante: só tira a tarefa de Hoje.
      const date = day === 'none' ? null : target.column === 'next' && due > today ? due : day;
      if ((due || null) !== date) patch.dueDate = date;
      if (inMyDay) patch.myDay = null;
    }
  }
  return Object.keys(patch).length ? patch : null;
}

// Os valores de antes, para desfazer.
export const undoPatch = (task, patch) => Object.fromEntries(Object.keys(patch).map(key => [key, ['dueDate', 'myDay'].includes(key) ? dateOf(task[key]) || null : task[key] ?? null]));

const lower = text => text.charAt(0).toLowerCase() + text.slice(1);

// O aviso depois da mudança, dizendo o que aconteceu com a data.
export function moveMessage(task, patch, { today, users = [] }) {
  if (patch.assigneeId) return `Passada para ${users.find(user => user.id === patch.assigneeId)?.nome || 'outra pessoa'}.`;
  const next = { ...task, ...patch };
  if (patch.status === 'WAITING') return taskDay(next, today) === 'today' ? 'Aguardando retorno. Continua em Hoje porque o dia dela já chegou.' : 'Aguardando retorno.';
  if (patch.myDay) return `No dia de hoje. O prazo continua ${lower(taskDateLabel(next.dueDate, today))}.`;
  if (patch.dueDate) return next.status === 'WAITING' ? `Cobrar retorno: ${lower(dayTitle(taskDay({ dueDate: patch.dueDate }, today), today))}.` : `Marcada para ${lower(patch.dueDate === today ? 'Hoje' : taskDayDiff(patch.dueDate, today) < WEEK_DAYS ? dayTitle(patch.dueDate, today) : taskShortDate(patch.dueDate, today))}.`;
  if ('dueDate' in patch) return 'Agora está sem prazo.';
  if ('myDay' in patch) return next.dueDate ? `Saiu de Hoje. O prazo continua ${lower(taskDateLabel(next.dueDate, today))}.` : 'Agora está sem prazo.';
  return patch.status === 'TODO' ? 'Não está mais aguardando retorno.' : 'Tarefa atualizada.';
}

const NAMED_DAYS = [[/^depois de amanha$/, 2], [/^amanha$/, 1], [/^hoje$/, 0], [/^(?:semana que vem|proxima semana)$/, 7]];
const WEEKDAY = /^(?:proxim[ao] )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?(?: que vem)?$/;
const LEAD = '(?:para|pra|ate|em|no|na|nesta|neste|esta|este)?\\s*(?:o |a )?';
const TAIL = new RegExp(`(?:^|\\s)(${LEAD}(depois de amanha|amanha|hoje|semana que vem|proxima semana|(?:proxim[ao] )?(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?(?: que vem)?|(?:dia )?\\d{1,2}/\\d{1,2}(?:/\\d{4})?|dia \\d{1,2}))[.!]?\\s*$`);

const validDate = (year, month, day) => {
  const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const parsed = new Date(`${date}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
};

function readDate(words, today) {
  const named = NAMED_DAYS.find(([pattern]) => pattern.test(words));
  if (named) return addTaskDays(today, named[1]);
  const name = words.match(WEEKDAY)?.[1];
  if (name) return addTaskDays(today, (WEEKDAYS.map(plain).indexOf(name) - weekday(today) + 6) % 7 + 1);
  const [year, month] = today.split('-').map(Number);
  const [day, givenMonth, givenYear] = words.replace('dia ', '').split('/').map(Number);
  if (givenYear) return validDate(givenYear, givenMonth, day);
  // Sem ano (ou sem mês), vale a próxima vez que a data acontece.
  if (givenMonth) return [year, year + 1].map(value => validDate(value, givenMonth, day)).find(date => date && date >= today) || null;
  return [0, 1, 2].map(step => validDate(year + Math.floor((month - 1 + step) / 12), (month - 1 + step) % 12 + 1, day)).find(date => date && date >= today) || null;
}

// "Ligar para o cartório amanhã": tira o dia do fim do texto. "Reunião de sexta" continua inteiro, porque ali o dia
// faz parte do nome.
export function readQuickTask(text, today = taskToday()) {
  const title = text.trim();
  const found = plain(title).length === title.length ? plain(title).match(TAIL) : null;
  if (!found) return { title, date: '', words: '' };
  const start = found.index + found[0].indexOf(found[1]);
  const rest = title.slice(0, start).trim();
  const date = readDate(found[2], today);
  if (!date || !rest || /\b(?:de|da|do|desta|deste)$/.test(plain(rest))) return { title, date: '', words: '' };
  return { title: rest.replace(/[,;:-]$/, '').trim(), date, words: title.slice(start) };
}
