// A página Agenda, com compromissos de exemplo: a agenda de verdade fica no Google e este teste nunca fala com ela.
import assert from 'node:assert/strict';
import test from 'node:test';
import { openAgenda } from './agenda-page-fixture.mjs';

const at = (month, day, hours, minutes = 0, year = 2026) => new Date(year, month - 1, day, hours, minutes);
const timed = (id, title, start, minutes = 90, more = {}) => ({ id, title, location: `Rua ${id}, 10`, start: { dateTime: start.toISOString() }, end: { dateTime: new Date(start.getTime() + minutes * 60000).toISOString() }, ...more });
const allDay = (id, title, start, end) => ({ id, title, start: { date: start }, end: { date: end } });
const PROPERTIES = [
  { id: 7, code: 'CA0007', title: 'Casa Alfa', neighborhood: 'Alfa', address: 'Rua das Flores, 7', ownerName: 'Olga', price: 500000, sourceUrl: 'https://exemplo.com/7' },
  { id: 8, code: 'AP0008', title: 'Apartamento Beta', neighborhood: 'Beta', address: 'Rua das Flores, 8', price: 300000 },
];
const EVENTS = [
  timed('p1', 'Visita - Passado - Paula - (Bia Souza)', at(12, 1, 10)),
  allDay('f0', 'Folga Davi', '2026-12-01', '2026-12-03'),
  timed('t1', 'Engenharia - Hoje cedo', at(12, 2, 9, 30)),
  timed('a1', 'Visita - Alfa - Ana - (Bia Souza)', at(12, 3, 9), 90, { propertyId: 7, eventType: 'visita', clientName: 'Ana', brokerName: 'Bia Souza' }),
  timed('a2', 'Visita - Beta - Beto - (Davi)', at(12, 3, 11)),
  timed('a3', 'Engenharia - Gama', at(12, 3, 16)),
  timed('a4', 'Visita - Delta - Duda - (Bia Souza)', at(12, 3, 17)),
  timed('a5', 'Captação - Épsilon', at(12, 4, 10)),
  timed('a6', 'Visita - Zeta - Zeca - (Davi)', at(12, 5, 8, 30)),
  allDay('f1', 'Folga Bia Souza', '2026-12-06', '2026-12-08'),
  timed('a7', 'Visita - Eta - Eva - (Bia Souza)', at(12, 9, 10)),
  timed('j1', 'Visita - Janeiro - João - (Davi)', at(1, 5, 10, 0, 2027)),
];
const NOW = at(12, 2, 14, 20);

const agenda = (name, options, run) => test(name, async () => {
  const { view, ...rest } = options;
  const page = await openAgenda({ events: EVENTS, now: NOW, team: ['Bia Souza', 'Davi'], properties: PROPERTIES, prepare: view && (window => window.localStorage.setItem('motive-agenda-view', view)), ...rest });
  try { await run(page); } finally { await page.close(); }
});
const field = (page, label) => page.all('label', page.drawer()).find(element => element.firstElementChild?.textContent === label)?.querySelector('input, textarea');
const preview = page => page.drawer().querySelector('[data-title-preview] strong').textContent;
const schedule = page => page.all('[aria-haspopup="dialog"]', page.drawer()).map(element => element.getAttribute('aria-label')).join(' | ');
const alerts = page => page.all('[role="alert"]', page.drawer()).map(element => element.textContent).join(' ');
const local = value => { const date = new Date(value); return `${date.getDate()}/${date.getMonth() + 1} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`; };

agenda('semana: uma rua por dia, com contagem, próximo compromisso e avisos', {}, async page => {
  assert.equal(page.period(), '29 nov – 5 dez 2026', 'Abre na semana de hoje');
  assert.equal(page.streets().length, 7);
  assert.equal(page.count(), '9 compromissos');
  assert.equal(page.streets()[3].hasAttribute('data-today'), true);
  assert.ok(page.streets()[1].hasAttribute('data-past') && !page.streets()[4].hasAttribute('data-past'));
  assert.equal(page.all('[data-all-day]', page.streets()[2]).length, 1, 'A folga é uma faixa em cada dia');
  const next = document.querySelector('[data-next-event]');
  assert.equal(next.querySelector('[data-next-when]').textContent, 'Amanhã às 09:00:');
  assert.match(next.textContent, /Alfa, Ana[\s\S]*09:00 às 10:30, com Bia Souza/);
  assert.equal(next.querySelector('a').href, 'https://www.google.com/maps/search/?api=1&query=Rua%20a1%2C%2010');
  assert.match(page.lot('Alfa').textContent, /09:00BSAlfaAna/, 'Hora, corretor, lugar e cliente');
  assert.match(page.lot('Gama').title, /Menos de 1h30 de outro compromisso/, '16h e 17h, e um deles sem corretor');
  assert.equal(page.lot('Beta').hasAttribute('data-conflict'), false, 'Corretores diferentes não se atrapalham');
  assert.equal(page.lot('Passado').hasAttribute('data-past'), true);
  page.setNow(at(12, 3, 8, 25));
  await page.click(page.filter('Visita')); await page.click(page.filter('Visita'));
  assert.match(document.querySelector('[data-next-when]').textContent, /Amanhã|Em 35 min/);
  assert.doesNotMatch(document.body.textContent, /\(s\)/);
});

agenda('mês: cinco semanas, "Mais N" e o número abrindo o dia por corretor', {}, async page => {
  await page.click('Mês');
  assert.equal(window.localStorage.getItem('motive-agenda-view'), 'month', 'A visão escolhida fica guardada');
  assert.equal(page.period(), 'Dezembro de 2026');
  assert.equal(page.all('[data-day]').length, 35);
  assert.equal(page.count(), '11 compromissos', 'Conta só o mês do título');
  assert.equal(page.all('[data-day="2026-12-03"] [data-lot]').length, 4);
  await page.click('Agendar em Quinta-feira, 10 de dezembro');
  assert.equal(schedule(page), 'Data: Qui, 10 dez | Começa: 09:00 | Termina: 10:30');
  await page.click('Cancelar');
  await page.click('Próximo mês');
  assert.equal(page.period(), 'Janeiro de 2027');
  assert.equal(page.all('[data-day]').length, 42);
  assert.equal(page.count(), '1 compromisso');
  await page.click('Mês anterior');
  await page.click('Quinta-feira, 3 de dezembro: 4 compromissos. Ver o dia');
  assert.equal(page.period(), 'Quinta-feira, 3 de dezembro');
  assert.deepEqual(page.streets().map(street => street.querySelector('.street-name').textContent.replace(/\d.*/, '')), ['BSBia', 'DADavi', 'Sem corretor']);
});

agenda('dia: uma rua por corretor, com percurso e mensagem do dia', { view: 'day', url: '/agenda?date=2026-12-03' }, async page => {
  assert.equal(page.count(), '4 compromissos');
  const [bia, davi] = page.streets();
  assert.deepEqual(page.all('[data-lot]', bia).map(element => element.title.split('. ')[0].includes('Bia Souza') || /Alfa|Delta/.test(element.title)), [true, true]);
  assert.match(bia.querySelector('a').href, /google\.com\/maps\/dir/, 'Duas visitas: percurso');
  assert.equal(davi.querySelector('.street-name a'), null, 'Uma só: sem percurso');
  await page.click(page.labelled('Copiar o dia de Bia Souza, Quinta-feira, 3 de dezembro'));
  assert.match(page.copied.at(-1), /agenda de Bia Souza\*[\s\S]*Alfa, Ana[\s\S]*Delta, Duda[\s\S]*Percurso/);
  await page.click('Copiar o dia da equipe para WhatsApp');
  assert.match(page.copied.at(-1), /Alfa[\s\S]*Beta[\s\S]*Gama[\s\S]*Delta/);
  await page.click('Dia anterior');
  assert.equal(page.streets()[1].hasAttribute('data-off'), true, 'Davi está de folga');
  assert.match(page.streets()[1].textContent, /De folga/);
});

agenda('carregamento: nada de contagem falsa, e o que já foi visto aparece na hora', { held: true }, async page => {
  assert.equal(page.loading(), true);
  assert.equal(page.count(), 'Carregando…');
  assert.equal(page.lots().length, 0);
  await page.release();
  assert.equal(page.loading(), false);
  assert.equal(page.count(), '9 compromissos');
  page.hold();
  await page.click('Semana anterior');
  assert.equal(page.loading(), true);
  assert.match(document.querySelector('[data-next-event]').textContent, /Alfa/, 'O próximo não depende da semana na tela');
  await page.click('Próxima semana');
  assert.equal(page.loading(), false, 'Semana já vista: na hora, atualizando por trás');
  assert.equal(page.count(), '9 compromissos');
  await page.release();
});

agenda('atualiza sozinha ao voltar para a tela, menos com um painel aberto', {}, async page => {
  const before = page.page.requests;
  await page.focus();
  assert.equal(page.page.requests, before, 'Não repete em menos de 30 segundos');
  page.advance(31000);
  page.page.database.push(timed('n1', 'Visita - Nova - Nara - (Davi)', at(12, 4, 15)));
  await page.focus();
  assert.ok(page.lot('Nova'), 'O que foi marcado no celular entra sozinho');
  await page.click(page.lot('Alfa'));
  page.advance(31000);
  const open = page.page.requests;
  await page.focus();
  assert.equal(page.page.requests, open);
});

agenda('erro e falta de configuração são ditos na tela', { held: true }, async page => {
  page.page.failure = 'Não foi possível acessar o Google Calendar.';
  await page.release();
  assert.match(page.all('[role="alert"]').map(element => element.textContent).join(), /Não foi possível acessar o Google Calendar\.Tentar novamente/);
  page.page.failure = '';
  await page.click('Tentar novamente');
  assert.equal(page.all('[role="alert"]').length, 0);
  assert.equal(page.count(), '9 compromissos');
  page.page.failure = 'Configure GOOGLE_CALENDAR_ID no servidor.';
  await page.click('Atualizar agenda');
  assert.match(page.all('[role="alert"]').map(element => element.textContent).join(), /Falta concluir a conexão com o Google Agenda/);
});

agenda('filtros: a legenda soma tipos, e o corretor vem da lista', {}, async page => {
  await page.click(page.filter('Visita'));
  assert.equal(page.count(), '5 de 9 compromissos');
  assert.equal(page.lot('Gama'), undefined);
  await page.click(page.filter('Engenharia'));
  assert.equal(page.count(), '7 de 9 compromissos');
  await page.click('Limpar');
  await page.click('Filtrar por corretor: todos');
  assert.equal(document.activeElement.textContent, 'Todos os corretores');
  await page.key('ArrowDown');
  assert.match(document.activeElement.textContent, /Bia Souza/);
  await page.click(document.activeElement);
  assert.ok(page.labelled('Filtrar por corretor: Bia Souza'));
  assert.equal(page.count(), '3 de 9 compromissos');
  await page.click('Agendar');
  assert.equal(page.drawer().querySelector('select[aria-label="Corretor"]').value, 'Bia Souza', 'O compromisso novo já vem com o corretor do filtro');
});

agenda('ficha: consulta, exclusão confirmada e remarcação rápida', {}, async page => {
  await page.click(page.lot('Alfa'));
  const text = page.drawer().textContent;
  assert.match(text, /Visita[\s\S]*Alfa[\s\S]*Quinta-feira, 3 de dezembro[\s\S]*09:00 às 10:30, amanhã[\s\S]*Ana[\s\S]*Bia Souza[\s\S]*Rua a1, 10[\s\S]*CA0007/);
  assert.equal(page.all('a', page.drawer()).find(link => link.textContent === 'Ver ficha do imóvel').getAttribute('href'), '/properties-map?property=7');
  await page.click('Copiar para WhatsApp');
  assert.match(page.copied.at(-1), /Visita[\s\S]*09:00 às 10:30[\s\S]*https:\/\/exemplo\.com\/7/);
  await page.click('Uma semana depois');
  assert.equal(page.drawer(), null);
  assert.equal(local(page.last().payload.start), '10/12 9:00');
  assert.equal(page.toasts.at(-1).message, 'Remarcado para quinta, 10 dez, às 09:00.');
  await page.perform(() => page.toasts.at(-1).action.onClick());
  assert.equal(local(page.last().payload.start), '3/12 9:00', 'Desfazer devolve o horário');
  assert.ok(page.lot('Alfa'));
  const before = page.writes.length;
  await page.click(page.lot('Épsilon'));
  await page.click('Excluir');
  await page.click('Manter');
  assert.equal(page.writes.length, before, 'Manter não exclui');
  await page.click('Excluir');
  await page.click('Excluir compromisso');
  assert.deepEqual([page.last().kind, page.last().id], ['delete', 'a5']);
  assert.equal(page.lot('Épsilon'), undefined);
  assert.equal(page.count(), '8 compromissos');
});

agenda('formulário: título automático, conflito, folga e recusa do Google', {}, async page => {
  await page.click('Agendar');
  assert.equal(schedule(page), 'Data: Qua, 2 dez | Começa: 15:00 | Termina: 16:30', 'Sugere a próxima hora cheia');
  await page.type(field(page, 'Cliente'), 'Nina');
  const broker = () => page.drawer().querySelector('select[aria-label="Corretor"]');
  assert.deepEqual([...broker().options].map(option => option.textContent), ['Não informado', 'Bia Souza', 'Davi', 'Outro nome…']);
  await page.type(page.drawer().querySelector('select[aria-label="Imóvel do compromisso"]'), '7');
  assert.equal(field(page, 'Local').value, 'Rua das Flores, 7', 'O endereço vem do imóvel');
  await page.type(broker(), 'Davi');
  assert.equal(preview(page), 'Visita - Alfa - Nina - (Davi)');
  assert.match(alerts(page), /Davi está de folga nesse dia/);
  await page.type(broker(), 'Bia Souza');
  assert.equal(alerts(page), '');
  page.page.refusal = 'O Google recusou a mudança.';
  await page.click('Agendar visita');
  assert.match(alerts(page), /O Google recusou a mudança/, 'O erro aparece no formulário, que continua aberto');
  assert.equal(field(page, 'Cliente').value, 'Nina');
  page.page.refusal = '';
  await page.click('Agendar visita');
  assert.equal(page.drawer(), null);
  const { payload } = page.last();
  assert.deepEqual([payload.eventType, payload.title, payload.propertyId, payload.clientName, payload.brokerName, local(payload.start), local(payload.end)], ['visita', 'Visita - Alfa - Nina - (Bia Souza)', '7', 'Nina', 'Bia Souza', '2/12 15:00', '2/12 16:30']);
  await page.perform(() => page.toasts.at(-1).action.onClick());
  assert.match(page.copied.at(-1), /Nina[\s\S]*Rua das Flores, 7/);

  await page.click('Agendar');
  await page.click('Outro');
  assert.equal(field(page, 'Título').required, true);
  await page.click('Folga');
  await page.type(page.drawer().querySelector('select[aria-label="Quem folga"]'), 'Davi');
  assert.equal(preview(page), 'Folga Davi');
  assert.equal(schedule(page), 'Primeiro dia: Qua, 2 dez | Último dia: Qua, 2 dez');
  assert.equal(page.drawer().querySelector('select[aria-label="Imóvel do compromisso"]'), null);
  await page.click('Agendar folga');
  const off = page.last().payload;
  assert.deepEqual([off.eventType, off.title, off.allDay, off.start, off.end, off.propertyId, off.clientName, off.location], ['folga', 'Folga Davi', true, '2026-12-02', '2026-12-03', null, '', '']);
});

agenda('editar um título escrito à mão troca só o que mudou', {}, async page => {
  await page.click(page.lot('Zeta'));
  await page.click('Editar');
  assert.equal(preview(page), 'Visita - Zeta - Zeca - (Davi)');
  assert.equal(field(page, 'Cliente').value, 'Zeca', 'Lido do título, em compromissos feitos no celular');
  await page.type(field(page, 'Cliente'), 'Zeca Lima');
  assert.equal(preview(page), 'Visita - Zeta - Zeca Lima - (Davi)');
  await page.click('Captação');
  assert.equal(preview(page), 'Captação - Zeta - Zeca Lima - (Davi)');
  await page.type(page.drawer().querySelector('select[aria-label="Corretor"]'), 'Bia Souza');
  await page.click('Salvar alterações');
  assert.deepEqual([page.last().id, page.last().payload.title, page.last().payload.eventType], ['a6', 'Captação - Zeta - Zeca Lima - (Bia Souza)', 'captacao']);
});

agenda('achar horário: copiar opções, agendar uma e remarcar um compromisso', {}, async page => {
  const slot = (day, time) => page.all(`[data-slot-day="${day}"] button`).find(element => element.textContent === time);
  await page.click(page.all('button').find(element => element.title === 'Achar horário livre'));
  await page.type(page.drawer().querySelector('select[aria-label="Corretor"]'), 'Bia Souza');
  assert.equal(slot('2026-12-03', '09:00'), undefined, 'Bia tem a visita Alfa às 9h');
  assert.equal(slot('2026-12-04', '10:00'), undefined, 'A captação das 10h não diz de quem é: conta para todos');
  assert.match(document.querySelector('[data-slot-day="2026-12-06"]').textContent, /De folga/);
  await page.click(slot('2026-12-04', '13:00'));
  await page.click(slot('2026-12-05', '14:00'));
  await page.click('Copiar marcados');
  assert.match(page.copied.at(-1), /Sexta-feira, 4 de dezembro: 13h\n[\s\S]*Sábado, 5 de dezembro: 14h/);
  await page.click(slot('2026-12-05', '14:00'));
  await page.click(page.button('Agendar', page.drawer()));
  assert.equal(schedule(page), 'Data: Sex, 4 dez | Começa: 13:00 | Termina: 14:30');
  assert.equal(page.drawer().querySelector('select[aria-label="Corretor"]').value, 'Bia Souza');
  await page.click('Cancelar');
  await page.click(page.lot('Beta'));
  await page.click('Achar outro horário');
  assert.match(page.drawer().textContent, /Para Beta, com 1h30/);
  await page.click(slot('2026-12-04', '13:00'));
  await page.click('Remarcar');
  assert.deepEqual([page.last().id, local(page.last().payload.start), local(page.last().payload.end)], ['a2', '4/12 13:00', '4/12 14:30']);
});

agenda('busca em seis meses para trás e para a frente, inclusive pelo imóvel', {}, async page => {
  await page.click('Buscar na agenda');
  const search = page.all('input', page.drawer())[0];
  await page.type(search, 'janeiro joao');
  assert.match(page.drawer().textContent, /Por vir \(1\)[\s\S]*Janeiro/, 'Fora do período na tela e sem acento');
  await page.type(search, 'ca0007');
  assert.match(page.drawer().textContent, /Alfa/);
  await page.type(search, 'ninguém com esse nome');
  assert.match(page.drawer().textContent, /Nenhum compromisso com “ninguém com esse nome”/);
  await page.type(search, 'passado');
  await page.click(page.all('li button', page.drawer())[0]);
  assert.match(page.drawer().textContent, /Visita, já passou/);
});

agenda('arrastar remarca o dia e a hora, com desfazer e volta se o Google recusar', {}, async page => {
  // Épsilon, sexta às 10h: duas horas depois, no sábado (sétima rua).
  await page.drag(page.lot('Épsilon'), { x: 200, y: 740 });
  assert.deepEqual([page.last().id, local(page.last().payload.start), local(page.last().payload.end), page.last().payload.title], ['a5', '5/12 12:00', '5/12 13:30', 'Captação - Épsilon']);
  assert.ok(page.streets()[6].contains(page.lot('Épsilon')));
  assert.equal(page.drawer(), null, 'Soltar não abre a ficha');
  await page.perform(() => page.toasts.at(-1).action.onClick());
  assert.equal(local(page.last().payload.start), '4/12 10:00');
  const before = page.writes.length;
  await page.drag(page.lot('Épsilon'), { x: 0, y: 2000 });
  assert.equal(page.writes.length, before, 'Fora das ruas nada muda');
  page.page.refusal = 'O Google recusou a mudança.';
  await page.drag(page.lot('Épsilon'), { x: 200, y: 740 });
  assert.ok(page.streets()[5].contains(page.lot('Épsilon')), 'Volta para sexta');
  assert.deepEqual([page.toasts.at(-1).type, page.toasts.at(-1).message], ['error', 'O Google recusou a mudança.']);
});

agenda('arrastar para a rua de outro corretor troca o nome no título', { view: 'day', url: '/agenda?date=2026-12-03' }, async page => {
  await page.drag(page.lot('Beta'), { x: -100, y: 140 });
  assert.deepEqual([page.last().payload.brokerName, page.last().payload.title, local(page.last().payload.start)], ['Bia Souza', 'Visita - Beta - Beto - (Bia Souza)', '3/12 10:00']);
  assert.match(page.toasts.at(-1).message, /com Bia Souza/);
  assert.match(page.toasts.at(-1).description, /menos de 1h30 de Visita - Alfa/i, 'Avisa que ficou perto de outro compromisso');
});

agenda('clicar num trecho vazio agenda naquele horário', {}, async page => {
  const ground = page.streets()[5].querySelector('.street-ground');
  await page.perform(() => { ground.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: 100 + 6.25 * 100, clientY: 640 })); });
  assert.equal(schedule(page), 'Data: Sex, 4 dez | Começa: 14:00 | Termina: 15:30');
});

agenda('vindo da ficha do imóvel, o formulário já abre com ele', { url: '/agenda?newProperty=7' }, async page => {
  assert.equal(page.drawer().querySelector('select[aria-label="Imóvel do compromisso"]').value, '7');
  assert.equal(preview(page), 'Visita - Alfa');
  await page.click('Cancelar');
  assert.equal(page.drawer(), null);
  assert.equal(page.place(), '/agenda', 'O pedido sai do endereço: recarregar não abre de novo');
});

agenda('vindo do Dashboard, abre a ficha no dia do compromisso', { url: '/agenda?date=2026-12-09&event=a7' }, async page => {
  assert.equal(page.period(), '6 – 12 dez 2026');
  assert.match(page.drawer().textContent, /Eta[\s\S]*Eva/);
  await page.click('Fechar');
  assert.equal(page.place(), '/agenda');
  assert.equal(page.period(), '6 – 12 dez 2026');
});

agenda('celular: a semana em lista, com os dias que passaram recolhidos', { mobile: true, view: 'day' }, async page => {
  assert.equal(page.button('Dia'), undefined, 'Sem a visão por corretor');
  assert.equal(page.period(), '29 nov – 5 dez');
  assert.equal(page.lot('Passado'), undefined);
  assert.ok(page.lot('Hoje cedo'), 'O que já aconteceu hoje continua em hoje');
  await page.click('Dias que passaram (2 compromissos)');
  assert.ok(page.lot('Passado'));
  await page.click(page.lot('Alfa'));
  await page.click('1 hora depois');
  assert.equal(local(page.last().payload.start), '3/12 10:00', 'Sem arrastar, remarca pela ficha');
  await page.click('Agendar em Sexta-feira, 4 de dezembro');
  assert.match(schedule(page), /^Data: Sex, 4 dez/);
  await page.click('Cancelar');
  await page.click('Mês');
  assert.equal(page.period(), 'Dezembro 2026');
  await page.click('Quinta-feira, 3 de dezembro: 4 compromissos');
  assert.equal(page.lots().length, 4);
});

agenda('voltar fecha uma camada por vez: o formulário, a ficha, a busca e só então a tela', { before: ['/dashboard'] }, async page => {
  await page.click('Buscar na agenda');
  await page.type(page.all('input', page.drawer())[0], 'janeiro');
  await page.click(page.all('li button', page.drawer())[0]);
  assert.equal(page.place(), '/agenda?event=j1');
  await page.click('Editar');
  assert.match(page.drawer().textContent, /Editar compromisso/);
  await page.back();
  assert.match(page.drawer().textContent, /Janeiro/);
  await page.back();
  assert.equal(page.all('input', page.drawer())[0].value, 'janeiro', 'a busca continua como estava');
  await page.back();
  assert.equal(page.drawer(), null);
  assert.equal(page.place(), '/agenda');
  await page.back();
  assert.equal(page.place(), '/dashboard');
});

agenda('sair para outra tela e voltar encontra a semana, o filtro e a ficha; pelo menu, abre em hoje', {}, async page => {
  await page.click('Próxima semana');
  await page.click(page.filter('Visita'));
  await page.click(page.lot('Eta'));
  await page.go('/properties-map?property=7');
  await page.back();
  assert.match(page.drawer().textContent, /Eta[\s\S]*Eva/);
  assert.equal(page.period(), '6 – 12 dez 2026');
  assert.equal(page.filter('Visita').getAttribute('aria-pressed'), 'true');
  await page.back();
  await page.go('/clients');
  await page.go('/agenda');
  assert.equal(page.period(), '29 nov – 5 dez 2026');
  assert.equal(page.filter('Visita').getAttribute('aria-pressed'), 'false');
});

agenda('voltar com o formulário preenchido pergunta antes; salvar leva à ficha, e excluir à agenda', {}, async page => {
  await page.click(page.lot('Delta'));
  await page.click('Editar');
  await page.type(field(page, 'Cliente'), 'Dora');
  await page.back();
  assert.match(page.all('[role="alertdialog"]')[0].textContent, /O compromisso ainda não foi salvo/);
  await page.click('Continuar preenchendo');
  await page.perform(() => page.drawer().dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(page.last().payload.clientName, 'Dora');
  assert.match(page.drawer().textContent, /Dora/);
  assert.equal(page.place(), '/agenda?event=a4');
  await page.click('Excluir');
  await page.click('Excluir compromisso');
  assert.equal(page.last().kind, 'delete');
  assert.equal(page.drawer(), null);
  assert.equal(page.place(), '/agenda');
  await page.forward();
  assert.equal(page.drawer(), null, 'avançar não reabre o que foi excluído');
});

agenda('achar outro horário pela ficha fecha tudo e remarca', {}, async page => {
  await page.click(page.lot('Alfa'));
  await page.click('Achar outro horário');
  await page.click(page.all('[data-slot], .slot, button', page.drawer()).find(element => /^\d{2}:\d{2}$/.test(element.textContent.trim())));
  await page.click('Remarcar');
  assert.equal(page.last().kind, 'update');
  assert.equal(page.drawer(), null);
  assert.equal(page.place(), '/agenda');
});
