// Etapas do processo de financiamento, agrupadas pelas fases usadas no Kanban.
export const CLIENT_STATUS_PHASES = [
    { label: 'Cadastro', statuses: ['Documentação Recebida', 'Aprovado'] },
    { label: 'Engenharia', statuses: ['Solicitando Engenharia', 'Engenharia Solicitada'] },
    { label: 'FGTS e fichas', short: 'FGTS', statuses: ['Baixando FGTS', 'Preenchendo Fichas', 'Assinando Fichas', 'Finalizando'] },
    { label: 'Conformidade', short: 'Conform.', statuses: ['Aguardando Reserva', 'Enviando para Conformidade', 'Aguardando Conformidade', 'Inconforme'] },
    { label: 'Contrato', statuses: ['Conforme - Ag. Contrato', 'Assinando Contrato'] },
];

// Status dos clientes ativos, na ordem do processo.
export const ACTIVE_CLIENT_STATUSES = CLIENT_STATUS_PHASES.flatMap(phase => phase.statuses);

// Posição da fase de um status no processo; -1 para os que estão fora dele (assinado, arquivado).
export const clientPhaseIndex = status => CLIENT_STATUS_PHASES.findIndex(phase => phase.statuses.includes(status));

// Etapas que dependem de uma ação da equipe; quem está em espera fica de fora.
const ATTENTION_STATUSES = ['Inconforme', 'Aguardando Reserva', 'Aguardando Conformidade'];
export const clientNeedsAttention = client => !client.emEspera && ATTENTION_STATUSES.includes(client.status);
