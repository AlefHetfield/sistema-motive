// A página Interessados inteira, em um navegador simulado: a ordem da lista, a ficha, o cadastro e o que cada um vê e grava.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openLeads } from './leads-page-fixture.mjs';

const now = new Date('2027-01-01T15:00:00Z');
const ago = days => new Date(now.getTime() - days * 86400000).toISOString();
const house = { id: 1, code: 'CA-123', title: 'Casa de exemplo', neighborhood: 'Jardim Exemplo', address: 'Rua Exemplo, 1', city: 'Sumaré', propertyType: 'Casa', price: 340000 };
const owners = [{ id: 1, nome: 'Lia Modelo', isActive: true }, { id: 7, nome: 'Bia Modelo', isActive: true }, { id: 9, nome: 'Zeca Modelo', isActive: false }];
const agent = { id: 7, role: 'CORRETOR' };
const lead = (id, name, more = {}) => ({
  id, name, ownerId: 7, ownerName: 'Bia Modelo', phone: null, source: null, propertyTypes: [], cities: [], bedrooms: null, maxPrice: null, details: null, income: null, downPayment: null,
  propertyId: null, property: null, stage: 'NEW', lostReason: null, nextContactAt: null, lastContactAt: null, closedAt: null, clientId: null, createdAt: ago(10), updatedAt: ago(1), ...more,
});
const everyone = () => [
  lead(1, 'Ana Exemplo', { phone: '19999990001', propertyTypes: ['Casa'], cities: ['Sumaré'], bedrooms: 3, maxPrice: 350000, income: 7200, property: house, propertyId: 1, stage: 'VISITING', nextContactAt: '2026-12-29', lastContactAt: ago(9), source: 'Instagram' }),
  lead(2, 'Bento Exemplo', { ownerId: 1, ownerName: 'Lia Modelo', phone: '19999990001', stage: 'TALKING', nextContactAt: '2027-01-01' }),
  lead(3, 'Caio Exemplo'),
  lead(4, 'Dora Exemplo', { phone: '19999990004', stage: 'CLOSING', nextContactAt: '2027-01-20' }),
  lead(5, 'Eva Exemplo', { stage: 'WON', clientId: 31, closedAt: ago(3) }),
  lead(6, 'Fred Exemplo', { stage: 'LOST', lostReason: 'Não responde', closedAt: ago(5) }),
];
const own = () => everyone().filter(item => item.ownerId === agent.id);
const run = (name, options, check) => test(name, async () => {
  const page = await openLeads({ now, leads: everyone(), owners, properties: [house], ...options });
  try { await check(page); } finally { await page.close(); }
});

run('a lista começa por quem está atrasado e diz o que cada um procura', {}, async page => {
  assert.deepEqual(page.groups(), [['Atrasados', 'Ana Exemplo'], ['Hoje', 'Bento Exemplo'], ['Sem próximo contato marcado', 'Caio Exemplo'], ['Mais para a frente', 'Dora Exemplo']]);
  const row = page.plain(page.row('Ana Exemplo'));
  for (const text of ['Casa com 3 quartos ou mais em Sumaré, até R$ 350 mil', 'Renda de R$ 7.200. Viu CA-123', 'Há 3 dias', 'Visitando', 'Último contato há 9 dias', 'Com Bia Modelo', 'Mesmo WhatsApp de Bento Exemplo, com Lia Modelo']) assert.ok(row.includes(text), text);
  assert.match(page.plain(page.row('Caio Exemplo')), /Ainda não disse o que procura/);
  assert.equal(page.button('Abrir o WhatsApp de Ana Exemplo').href, 'https://wa.me/5519999990001');
  assert.equal(page.button('Abrir o WhatsApp de Caio Exemplo'), undefined, 'sem número, sem botão');
  assert.equal(page.tab('Desistiram').textContent, 'Desistiram 1');
});

run('administradores filtram por quem atende; a busca acha por nome e por número', {}, async page => {
  await page.type(page.field('Quem atende'), '1');
  assert.deepEqual(page.names(), ['Bento Exemplo']);
  await page.type(page.field('Quem atende'), '');
  await page.type(page.field('Buscar interessados'), '99999-0004');
  assert.deepEqual(page.names(), ['Dora Exemplo']);
  await page.type(page.field('Buscar interessados'), 'ninguém assim');
  await page.click('Limpar tudo');
  assert.equal(page.names().length, 4);
});

run('corretor não vê nome de quem atende, nem excluir, nem Clientes', { user: agent, leads: own(), owners: [] }, async page => {
  assert.doesNotMatch(document.body.textContent, /Com Bia|Lia Modelo/);
  assert.equal(page.all('[aria-label="Quem atende"]').length, 0);
  await page.click('Dora Exemplo');
  assert.equal(page.button('Excluir'), undefined);
  assert.equal(page.button('Cadastrar como cliente'), undefined);
  assert.match(page.drawer('lead-sheet').textContent, /um administrador já pode cadastrar a pessoa em Clientes/);
  await page.click('Fechar');
  await page.click(page.tab('Viraram clientes'));
  await page.click('Eva Exemplo');
  assert.equal(page.button('Abrir em Clientes'), undefined);
});

run('registrar contato pede o próximo dia antes de salvar', {}, async page => {
  await page.click('Registrar contato com Ana Exemplo');
  await page.type(page.field('O que ficou combinado'), ' Vai falar com a família ');
  await page.submit();
  assert.equal(page.writes.length, 0);
  assert.match(page.top().textContent, /Escolha um dia, ou "Não marcar"/);
  await page.click('Em 3 dias');
  await page.click('Fechando');
  await page.submit();
  assert.deepEqual(page.writes, [{ contact: 1, text: 'Vai falar com a família', nextContactAt: '2027-01-04', stage: 'CLOSING' }]);
  assert.equal(page.toasts.at(-1).message, 'Contato salvo. Próximo: segunda.');
  assert.deepEqual(page.groups().find(([label]) => label === 'Próximos 7 dias'), ['Próximos 7 dias', 'Ana Exemplo']);
});

run('quando não grava, a janela fica aberta com o que foi escrito', { refusal: 'Sem conexão.' }, async page => {
  await page.click('Registrar contato com Ana Exemplo');
  await page.type(page.field('O que ficou combinado'), 'Ligou de volta');
  await page.click('Não marcar');
  await page.submit();
  assert.match(page.top().textContent, /Sem conexão\./);
  assert.equal(page.field('O que ficou combinado').value, 'Ligou de volta');
});

run('mudar a etapa na ficha pode ser desfeito', {}, async page => {
  await page.click('Bento Exemplo');
  await page.click('Visitando');
  assert.deepEqual(page.writes, [{ id: 2, stage: 'VISITING' }]);
  await page.perform(() => page.toasts.at(-1).action.onClick());
  assert.deepEqual(page.writes.at(-1), { id: 2, stage: 'TALKING' });
});

run('desistiu guarda o motivo, e desfazer devolve a etapa e o dia', {}, async page => {
  await page.click('Ana Exemplo');
  await page.click('Desistiu');
  await page.click('Não temos o que procura');
  await page.submit();
  assert.deepEqual(page.writes, [{ id: 1, stage: 'LOST', lostReason: 'Não temos o que procura' }]);
  assert.equal(page.drawer('lead-sheet'), null);
  assert.equal(page.tab('Desistiram').textContent, 'Desistiram 2');
  await page.perform(() => page.toasts.at(-1).action.onClick());
  assert.deepEqual(page.writes.at(-1), { id: 1, stage: 'VISITING', nextContactAt: '2026-12-29' });
});

run('quem desistiu pode ser retomado', {}, async page => {
  await page.click(page.tab('Desistiram'));
  await page.click('Fred Exemplo');
  await page.click('Retomar atendimento');
  assert.deepEqual(page.writes, [{ id: 6, stage: 'TALKING' }]);
  assert.ok(page.names().includes('Fred Exemplo'), 'a lista vai para Em atendimento');
});

run('o cadastro arruma o nome, avisa do WhatsApp repetido e aproveita o imóvel', {}, async page => {
  await page.click('Novo interessado');
  await page.type(page.field('Nome'), 'GIL DE EXEMPLO');
  await page.leave(page.field('Nome'));
  assert.equal(page.field('Nome').value, 'Gil de Exemplo');
  await page.type(page.field('WhatsApp'), '+55 19 99999-0004');
  assert.equal(page.field('WhatsApp').value, '(19) 99999-0004');
  assert.match(page.top().textContent, /Dora Exemplo já tem este WhatsApp \(Em atendimento, com Bia Modelo\)/);
  await page.type(page.field('WhatsApp'), '9999');
  await page.submit();
  assert.match(page.top().textContent, /Complete o número com o DDD/);
  await page.type(page.field('WhatsApp'), '19988887777');
  await page.submit();
  assert.match(page.top().textContent, /Escolha um dia, ou "Não marcar"/);
  assert.equal(page.writes.length, 0);
  await page.click('Hoje');
  await page.type(page.field('Imóvel que chamou a atenção'), '1');
  await page.type(page.field('Até quanto (R$)'), '35000000');
  await page.type(page.field('Outra cidade'), 'limeira');
  await page.leave(page.field('Outra cidade'));
  await page.submit();
  assert.deepEqual(page.writes, [{ id: undefined, name: 'Gil de Exemplo', phone: '19988887777', source: null, ownerId: 1, propertyTypes: ['Casa'], cities: ['Sumaré', 'Limeira'], bedrooms: null, details: null, propertyId: 1, nextContactAt: '2027-01-01', maxPrice: 350000, income: null, downPayment: null }]);
  assert.equal(page.toasts.at(-1).message, 'Gil de Exemplo entrou em Interessados.');
});

run('editar grava só o que mudou, mesmo com o contato atrasado', {}, async page => {
  await page.click('Ana Exemplo');
  await page.click('Editar');
  const date = page.field('Outro dia');
  assert.equal(date.value, '2026-12-29');
  assert.ok(date.checkValidity(), 'o dia que já passou não trava o Salvar');
  await page.click('Sobrado');
  await page.submit();
  assert.deepEqual(page.writes, [{ id: 1, propertyTypes: ['Casa', 'Sobrado'] }]);
});

run('virar cliente leva os dados para o cadastro', {}, async page => {
  await page.click('Ana Exemplo');
  await page.click('Cadastrar como cliente');
  const { pathname, search, state } = page.visit();
  assert.equal(pathname + search, '/clients?new=1');
  assert.deepEqual({ leadId: state.lead.leadId, nome: state.lead.nome, corretor: state.lead.corretor, propertyId: state.lead.propertyId, cidade: state.lead.cidade }, { leadId: 1, nome: 'Ana Exemplo', corretor: 'Bia Modelo', propertyId: 1, cidade: 'Sumaré' });
  assert.equal(state.lead.telefone, '19999990001');
  assert.doesNotMatch(state.lead.observacoes, /WhatsApp/);
});

run('excluir pede confirmação', {}, async page => {
  await page.click('Caio Exemplo');
  await page.click('Excluir');
  assert.deepEqual(page.page.removed, []);
  await page.click('Excluir de vez');
  assert.deepEqual(page.page.removed, [3]);
  assert.ok(!page.names().includes('Caio Exemplo'));
});

run('sem ninguém, a tela convida a cadastrar; com falha, a tentar de novo', { leads: [], failure: 'Servidor fora do ar.' }, async page => {
  assert.match(document.body.textContent, /Não foi possível abrir os interessados.*Servidor fora do ar\./);
  page.page.failure = '';
  await page.click('Tentar de novo');
  assert.match(document.body.textContent, /Ninguém em atendimento/);
});

run('voltar fecha só o que está por cima: a janela, depois a ficha, depois a tela', { before: ['/dashboard'] }, async page => {
  await page.type(page.field('Buscar interessados'), 'ana');
  await page.click('Ana Exemplo');
  assert.equal(page.place(), '/interessados?lead=1');
  await page.click('Registrar contato');
  assert.match(page.top().textContent, /Contato com Ana Exemplo/);
  await page.back();
  assert.ok(page.drawer('lead-sheet'), 'a ficha continua aberta');
  assert.equal(page.button('Salvar contato'), undefined);
  await page.back();
  assert.equal(page.drawer('lead-sheet'), null);
  assert.deepEqual(page.names(), ['Ana Exemplo'], 'a busca continua');
  await page.forward();
  assert.ok(page.drawer('lead-sheet'));
  await page.click('Fechar');
  assert.equal(page.place(), '/interessados');
  await page.back();
  assert.equal(page.place(), '/dashboard');
});

run('quem sai da tela e volta encontra a aba, a busca e a ficha', {}, async page => {
  await page.click(page.tab('Desistiram'));
  await page.type(page.field('Buscar interessados'), 'fred');
  await page.click('Fred Exemplo');
  await page.go('/clients');
  await page.back();
  assert.ok(page.drawer('lead-sheet'));
  await page.back();
  assert.equal(page.tab('Desistiram').getAttribute('aria-selected'), 'true');
  assert.equal(page.field('Buscar interessados').value, 'fred');
});

run('voltar com algo digitado pergunta antes; salvar volta para a ficha', {}, async page => {
  await page.click('Dora Exemplo');
  await page.click('Editar');
  await page.type(page.field('Nome'), 'Dora Modelo');
  await page.back();
  assert.match(page.top().textContent, /Descartar o que você digitou\?/);
  await page.click('Continuar preenchendo');
  assert.equal(page.field('Nome').value, 'Dora Modelo');
  await page.submit();
  assert.equal(page.place(), '/interessados?lead=4');
  assert.match(page.drawer('lead-sheet').textContent, /Dora Modelo/);
  await page.click('Registrar contato');
  await page.type(page.field('O que ficou combinado'), 'Vai falar com a família');
  await page.back();
  assert.match(page.top().textContent, /O contato ainda não foi salvo/);
  await page.click('Descartar');
  assert.equal(page.place(), '/interessados?lead=4');
  assert.equal(page.button('Salvar contato'), undefined);
});

run('a ficha de quem não existe mais fecha sozinha', { url: '/interessados?lead=77' }, async page => {
  assert.equal(page.place(), '/interessados');
  assert.equal(page.names().length, 4);
});
