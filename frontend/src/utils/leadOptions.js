// As escolhas do cadastro de interessados. Usado também pela API (Dockerfile): o que não está aqui não é gravado.
export const OPEN_STAGES = [
  { value: 'NEW', label: 'Novo' },
  { value: 'TALKING', label: 'Em conversa' },
  { value: 'VISITING', label: 'Visitando' },
  { value: 'CLOSING', label: 'Fechando' },
];
export const STAGE_LABELS = { ...Object.fromEntries(OPEN_STAGES.map(({ value, label }) => [value, label])), WON: 'Virou cliente', LOST: 'Desistiu' };
export const isOpenStage = stage => OPEN_STAGES.some(({ value }) => value === stage);

export const LEAD_SOURCES = ['Instagram', 'Facebook', 'WhatsApp', 'Site', 'Portal de imóveis', 'Placa no imóvel', 'Indicação', 'Veio à imobiliária', 'Outro'];
export const LEAD_PROPERTY_TYPES = ['Casa', 'Sobrado', 'Apartamento', 'Terreno', 'Chácara', 'Comercial'];
export const LOST_REASONS = ['Comprou com outra pessoa', 'Crédito não aprovado', 'Desistiu de comprar', 'Não responde', 'Não temos o que procura', 'Outro motivo'];

/** O WhatsApp só com DDD e número. Sem DDD ou com dígitos demais: ''. */
export function phoneDigits(value) {
  const digits = String(value ?? '').replace(/\D/g, '').replace(/^0+/, '');
  const local = digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits;
  return [10, 11].includes(local.length) ? local : '';
}
