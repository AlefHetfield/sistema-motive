// Nome do produto de uma simulação, calculada agora ou salva no cliente.
// Fica fora de housingSimulator.js para não levar a tabela de municípios a quem só exibe o nome.
export const PRO_COTISTA = 'Pró-Cotista';

// Na CAIXA, o enquadramento que não é SBPE nem Pró-Cotista é uma faixa do MCMV.
export function isMcmvProgram({ bank, program } = {}) {
  return bank === 'CAIXA' && program !== 'SBPE' && program !== PRO_COTISTA;
}

// "MCMV — Faixa 2", "SBPE", "Pró-Cotista", "Bradesco SAC".
export function productName(simulation, separator = ' — ') {
  return isMcmvProgram(simulation) ? `MCMV${separator}${simulation.program}` : simulation.program;
}
