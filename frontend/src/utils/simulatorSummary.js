import { productName } from './housingProduct.js';
import { money, rate, tooOld } from './simulatorForm.js';

/** A mensagem do WhatsApp. */
export function buildShareSummary(result, now = new Date()) {
  const generatedAt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(now);
  return [
    '🏠 *SIMULAÇÃO HABITACIONAL*',
    '',
    `🏦 *Instituição:* ${result.bank === 'CAIXA' ? 'CAIXA' : 'Bradesco'}`,
    `📋 *Produto:* ${productName(result)}`,
    `📊 *Sistema:* ${result.system}`,
    '',
    '💰 *RESUMO FINANCEIRO*',
    `• Valor do imóvel: *${money(result.propertyValue)}*`,
    `• Valor financiado: *${money(result.financed)}*`,
    `• Entrada necessária: *${money(result.requiredEntry)}*`,
    `• Valor parcela: *${money(result.installment.total)}*`,
    '',
    '📌 *CONDIÇÕES DA SIMULAÇÃO*',
    `• Prazo: *${result.term} meses*`,
    `• Taxa efetiva: *${rate(result.rate.effective)} a.a.*`,
    `• Cota utilizada: *${rate(result.quota)}*`,
    '',
    '⚠️ _Valores estimados, sujeitos à análise de crédito, avaliação do imóvel e regras vigentes da instituição financeira._',
    `_Simulação gerada em ${generatedAt}._`,
  ].join('\n');
}

const isGenericSuccess = alert => alert.code === 'ok' || (!alert.code && /^Simulação compatível/.test(alert.message));

// O aviso com o detalhe que ajuda a explicar o número ao cliente.
function describeAlert(alert, result) {
  if (alert.code === 'target') return 'O financiamento foi reduzido para caber na parcela desejada.';
  if (alert.code === 'income') return `A renda limita o financiamento: a parcela pode ser de até ${money(result.maxPayment)} (${Math.round(result.commitment * 100)}% da renda).`;
  if (alert.code === 'term-max' && result.maxTerm === result.ageTerm && result.ageTerm < 420) return `Prazo máximo de ${result.term} meses pela idade: o contrato precisa terminar até os 80 anos e 6 meses.`;
  return alert.message;
}

// Sem entrada nem financiamento informados, valer a menor entrada não é um ajuste; e o prazo máximo só merece aviso se for o da idade.
const worthSaying = (alert, result, informed) => !(alert.code === 'quota' && !informed) && !(alert.code === 'term-max' && !(result.maxTerm === result.ageTerm && result.ageTerm < 420)) && !isGenericSuccess(alert);

/**
 * Como a simulação ficou: `tone` (ok, adjusted ou blocked), os motivos e as observações. `informed` diz se a pessoa
 * preencheu a entrada ou o valor financiado.
 */
export function diagnose(result, informed = false) {
  const named = types => result.alerts.filter(alert => types.includes(alert.code === 'target' ? 'warning' : alert.type) && worthSaying(alert, result, informed));
  const blocked = result.fatal || named(['error']).length > 0;
  // Fora da linha, os ajustes não interessam: só os impedimentos. O município só falta quando a linha já está fora por outro motivo.
  const errors = named(['error']).filter(alert => !['mcmv-municipality', 'age'].includes(alert.code));
  const reasons = (blocked ? errors : named(['warning'])).map(alert => describeAlert(alert, result));
  if (tooOld(result)) reasons.unshift('A idade não permite financiar: o contrato precisa terminar até os 80 anos e 6 meses.');
  const notes = blocked ? [] : named(['info', 'success']).map(alert => describeAlert(alert, result));
  return { tone: blocked ? 'blocked' : reasons.length ? 'adjusted' : 'ok', reasons, notes };
}
