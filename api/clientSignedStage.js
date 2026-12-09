import { SIGNED_CLIENT_STATUSES, isSignedStage } from '../frontend/src/utils/signedStage.js';

const fail = message => Object.assign(new Error(message), { status: 400 });
// Assinados e arquivados guardam a etapa; quem volta para os ativos perde a etapa.
const STATUSES_WITH_STAGE = [...SIGNED_CLIENT_STATUSES, 'Arquivado'];

/**
 * Aplica a etapa de registro e garantia aos dados que vão para o banco.
 * A data da etapa é sempre do servidor; ela muda só quando a etapa muda.
 * Devolve também a mudança, para o histórico do cliente.
 */
export function withSignedStage(data, current = null, now = new Date()) {
  const result = { ...data };
  delete result.etapaPosAssinaturaEm;

  const before = current?.etapaPosAssinatura ?? null;
  const status = Object.hasOwn(result, 'status') ? result.status : (current?.status ?? null);
  let after = before;

  if (Object.hasOwn(result, 'etapaPosAssinatura')) {
    after = result.etapaPosAssinatura === '' ? null : result.etapaPosAssinatura;
    if (after !== null && !isSignedStage(after)) throw fail('Escolha uma etapa de registro ou garantia válida.');
    if (after !== null && after !== before && !SIGNED_CLIENT_STATUSES.includes(status)) {
      throw fail('A etapa de registro e garantia só vale para clientes assinados.');
    }
  }
  if (!STATUSES_WITH_STAGE.includes(status)) after = null;

  delete result.etapaPosAssinatura;
  if (after === before) return { data: result, stageChange: null };
  result.etapaPosAssinatura = after;
  result.etapaPosAssinaturaEm = after ? now : null;
  return { data: result, stageChange: { etapaAntes: before, etapaDepois: after } };
}
