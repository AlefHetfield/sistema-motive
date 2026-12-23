// Etapas depois da assinatura: registro em cartório e garantia no banco.
// Ficam num campo próprio (etapaPosAssinatura); o status do cliente continua "Assinado".
export const SIGNED_STAGE_PHASES = [
    { label: 'Registro', statuses: ['Em Registro', 'Exigência'] },
    { label: 'Garantia', statuses: ['Garantia Enviada', 'Garantia Inconforme', 'Garantia Conforme'] },
];

export const SIGNED_STAGES = SIGNED_STAGE_PHASES.flatMap(phase => phase.statuses);

// Rótulo de quem ainda não tem etapa: só assinou.
export const NO_SIGNED_STAGE_LABEL = 'Assinado';

export const SIGNED_CLIENT_STATUSES = ['Assinado-Movido', 'Assinado'];

// Pendências que dependem da equipe; as demais etapas aguardam cartório ou banco.
export const SIGNED_STAGE_ATTENTION = ['Exigência', 'Garantia Inconforme'];
export const SIGNED_STAGE_IN_PROGRESS = ['Em Registro', 'Garantia Enviada'];

// Passos do andamento depois da assinatura; cada etapa marca o passo em que o cliente está.
export const SIGNED_STAGE_STEPS = [
    { label: 'Assinatura', stages: [] },
    { label: 'Registro', stages: ['Em Registro', 'Exigência'] },
    { label: 'Garantia', stages: ['Garantia Enviada', 'Garantia Inconforme'] },
    { label: 'Conforme', stages: ['Garantia Conforme'] },
];

export const signedStepIndex = stage => (stage ? SIGNED_STAGE_STEPS.findIndex(step => step.stages.includes(stage)) : 0);

export const isSignedStage = value => SIGNED_STAGES.includes(value);

export const signedStageNeedsAttention = client => SIGNED_STAGE_ATTENTION.includes(client?.etapaPosAssinatura);

// Ordem para classificar a lista: sem etapa primeiro, depois a ordem do processo.
export const signedStageOrder = stage => (stage ? SIGNED_STAGES.indexOf(stage) + 1 : 0);

// Mês da assinatura ("2026-12"). É só uma data, em UTC: no fuso local, o dia 1º cairia no mês anterior.
export const signatureMonth = client => (client.dataAssinaturaContrato ? new Date(client.dataAssinaturaContrato).toISOString().slice(0, 7) : '');
