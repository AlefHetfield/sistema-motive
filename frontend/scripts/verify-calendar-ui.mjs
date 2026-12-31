import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

// A agenda real fica no Google: este teste usa só compromissos de exemplo numa API falsa.
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:5173/agenda', pretendToBeVisual: true });
const RealDate = Date;
let now = new RealDate(2026, 11, 2, 22, 30).getTime();
class FakeDate extends RealDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
}
const setNow = (hours, minutes = 0, day = 2) => { now = new RealDate(2026, 11, day, hours, minutes).getTime(); };

const descriptors = new Map();
const globals = {
  window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
  HTMLElement: dom.window.HTMLElement, Node: dom.window.Node, Event: dom.window.Event,
  requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
  cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
  IS_REACT_ACT_ENVIRONMENT: true, Date: FakeDate,
  fetch: () => { throw Error('Nenhuma API real é permitida neste teste'); },
};
for (const [name, value] of Object.entries(globals)) {
  descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}

const iso = (year, month, day, hours, minutes = 0) => new RealDate(year, month - 1, day, hours, minutes).toISOString();
const timed = (id, title, start, minutes = 90) => ({ id, title, location: `Rua ${id}, 10`, start: { dateTime: start }, end: { dateTime: new RealDate(RealDate.parse(start) + minutes * 60000).toISOString() } });
const allDay = (id, title, start, end) => ({ id, title, start: { date: start }, end: { date: end } });
const database = [
  timed('p1', 'Visita - Passado - Cliente P - (Corretor)', iso(2026, 12, 1, 10)),
  allDay('f0', 'Folga Equipe', '2026-12-01', '2026-12-03'),
  timed('t1', 'Engenharia - Hoje cedo', iso(2026, 12, 2, 9, 30)),
  timed('a1', 'Visita - Alfa - Cliente A - (Corretor)', iso(2026, 12, 3, 9)),
  timed('a2', 'Visita - Beta - Cliente B - (Corretor)', iso(2026, 12, 3, 11)),
  timed('a3', 'Engenharia - Gama', iso(2026, 12, 3, 16)),
  timed('a4', 'Visita - Delta - Cliente D - (Corretor)', iso(2026, 12, 3, 17)),
  timed('a5', 'Captação - Épsilon', iso(2026, 12, 4, 10)),
  timed('a6', 'Visita - Zeta - Cliente Z - (Corretor)', iso(2026, 12, 5, 8, 30)),
  allDay('f1', 'Folga Equipe', '2026-12-06', '2026-12-08'),
  timed('a7', 'Visita - Eta - Cliente E - (Corretor)', iso(2026, 12, 9, 10)),
  timed('j1', 'Visita - Janeiro - Cliente J - (Corretor)', iso(2027, 1, 5, 10)),
  allDay('f2', 'Folga Equipe', '2027-02-01', '2027-02-03'),
];
const startOf = event => event.start.dateTime ? new RealDate(event.start.dateTime) : new RealDate(`${event.start.date}T00:00`);
const endOf = event => event.end.dateTime ? new RealDate(event.end.dateTime) : new RealDate(`${event.end.date}T00:00`);
const requests = [];
const writes = [];
const payloads = [];
globalThis.__calendarApi = {
  list(timeMin, timeMax) {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    requests.push({ timeMin, timeMax, done: false, resolve: () => resolve({ events: structuredClone(database.filter(event => endOf(event) > new RealDate(timeMin) && startOf(event) < new RealDate(timeMax))) }) });
    return promise;
  },
  // Gravações acontecem só nesta lista de exemplo; o que o formulário envia fica em "payloads".
  write(name, id, payload) {
    writes.push(`${name}:${id}`);
    if (payload) payloads.push(payload);
    if (name === 'delete') {
      database.splice(database.findIndex(event => event.id === id), 1);
      return Promise.resolve({});
    }
    const saved = {
      id, title: payload.title, location: payload.location, description: payload.description,
      eventType: payload.eventType, clientName: payload.clientName, brokerName: payload.brokerName, propertyId: payload.propertyId,
      start: payload.allDay ? { date: payload.start } : { dateTime: payload.start },
      end: payload.allDay ? { date: payload.end } : { dateTime: payload.end },
    };
    const index = database.findIndex(event => event.id === id);
    if (index >= 0) database[index] = saved;
    else database.push(saved);
    return Promise.resolve(structuredClone(saved));
  },
};
globalThis.__calendarMobile = false;

const frontend = fileURLToPath(new URL('../', import.meta.url));
const bundlePath = fileURLToPath(new URL(`../.verify-calendar-ui-${randomUUID()}.mjs`, import.meta.url));
let root;
try {
  const output = await build({
    absWorkingDir: frontend, entryPoints: ['src/pages/Calendar.jsx'], bundle: true, write: false,
    platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic',
    plugins: [{ name: 'calendar-fixtures', setup(builder) {
      builder.onResolve({ filter: /^react(?:\/.*)?$/ }, args => ({ path: args.path, external: true }));
      builder.onResolve({ filter: /(?:\/services\/api|\/FancySelect|\/useMobileLayout)$|^react-router-dom$|^sonner$/ }, args => ({ path: args.path, namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => {
        if (path === 'react-router-dom') return { contents: 'import React from "react";export const useSearchParams=()=>[new URLSearchParams(),()=>{}];export const Link=({to,children,...props})=>React.createElement("a",{href:to,...props},children);' };
        if (path === 'sonner') return { contents: 'export const toast={error(){},success(){}};' };
        if (path.endsWith('/useMobileLayout')) return { contents: 'export default()=>globalThis.__calendarMobile;' };
        if (path.endsWith('/services/api')) return { contents: [
          'export const fetchCalendarBrokers=async()=>["Bia Souza","Diego"];',
          'export const fetchCalendarStatus=async()=>({configured:true});',
          'export const fetchProperties=async()=>[];',
          'export const fetchCalendarEvents=(min,max)=>globalThis.__calendarApi.list(min,max);',
          'export const fetchPropertySitePreview=async()=>({});',
          'export const propertyDriveImageUrl=()=>"";',
          'export const createCalendarEvent=payload=>globalThis.__calendarApi.write("create","novo",payload);',
          'export const updateCalendarEvent=(id,payload)=>globalThis.__calendarApi.write("update",id,payload);',
          'export const deleteCalendarEvent=id=>globalThis.__calendarApi.write("delete",id);',
        ].join('') };
        return { contents: 'import React from "react";export default function Select({options=[],value,onChange,ariaLabel}){return React.createElement("select",{value,onChange:event=>onChange(event.target.value),"aria-label":ariaLabel},options.map(item=>React.createElement("option",{key:item.value,value:item.value},item.label)));}' };
      });
    } }],
  });
  await writeFile(bundlePath, output.outputFiles[0].text);
  const { default: CalendarPage } = await import(pathToFileURL(bundlePath).href);
  const { createRoot } = await import('react-dom/client');

  const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
  const resolvePending = async () => {
    for (const request of requests.filter(item => !item.done)) { request.done = true; request.resolve(); }
    await settle();
  };
  const pending = () => requests.filter(item => !item.done);
  const click = async element => {
    assert.ok(element, 'Controle esperado presente');
    await act(async () => element.click());
    await settle();
  };
  const choose = async (select, value) => {
    await act(async () => {
      select.value = value;
      select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    });
    await settle();
  };
  const byLabel = label => document.querySelector(`[aria-label="${label}"]`);
  const button = text => [...document.querySelectorAll('button')].find(item => item.textContent.trim() === text);
  const section = () => document.querySelector('[data-agenda]');
  const aside = () => document.querySelector('aside');
  const chips = () => [...section().querySelectorAll('button[title]')].filter(item => !item.closest('header, aside, [role="dialog"]') && !item.closest('[aria-label="Filtros da agenda"]'));
  const chip = text => chips().find(item => item.title.includes(text));
  const title = () => section().querySelector('header h3').textContent;
  const count = () => section().querySelector('[data-period-count]').textContent;
  const overlay = () => [...section().querySelectorAll('[role="status"]')].find(item => /Carregando agenda/.test(item.textContent));
  const cells = () => section().querySelectorAll('[data-day]');
  const cell = key => section().querySelector(`[data-day="${key}"]`);
  const modal = () => document.querySelector('form[role="dialog"]');
  const details = () => document.querySelector('[data-event-details]');
  const filter = label => section().querySelector(`[aria-label="Filtros da agenda"] button[title$="${label}"]`);
  const brokerButton = () => section().querySelector('[aria-label^="Filtrar por corretor"]');
  const brokerChoices = () => [...section().querySelectorAll('[aria-label="Corretores"] [role="option"]')];
  const weekScroll = () => section().querySelector('[data-week-scroll]');
  const modalSchedule = () => {
    const form = modal();
    assert.ok(form, 'Formulário aberto');
    return [form.querySelector('[aria-haspopup="dialog"]'), ...form.querySelectorAll('[aria-haspopup="listbox"]')].map(item => item.textContent.trim()).join(' | ');
  };
  const closeModal = () => click([...modal().querySelectorAll('button')].find(item => item.textContent.trim() === 'Cancelar'));
  const typeInto = async (input, value) => {
    assert.ok(input, 'Campo esperado presente');
    const prototype = input.tagName === 'TEXTAREA' ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype;
    await act(async () => {
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value);
      input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    });
    await settle();
  };
  const modalButton = text => [...modal().querySelectorAll('button')].find(item => item.textContent.trim() === text);
  const typeButton = label => [...modal().querySelectorAll('[aria-label="Tipo do compromisso"] button')].find(item => item.textContent.trim() === label);
  const pressedType = () => modal().querySelector('[aria-label="Tipo do compromisso"] button[aria-pressed="true"]')?.textContent.trim();
  const preview = () => modal().querySelector('[data-title-preview] strong')?.textContent;
  const fieldByPlaceholder = text => modal().querySelector(`[placeholder="${text}"]`);
  const fieldByLabel = text => [...modal().querySelectorAll('label')].find(item => item.firstElementChild?.textContent === text)?.querySelector('input, textarea') ?? null;
  const submitModal = async () => {
    await act(async () => modal().requestSubmit());
    await settle();
  };
  const noPluralHack = () => assert.doesNotMatch(document.body.textContent, /\(s\)/, 'Sem "(s)" nos textos');

  // ---------- Computador ----------
  // Sem escolha anterior abre na semana; a última escolha fica guardada.
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(React.createElement(CalendarPage)));
  await settle();
  assert.equal(title(), '29 nov – 5 dez 2026', 'Computador abre na semana de hoje');
  await click(button('Mês'));
  assert.equal(window.localStorage.getItem('motive-agenda-view'), 'month');
  await act(async () => root.unmount());
  requests.length = 0;
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(React.createElement(CalendarPage)));
  await settle();
  assert.equal(pending().length, 2, 'Busca do mês e busca própria dos próximos compromissos');
  assert.doesNotMatch(document.body.textContent, /Agenda da equipe no Google Agenda/, 'Linha repetida removida');
  assert.ok(section().querySelector('header [aria-label="Atualizar agenda"]'), 'Atualizar no cabeçalho do calendário');
  assert.ok([...section().querySelectorAll('header button')].some(item => item.textContent.trim() === 'Agendar'), 'Agendar no cabeçalho do calendário');
  assert.ok(overlay(), 'Carregando visível no primeiro carregamento');
  assert.equal(count(), 'Carregando…');
  assert.equal(chips().length, 0);
  await resolvePending();

  assert.equal(title(), 'Dezembro de 2026');
  assert.equal(overlay(), undefined, 'Carregando some quando os dados chegam');
  assert.equal(count(), '11 compromissos', 'Conta só os compromissos do mês do título');
  assert.equal(cells().length, 35, 'Dezembro de 2026 ocupa 5 semanas');
  assert.equal(chip('Janeiro'), undefined, 'Sem a sexta linha, 5 de janeiro fica fora da grade');
  assert.ok(button('+1 mais'), 'Quatro compromissos no dia: três visíveis e "+1 mais"');
  noPluralHack();
  // Mês leve: ponto colorido, hora e título, sem caixa.
  const past = chip('Passado');
  assert.match(past.className, /(^| )text-slate-500\b/, 'Passado em cinza legível');
  assert.match(past.querySelector('[data-broker-avatar]').className, /bg-evento-azul-50.*opacity-50/, 'Iniciais na cor do tipo, mais claras');
  assert.equal(chip('Alfa').querySelector('[data-broker-avatar]').textContent, 'CO', 'Mês mostra o corretor');
  assert.match(chip('Alfa').querySelector('[data-broker-avatar]').className, /bg-evento-azul-50.*ring-evento-azul-400/, 'Na cor do tipo');
  assert.equal(chip('Gama').querySelector('[data-broker-avatar]'), null);
  assert.match(chip('Gama').innerHTML, /bg-evento-ambar-500/, 'Sem corretor, o ponto da cor do tipo');
  assert.match(filter('visita').innerHTML, /bg-evento-azul-500/, 'Filtro e compromisso com a mesma cor');
  assert.doesNotMatch(chip('Alfa').className, /border-l-\[3px\]|bg-evento-azul-50\b|shadow/, 'Sem caixa, barra ou sombra no Mês');
  assert.equal(chip('Alfa').textContent, 'CO09:00Alfa - Cliente A', 'Na grade o título começa sem o tipo e o corretor fica nas iniciais');
  assert.match(chip('Alfa').title, /Visita - Alfa - Cliente A/, 'Título completo ao passar o mouse');
  assert.match(chip('Gama').textContent, /16:00Gama$/);
  const dayOffBand = cell('2026-12-06').querySelector('[data-all-day]');
  assert.ok(dayOffBand, 'Folga como faixa no topo do dia');
  assert.match(dayOffBand.className, /\bh-5\b/, 'Faixa fina');
  assert.ok(cell('2026-12-02').querySelector('[data-all-day]') && chip('Hoje cedo'), 'Dia com folga e compromisso mostra os dois');

  const upcomingText = aside().textContent;
  assert.match(upcomingText, /Próxima visita[\s\S]*Alfa[\s\S]*Hoje, 2 de dez[\s\S]*Folga Equipe[\s\S]*Amanhã, 3 de dez[\s\S]*Beta[\s\S]*Sexta-feira, 4 de dez[\s\S]*Sábado, 5 de dez[\s\S]*Zeta/, 'Próximo em destaque; os demais agrupados por dia, folga em andamento em Hoje');
  // Próximo compromisso em destaque, com quanto falta, Maps, WhatsApp e o corretor.
  const nextCard = () => aside().querySelector('[data-next-event]');
  assert.equal(nextCard().querySelector('[data-next-when]').textContent, 'Amanhã às 09:00');
  assert.equal(nextCard().querySelector('button[title]').firstElementChild.textContent, 'Alfa - Cliente A', 'Título sem o tipo (já no rótulo) e sem o "(Corretor)" (o avatar mostra)');
  assert.equal(nextCard().querySelector('[data-broker-avatar]').textContent, 'CO');
  assert.equal(nextCard().querySelector('a[target="_blank"]').href, 'https://www.google.com/maps/search/?api=1&query=Rua%20a1%2C%2010');
  assert.ok([...nextCard().querySelectorAll('button')].some(item => item.textContent.trim() === 'WhatsApp'));
  assert.equal((upcomingText.match(/Alfa/g) || []).length, 1, 'O destaque não se repete na lista');
  const betaRow = [...aside().querySelectorAll('button[title]')].find(item => item.title.includes('Beta'));
  assert.equal(betaRow.firstElementChild.textContent, '11:00', 'Linha leve: hora numa coluna à esquerda');
  assert.match(betaRow.textContent, /Beta - Cliente B(?!.*\(Corretor\))/, 'Título curto, sem o tipo e sem o corretor');
  assert.equal(betaRow.querySelector('[data-broker-avatar]').textContent, 'CO');
  assert.doesNotMatch(upcomingText, /Eta - Cliente E/, 'Só os 6 primeiros compromissos com horário');
  assert.equal(aside().querySelectorAll('[data-all-day]').length, 1, 'Folga depois do último compromisso fica de fora');

  // Horário sugerido nunca no passado.
  await click(button('Agendar'));
  assert.equal(modalSchedule(), 'Qui, 3 dez | 09:00 | 10:30', 'Depois das 19h sugere amanhã às 9h; data curta');
  await closeModal();
  setNow(14, 20);
  await click(button('Agendar'));
  assert.equal(modalSchedule(), 'Qua, 2 dez | 15:00 | 16:30', 'Durante o dia sugere a próxima hora cheia');
  await closeModal();
  setNow(7, 10);
  await click(button('Agendar'));
  assert.equal(modalSchedule(), 'Qua, 2 dez | 09:00 | 10:30', 'Cedo sugere 9h de hoje');
  await closeModal();
  setNow(22, 30);
  const emptySpace = byLabel('Agendar em Quinta-feira, 10 de dezembro');
  assert.equal(emptySpace.closest('[data-day]')?.dataset.day, '2026-12-10', 'O espaço vazio do dia é o botão de agendar');
  await click(emptySpace);
  assert.equal(modalSchedule(), 'Qui, 10 dez | 09:00 | 10:30', 'Dia escolhido na grade começa às 9h');
  await closeModal();

  // Resumo antes de editar.
  await click(chip('Alfa'));
  assert.ok(details(), 'Clicar abre o resumo');
  assert.equal(modal(), null, 'Sem formulário de edição');
  assert.equal(details().querySelector('h2').textContent, 'Visita - Alfa - Cliente A - (Corretor)');
  const summary = details().textContent;
  assert.match(summary, /Quinta-feira, 3 de dezembro[\s\S]*09:00 às 10:30/);
  assert.match(summary, /Cliente[\s\S]*Cliente A/);
  assert.match(summary, /Corretor[\s\S]*Corretor/);
  assert.equal(details().querySelector('a[target="_blank"]').href, 'https://www.google.com/maps/search/?api=1&query=Rua%20a1%2C%2010', 'Abrir no Maps com o endereço');
  await click([...details().querySelectorAll('button')].find(item => item.textContent.trim() === 'Editar'));
  assert.equal(details(), null);
  assert.equal(modal().querySelector('#event-modal-title').textContent, 'Editar compromisso', 'Editar leva ao formulário');
  assert.equal(pressedType(), 'Visita', 'Evento sem tipo gravado: o título decide');
  assert.equal(modalButton('Excluir'), undefined, 'Excluir fica só no resumo');
  await closeModal();
  await click(chip('Gama'));
  await click([...details().querySelectorAll('button')].find(item => item.textContent.trim() === 'Editar'));
  assert.equal(pressedType(), 'Engenharia');
  assert.equal(preview(), 'Engenharia - Gama', 'Título antigo mantido como está');
  assert.equal(fieldByLabel('Cliente').value, '', '"Engenharia - Gama": um trecho só é o local, não o cliente');
  await closeModal();

  await click(chip('Épsilon'));
  const detailButton = text => [...details().querySelectorAll('button')].find(item => item.textContent.trim() === text);
  await click(detailButton('Excluir'));
  assert.match(details().textContent, /Remover definitivamente/);
  await click(detailButton('Voltar'));
  assert.deepEqual(writes, [], 'Voltar não exclui');
  await click(detailButton('Excluir'));
  await click(detailButton('Confirmar'));
  assert.deepEqual(writes, ['delete:a5'], 'Excluir pelo resumo');
  assert.equal(details(), null);
  assert.equal(chip('Épsilon'), undefined, 'Some da grade');
  assert.equal(count(), '10 compromissos');
  assert.doesNotMatch(aside().textContent, /Épsilon/, 'Some dos próximos compromissos');
  assert.match(aside().textContent, /Eta - Cliente E/, 'O próximo da fila entra na lista');
  assert.equal(aside().querySelectorAll('[data-all-day]').length, 2, 'E a folga antes dele também');

  await click(button('+1 mais'));
  assert.equal(document.getElementById('day-events-title').textContent, 'Quinta-feira, 3 de dezembro');
  await click(document.querySelector('section[role="dialog"] [aria-label="Fechar"]'));

  // Legenda como filtro por tipo e filtro por corretor.
  const visitFilter = filter('visita');
  assert.equal(visitFilter.getAttribute('aria-pressed'), 'false', 'Nenhum tipo escolhido: mostra todos');
  await click(visitFilter);
  assert.equal(filter('visita').getAttribute('aria-pressed'), 'true');
  assert.ok(chip('Alfa'), 'Clicar em Visita mostra só visitas');
  assert.equal(chip('Gama'), undefined);
  assert.equal(count(), '6 de 10 compromissos');
  assert.doesNotMatch(aside().textContent, /Gama/, 'Próximos também seguem o filtro');
  await click(filter('engenharia'));
  assert.ok(chip('Alfa') && chip('Gama'), 'Dois tipos somam');
  assert.equal(count(), '8 de 10 compromissos');
  await click(filter('engenharia'));
  await click(filter('visita'));
  await click(brokerButton());
  assert.deepEqual(brokerChoices().map(option => option.lastElementChild.textContent || option.children[1].textContent), ['Todos os corretores', 'Corretor', 'Equipe'], 'Corretores encontrados nos compromissos');
  assert.equal(document.activeElement, brokerChoices()[0], 'Abre com o foco na opção atual');
  await act(async () => document.activeElement.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })));
  assert.equal(document.activeElement, brokerChoices()[1], 'As setas andam pela lista');
  await click(brokerChoices()[1]);
  assert.equal(brokerChoices().length, 0, 'Fecha ao escolher');
  assert.equal(brokerButton().getAttribute('aria-label'), 'Filtrar por corretor: Corretor');
  assert.equal(count(), '6 de 10 compromissos');
  assert.equal(chip('Gama'), undefined, 'Sem corretor, fica de fora');
  assert.equal(cell('2026-12-06').querySelector('[data-all-day]'), null);
  await click(button('Limpar filtros'));
  assert.equal(count(), '10 compromissos');
  assert.equal(brokerButton().getAttribute('aria-label'), 'Filtrar por corretor: todos');
  assert.equal(button('Limpar filtros'), undefined);

  // Trocar de mês não mostra dados do mês anterior; voltar é instantâneo.
  const requestsBefore = requests.length;
  await click(byLabel('Próximo mês'));
  assert.equal(title(), 'Janeiro de 2027');
  assert.ok(overlay(), 'Carregando ao trocar de mês');
  assert.equal(count(), 'Carregando…');
  assert.equal(chips().length, 0, 'Nada do mês anterior enquanto carrega');
  assert.match(aside().textContent, /Alfa/, 'Próximos compromissos não dependem do mês exibido');
  assert.equal(requests.length, requestsBefore + 1, 'Só o novo mês é buscado');
  await resolvePending();
  assert.equal(count(), '1 compromisso', 'Singular');
  assert.equal(cells().length, 42, 'Janeiro de 2027 ocupa 6 semanas');
  await click(byLabel('Mês anterior'));
  assert.equal(overlay(), undefined, 'Mês já visto aparece na hora');
  assert.ok(chip('Alfa'));
  assert.equal(count(), '10 compromissos');
  assert.equal(pending().length, 1, 'E é atualizado por trás');
  await resolvePending();
  assert.equal(count(), '10 compromissos');

  // Mês e semana mostram a mesma época.
  await click(byLabel('Próximo mês'));
  await click(button('Semana'));
  assert.equal(title(), '27 dez 2026 – 2 jan 2027', 'De janeiro, a semana abre em janeiro');
  await click(byLabel('Próxima semana'));
  await click(button('Mês'));
  assert.equal(title(), 'Janeiro de 2027');
  await click(byLabel('Mês anterior'));
  await resolvePending();

  // Semana: lado a lado, texto maior e rolagem até a hora certa.
  await click(button('Semana'));
  assert.equal(title(), '29 nov – 5 dez 2026');
  await resolvePending();
  assert.equal(count(), '8 compromissos');
  assert.equal(chip('Gama').dataset.columns, '2', '16:00 e 17:00 se cruzam e dividem a largura');
  assert.equal(chip('Gama').dataset.column, '0');
  assert.equal(chip('Delta').dataset.column, '1');
  assert.equal(chip('Delta').style.left, 'calc(25% + 2px)', 'Começa 1h depois: cascata com deslocamento curto');
  assert.equal(chip('Delta').style.width, 'calc(75% - 4px)', 'O título cabe sem quebrar a palavra');
  assert.equal(chip('Alfa').dataset.columns, '1', 'Sem cruzamento, largura inteira');
  assert.match(chip('Gama').innerHTML, /text-xs/, 'Título em 12px');
  assert.match(chip('Alfa').className, /border-l-\[3px\].*border-l-evento-azul-500.*bg-evento-azul-50/, 'Semana: fundo claro e barra fina da cor do tipo');
  assert.doesNotMatch(chip('Alfa').className, /(?:^|\s)border(?:\s|$)|shadow|ring-amber/, 'Sem borda em volta, sombra ou contorno amarelo');
  assert.ok(chip('Gama').hasAttribute('data-conflict') && chip('Gama').querySelector('svg'), '16:00 e 17:00: ícone de horário próximo');
  assert.match(chip('Gama').title, /Menos de 1h30 de outro compromisso/);
  assert.equal(chip('Alfa').hasAttribute('data-conflict'), false, 'Sem vizinho próximo, sem ícone');
  assert.equal(chip('Alfa').querySelector('[data-broker-avatar]').textContent, 'CO', 'Corretor nas iniciais');
  assert.equal(chip('Alfa').querySelector('.text-xs').textContent, 'Alfa - Cliente A', 'Com o avatar, o "(Corretor)" sai do título');
  assert.ok(chip('Delta').querySelector('[data-broker-avatar]'), 'Cascata larga (75%) também mostra o avatar');
  assert.equal(chip('Gama').querySelector('.text-xs').textContent, 'Gama', 'Na semana o título também começa sem o tipo');
  assert.equal(weekScroll().scrollTop, 704, 'Semana de hoje: abre no primeiro compromisso, até 5 horas antes de agora (17:00)');
  const hourLabels = [...weekScroll().querySelector('[data-week-hours]').querySelectorAll('span')].map(item => item.textContent);
  assert.equal(hourLabels[0], '06:00');
  assert.equal(hourLabels.at(-1), '23:00');
  await click(byLabel('Próxima semana'));
  assert.equal(title(), '6 – 12 dez 2026');
  assert.equal(weekScroll().scrollTop, 128, 'Enquanto carrega, 08:00');
  await resolvePending();
  assert.equal(weekScroll().scrollTop, 224, 'Com os compromissos, meia hora antes do primeiro (10:00)');
  assert.equal(count(), '2 compromissos');
  const weekBand = chip('Folga');
  assert.ok(weekBand.hasAttribute('data-all-day'), 'Folga como faixa na linha de dia inteiro');
  assert.match(weekBand.className, /bg-evento-roxo-50/);

  // Atualizar o mesmo período mantém os compromissos na tela.
  await click(byLabel('Atualizar agenda'));
  assert.equal(pending().length, 2, 'Atualiza o período e os próximos compromissos');
  assert.ok(chip('Eta'), 'Compromissos continuam visíveis durante a atualização');
  assert.equal(overlay(), undefined);
  await resolvePending();
  noPluralHack();

  // Ao voltar para a tela, atualiza sozinha; com um compromisso aberto, espera.
  now += 31000;
  await act(async () => window.dispatchEvent(new dom.window.Event('focus')));
  await settle();
  assert.equal(pending().length, 2, 'Voltar para a tela atualiza período e próximos');
  assert.equal(overlay(), undefined, 'Sem aviso de carregamento');
  await resolvePending();
  await act(async () => window.dispatchEvent(new dom.window.Event('focus')));
  assert.equal(pending().length, 0, 'Sem repetir em menos de 30 segundos');
  now += 31000;
  await click(chip('Eta'));
  await act(async () => window.dispatchEvent(new dom.window.Event('focus')));
  assert.equal(pending().length, 0, 'Com o resumo aberto, espera');
  await click(details().querySelector('[aria-label="Fechar"]'));
  setNow(22, 30);

  // Formulário: tipo em botões e campos de cada tipo. Grava só na lista de exemplo.
  await click(chip('Eta'));
  await click([...details().querySelectorAll('button')].find(item => item.textContent.trim() === 'Editar'));
  assert.equal(pressedType(), 'Visita');
  assert.equal(fieldByLabel('Cliente').value, 'Cliente E');
  assert.equal(preview(), 'Visita - Eta - Cliente E - (Corretor)', 'Título antigo preservado');
  await click(typeButton('Captação'));
  assert.equal(pressedType(), 'Captação');
  assert.equal(preview(), 'Captação - Eta - Cliente E - (Corretor)', 'Título escrito à mão: troca só a palavra do tipo');
  assert.ok(fieldByLabel('Proprietário'), 'Captação pede o proprietário');
  await submitModal();
  assert.deepEqual(writes.slice(-1), ['update:a7']);
  assert.equal(payloads.at(-1).eventType, 'captacao');
  assert.equal(payloads.at(-1).title, 'Captação - Eta - Cliente E - (Corretor)');
  assert.equal(payloads.at(-1).clientName, 'Cliente E');
  assert.equal(modal(), null, 'Fecha ao salvar');
  assert.match(chip('Eta').className, /\bbg-evento-verde-50\b/, 'Cor de captação pelo tipo gravado');

  await click(button('Agendar'));
  assert.equal(modal().querySelector('#event-modal-title').textContent, 'Novo compromisso');
  assert.equal(pressedType(), 'Visita', 'Começa como visita');
  assert.equal(modal().querySelector('#event-more-options'), null, 'Título e observações recolhidos');
  assert.ok(modal().querySelector('[aria-label="Imóvel do compromisso"]'));
  await typeInto(fieldByLabel('Cliente'), 'Ana');
  const brokerField = label => modal().querySelector(`select[aria-label="${label}"]`);
  assert.deepEqual([...brokerField('Corretor responsável').options].map(option => option.textContent), ['Não informado', 'Bia Souza', 'Corretor', 'Diego', 'Equipe', 'Outro nome…'], 'Equipe e nomes já usados');
  await choose(brokerField('Corretor responsável'), 'Diego');
  assert.equal(preview(), 'Visita - Ana - (Diego)', 'Título montado sozinho');
  // Conflitos: confere o dia no Google, mesmo sem ter passado por ele; outro corretor não gera aviso.
  const warning = () => modal().querySelector('[role="alert"]')?.textContent || '';
  database.push({ ...timed('x1', 'Visita - Longe - (Corretor)', iso(2026, 12, 3, 9)), brokerName: 'Corretor' });
  await resolvePending();
  assert.equal(warning(), '', 'Diego está livre: os compromissos das 9h são de outro corretor');
  await choose(brokerField('Corretor responsável'), 'Corretor');
  assert.match(warning(), /Horários muito próximos[\s\S]*09:00 Visita - Alfa[\s\S]*09:00 Visita - Longe/);
  await choose(brokerField('Corretor responsável'), '__outro');
  await typeInto(modal().querySelector('input[aria-label="Corretor responsável"]'), 'Bia');
  database.splice(database.findIndex(event => event.id === 'x1'), 1);
  assert.equal(preview(), 'Visita - Ana - (Bia)', 'Nome fora da lista também vale');
  assert.ok(modalButton('Agendar visita'));
  await click(typeButton('Outro'));
  const ownTitle = fieldByPlaceholder('Ex.: Reunião na construtora');
  assert.ok(ownTitle.required, 'Outro pede o título');
  assert.equal(ownTitle.value, 'Ana - (Bia)', 'Sem a palavra do tipo');
  assert.ok(modalButton('Agendar compromisso'));
  await click(typeButton('Folga'));
  assert.equal(preview(), 'Folga Bia', 'Folga com o nome do corretor');
  assert.equal(modal().querySelector('input[type="checkbox"]').checked, true, 'Folga já vem como dia inteiro');
  assert.equal(modal().querySelector('[aria-label="Imóvel do compromisso"]'), null, 'Folga sem imóvel');
  assert.equal(fieldByLabel('Cliente'), null, 'Folga sem cliente');
  assert.equal(fieldByLabel('Local'), null, 'Folga sem endereço');
  assert.ok(byLabel('Primeiro dia: Qui, 3 dez') && byLabel('Último dia: Qui, 3 dez'));
  await click(modal().querySelector('[aria-controls="event-more-options"]'));
  assert.doesNotMatch(modal().textContent, /lembrete/i, 'Sem lembrete, que não avisava ninguém');
  assert.equal(modal().querySelector('#event-more-options input').value, 'Folga Bia', 'E o título, para ajustar');
  assert.ok(modalButton('Agendar folga'));
  await submitModal();
  assert.deepEqual(writes.slice(-1), ['create:novo']);
  const dayOff = payloads.at(-1);
  assert.equal('reminderMinutes' in dayOff, false);
  assert.deepEqual(
    { eventType: dayOff.eventType, title: dayOff.title, allDay: dayOff.allDay, start: dayOff.start, end: dayOff.end, propertyId: dayOff.propertyId, clientName: dayOff.clientName, brokerName: dayOff.brokerName, location: dayOff.location },
    { eventType: 'folga', title: 'Folga Bia', allDay: true, start: '2026-12-03', end: '2026-12-04', propertyId: null, clientName: '', brokerName: 'Bia', location: '' },
    'Folga gravada como dia inteiro, sem imóvel, cliente nem endereço',
  );
  assert.equal(modal(), null);

  // O destaque acompanha o relógio: "Em 35 min" e, durante o compromisso, "Agora".
  const rerender = async () => { await click(filter('visita')); await click(filter('visita')); };
  setNow(8, 25, 3);
  await rerender();
  assert.equal(nextCard().querySelector('[data-next-when]').textContent, 'Em 35 min');
  setNow(10, 0, 3);
  await rerender();
  assert.equal(nextCard().querySelector('[data-next-when]').textContent, 'Agora, até 10:30');
  setNow(22, 30);
  await act(async () => root.unmount());
  root = null;

  // ---------- Celular ----------
  globalThis.__calendarMobile = true;
  requests.length = 0;
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(React.createElement(CalendarPage)));
  await settle();
  assert.equal(pending().length, 1, 'No celular não busca o painel lateral, que fica oculto');
  assert.ok(section().querySelector('header [aria-label="Agendar"]'), 'Agendar no cabeçalho do calendário');
  assert.ok(section().querySelector('header [aria-label="Atualizar agenda"]'));
  assert.ok(section().querySelector('[aria-label="Filtros da agenda"]'), 'Filtros também no celular');
  assert.doesNotMatch(document.body.textContent, /Agenda da equipe no Google Agenda/);
  await resolvePending();
  assert.equal(title(), 'Dezembro de 2026');
  assert.match(section().textContent, /Hoje, 2 de dez[\s\S]*Amanhã, 3 de dez/);
  assert.ok(section().querySelector('[data-all-day]'), 'Folga como faixa também na lista');
  await click(byLabel('Atualizar agenda'));
  assert.doesNotMatch(section().textContent, /Atualizando agenda/, 'Atualizar não apaga a lista');
  await resolvePending();
  assert.equal(chip('Alfa').querySelector('[data-broker-avatar]').textContent, 'CO', 'Celular: corretor nas iniciais no cartão');
  assert.doesNotMatch(chip('Alfa').textContent, /\(Corretor\)/);
  await click(chip('Alfa'));
  assert.ok(details(), 'Resumo também no celular');
  await click(details().querySelector('[aria-label="Fechar"]'));

  // Lista: o que já passou no mês fica recolhido; meses anteriores aparecem inteiros.
  const earlierList = [...section().querySelectorAll('button[aria-expanded]')].find(item => /Dias anteriores/.test(item.textContent));
  assert.equal(earlierList.textContent, 'Dias anteriores (1 compromisso)');
  assert.equal(chip('Passado'), undefined);
  await click(earlierList);
  assert.ok(chip('Passado'));
  assert.ok(chip('Hoje cedo'), 'O que já aconteceu hoje continua em Hoje');
  setNow(9, 0, 20);
  await click(byLabel('Próximo mês'));
  await resolvePending();
  assert.ok(chip('Janeiro'));
  now = new RealDate(2027, 1, 10, 9).getTime();
  await click(byLabel('Mês anterior'));
  await resolvePending();
  assert.equal(title(), 'Dezembro de 2026');
  assert.ok(chip('Passado') && chip('Alfa'), 'Mês anterior mostra os compromissos que já passaram');
  setNow(22, 30);
  await click(filter('visita'));
  await click(filter('visita'));

  await click(button('Calendário'));
  assert.equal(section().querySelectorAll('[aria-label="Filtros da agenda"] button[aria-pressed]').length, 5, 'Legenda única: os filtros');
  const dayTitle = () => document.querySelector('#calendar-day-events h4').textContent;
  assert.equal(dayTitle(), 'Quarta-feira, 2 de dezembro');
  assert.match(document.getElementById('calendar-day-events').textContent, /2 compromissos/);
  const thursday = byLabel('Quinta-feira, 3 de dezembro: 5 compromissos');
  assert.match(thursday.className, /\bh-12\b/, 'Grade baixa: a lista do dia aparece sem rolar');
  assert.equal(thursday.textContent, '3', 'Na célula, só o número e os pontos dos tipos');
  await click(thursday);
  assert.equal(dayTitle(), 'Quinta-feira, 3 de dezembro');

  await click(button('Semana'));
  assert.match(section().textContent, /Atualizando agenda/, 'Nova semana mostra o carregamento');
  await resolvePending();
  assert.equal(title(), '29 nov – 5 dez 2026');
  const dayHeadings = () => [...section().querySelectorAll('h4')].map(item => item.textContent);
  assert.deepEqual(dayHeadings(), ['Hoje', 'Quinta-feira', 'Sexta-feira', 'Sábado'], 'Semana atual abre em hoje');
  const earlierDays = [...section().querySelectorAll('button[aria-expanded]')].find(item => /Dias anteriores/.test(item.textContent));
  assert.match(earlierDays.textContent, /dom, 29 a ter, 1 \(2 compromissos\)/, 'Dias que já passaram recolhidos numa linha');
  await click(earlierDays);
  assert.deepEqual(dayHeadings(), ['Domingo', 'Segunda-feira', 'Terça-feira', 'Hoje', 'Quinta-feira', 'Sexta-feira', 'Sábado']);
  assert.match(section().textContent, /30 de novembro/);
  await click(byLabel('Próxima semana'));
  await resolvePending();
  assert.equal(dayHeadings()[0], 'Domingo', 'Outras semanas começam no domingo');
  noPluralHack();

  assert.deepEqual(writes, ['delete:a5', 'update:a7', 'create:novo'], 'Só as gravações de exemplo');
  console.log('Agenda validada: títulos, plural e horário sugerido; próximos independentes do mês; passado legível; carregamento sem dados antigos e meses já vistos na hora; semana lado a lado com rolagem até a hora certa; grade com as semanas do mês, títulos sem o tipo, folgas em faixa e clique no espaço vazio; filtros por tipo e corretor; resumo antes de editar, com Maps e exclusão; tipo em botões com título automático e folga de dia inteiro; celular com grade baixa e semana aberta em hoje; próximo compromisso em destaque e corretor nas iniciais.');
} finally {
  if (root) await act(async () => root.unmount());
  await unlink(bundlePath).catch(() => {});
  dom.window.close();
  for (const [name, descriptor] of descriptors) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
}
