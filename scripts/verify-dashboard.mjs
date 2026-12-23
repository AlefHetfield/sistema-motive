import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientsLink, readClientsLink, withoutClientsLink } from '../frontend/src/utils/clientLinks.js';
import { clientPriorities, propertiesToReview, summarizeClients } from '../frontend/src/utils/dashboard.js';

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

test('imóveis para revisar: a confirmar, nunca revisados e vencidos, sem limite', () => {
  const property = (id, status, days) => ({ id, status, lastAvailabilityCheck: days === null ? null : ago(days) });
  const list = propertiesToReview([
    property(1, 'Disponível', 15), property(2, 'Disponível', 14), property(3, 'Disponível', null), property(4, 'Disponível', 90),
    property(5, 'Confirmando disponibilidade', 1), property(6, 'Vendido', 200),
  ], now);
  assert.deepEqual(list.map(item => item.property.id), [5, 3, 4, 1]);
});

test('o endereço de Clientes vai e volta com os mesmos filtros e ignora valores inválidos', () => {
  const read = link => readClientsLink(new URLSearchParams(link.split('?')[1]));
  assert.deepEqual(read(clientsLink({ phase: 3 })), { tab: 'active', phase: 3, month: '', sale: '' });
  assert.deepEqual(read(clientsLink({ tab: 'signed', month: '2026-12' })), { tab: 'signed', phase: null, month: '2026-12', sale: '' });
  assert.deepEqual(read(clientsLink({ tab: 'signed', sale: true })), { tab: 'signed', phase: null, month: '', sale: 'sim' });
  assert.equal(clientsLink(), '/clients');
  assert.equal(readClientsLink(new URLSearchParams('client=4')), null);
  assert.deepEqual(readClientsLink(new URLSearchParams('tab=x&fase=99&mes=2026-13&venda=1')), { tab: 'active', phase: null, month: '', sale: '' });
  assert.equal(withoutClientsLink(new URLSearchParams('fase=2&client=4')).toString(), 'client=4');
});
