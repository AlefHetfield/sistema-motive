// Regras da tela de Tarefas: prazos, dia e coluna de cada tarefa, prédios da semana, o que muda ao arrastar, a data
// lida no texto e os endereços.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  dayTitle, doneTowers, focusTest, groupDone, movePatch, moveMessage, orderTasks, peopleColumns, readQuickTask, searchTasks,
  taskColumn, taskDay, timeColumns, undoPatch, weekDays, weekTowers,
} from '../src/utils/taskBoard.js';
import { taskDayDiff, taskDueBadge, taskShortDate } from '../src/utils/taskDates.js';
import { readTaskView, taskViewParams } from '../src/utils/taskViews.js';

const today = '2026-12-03'; // quinta-feira
const task = (id, dueDate = null, extra = {}) => ({ id, title: `Tarefa ${id}`, dueDate: dueDate && `${dueDate}T00:00:00.000Z`, myDay: null, status: 'TODO', important: false, assigneeId: 1, steps: [], ...extra });
const ids = tasks => tasks.map(item => item.id);
const waiting = { status: 'WAITING' };
const inMyDay = { myDay: `${today}T00:00:00.000Z` };

test('prazo no cartão: atraso, hoje, amanhã, dia da semana e data curta', () => {
  assert.equal(taskDayDiff('2026-12-01T00:00:00.000Z', today), -2);
  assert.equal(taskDayDiff(null, today), null);
  assert.deepEqual(['2026-12-02', '2026-09-17', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-09', '2026-12-10', '2027-01-15', '2027-09-17'].map(date => {
    const badge = taskDueBadge(`${date}T00:00:00.000Z`, today);
    return [badge.tone, badge.label];
  }), [
    ['overdue', 'Venceu ontem'], ['overdue', 'Atrasada há 77 dias'], ['today', 'Hoje'], ['soon', 'Amanhã'],
    ['soon', 'Sábado'], ['soon', 'Quarta'], ['later', '10 dez'], ['later', '15 jan'], ['later', '17 set 2027'],
  ]);
  assert.equal(taskDueBadge(null, today), null);
  assert.deepEqual(taskDueBadge('2026-09-17', today, { done: true }), { tone: 'muted', label: '17 set', title: 'Prazo: quinta-feira, 17 de setembro de 2026' });
  assert.equal(taskShortDate('2026-03-01', '2026-03-20'), '1 mar');
});

test('dia e coluna: o atrasado e o que foi posto no dia contam em Hoje; quem aguarda fica à parte até o dia chegar', () => {
  assert.deepEqual([task(1, '2026-11-20'), task(2, today), task(3, '2026-12-20', inMyDay), task(4, null, inMyDay), task(5, '2026-12-09'), task(6, '2026-12-10'), task(7)].map(item => taskDay(item, today)),
    ['today', 'today', 'today', 'today', '2026-12-09', 'later', 'none']);
  assert.equal(taskDay(task(1, null, { myDay: '2026-12-02T00:00:00.000Z' }), today), 'none', 'O dia de ontem não vale mais');
  assert.deepEqual([task(1, '2026-12-01', waiting), task(2, '2026-12-08', waiting), task(3, null, waiting), task(4, '2026-12-08'), task(5)].map(item => taskColumn(item, today)),
    ['today', 'waiting', 'waiting', 'next', 'none']);
  assert.deepEqual(ids(orderTasks([task(1), task(2, '2026-12-08'), task(3, null, { important: true }), task(4, '2026-11-01'), task(5)])), [4, 2, 3, 5, 1]);
});

test('prédios da semana: um andar por tarefa, atrasadas na base, e o que passa da semana em Depois', () => {
  const towers = weekTowers([task(1, today), task(2, '2026-11-20'), task(3, '2026-12-07', waiting), task(4, '2026-12-25'), task(5), task(6, '2026-12-01', waiting)], today);
  assert.deepEqual(towers.map(tower => [tower.name, tower.number, tower.count]), [['hoje', 3, 3], ['sex', 4, 0], ['sáb', 5, 0], ['dom', 6, 0], ['seg', 7, 1], ['ter', 8, 0], ['qua', 9, 0], ['depois', null, 1]]);
  assert.deepEqual(towers[0].floors, [{ id: 2, state: 'late' }, { id: 6, state: 'late' }, { id: 1, state: 'open' }]);
  assert.equal(towers[0].late, 2);
  assert.deepEqual(towers[4].floors, [{ id: 3, state: 'waiting' }]);
  assert.deepEqual(towers.filter(tower => tower.weekend).map(tower => tower.name), ['sáb', 'dom']);
  assert.deepEqual(weekDays(today, [task(1, '2026-12-04')]).map(day => day.count), [0, 1, 0, 0, 0, 0, 0]);
  assert.deepEqual(['today', '2026-12-04', '2026-12-07', 'later', 'none'].map(day => dayTitle(day, today)), ['Hoje', 'Amanhã', 'Segunda, 7 dez', 'Depois', 'Sem prazo']);
});

test('quadros: por quando fazer e por pessoa', () => {
  const tasks = [task(1, '2026-12-04'), task(2, '2026-12-04', { important: true }), task(3, '2026-12-30'), task(4), task(5, '2026-11-20', { assigneeId: 2 }), task(6, null, { ...waiting, assigneeId: 2 })];
  const columns = timeColumns(tasks, today);
  assert.deepEqual(columns.map(column => [column.key, ids(column.tasks)]), [['today', [5]], ['next', [2, 1, 3]], ['none', [4]], ['waiting', [6]]]);
  assert.deepEqual(columns[1].groups.map(group => [group.title, ids(group.tasks)]), [['Amanhã', [2, 1]], ['Depois', [3]]]);
  const users = [{ id: 1, nome: 'Ana', isActive: true }, { id: 2, nome: 'Bruno', isActive: false }, { id: 3, nome: 'Carla', isActive: true }, { id: 4, nome: 'Davi', isActive: false }];
  assert.deepEqual(peopleColumns(tasks, users, today).map(column => [column.title, column.tasks.length, column.late]), [['Bruno', 2, 1], ['Ana', 4, 0], ['Carla', 0, 0]], 'Quem saiu só aparece se ainda tem tarefas');
});

test('recortes do topo e pesquisa', () => {
  const tasks = [task(1, '2026-12-01', { important: true }), task(2, '2026-12-01', waiting), task(3), task(4, '2026-12-04', { delegatedById: 1, assigneeId: 2 }), task(5, null, inMyDay)];
  const open = focus => ids(tasks.filter(item => focusTest(focus)(item, { today, userId: 1 })));
  assert.deepEqual(['late', 'waiting', 'none', 'important', 'delegated', 'today', '2026-12-04'].map(open), [[1, 2], [2], [3], [1], [4], [1, 2, 5], [4]]);
  const people = [{ ...tasks[0], title: 'Solicitar FGTS', client: { nome: 'José Antônio' } }, { ...tasks[1], title: 'Publicar', property: { code: 'SO0040', title: 'Sobrado', neighborhood: 'Picerno' } }];
  assert.deepEqual(['jose fgts', 'so0040', 'PICERNO', 'nada'].map(query => ids(searchTasks(people, query))), [[1], [2], [2], []]);
  assert.equal(searchTasks(people, '  '), people);
});

test('arrastar: o dia muda só a data; a coluna também tira do aguardando; o prazo futuro não se perde em Hoje', () => {
  const move = (item, target) => movePatch(item, target, { today, lists: [{ id: 7, shared: false, ownerId: 1 }, { id: 8, shared: true, ownerId: 1 }] });
  assert.deepEqual(move(task(1), { day: 'today' }), { dueDate: today });
  assert.deepEqual(move(task(1, '2026-12-01'), { day: 'today' }), { dueDate: today });
  assert.deepEqual(move(task(1, '2026-12-20'), { day: 'today' }), { myDay: today });
  assert.equal(move(task(1, today), { day: 'today' }), null);
  assert.deepEqual(move(task(1, '2026-12-20', inMyDay), { day: '2026-12-07' }), { dueDate: '2026-12-07', myDay: null });
  assert.equal(move(task(1, '2026-12-07'), { day: '2026-12-07' }), null);
  assert.deepEqual(move(task(1, '2026-12-07'), { day: 'none' }), { dueDate: null });
  assert.deepEqual(move(task(1, null, inMyDay), { day: 'none' }), { myDay: null });
  assert.deepEqual(move(task(1, null, waiting), { day: '2026-12-07' }), { dueDate: '2026-12-07' }, 'No prédio, só marca o dia de cobrar');
  assert.deepEqual(move(task(1, null, waiting), { column: 'none' }), { status: 'TODO' });
  assert.deepEqual(move(task(1), { column: 'next' }), { dueDate: '2026-12-04' });
  assert.equal(move(task(1, '2026-12-08'), { column: 'next' }), null, 'Já está na coluna: a data fica como está');
  assert.deepEqual(move(task(1, '2026-12-20', inMyDay), { column: 'next' }), { myDay: null }, 'Sair de Hoje não troca o prazo que já existe');
  assert.deepEqual(move(task(1, '2026-12-20', waiting), { column: 'next' }), { status: 'TODO' });
  assert.deepEqual(move(task(1, '2026-12-01'), { column: 'next' }), { dueDate: '2026-12-04' });
  assert.deepEqual(move(task(1), { column: 'waiting' }), { status: 'WAITING' });
  assert.deepEqual(move(task(1, null, { listId: 7 }), { person: 2 }), { assigneeId: 2, listId: null });
  assert.deepEqual(move(task(1, null, { listId: 8 }), { person: 2 }), { assigneeId: 2 });
  assert.equal(move(task(1), { person: 1 }), null);
  assert.deepEqual(undoPatch(task(1, '2026-12-20', { ...inMyDay, listId: 7 }), { dueDate: null, myDay: null, status: 'TODO', listId: null }), { dueDate: '2026-12-20', myDay: today, status: 'TODO', listId: 7 });
});

test('o aviso diz o que aconteceu', () => {
  const say = (item, patch) => moveMessage(item, patch, { today, users: [{ id: 2, nome: 'Ana' }] });
  assert.equal(say(task(1), { dueDate: today }), 'Marcada para hoje.');
  assert.equal(say(task(1), { dueDate: '2026-12-07' }), 'Marcada para segunda, 7 dez.');
  assert.equal(say(task(1), { dueDate: '2026-12-20' }), 'Marcada para 20 dez.');
  assert.equal(say(task(1, '2026-12-20'), { myDay: today }), 'No dia de hoje. O prazo continua 20/12/2026.');
  assert.equal(say(task(1, '2026-12-20'), { dueDate: null }), 'Agora está sem prazo.');
  assert.equal(say(task(1, '2026-12-20', inMyDay), { myDay: null }), 'Saiu de Hoje. O prazo continua 20/12/2026.');
  assert.equal(say(task(1, null, inMyDay), { myDay: null }), 'Agora está sem prazo.');
  assert.equal(say(task(1, '2026-12-01'), { status: 'WAITING' }), 'Aguardando retorno. Continua em Hoje porque o dia dela já chegou.');
  assert.equal(say(task(1, null, waiting), { dueDate: '2026-12-04' }), 'Cobrar retorno: amanhã.');
  assert.equal(say(task(1), { assigneeId: 2 }), 'Passada para Ana.');
});

test('data escrita no fim do texto', () => {
  const read = text => { const { title, date } = readQuickTask(text, today); return [title, date]; };
  assert.deepEqual(read('Ligar para o cartório amanhã'), ['Ligar para o cartório', '2026-12-04']);
  assert.deepEqual(read('Pedir FGTS hoje'), ['Pedir FGTS', today]);
  assert.deepEqual(read('Enviar matrícula na segunda-feira'), ['Enviar matrícula', '2026-12-07']);
  assert.deepEqual(read('Postar casa quinta'), ['Postar casa', '2026-12-10'], 'Hoje é quinta: vale a próxima');
  assert.deepEqual(read('Visitar imóvel, depois de amanhã'), ['Visitar imóvel', '2026-12-05']);
  assert.deepEqual(read('Entregar laudo até dia 10'), ['Entregar laudo', '2026-12-10']);
  assert.deepEqual(read('Entregar laudo dia 2'), ['Entregar laudo', '2027-01-02']);
  assert.deepEqual(read('Renovar anúncio em 15/01'), ['Renovar anúncio', '2027-01-15']);
  assert.deepEqual(read('Renovar anúncio 15/01/2028'), ['Renovar anúncio', '2028-01-15']);
  assert.deepEqual(read('Cobrar banco semana que vem'), ['Cobrar banco', '2026-12-10']);
  for (const text of ['Reunião de sexta', 'Pauta da segunda', 'Amanhã', 'Pagar 31/02', 'Pedir segunda via', 'Publicar Rua 7 de Setembro', 'Boleto de hoje']) assert.deepEqual(read(text), [text, ''], text);
});

test('concluídas: prédios dos últimos sete dias e grupos por dia, no horário de São Paulo', () => {
  const done = (id, completedAt) => task(id, null, { status: 'DONE', completedAt });
  const tasks = [done(1, '2026-12-03T13:00:00.000Z'), done(2, '2026-12-03T01:00:00.000Z'), done(3, '2026-11-27T15:00:00.000Z'), done(4, '2026-10-01T15:00:00.000Z'), done(5, null)];
  assert.deepEqual(doneTowers(tasks, today).map(tower => [tower.name, tower.count]), [['sex', 1], ['sáb', 0], ['dom', 0], ['seg', 0], ['ter', 0], ['qua', 1], ['hoje', 1]]);
  assert.deepEqual(groupDone(tasks, today).map(group => [group.title, ids(group.tasks)]), [['Hoje', [1]], ['Ontem', [2]], ['Sexta, 27 nov', [3]], ['Quinta, 1 out', [4]], ['Sem data de conclusão', [5]]]);
});

test('endereço abre o lugar certo, inclusive os links antigos, e volta igual', () => {
  const read = (query, manager = true) => { const { tab, focus, person } = readTaskView(new URLSearchParams(query), manager); return [tab, focus, person]; };
  assert.deepEqual(read(''), ['mine', '', null]);
  assert.deepEqual(read('view=day'), ['mine', 'today', null]);
  assert.deepEqual(read('view=overdue&mine=1'), ['mine', 'late', null]);
  assert.deepEqual(read('view=waiting&mine=1'), ['mine', 'waiting', null]);
  assert.deepEqual(read('view=delegated'), ['team', 'delegated', null]);
  assert.deepEqual(read('view=delegated', false), ['mine', '', null]);
  assert.deepEqual(read('client=4'), ['team', '', null]);
  assert.deepEqual(read('client=4', false), ['mine', '', null]);
  assert.deepEqual(read('view=social&newProperty=9'), ['social', '', null]);
  assert.deepEqual(read('view=planned'), ['mine', '', null]);
  assert.deepEqual(read('view=team&person=3', false), ['mine', '', null], 'Quem não gerencia só vê o próprio');
  assert.deepEqual(read('show=qualquer'), ['mine', '', null]);
  for (const place of [{ tab: 'team', focus: '2026-12-07', person: 3 }, { tab: 'mine', focus: 'late', person: null }, { tab: 'done', focus: '', person: null }]) {
    for (const start of ['', 'client=4&view=day']) assert.deepEqual(readTaskView(taskViewParams(new URLSearchParams(start), place), true), place);
  }
  assert.equal(String(taskViewParams(new URLSearchParams('view=day&mine=1'), { tab: 'mine' })), '');
});
