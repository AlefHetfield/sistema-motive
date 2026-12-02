// Etapas do processo de financiamento, agrupadas pelas fases usadas no Kanban.
export const CLIENT_STATUS_PHASES = [
    { label: 'Cadastro', statuses: ['Documentação Recebida', 'Aprovado'] },
    { label: 'Engenharia', statuses: ['Solicitando Engenharia', 'Engenharia Solicitada'] },
    { label: 'FGTS e fichas', statuses: ['Baixando FGTS', 'Preenchendo Fichas', 'Assinando Fichas', 'Finalizando'] },
    { label: 'Conformidade', statuses: ['Aguardando Reserva', 'Enviando para Conformidade', 'Aguardando Conformidade', 'Inconforme'] },
    { label: 'Contrato', statuses: ['Conforme - Ag. Contrato', 'Assinando Contrato'] },
];

// Status dos clientes ativos, na ordem do processo.
export const ACTIVE_CLIENT_STATUSES = CLIENT_STATUS_PHASES.flatMap(phase => phase.statuses);
