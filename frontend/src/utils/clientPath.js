// O caminho do cliente: do cadastro à assinatura (ativos) e da assinatura à garantia conforme (assinados).
// Cada passo da régua é uma etapa; a barra de cada cliente vai do começo até a etapa em que ele está.
import { ACTIVE_CLIENT_STATUSES, CLIENT_STATUS_PHASES } from './clientStatus.js';
import { daysInClientStatus, isStalledClient } from './clientStatusAge.js';
import { NO_SIGNED_STAGE_LABEL, SIGNED_CLIENT_STATUSES, SIGNED_STAGE_STEPS, signedStageNeedsAttention, signedStepIndex } from './signedStage.js';
import { taskToday } from './taskDates.js';

// Respostas negativas não são um passo à frente: ficam no mesmo ponto da etapa que as causou.
const SETBACKS = { Inconforme: 'Aguardando Conformidade' };

export const PATHS = {
  active: {
    label: 'Fases do processo',
    phases: CLIENT_STATUS_PHASES.map(({ label, short, statuses }) => ({ label, short, steps: statuses.filter(status => !SETBACKS[status]) })),
    // Depois do último passo há a casa da assinatura, onde o processo é concluído.
    end: true,
  },
  signed: {
    label: 'Andamento depois da assinatura',
    phases: SIGNED_STAGE_STEPS.map(({ label, stages }) => ({ label, steps: [stages[0] ?? null] })),
    end: false,
  },
};

const stepsOf = path => path.phases.flatMap(phase => phase.steps);
const ACTIVE_STEPS = stepsOf(PATHS.active);

// A casa da assinatura é um pouco mais larga: nela cabe "Concluir".
const END_WIDTH = 1.5;

/** Medidas da régua: quantas casas, onde começa cada fase e quantas etapas ela tem. */
export function pathScale(tab) {
  const path = PATHS[tab];
  let start = 0;
  const phases = path.phases.map(phase => { const from = start; start += phase.steps.length; return { ...phase, from, to: start }; });
  return { phases, steps: stepsOf(path), units: start + (path.end ? END_WIDTH : 0), end: path.end ? start : null };
}
export const SCALES = { active: pathScale('active'), signed: pathScale('signed') };

export const clientTab = client => (SIGNED_CLIENT_STATUSES.includes(client.status) ? 'signed' : client.status === 'Arquivado' ? 'archived' : 'active');

/** O passo (a partir de 0) em que o cliente está; -1 quando a etapa não é conhecida. */
export function pathStep(client) {
  if (clientTab(client) === 'signed') return signedStepIndex(client.etapaPosAssinatura);
  return ACTIVE_STEPS.indexOf(SETBACKS[client.status] || client.status);
}
export const phaseAt = (tab, step) => SCALES[tab].phases.findIndex(phase => step >= phase.from && step < phase.to);

export const stageName = client => (clientTab(client) === 'signed' ? client.etapaPosAssinatura || NO_SIGNED_STAGE_LABEL : client.status || 'Sem etapa');

const DAY = 86400000;
/** Há quantos dias o cliente está na etapa. Quem só assinou conta desde a assinatura, que é uma data sem hora. */
export function stageDays(client, now = new Date()) {
  if (clientTab(client) !== 'signed') return daysInClientStatus(client, now);
  if (client.etapaPosAssinatura) return daysInClientStatus({ status: client.etapaPosAssinatura, statusSince: client.etapaPosAssinaturaEm }, now);
  if (!client.dataAssinaturaContrato) return null;
  const days = Math.round((Date.parse(taskToday(now)) - Date.parse(new Date(client.dataAssinaturaContrato).toISOString().slice(0, 10))) / DAY);
  return days >= 0 ? days : null;
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
export const daysLabel = days => (days === null ? '' : days === 0 ? 'desde hoje' : `há ${plural(days, 'dia', 'dias')}`);

/** 'waiting' (em espera), 'alert' (parado ou com resposta negativa) ou 'moving'. */
export function pathState(client, now = new Date()) {
  if (clientTab(client) === 'signed') return signedStageNeedsAttention(client) ? 'alert' : 'moving';
  if (client.emEspera) return 'waiting';
  return isStalledClient(client, now) || SETBACKS[client.status] ? 'alert' : 'moving';
}

/** Os trechos já percorridos, um por fase, até a etapa atual (que fica de fora: ela é a ponta da barra). */
export const doneSegments = (tab, step) => SCALES[tab].phases
  .filter(phase => phase.from < step)
  .map(phase => ({ from: phase.from, to: Math.min(phase.to, step) }));

// A etapa seguinte. Depois de uma resposta negativa, o caminho é enviar de novo.
const AFTER_STATUS = { 'Aguardando Conformidade': 'Conforme - Ag. Contrato', Inconforme: 'Enviando para Conformidade' };
const AFTER_STAGE = { '': 'Em Registro', 'Em Registro': 'Garantia Enviada', Exigência: 'Em Registro', 'Garantia Enviada': 'Garantia Conforme', 'Garantia Inconforme': 'Garantia Enviada' };
const LAST_STATUS = ACTIVE_CLIENT_STATUSES.at(-1);

/** A próxima etapa do cliente, `{ finish: true }` quando falta só assinar, ou null. */
export function nextStage(client) {
  const tab = clientTab(client);
  if (tab === 'signed') { const stage = AFTER_STAGE[client.etapaPosAssinatura || '']; return stage ? { stage } : null; }
  if (tab !== 'active' || client.emEspera) return null;
  if (client.status === LAST_STATUS) return { finish: true };
  const stage = AFTER_STATUS[client.status] || ACTIVE_CLIENT_STATUSES[ACTIVE_CLIENT_STATUSES.indexOf(client.status) + 1];
  return stage ? { stage } : null;
}

/** O que gravar para pôr o cliente numa etapa; null quando ele já está nela. */
export function stagePatch(client, stage) {
  if (clientTab(client) === 'signed') return (client.etapaPosAssinatura || null) === (stage || null) ? null : { etapaPosAssinatura: stage || null };
  return client.status === stage ? null : { status: stage };
}

/** O que mostrar enquanto grava: a etapa nova, contando a partir de agora. */
export const stageFields = (patch, now = new Date()) => ({
  ...patch,
  ...('status' in patch ? { statusSince: now.toISOString() } : { etapaPosAssinaturaEm: patch.etapaPosAssinatura ? now.toISOString() : null }),
});

const dateBR = value => (value ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(new Date(value)) : '');
export const formatDay = dateBR;

/** O aviso da retomada, para quem está em espera. */
export function resumeLabel(client, today) {
  if (!client.dataRetomada) return { text: 'Sem previsão de retomada', due: false };
  const day = new Date(client.dataRetomada).toISOString().slice(0, 10);
  if (day < today) return { text: `Retomada atrasada, era ${dateBR(client.dataRetomada)}`, due: true };
  return day === today ? { text: 'Retomar hoje', due: true } : { text: `Retomar em ${dateBR(client.dataRetomada)}`, due: false };
}

/** Texto do andamento, para mandar ao corretor. Sem CPF, sem valores e sem observações. */
export function progressText(client, now = new Date()) {
  const next = nextStage(client);
  const age = daysLabel(stageDays(client, now));
  const place = [client.imovel, client.cidade].filter(Boolean).join(', ');
  return [
    `*${client.nome || 'Cliente'}*`,
    place && `Imóvel: ${place}`,
    `Etapa: ${stageName(client)}${age ? ` (${age})` : ''}`,
    client.emEspera && `Em espera: ${client.motivoEspera || 'motivo não informado'}${client.dataRetomada ? `, retomada prevista para ${dateBR(client.dataRetomada)}` : ''}`,
    next && `Próxima etapa: ${next.finish ? 'assinatura do contrato' : next.stage}`,
    client.dataAssinaturaContrato && clientTab(client) !== 'active' && `Contrato assinado em ${dateBR(client.dataAssinaturaContrato)}`,
  ].filter(Boolean).join('\n');
}

/** Quanto tempo o cliente ficou na etapa que cada mudança encerrou: Map do id da atividade para `{ days, stage }`. */
export function stageStays(activities) {
  const moves = activities.filter(item => item.action === 'created' || (item.statusDepois && item.statusAntes !== item.statusDepois))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const stays = new Map();
  moves.forEach((move, index) => {
    const before = moves[index + 1];
    if (!before || before.statusDepois !== move.statusAntes) return;
    const days = daysInClientStatus({ status: move.statusAntes, statusSince: before.createdAt }, new Date(move.createdAt));
    if (days !== null) stays.set(move.id, { days, stage: move.statusAntes });
  });
  return stays;
}
