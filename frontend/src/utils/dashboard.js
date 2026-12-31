import { summarizeClientCommissions } from './clientCommission.js';
import { CLIENT_STATUS_PHASES, clientNeedsAttention, clientPhaseIndex } from './clientStatus.js';
import { daysInClientStatus, isStalledClient, STALLED_CLIENT_DAYS } from './clientStatusAge.js';
import { initialFilters, propertiesLink, propertyFilter } from './propertyMapView.js';
import { SIGNED_CLIENT_STATUSES, signatureMonth, signedStageNeedsAttention } from './signedStage.js';
import { taskToday } from './taskDates.js';

const isSigned = client => SIGNED_CLIENT_STATUSES.includes(client.status);
const isActive = client => !isSigned(client) && client.status !== 'Arquivado';

// ("2026-01", 1) -> "2025-12".
const monthsBefore = (month, count) => {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 - count, 1)).toISOString().slice(0, 7);
};

// Números do Dashboard, com as mesmas regras da tela de Clientes: o que aparece aqui é o que a lista mostra.
export function summarizeClients(clients, now = new Date()) {
  const active = clients.filter(isActive);
  const signed = clients.filter(isSigned);
  const month = taskToday(now).slice(0, 7);
  // Os últimos seis meses, do mais antigo até o atual.
  const signedMonths = [5, 4, 3, 2, 1, 0].map(count => monthsBefore(month, count))
    .map(value => ({ month: value, count: signed.filter(client => signatureMonth(client) === value).length }));
  return {
    active,
    waiting: active.filter(client => client.emEspera).length,
    attention: active.filter(clientNeedsAttention),
    stalled: active.filter(client => isStalledClient(client, now)),
    financing: active.reduce((sum, client) => sum + (Number(client.valorFinanciado) || 0), 0),
    // Comissões ainda não pagas das vendas em andamento e das já assinadas (as arquivadas ficam de fora).
    commissions: summarizeClientCommissions([...active, ...signed].filter(client => client.comissaoPaga !== true)),
    signedCommissions: summarizeClientCommissions(signed.filter(client => client.comissaoPaga !== true)),
    month,
    lastMonth: signedMonths.at(-2).month,
    signedMonths,
    signedThisMonth: signedMonths.at(-1).count,
    signedLastMonth: signedMonths.at(-2).count,
    signedWithoutDate: signed.filter(client => !client.dataAssinaturaContrato).length,
  };
}

const daysInStage = (client, now) => (isSigned(client)
  ? daysInClientStatus({ status: client.etapaPosAssinatura, statusSince: client.etapaPosAssinaturaEm }, now)
  : daysInClientStatus(client, now));

// Mais tempo na etapa primeiro; sem data registrada, no fim.
const oldestFirst = (a, b) => (b.days ?? -1) - (a.days ?? -1) || String(a.client.nome || '').localeCompare(String(b.client.nome || ''), 'pt-BR');

// Clientes que pedem ação hoje: etapa que depende da equipe, parados e assinados com pendência.
export function clientPriorities(clients, now = new Date()) {
  return clients
    .filter(client => (isSigned(client)
      ? signedStageNeedsAttention(client)
      : isActive(client) && (clientNeedsAttention(client) || isStalledClient(client, now))))
    .map(client => ({ client, signed: isSigned(client), days: daysInStage(client, now) }))
    .sort(oldestFirst);
}

// A barra mais alta vale pelo menos isto: com todos em dia, 3 dias não podem parecer muito.
const SHORTEST_SCALE = 30;

/**
 * As barras do topo do Dashboard: uma por cliente ativo, na fase dele. `share` (0 a 1) é a altura, pela raiz
 * quadrada dos dias, para um caso de quatro meses não achatar os outros; `limit` é a altura da linha dos 7 dias.
 * `state`: 'moving', 'stalled' (parado), 'waiting' (em espera) ou 'undated' (sem data da etapa).
 */
export function clientSkyline(clients, now = new Date()) {
  const bars = clients.filter(isActive).map(client => {
    const days = daysInClientStatus(client, now);
    const state = client.emEspera ? 'waiting' : days === null ? 'undated' : isStalledClient(client, now) ? 'stalled' : 'moving';
    return { client, days, state };
  }).sort(oldestFirst);
  const scale = Math.max(SHORTEST_SCALE, bars[0]?.days ?? 0);
  const height = days => Math.sqrt((days ?? 0) / scale);
  const counts = { moving: 0, stalled: 0, waiting: 0, undated: 0 };
  bars.forEach(bar => { counts[bar.state] += 1; });
  return {
    phases: CLIENT_STATUS_PHASES.map(({ label, short }, index) => ({
      label, short, index,
      bars: bars.filter(bar => clientPhaseIndex(bar.client.status) === index).map(bar => ({ ...bar, share: height(bar.days) })),
    })),
    limit: height(STALLED_CLIENT_DAYS),
    counts,
  };
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

// "há 12 dias em Inconforme": há quanto tempo e em que etapa o cliente está.
export function stageAge({ client, signed, days }) {
  const stage = signed ? client.etapaPosAssinatura : client.status;
  if (days === null) return `em ${stage}`;
  return days === 0 ? `desde hoje em ${stage}` : `há ${plural(days, 'dia', 'dias')} em ${stage}`;
}

// A frase do topo: quantos clientes estão parados e por quem começar (`first`, null quando ninguém espera).
export function dashboardHeadline({ active, stalled }, priorities) {
  const first = priorities[0] ? { ...priorities[0], where: stageAge(priorities[0]) } : null;
  const lead = stalled.length > 0 ? `${plural(stalled.length, 'cliente parado', 'clientes parados')}.`
    : first ? `${plural(priorities.length, 'cliente esperando', 'clientes esperando')} por você.`
      : active.length > 0 ? 'Nenhum cliente parado.' : 'Nenhum cliente em andamento.';
  return { lead, first };
}

// Imóveis com a disponibilidade a conferir, contados com o filtro da tela de Imóveis: o link abre esses mesmos.
export function propertyReviews(properties) {
  return [
    { key: 'stale', status: 'Disponível', pending: 'availability' },
    { key: 'confirming', status: 'Confirmando disponibilidade' },
  ].map(({ key, ...filters }) => ({
    key, to: propertiesLink(filters), count: properties.filter(propertyFilter({ ...initialFilters, ...filters })).length,
  })).filter(item => item.count > 0);
}
