// Contas e textos da Agenda, sem tela: datas, títulos, remarcação, a rua do dia, horários livres e mensagens.
import assert from 'node:assert/strict';
import test from 'node:test';
import { atMinutes, clock, dateKey, monthGrid, monthTitle, nearDayLabel, spokenTime, weekOf, weekTitle } from '../src/utils/agendaDates.js';
import {
  autoTitle, dayMessage, eventHeadline, eventMessage, followTitle, movedPayload, occursOn, placeInTime, propertyPlace, retitleBroker, routeUrl, searchEvents, startsIn, swapTitleType, titlePeople, withPayload,
} from '../src/utils/agendaEvents.js';
import { freeDays, freeStarts, hoursOf, layoutStreet, mainStarts, share, slotsMessage, snapMinutes, suggestedStart, sunsetMinutes, timelineRange } from '../src/utils/agendaTimeline.js';
import { eventEnd, eventStart } from '../src/utils/calendarRules.js';

let id = 0;
const DAY = '2026-12-03';
const visit = (day, start, end, more = {}) => ({ id: `v${++id}`, title: 'Visita - Alfa - Ana - (Bia)', location: 'Rua A, 10', eventType: 'visita', clientName: 'Ana', brokerName: 'Bia', start: { dateTime: atMinutes(day, start * 60).toISOString() }, end: { dateTime: atMinutes(day, end * 60).toISOString() }, ...more });
const dayOff = (start, end, broker) => ({ id: `f${++id}`, title: `Folga ${broker}`, eventType: 'folga', brokerName: broker, start: { date: start }, end: { date: end } });
const long = new Date(2026, 11, 1, 8);

test('semana, mês e títulos do período', () => {
  assert.deepEqual([weekOf(DAY)[0], weekOf(DAY)[6]], ['2026-11-29', '2026-12-05']);
  assert.equal(weekTitle(weekOf(DAY)), '29 nov – 5 dez 2026');
  assert.equal(weekTitle(weekOf('2026-12-10')), '6 – 12 dez 2026');
  assert.equal(weekTitle(weekOf('2027-01-01')), '27 dez 2026 – 2 jan 2027');
  assert.equal(monthGrid(DAY).length, 35);
  assert.equal(monthGrid('2027-01-15').length, 42);
  assert.equal(monthGrid('2027-02-10').length, 35);
  assert.equal(nearDayLabel('2026-12-03', '2026-12-02'), 'Amanhã, 3 dez');
  assert.equal(nearDayLabel('2026-12-05', '2026-12-02'), 'Sábado, 5 dez');
  assert.deepEqual([clock(545), spokenTime(540), spokenTime(870)], ['09:05', '9h', '14h30']);
});

test('título montado, trocado de tipo e passado para outro corretor', () => {
  const property = { title: 'Residencial Aurora - 2 dormitórios R$ 300.000', propertyType: 'Apartamento', neighborhood: 'Centro' };
  assert.equal(propertyPlace(property), 'Residencial Aurora');
  assert.equal(propertyPlace({ title: 'Casa boa', propertyType: 'Casa', neighborhood: 'Vila Miranda' }), 'Vila Miranda');
  assert.equal(autoTitle({ eventType: 'visita', clientName: 'Ana', brokerName: 'Bia' }, property), 'Visita - Residencial Aurora - Ana - (Bia)');
  assert.equal(autoTitle({ eventType: 'folga', brokerName: 'Bia' }), 'Folga Bia');
  assert.equal(autoTitle({ eventType: 'outro' }), null);
  assert.equal(swapTitleType('Visita - Alfa', 'captacao'), 'Captação - Alfa');
  assert.equal(swapTitleType('Reunião', 'captacao'), 'Reunião');
  assert.equal(retitleBroker('Visita - Alfa - Ana - (Bia)', 'Bia', 'Davi'), 'Visita - Alfa - Ana - (Davi)');
  assert.equal(retitleBroker('Visita - Alfa - Ana - (Bia)', 'Bia', ''), 'Visita - Alfa - Ana');
  assert.equal(retitleBroker('Visita - Alfa', '', 'Davi'), 'Visita - Alfa - (Davi)');
  assert.equal(retitleBroker('Reunião com o banco', '', 'Davi'), 'Reunião com o banco', 'Escrito à mão: não mexe');
  assert.equal(retitleBroker('Folga Bia', 'Bia', 'Davi'), 'Folga Davi');
});

test('o compromisso em duas linhas: lugar e pessoa, sem repetir tipo nem corretor', () => {
  assert.deepEqual(eventHeadline(visit(DAY, 10, 11)), { main: 'Alfa', detail: 'Ana' });
  assert.deepEqual(eventHeadline({ title: 'Visita - Beta - Bruno - (Davi)' }), { main: 'Beta', detail: 'Bruno' }, 'Compromisso antigo, só com título');
  assert.deepEqual(eventHeadline({ title: 'Engenharia - SALERNO' }), { main: 'SALERNO', detail: '' });
  assert.deepEqual(eventHeadline({ title: 'Visita Ana' }), { main: 'Ana', detail: '' }, 'O nome não aparece duas vezes');
  assert.deepEqual(eventHeadline({ title: 'Folga Davi' }), { main: 'Folga Davi', detail: '' });
  assert.deepEqual(eventHeadline({ title: 'visita' }), { main: 'Visita', detail: '' });
  assert.deepEqual(titlePeople({ title: 'Engenharia - Gama' }), { clientName: '', brokerName: '' });
});

test('remarcar mantém a duração e tudo que já estava no compromisso', () => {
  const event = visit(DAY, 10, 11.5, { propertyId: 7, description: 'Levar a chave' });
  const moved = movedPayload(event, { day: '2026-12-05', minutes: 14 * 60 });
  assert.deepEqual([new Date(moved.start), new Date(moved.end)], [atMinutes('2026-12-05', 840), atMinutes('2026-12-05', 930)]);
  assert.deepEqual([moved.title, moved.propertyId, moved.description, moved.location, moved.clientName, moved.brokerName, moved.allDay], [event.title, 7, 'Levar a chave', 'Rua A, 10', 'Ana', 'Bia', false]);
  assert.deepEqual(new Date(movedPayload(event, { day: '2026-12-05' }).start), atMinutes('2026-12-05', 600), 'Outro dia, mesmo horário');
  assert.equal(movedPayload(event, { day: DAY, minutes: 600 }), null, 'Solto no mesmo lugar: nada a gravar');
  assert.equal(movedPayload(event, { broker: 'bia' }), null, 'Mesma pessoa, escrita de outro jeito');
  const passed = movedPayload(event, { broker: 'Davi' });
  assert.deepEqual([passed.brokerName, passed.title, passed.start], ['Davi', 'Visita - Alfa - Ana - (Davi)', event.start.dateTime]);
  const off = dayOff('2026-12-06', '2026-12-08', 'Bia');
  assert.deepEqual([movedPayload(off, { day: '2026-12-13' }).start, movedPayload(off, { day: '2026-12-13' }).end], ['2026-12-13', '2026-12-15'], 'Folga de dois dias continua com dois');
  const shown = withPayload(event, moved);
  assert.deepEqual([eventStart(shown), eventEnd(shown), shown.id], [atMinutes('2026-12-05', 840), atMinutes('2026-12-05', 930), event.id]);
  assert.equal(placeInTime(moved), 'sábado, 5 dez, às 14:00');
  assert.equal(placeInTime(passed, 'Davi'), 'quinta, 3 dez, às 10:00, com Davi');
});

test('a rua vai das 8h às 21h e cresce quando precisa', () => {
  assert.deepEqual(timelineRange([], [DAY]), { start: 480, end: 1260 });
  assert.equal(hoursOf({ start: 480, end: 1260 }).length, 13);
  assert.deepEqual(timelineRange([visit(DAY, 7.5, 9)], [DAY]), { start: 420, end: 1260 });
  assert.deepEqual(timelineRange([visit(DAY, 20, 20.5)], [DAY]), { start: 480, end: 1320 }, 'O último cartão tem lugar para o texto');
  assert.deepEqual(timelineRange([visit(DAY, 23, 24)], [DAY]), { start: 480, end: 1440 });
  assert.deepEqual(timelineRange([visit('2026-12-20', 6, 7)], [DAY]), { start: 480, end: 1260 }, 'Fora do período não conta');
});

test('posição na rua: duração exata, espaço até o próximo e outra faixa quando se cruzam', () => {
  const range = { start: 480, end: 1260 };
  const first = visit(DAY, 9, 10);
  const next = visit(DAY, 12, 13);
  const crossing = visit(DAY, 9.5, 11);
  const { lanes, items } = layoutStreet([next, crossing, first, dayOff(DAY, '2026-12-04', 'Bia'), visit('2026-12-04', 9, 10)], DAY, range);
  assert.equal(lanes, 2);
  const at = event => items.find(item => item.event === event);
  assert.equal(items.length, 3, 'Dia inteiro e outros dias ficam de fora');
  assert.deepEqual([at(first).lane, at(crossing).lane, at(next).lane], [0, 1, 0]);
  assert.equal(at(first).left, share(540, range));
  assert.ok(Math.abs(at(first).span - 100 / 13) < 1e-9);
  assert.ok(Math.abs(at(first).room - 300 / 13) < 1e-9, 'Pode crescer até as 12h');
  assert.ok(Math.abs(at(next).room - 900 / 13) < 1e-9, 'O último vai até o fim da rua');
  assert.equal(layoutStreet([], DAY, range).lanes, 1);
  // Um logo depois do outro: 30 minutos não dão para o cartão, então o segundo desce.
  assert.equal(layoutStreet([visit(DAY, 9, 9.5), visit(DAY, 9.5, 10)], DAY, range).lanes, 2);
  assert.equal(layoutStreet([visit(DAY, 9, 10.5), visit(DAY, 10.5, 12)], DAY, range).lanes, 1);
});

test('soltar encaixa de 15 em 15 minutos, sem sair da rua', () => {
  const range = { start: 480, end: 1260 };
  assert.equal(snapMinutes(608, range), 615);
  assert.equal(snapMinutes(100, range), 480);
  assert.equal(snapMinutes(2000, range), 1230);
  assert.equal(snapMinutes(620, range, 30), 630);
});

test('horários livres respeitam 1h30 entre inícios, folga e o relógio', () => {
  const events = [visit(DAY, 14, 15.5)];
  const free = freeStarts({ day: DAY, events, broker: 'Bia', now: long }).map(slot => slot.minutes);
  assert.deepEqual([free[0], free.at(-1)], [540, 1110], 'Das 9h até caber uma visita que termina às 20h');
  assert.ok(free.includes(750) && !free.includes(780) && !free.includes(870) && free.includes(930), '12h30 dá, 13h não; volta às 15h30');
  assert.ok(freeStarts({ day: DAY, events, broker: 'Davi', now: long }).some(slot => slot.minutes === 840), 'Compromisso da Bia não prende o Davi');
  assert.deepEqual(freeStarts({ day: DAY, events: [dayOff('2026-12-02', '2026-12-04', 'Bia')], broker: 'Bia', now: long }), [], 'De folga');
  assert.ok(freeStarts({ day: DAY, events, broker: 'Bia', now: long, ignoreId: events[0].id }).some(slot => slot.minutes === 840), 'Ao remarcar, o próprio compromisso não atrapalha');
  assert.equal(freeStarts({ day: DAY, events: [], broker: 'Bia', now: new Date(2026, 11, 3, 15, 10) })[0].minutes, 930, 'Hoje, só daqui para a frente');
  assert.deepEqual(freeStarts({ day: DAY, events: [], broker: 'Bia', period: 'morning', now: long }).map(slot => slot.minutes), [540, 570, 600, 630, 660, 690]);
});

test('sem corretor escolhido, basta um da equipe estar livre', () => {
  const events = [visit(DAY, 14, 15.5), dayOff(DAY, '2026-12-04', 'Caio')];
  const at14 = freeStarts({ day: DAY, events, team: ['Bia', 'Caio', 'Davi'], now: long }).find(slot => slot.minutes === 840);
  assert.deepEqual(at14.people, ['Davi']);
  assert.equal(freeStarts({ day: DAY, events, team: ['Bia', 'Caio'], now: long }).some(slot => slot.minutes === 840), false);
  assert.equal(freeStarts({ day: DAY, events, now: long }).some(slot => slot.minutes === 840), false, 'Sem equipe cadastrada, vale a agenda toda');
});

test('horários em mensagem: intervalos livres ou só os escolhidos', () => {
  const days = freeDays({ from: DAY, count: 2, events: [visit(DAY, 14, 15.5), dayOff('2026-12-04', '2026-12-05', 'Bia')], broker: 'Bia', now: long });
  assert.deepEqual(mainStarts(days[0].starts).map(slot => clock(slot.minutes)), ['09:00', '10:00', '11:00', '12:00', '15:30', '16:00', '17:00', '18:00']);
  assert.equal(slotsMessage(days), 'Tenho estes horários para a visita:\n▪️ Quinta-feira, 3 de dezembro: das 9h às 14h ou das 15h30 às 20h\nQual fica melhor para você?');
  assert.match(slotsMessage(days, new Set([`${DAY}|600`, `${DAY}|930`])), /3 de dezembro: 10h ou 15h30\n/);
  assert.equal(slotsMessage([{ day: DAY, starts: [], windows: [] }]), '');
});

test('sugestão de início nunca no passado', () => {
  assert.deepEqual(suggestedStart(null, new Date(2026, 11, 2, 14, 20)), { day: '2026-12-02', minutes: 900 });
  assert.deepEqual(suggestedStart(null, new Date(2026, 11, 2, 7, 10)), { day: '2026-12-02', minutes: 540 });
  assert.deepEqual(suggestedStart(null, new Date(2026, 11, 2, 22, 30)), { day: '2026-12-03', minutes: 540 });
  assert.deepEqual(suggestedStart('2026-12-10', new Date(2026, 11, 2, 22, 30)), { day: '2026-12-10', minutes: 540 });
});

test('percurso no Maps com as paradas na ordem', () => {
  const stops = [visit(DAY, 14, 15, { location: 'Rua C, 3' }), visit(DAY, 9, 10), visit(DAY, 10.5, 11), visit(DAY, 16, 17, { location: '' })];
  const url = new URL(routeUrl(stops));
  assert.equal(url.pathname, '/maps/dir/');
  assert.equal(url.searchParams.get('destination'), 'Rua C, 3');
  assert.equal(url.searchParams.get('waypoints'), 'Rua A, 10', 'Duas visitas seguidas no mesmo lugar contam uma parada');
  assert.match(routeUrl([stops[1]]), /maps\/search/);
  assert.equal(routeUrl([stops[3]]), '');
  const many = Array.from({ length: 12 }, (_, index) => visit(DAY, 8 + index, 9 + index, { location: `Rua ${index}` }));
  assert.equal(new URL(routeUrl(many)).searchParams.get('waypoints').split('|').length, 9);
});

test('mensagens de um compromisso e do dia', () => {
  assert.equal(eventMessage({ title: 'Visita', date: DAY, startTime: '10:00', endTime: '11:30', location: 'Rua A', sourceUrl: 'https://x.y' }),
    '📅 *Visita*\n🗓️ quinta-feira, 03 de dezembro de 2026\n⏰ 10:00 às 11:30\n📍 Rua A\n🌐 Link do imóvel: https://x.y');
  const text = dayMessage(DAY, [visit(DAY, 14, 15), visit(DAY, 9, 10, { title: 'Reunião', clientName: '', eventType: 'outro', location: '' }), dayOff(DAY, '2026-12-04', 'Davi')], { route: 'https://maps' });
  assert.equal(text, '📅 *Quinta-feira, 3 de dezembro*\n\n▪️ Folga Davi\n\n⏰ *09:00 às 10:00*\nReunião (Bia)\n\n⏰ *14:00 às 15:00*\nVisita: Alfa, Ana (Bia)\n📍 Rua A, 10\n\n🗺️ Percurso: https://maps');
  assert.match(dayMessage(DAY, [visit(DAY, 14, 15)], { broker: 'Bia' }), /^📅 \*Quinta-feira, 3 de dezembro: agenda de Bia\*[\s\S]*Visita: Alfa, Ana\n/, 'Para uma pessoa só, o nome dela não se repete');
});

test('título escrito à mão acompanha cliente, corretor e imóvel', () => {
  const written = { title: 'Visita - Vila Miranda - Tiago - (Bia Souza)', clientName: 'Tiago', brokerName: 'Bia Souza', place: 'João Aranha' };
  const follow = changes => followTitle(written, { ...written, ...changes });
  assert.equal(follow({}), written.title);
  assert.equal(follow({ clientName: 'Tiago Reis' }), 'Visita - Vila Miranda - Tiago Reis - (Bia Souza)');
  assert.equal(follow({ clientName: '' }), 'Visita - Vila Miranda - (Bia Souza)');
  assert.equal(follow({ brokerName: 'Davi' }), 'Visita - Vila Miranda - Tiago - (Davi)');
  assert.equal(follow({ place: 'Jardim Alfa' }), written.title, 'O imóvel antigo não está no título: nada a trocar');
  assert.equal(followTitle({ ...written, place: 'vila miranda' }, { ...written, place: 'Jardim Alfa' }), 'Visita - Jardim Alfa - Tiago - (Bia Souza)');
  const free = { title: 'Entregar as chaves do Tiago', clientName: 'Tiago', brokerName: '', place: '' };
  assert.equal(followTitle(free, { ...free, clientName: 'Ana' }), free.title, 'Frase livre fica como foi escrita');
});

test('quanto falta para o próximo', () => {
  const now = new Date(2026, 11, 3, 9, 0);
  assert.equal(startsIn(visit(DAY, 9.5, 10), now), 'Em 30 min');
  assert.equal(startsIn(visit(DAY, 11 + 1 / 6, 12), now), 'Em 2h10');
  assert.equal(startsIn(visit(DAY, 8, 10), now), 'Agora, até 10:00');
  assert.equal(startsIn(visit(DAY, 18, 19), now), 'Hoje às 18:00');
  assert.equal(startsIn(visit('2026-12-04', 9, 10), now), 'Amanhã às 09:00');
  assert.equal(startsIn(visit('2026-12-09', 9, 10), now), 'Qua, 9 dez às 09:00');
});

test('busca sem acento e com o imóvel ligado ao compromisso', () => {
  const events = [visit(DAY, 9, 10, { title: 'Captação - Jardim Itália' }), visit(DAY, 11, 12, { propertyId: 3 })];
  assert.deepEqual(searchEvents(events, 'captacao italia'), [events[0]]);
  assert.deepEqual(searchEvents(events, 'ca0484', event => (event.propertyId === 3 ? { code: 'CA0484' } : null)), [events[1]]);
  assert.deepEqual(searchEvents(events, '  '), []);
  assert.equal(occursOn(dayOff('2026-12-02', '2026-12-04', 'Bia'), '2026-12-04'), false);
});

test('mês por extenso, mais curto no celular', () => {
  assert.equal(monthTitle(DAY), 'Dezembro de 2026');
  assert.equal(monthTitle(DAY, true), 'Dezembro 2026');
});

test('pôr do sol em Sumaré', () => {
  const near = (key, hours, minutes) => assert.ok(Math.abs(sunsetMinutes(key) - (hours * 60 + minutes)) <= 4, `${key}: ${clock(sunsetMinutes(key))}`);
  near('2026-12-31', 18, 57);
  near('2026-06-21', 17, 31);
  assert.equal(dateKey(atMinutes('2026-12-31', 1500)), '2027-01-01');
});
