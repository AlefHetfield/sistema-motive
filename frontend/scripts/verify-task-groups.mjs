// Prazos e grupos da página de tarefas: textos curtos dos prazos, ordem dos grupos e "Adicionadas agora".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { taskDayDiff, taskDueBadge, taskShortDate } from '../src/utils/taskDates.js';
import { groupTasks } from '../src/utils/taskGroups.js';

const today = '2026-12-03'; // quinta-feira

test('prazo no cartão: atraso, hoje, amanhã, dia da semana e data curta', () => {
  assert.equal(taskDayDiff('2026-12-01T00:00:00.000Z', today), -2);
  assert.equal(taskDayDiff(null, today), null);
  assert.deepEqual(['2026-12-02', '2026-09-17', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-09', '2026-12-10', '2027-01-15'].map(date => {
    const badge = taskDueBadge(`${date}T00:00:00.000Z`, today);
    return [badge.tone, badge.label];
  }), [
    ['overdue', 'Venceu ontem'], ['overdue', 'Atrasada há 77 dias'], ['today', 'Hoje'], ['soon', 'Amanhã'],
    ['soon', 'Sábado'], ['soon', 'Quarta'], ['later', '10 dez'], ['later', '15 jan 2027'],
  ]);
  assert.equal(taskDueBadge(null, today), null);
  assert.deepEqual(taskDueBadge('2026-09-17', today, { done: true }), { tone: 'muted', label: '17 set', title: 'Prazo: quinta-feira, 17 de setembro de 2026' });
  assert.equal(taskShortDate('2026-03-01', today), '1 mar');
});

const task = (id, dueDate = null, extra = {}) => ({ id, dueDate, status: 'TODO', ...extra });

test('grupos por prazo seguem a ordem da API e só aparecem os que têm tarefas', () => {
  const tasks = [task(1, '2026-11-20'), task(2, '2026-12-03'), task(3, '2026-12-04'), task(4, '2026-12-08'), task(5, '2027-02-01'), task(6), task(7)];
  const groups = groupTasks(tasks, { today });
  assert.deepEqual(groups.map(group => [group.key, group.label, group.items.map(item => item.task.id)]), [
    ['overdue', 'Atrasadas', [1]], ['today', 'Hoje', [2]], ['tomorrow', 'Amanhã', [3]], ['soon', 'Próximos dias', [4]], ['later', 'Mais tarde', [5]], ['none', 'Sem prazo', [6, 7]],
  ]);
  assert.deepEqual(groups[5].items.map(item => item.index), [5, 6], 'Guarda a posição original');
  assert.equal(groupTasks([task(1)], { today, noDateLabel: 'Sem data prevista' })[0].label, 'Sem data prevista');
});

test('criadas agora ficam no topo; fila manual e concluídas têm grupos próprios', () => {
  const recent = groupTasks([task(9), task(1, '2026-12-01'), task(8)], { today, recentIds: [9] });
  assert.deepEqual(recent.map(group => [group.label, group.items.map(item => item.task.id)]), [['Adicionadas agora', [9]], ['Atrasadas', [1]], ['Sem prazo', [8]]]);
  assert.deepEqual(groupTasks([task(1, '2026-12-01'), task(2)], { today, mode: 'none' }).map(group => group.items.length), [2]);
  const done = [
    task(1, null, { status: 'DONE', completedAt: '2026-12-03T13:00:00.000Z' }),
    task(2, null, { status: 'DONE', completedAt: '2026-12-03T01:00:00.000Z' }), // 22h do dia 2 em São Paulo
    task(3, null, { status: 'DONE', completedAt: '2026-11-29T15:00:00.000Z' }),
    task(4, null, { status: 'DONE', completedAt: '2026-10-01T15:00:00.000Z' }),
    task(5, null, { status: 'DONE', completedAt: null }),
  ];
  assert.deepEqual(groupTasks(done, { today, mode: 'done' }).map(group => [group.label, group.items.map(item => item.task.id)]),
    [['Hoje', [1]], ['Ontem', [2]], ['Últimos 7 dias', [3]], ['Anteriores', [4, 5]]]);
});
