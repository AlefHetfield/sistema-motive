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
// "Meu dia" já é só o que vale hoje: separa o que venceu do resto.
const dayGroups = [['overdue', 'Atrasadas', 'overdue'], ['today', 'Hoje', 'today']];
const waitingGroup = ['waiting', 'Aguardando retorno'];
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

// Quem espera resposta de outra pessoa vai para o fim, até o prazo chegar: aí é hora de cobrar.
const pendingKey = (task, today) => {
  const key = dueKey(task, today);
  return task.status === 'WAITING' && !['overdue', 'today'].includes(key) ? 'waiting' : key;
};

const groupKeys = {
  due: pendingKey,
  waiting: dueKey,
  day: (task, today) => (dueKey(task, today) === 'overdue' ? 'overdue' : 'today'),
  done: doneKey,
};
const groupDefinitions = { due: [...dueGroups, waitingGroup], waiting: dueGroups, day: dayGroups, done: doneGroups };

// mode: 'due' (prazo, com "Aguardando retorno" no fim), 'waiting' (prazo, sem esse grupo), 'day' (Meu dia), 'done' (data de conclusão) ou 'none' (ordem manual da fila).
// recentIds: tarefas criadas agora pelo campo rápido, que ficam no topo até trocar de visualização.
export function groupTasks(tasks, { mode = 'due', today = taskToday(), recentIds = [], noDateLabel = 'Sem prazo' } = {}) {
  const recent = new Set(recentIds);
  const definitions = [['recent', 'Adicionadas agora'], ...(groupDefinitions[mode] || [['all', '']])];
  const groups = definitions.map(([key, label, tone]) => ({ key, label: key === 'none' ? noDateLabel : label, tone, items: [] }));
  const byKey = new Map(groups.map(group => [group.key, group]));
  tasks.forEach((task, index) => {
    const key = recent.has(task.id) ? 'recent' : groupKeys[mode]?.(task, today) || 'all';
    byKey.get(key).items.push({ task, index });
  });
  return groups.filter(group => group.items.length);
}

// Altura aproximada do cartão na grade (px). Só serve para equilibrar as colunas,
// então basta ser proporcional: título, linha de detalhes (prazo, responsável, imóvel, subtarefas) e anotação.
export function estimateTaskHeight(task, { userId } = {}) {
  const titleLines = Math.max(1, Math.ceil(String(task.title || '').length / 55));
  const assigneeId = task.assigneeId ?? task.assignee?.id;
  const hasMeta = Boolean(task.dueDate || task.status === 'WAITING' || task.client || task.property || task.steps?.length || (assigneeId != null && assigneeId !== userId));
  const hasNote = Boolean(task.notes?.trim());
  return 48 + (titleLines - 1) * 24 + (hasMeta ? 36 : 0) + (hasNote ? 22 : 0);
}

// Distribui os cartões em colunas: cada um vai para a coluna mais baixa até agora (empate: a da esquerda).
// Lendo da esquerda para a direita e de cima para baixo, a ordem continua próxima da original.
export function balanceColumns(items, estimate, count = 2, gap = 12) {
  const columns = Array.from({ length: count }, () => ({ height: 0, items: [] }));
  items.forEach(item => {
    const shortest = columns.reduce((best, column) => column.height < best.height ? column : best, columns[0]);
    shortest.items.push(item);
    shortest.height += estimate(item) + gap;
  });
  return columns.map(column => column.items);
}
