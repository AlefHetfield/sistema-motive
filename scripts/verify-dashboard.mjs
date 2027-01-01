import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientsLink, readClientsLink, withoutClientsLink } from '../frontend/src/utils/clientLinks.js';
import { clientPriorities, clientSkyline, dashboardHeadline, propertyReviews, summarizeClients } from '../frontend/src/utils/dashboard.js';
import { PROPERTIES_LINK_USED, propertiesLink, propertyFilter, readPropertiesLink } from '../frontend/src/utils/propertyMapView.js';

const now = new Date('2027-01-05T15:00:00Z');
const ago = days => new Date(now.getTime() - days * 86400000).toISOString();
let nextId = 1;
const client = fields => ({ id: nextId++, nome: `Cliente ${nextId}`, status: 'Aprovado', statusSince: ago(1), ultimaAtualizacao: ago(0), ...fields });

test('parado conta o tempo na etapa, mesmo com o cadastro editado hoje', () => {
  const { stalled } = summarizeClients([
    client({ nome: 'Parada', statusSince: ago(12) }),
    client({ nome: 'Recente', statusSince: ago(2), ultimaAtualizacao: ago(30) }),
    client({ nome: 'Em espera', statusSince: ago(40), emEspera: true }),
  ], now);
  assert.deepEqual(stalled.map(item => item.nome), ['Parada']);
});

test('aguardando ação inclui "Aguardando Conformidade" e deixa de fora quem está em espera', () => {
  const { attention, waiting } = summarizeClients([
    client({ status: 'Inconforme' }), client({ status: 'Aguardando Reserva' }), client({ status: 'Aguardando Conformidade' }),
    client({ status: 'Inconforme', emEspera: true }), client({ status: 'Aprovado' }), client({ status: 'Arquivado' }),
  ], now);
  assert.equal(attention.length, 3);
  assert.equal(waiting, 1);
});

test('assinados no mês usam só a data de assinatura, inclusive no dia 1º e na virada do ano', () => {
  const signed = date => client({ status: 'Assinado-Movido', dataAssinaturaContrato: date });
  const summary = summarizeClients([
    signed('2027-01-01T00:00:00.000Z'), signed('2026-12-31T00:00:00.000Z'), signed('2026-12-01T00:00:00.000Z'), signed(null),
  ], now);
  assert.deepEqual([summary.month, summary.lastMonth], ['2027-01', '2026-12']);
  assert.deepEqual([summary.signedThisMonth, summary.signedLastMonth, summary.signedWithoutDate], [1, 2, 1]);
  assert.deepEqual(summary.signedMonths.map(item => [item.month, item.count]), [['2026-08', 0], ['2026-09', 0], ['2026-10', 0], ['2026-11', 0], ['2026-12', 2], ['2027-01', 1]]);
});

test('comissões somam só vendas não pagas e separam as já assinadas', () => {
  const sale = fields => client({ venda: true, comissaoEstimada: '1000.00', ...fields });
  const summary = summarizeClients([
    sale(), sale({ status: 'Assinado' }), sale({ status: 'Assinado', comissaoPaga: true }), sale({ status: 'Arquivado' }), client({ comissaoEstimada: '500.00' }),
  ], now);
  assert.deepEqual([summary.commissions.total, summary.commissions.count], ['2000.00', 2]);
  assert.deepEqual([summary.signedCommissions.total, summary.signedCommissions.count], ['1000.00', 1]);
});

test('prioridades: mais antigo primeiro, assinados com pendência entram, sem data vai para o fim', () => {
  const list = clientPriorities([
    client({ nome: 'Inconforme nova', status: 'Inconforme', statusSince: ago(1) }),
    client({ nome: 'Sem data', status: 'Inconforme', statusSince: null }),
    client({ nome: 'Parada', statusSince: ago(20) }),
    client({ nome: 'Exigência', status: 'Assinado-Movido', statusSince: ago(90), etapaPosAssinatura: 'Exigência', etapaPosAssinaturaEm: ago(5) }),
    client({ nome: 'Em registro', status: 'Assinado-Movido', etapaPosAssinatura: 'Em Registro', etapaPosAssinaturaEm: ago(50) }),
    client({ nome: 'Arquivada', status: 'Arquivado', statusSince: ago(50), etapaPosAssinatura: 'Exigência' }),
    client({ nome: 'Em dia' }),
  ], now);
  assert.deepEqual(list.map(item => [item.client.nome, item.days]), [['Parada', 20], ['Exigência', 5], ['Inconforme nova', 1], ['Sem data', null]]);
});

test('barras: uma por cliente ativo, na fase dele, da mais antiga para a mais nova', () => {
  const { phases, counts } = clientSkyline([
    client({ nome: 'Nova', status: 'Inconforme', statusSince: ago(2) }),
    client({ nome: 'Antiga', status: 'Aguardando Reserva', statusSince: ago(90) }),
    client({ nome: 'Em espera', status: 'Inconforme', statusSince: ago(30), emEspera: true }),
    client({ nome: 'Sem data', status: 'Inconforme', statusSince: null }),
    client({ nome: 'Cadastro', statusSince: ago(7) }),
    client({ status: 'Assinado-Movido' }), client({ status: 'Arquivado' }),
  ], now);
  assert.deepEqual(phases.map(phase => phase.label), ['Cadastro', 'Engenharia', 'FGTS e fichas', 'Conformidade', 'Contrato']);
  assert.deepEqual(phases.map(phase => phase.bars.map(bar => [bar.client.nome, bar.days, bar.state])), [
    [['Cadastro', 7, 'stalled']], [], [],
    [['Antiga', 90, 'stalled'], ['Em espera', 30, 'waiting'], ['Nova', 2, 'moving'], ['Sem data', null, 'undated']], [],
  ]);
  assert.deepEqual(counts, { moving: 1, stalled: 2, waiting: 1, undated: 1 });
});

test('altura das barras: a mais antiga é a maior, e só quem chegou a 7 dias alcança a linha', () => {
  const read = days => {
    const { phases, limit } = clientSkyline(days.map(value => client({ statusSince: ago(value) })), now);
    return { shares: phases[0].bars.map(bar => bar.share), limit };
  };
  const old = read([120, 8, 7, 6, 0]);
  assert.equal(old.shares[0], 1);
  assert.equal(old.shares[2], old.limit);
  assert.ok(old.shares[1] > old.limit && old.shares[3] < old.limit);
  assert.equal(old.shares[4], 0);
  // Com todos em dia, a escala não estica: 3 dias continuam abaixo da linha.
  const fresh = read([3, 1]);
  assert.ok(fresh.shares[0] < fresh.limit && fresh.limit < 1);
});

test('a frase do topo diz quantos estão parados e por quem começar', () => {
  const read = clients => {
    const summary = summarizeClients(clients, now);
    const { lead, first } = dashboardHeadline(summary, clientPriorities(clients, now));
    return [lead, first && `${first.client.nome}, ${first.where}`];
  };
  assert.deepEqual(read([client({ nome: 'Ana', status: 'Inconforme', statusSince: ago(12) }), client({ statusSince: ago(9) }), client()]), ['2 clientes parados.', 'Ana, há 12 dias em Inconforme']);
  assert.deepEqual(read([client({ nome: 'Bia', statusSince: ago(8) })]), ['1 cliente parado.', 'Bia, há 8 dias em Aprovado']);
  assert.deepEqual(read([client({ nome: 'Caio', status: 'Inconforme', statusSince: ago(1) })]), ['1 cliente esperando por você.', 'Caio, há 1 dia em Inconforme']);
  assert.deepEqual(read([client({ nome: 'Davi', status: 'Inconforme', statusSince: ago(0) })]), ['1 cliente esperando por você.', 'Davi, desde hoje em Inconforme']);
  assert.deepEqual(read([client({ nome: 'Eva', status: 'Inconforme', statusSince: null })]), ['1 cliente esperando por você.', 'Eva, em Inconforme']);
  assert.deepEqual(read([client({ nome: 'Fio', status: 'Assinado', etapaPosAssinatura: 'Exigência', etapaPosAssinaturaEm: ago(5) })]), ['1 cliente esperando por você.', 'Fio, há 5 dias em Exigência']);
  assert.deepEqual(read([client(), client({ emEspera: true, statusSince: ago(50) })]), ['Nenhum cliente parado.', null]);
  assert.deepEqual(read([client({ status: 'Arquivado' })]), ['Nenhum cliente em andamento.', null]);
});

test('imóveis para confirmar: o número é o mesmo que a tela de Imóveis mostra ao abrir o link', () => {
  const daysAgo = days => new Date(Date.now() - days * 86400000).toISOString();
  const property = (id, status, days) => ({ id, status, lastAvailabilityCheck: days === null ? null : daysAgo(days) });
  const list = [
    property(1, 'Disponível', 20), property(2, 'Disponível', 3), property(3, 'Disponível', null), property(4, 'Indisponível', 90),
    property(5, 'Confirmando disponibilidade', 1), property(6, 'Em negociação', null),
  ];
  const reviews = propertyReviews(list);
  assert.deepEqual(reviews.map(item => [item.key, item.count]), [['stale', 2], ['confirming', 1]]);
  for (const { count, to } of reviews) {
    const filters = readPropertiesLink(new URLSearchParams(to.split('?')[1]));
    assert.equal(list.filter(propertyFilter(filters)).length, count);
  }
  assert.deepEqual(propertyReviews([property(2, 'Disponível', 3)]), []);
});

test('o endereço de Imóveis ignora filtros inválidos e não mexe no resto do link', () => {
  assert.equal(propertiesLink(), '/properties-map');
  assert.equal(readPropertiesLink(new URLSearchParams('property=4')), null);
  assert.equal(readPropertiesLink(new URLSearchParams('situacao=Qualquer&pendencia=x')), null);
  assert.equal(readPropertiesLink(new URLSearchParams('pendencia=cadastro')).pending, 'incomplete');
  const written = new URL(propertiesLink({ status: 'Disponível', pending: 'incomplete' }), 'http://motive.test').searchParams;
  assert.deepEqual(PROPERTIES_LINK_USED, Object.fromEntries([...written.keys()].map(key => [key, null])), 'a tela tira do endereço só o que o Dashboard escreveu');
});

test('o endereço de Clientes vai e volta com os mesmos filtros e ignora valores inválidos', () => {
  const read = link => readClientsLink(new URLSearchParams(link.split('?')[1]));
  assert.deepEqual(read(clientsLink({ phase: 3 })), { tab: 'active', phase: 3, month: '', sale: '' });
  assert.deepEqual(read(clientsLink({ tab: 'signed', month: '2026-12' })), { tab: 'signed', phase: null, month: '2026-12', sale: '' });
  assert.deepEqual(read(clientsLink({ tab: 'signed', sale: true })), { tab: 'signed', phase: null, month: '', sale: 'sim' });
  assert.equal(clientsLink(), '/clients?tab=active', 'sem a aba, a tela voltaria com os filtros que a pessoa deixou');
  assert.equal(readClientsLink(new URLSearchParams('client=4')), null);
  assert.deepEqual(readClientsLink(new URLSearchParams('tab=x&fase=99&mes=2026-13&venda=1')), { tab: 'active', phase: null, month: '', sale: '' });
  assert.equal(withoutClientsLink(new URLSearchParams('fase=2&client=4')).toString(), 'client=4');
});
