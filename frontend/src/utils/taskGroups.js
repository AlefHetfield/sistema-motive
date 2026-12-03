import { taskDayDiff, taskToday } from './taskDates.js';

// Seções da lista de tarefas. A API já ordena por prazo (ou por conclusão em "Concluídas"),
// então os grupos só recebem títulos: a ordem dentro de cada um é a mesma que veio da API.
const dueGroups = [
  ['overdue', 'Atrasadas', 'overdue'],
  ['today', 'Hoje', 'today'],
  ['tomorrow', 'Amanhã'],
  ['soon', 'Próximos dias'],
  ['later', 'Mais tarde'],
  ['none', 'Sem prazo'],
];
const doneGroups = [['today', 'Hoje'], ['yesterday', 'Ontem'], ['week', 'Últimos 7 dias'], ['older', 'Anteriores']];

const dueKey = (task, today) => {
  const diff = taskDayDiff(task.dueDate, today);
  if (diff == null) return 'none';
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  return diff < 7 ? 'soon' : 'later';
};

const doneKey = (task, today) => {
  if (!task.completedAt) return 'older';
  const diff = -taskDayDiff(taskToday(new Date(task.completedAt)), today);
  if (diff <= 0) return 'today';
  if (diff === 1) return 'yesterday';
  return diff < 7 ? 'week' : 'older';
};

// mode: 'due' (prazo), 'done' (data de conclusão) ou 'none' (ordem manual da fila).
// recentIds: tarefas criadas agora pelo campo rápido, que ficam no topo até trocar de visualização.
export function groupTasks(tasks, { mode = 'due', today = taskToday(), recentIds = [], noDateLabel = 'Sem prazo' } = {}) {
  const recent = new Set(recentIds);
  const definitions = [['recent', 'Adicionadas agora'], ...(mode === 'done' ? doneGroups : mode === 'due' ? dueGroups : [['all', '']])];
  const groups = definitions.map(([key, label, tone]) => ({ key, label: key === 'none' ? noDateLabel : label, tone, items: [] }));
  const byKey = new Map(groups.map(group => [group.key, group]));
  tasks.forEach((task, index) => {
    const key = recent.has(task.id) ? 'recent' : mode === 'done' ? doneKey(task, today) : mode === 'due' ? dueKey(task, today) : 'all';
    byKey.get(key).items.push({ task, index });
  });
  return groups.filter(group => group.items.length);
}
