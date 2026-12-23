import assert from 'node:assert/strict';
import test from 'node:test';
import { brokerDirectory, eventBroker, findConflicts, tooClose } from '../src/utils/calendarRules.js';

let id = 0;
const at = (day, hours, minutes = 0) => new Date(2026, 11, day, hours, minutes).toISOString();
const visit = (day, hours, brokerName, minutes = 60) => ({ id: `v${++id}`, title: 'Visita - Alfa', eventType: 'visita', brokerName, start: { dateTime: at(day, hours) }, end: { dateTime: at(day, hours, minutes) } });
const dayOff = (from, to, brokerName) => ({ id: `f${++id}`, title: `Folga ${brokerName}`, eventType: 'folga', brokerName, start: { date: `2026-12-${from}` }, end: { date: `2026-12-${to}` } });

test('"Paula" e "Paula Reis" são a mesma pessoa só quando existe uma Paula', () => {
  const one = brokerDirectory(['Paula Reis', 'Marcos', 'paula', 'MÁRCOS', 'Paula  Reis']);
  assert.deepEqual(one.people.map(person => person.label), ['Marcos', 'Paula Reis']);
  assert.equal(one.keyOf('Paula'), one.keyOf('Paula Reis'));
  assert.notEqual(one.keyOf('Pau'), one.keyOf('Paula'), 'Pedaço de nome não conta');
  const two = brokerDirectory(['Paula Reis', 'Paula Souza', 'Paula']);
  assert.equal(two.people.length, 3);
  assert.notEqual(two.keyOf('Paula'), two.keyOf('Paula Reis'));
  assert.equal(one.keyOf(''), '');
});

test('corretor lido do título em compromissos antigos', () => {
  assert.equal(eventBroker({ title: 'Visita - Alfa - Ana - (Bia)' }), 'Bia');
  assert.equal(eventBroker({ title: 'Folga - Diego' }), 'Diego');
  assert.equal(eventBroker({ title: 'Reunião' }), '');
});

test('horário próximo só conta para o mesmo corretor ou quando falta o corretor', () => {
  assert.equal(tooClose(visit(3, 10, 'Bia'), visit(3, 11, 'Bia')), true);
  assert.equal(tooClose(visit(3, 10, 'Bia'), visit(3, 11, 'Diego')), false, 'Corretores diferentes');
  assert.equal(tooClose(visit(3, 10, 'Bia'), visit(3, 11, '')), true, 'Sem corretor, avisa');
  assert.equal(tooClose(visit(3, 10, 'Bia'), visit(3, 12, 'Bia')), false);
  assert.equal(tooClose(visit(3, 10, 'Bia', 180), visit(3, 12, 'Bia')), true, 'Compromisso longo que cruza o outro');
  assert.equal(tooClose(visit(3, 10, 'Bia'), dayOff('03', '04', 'Bia')), false, 'Folga tem aviso próprio');
});

test('avisa a folga do corretor e o que ele já tem ao marcar folga', () => {
  const events = [dayOff('05', '08', 'Paula'), visit(6, 9, 'Diego'), visit(10, 9, 'Paula Reis'), visit(11, 15, 'Paula'), visit(12, 9, 'Paula')];
  const { keyOf } = brokerDirectory(['Paula Reis', 'Diego', 'Paula']);
  assert.equal(findConflicts(visit(7, 14, 'Paula Reis'), events, keyOf).dayOff, true, 'Último dia da folga');
  assert.equal(findConflicts(visit(8, 14, 'Paula Reis'), events, keyOf).dayOff, false, 'O dia do fim não conta');
  assert.equal(findConflicts(visit(6, 14, 'Diego'), events, keyOf).dayOff, false);
  assert.equal(findConflicts(visit(6, 14, ''), events, keyOf).dayOff, false, 'Sem corretor não há de quem ser a folga');
  assert.equal(findConflicts(dayOff('10', '12', 'Paula'), events, keyOf).booked.length, 2);
  assert.equal(findConflicts(events[0], events, keyOf).booked.length, 0, 'Editar a própria folga não avisa dela mesma');
  assert.equal(findConflicts(events[2], events, keyOf).nearby.length, 0);
});
