import { AVAILABILITY_REVIEW_DAYS } from '../components/properties/propertyConstants.js';
import { summarizeClientCommissions } from './clientCommission.js';
import { clientNeedsAttention } from './clientStatus.js';
import { daysInClientStatus, isStalledClient } from './clientStatusAge.js';
import { SIGNED_CLIENT_STATUSES, signatureMonth, signedStageNeedsAttention } from './signedStage.js';
import { taskToday } from './taskDates.js';

const isSigned = client => SIGNED_CLIENT_STATUSES.includes(client.status);
const isActive = client => !isSigned(client) && client.status !== 'Arquivado';

// "2026-01" -> "2025-12".
const previousMonth = month => {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7);
};

// Números do Dashboard, com as mesmas regras da tela de Clientes: o que aparece aqui é o que a lista mostra.
export function summarizeClients(clients, now = new Date()) {
  const active = clients.filter(isActive);
  const signed = clients.filter(isSigned);
  const month = taskToday(now).slice(0, 7);
  const lastMonth = previousMonth(month);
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
    lastMonth,
    signedThisMonth: signed.filter(client => signatureMonth(client) === month).length,
    signedLastMonth: signed.filter(client => signatureMonth(client) === lastMonth).length,
    signedWithoutDate: signed.filter(client => !client.dataAssinaturaContrato).length,
  };
}

const daysInStage = (client, now) => (isSigned(client)
  ? daysInClientStatus({ status: client.etapaPosAssinatura, statusSince: client.etapaPosAssinaturaEm }, now)
  : daysInClientStatus(client, now));

// Clientes que pedem ação hoje: etapa que depende da equipe, parados e assinados com pendência.
// Quem espera há mais tempo vem primeiro; sem data registrada, no fim.
export function clientPriorities(clients, now = new Date()) {
  return clients
    .filter(client => (isSigned(client)
      ? signedStageNeedsAttention(client)
      : isActive(client) && (clientNeedsAttention(client) || isStalledClient(client, now))))
    .map(client => ({ client, signed: isSigned(client), days: daysInStage(client, now) }))
    .sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || String(a.client.nome || '').localeCompare(String(b.client.nome || ''), 'pt-BR'));
}

const daysSince = (value, now) => {
  const time = value ? new Date(value).getTime() : NaN;
  return Number.isNaN(time) ? null : Math.max(0, Math.floor((now - time) / 86400000));
};

// Imóveis com a disponibilidade a confirmar: os marcados para confirmar, depois os nunca revisados e os mais antigos.
export function propertiesToReview(properties, now = new Date()) {
  return properties
    .map(property => ({ property, confirming: property.status === 'Confirmando disponibilidade', days: daysSince(property.lastAvailabilityCheck, now) }))
    .filter(({ property, confirming, days }) => confirming || (property.status === 'Disponível' && (days === null || days >= AVAILABILITY_REVIEW_DAYS)))
    .sort((a, b) => Number(b.confirming) - Number(a.confirming) || (b.days ?? Infinity) - (a.days ?? Infinity) || a.property.id - b.property.id);
}
