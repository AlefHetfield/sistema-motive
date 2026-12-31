import { SBPE_RATES } from './housingSimulator.js';
import { municipalityOf, parseCurrency, rate, readinessOf, simulate, tooOld } from './simulatorForm.js';

const lowestRate = Math.min(...Object.values(SBPE_RATES).map(item => item.effective));
const highestRate = Math.max(...Object.values(SBPE_RATES).map(item => item.effective));

// As linhas comparadas, na ordem em que aparecem. `rule` aparece enquanto faltam dados para calcular.
const CAIXA_LINES = [
  { id: 'MCMV', bank: 'CAIXA', modality: 'MCMV', name: 'Minha Casa, Minha Vida', rule: 'Renda de até R$ 13.000 e imóvel de até R$ 600.000.' },
  { id: 'SBPE', bank: 'CAIXA', modality: 'SBPE', name: 'SBPE', rule: `Sem limite de renda nem de valor. Taxa de ${rate(lowestRate)} a ${rate(highestRate)}.` },
  { id: 'PROCOTISTA', bank: 'CAIXA', modality: 'PROCOTISTA', name: 'Pró-Cotista', rule: 'Para quem tem 3 anos de FGTS. Imóvel de até R$ 1.000.000.' },
];
const BRADESCO_LINE = { id: 'BRADESCO', bank: 'BRADESCO', modality: 'SBPE', name: 'Bradesco', rule: 'Financia até 80% do imóvel.' };

export const simulatorLines = bradescoEnabled => (bradescoEnabled ? [...CAIXA_LINES, BRADESCO_LINE] : CAIXA_LINES);
export const lineIdOf = form => (form.bank === 'BRADESCO' ? 'BRADESCO' : ['MCMV', 'PROCOTISTA'].includes(form.modality) ? form.modality : 'SBPE');

// Por que a linha não atende o cliente, em poucas palavras.
const BLOCKED = {
  'mcmv-income': 'Renda acima de R$ 13.000',
  'mcmv-value': 'Imóvel acima de R$ 600.000',
  'procotista-fgts': 'Exige 3 anos de FGTS',
  'procotista-value': 'Imóvel acima de R$ 1.000.000',
  'procotista-income': 'No usado, renda de até R$ 12.000',
};

const hasAlert = (result, code) => result.alerts.some(alert => alert.code === code);

/**
 * As linhas calculadas com os mesmos dados. `status`: `waiting` (faltam dados do cliente), `city` (falta só o
 * município), `blocked` (não atende, com o motivo em `reason`) ou `ok`. `best` marca a de menor entrada ou, quando a
 * entrada é a mesma, a de menor parcela. Enquanto falta o município, ninguém é marcado: a melhor pode ser a que não foi
 * calculada.
 */
export function compareLines(form, bradescoEnabled) {
  const { ready } = readinessOf({ ...form, bank: 'CAIXA', modality: 'SBPE' });
  const lines = simulatorLines(bradescoEnabled).map(line => {
    if (!ready) return { ...line, status: 'waiting', result: null };
    const result = simulate({ ...form, bank: line.bank, modality: line.modality });
    if (tooOld(result)) return { ...line, status: 'blocked', reason: 'Idade acima do limite', result };
    const blocker = result.alerts.find(alert => BLOCKED[alert.code]);
    if (blocker) return { ...line, status: 'blocked', reason: BLOCKED[blocker.code], result };
    if (line.id === 'MCMV' && !municipalityOf(form)) return { ...line, status: 'city', result: null };
    return { ...line, status: 'ok', result };
  });
  const candidates = lines.filter(line => line.status === 'ok' && line.result.financed >= 1 && !hasAlert(line.result, 'min-financing'));
  if (candidates.length < 2 || lines.some(line => line.status === 'city')) return lines;
  const lowestEntry = Math.min(...candidates.map(line => line.result.requiredEntry));
  const sameEntry = candidates.filter(line => line.result.requiredEntry - lowestEntry < 1);
  const best = sameEntry.reduce((lowest, line) => (line.result.installment.total < lowest.result.installment.total ? line : lowest));
  const label = sameEntry.length === 1 ? 'Menor entrada' : 'Menor parcela';
  return lines.map(line => (line.id === best.id ? { ...line, best: label } : line));
}

/** A menor entrada possível nesta linha, com o mesmo prazo, sistema e parcela desejada. */
export const lowestEntry = form => simulate({ ...form, downPayment: '' }).requiredEntry;

const INCOME_STEP = 50;
const MAX_STEPS = 4000;
// Abaixo de 1% do valor do imóvel, a troca não muda a conversa com o cliente.
const WORTH_IT = .01;

// A menor renda (de 50 em 50 reais) com que a parcela deixa de limitar o financiamento.
function incomeNeeded(form) {
  let income = Math.floor(parseCurrency(form.income) / INCOME_STEP) * INCOME_STEP;
  for (let step = 0; step < MAX_STEPS; step += 1) {
    income += INCOME_STEP;
    const result = simulate({ ...form, income });
    if (result.fatal) return null;
    if (!hasAlert(result, 'income')) return { income, result };
  }
  return null;
}

/**
 * Quando a renda limita o financiamento: o que faria a entrada cair. Cada saída traz o resultado e, se der para
 * aplicar na hora, a alteração do formulário (`change`).
 */
export function waysToFinanceMore(form, result) {
  if (!result || result.fatal || !hasAlert(result, 'income')) return [];
  const otherSystem = form.system === 'SAC' ? 'PRICE' : 'SAC';
  const income = incomeNeeded(form);
  return [
    income && { id: 'income', income: income.income, result: income.result },
    result.term < result.maxTerm && { id: 'term', change: { term: '' }, result: simulate({ ...form, term: '' }) },
    { id: 'system', system: otherSystem, change: { system: otherSystem }, result: simulate({ ...form, system: otherSystem }) },
  ].filter(way => way && !way.result.fatal && result.requiredEntry - way.result.requiredEntry > result.propertyValue * WORTH_IT);
}
