// O recibo de pró-labore: valores, o que falta e as palavras dele. A folha da tela e o PDF saem daqui.
import { validCnpj } from './cnpj.js';
import { calcularINSS, calcularIR, formatarMoeda, getTaxParamsForYear } from './taxCalculations.js';

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const TEXTS = ['cnpj', 'empresa', 'endereco', 'cidade', 'cep', 'socio', 'funcao'];
const ROLE = 'Sócio Administrador';

/** A tabela de IR de 2025 que o sistema tem vale desde maio daquele ano. */
export const FIRST_MONTH = '2025-05';

const yearOf = month => Number(month.slice(0, 4));
const nameOf = month => MONTHS[Number(month.slice(5)) - 1];
/** Como sai no recibo: "Janeiro/2027". */
export const monthLabel = month => `${nameOf(month)}/${yearOf(month)}`;
export const monthName = month => `${nameOf(month)} de ${yearOf(month)}`;

export const emptyReceipt = month => ({ cnpj: '', empresa: '', endereco: '', cidade: '', cep: '', socio: '', funcao: ROLE, bruto: getTaxParamsForYear(yearOf(month)).salarioMinimo, mes: month });

export function receiptAmounts({ bruto, mes }) {
  const year = yearOf(mes);
  const { salarioMinimo, tetoInss, anoTabela } = getTaxParamsForYear(year);
  const inss = calcularINSS(bruto, year);
  const ir = calcularIR(bruto, inss.valor, year);
  // INSS e IR já vêm em centavos; acertar aqui tira só a sobra da conta do computador.
  const descontos = Number((inss.valor + ir.valor).toFixed(2));
  return { bruto, inss, ir, descontos, liquido: Number((bruto - descontos).toFixed(2)), salarioMinimo, tetoInss, salarios: (bruto / salarioMinimo).toFixed(1).replace('.', ','), tabelaAno: anoTabela };
}

/** Muda o mês. Quem está em um salário mínimo, ou no teto do INSS, continua nele com o valor do outro ano. */
export function moveMonth(receipt, month) {
  const [before, after] = [receipt.mes, month].map(mes => getTaxParamsForYear(yearOf(mes)));
  const same = ['salarioMinimo', 'tetoInss'].find(key => receipt.bruto === before[key]);
  return { ...receipt, mes: month, bruto: same ? after[same] : receipt.bruto };
}

/** O que impede de gerar, na ordem do canhoto. `missing`: ainda vazio; sem ele, está preenchido e errado. */
export function receiptProblems(receipt) {
  const problems = [];
  const add = (field, label, message, missing = true) => problems.push({ field, label, message, missing });
  const empty = key => !receipt[key].trim();
  if (empty('cnpj')) add('cnpj', 'CNPJ', 'Falta o CNPJ.');
  else if (!validCnpj(receipt.cnpj)) add('cnpj', 'CNPJ', 'CNPJ inválido. Confira os números.', false);
  if (empty('empresa')) add('empresa', 'nome da empresa', 'Falta o nome da empresa.');
  if (empty('socio')) add('socio', 'nome do sócio', 'Falta o nome do sócio.');
  if (empty('funcao')) add('funcao', 'função', 'Falta a função.');
  if (!(receipt.bruto > 0)) add('bruto', 'pró-labore bruto', 'Falta o valor.');
  else {
    const { inss, liquido } = receiptAmounts(receipt);
    if (liquido <= 0) add('bruto', 'pró-labore bruto', `O valor não cobre o INSS mínimo (R$ ${formatarMoeda(inss.valor)}).`, false);
  }
  return problems;
}

export const receiptRows = ({ bruto, inss, ir }) => [
  { code: '35', label: 'Honorário pro-labore', reference: '', earning: formatarMoeda(bruto), discount: '' },
  { code: '91006', label: 'INSS pro-labore', reference: `${formatarMoeda(inss.aliquotaEfetiva)}%`, earning: '', discount: formatarMoeda(inss.valor) },
  { code: '91506', label: 'IR pro-labore', reference: `${formatarMoeda(ir.aliquota)}%`, earning: '', discount: formatarMoeda(ir.valor) },
];

/** O texto do recibo em pedaços; os que têm `field` vêm de um campo do canhoto. */
export const receiptParts = (receipt, { liquido, salarios, salarioMinimo }) => [
  'Recebi de ', { field: 'empresa', text: receipt.empresa.trim() }, ' a importância de ', { field: 'bruto', text: receipt.bruto > 0 ? `R$ ${formatarMoeda(liquido)}` : '' },
  `, referente ao meu PRO LABORE de ${monthLabel(receipt.mes)}, com os descontos exigidos em Lei. Declaro, outrossim, que meu salário base para fins de desconto das contribuições ao INSS é equivalente a ${salarios} salário(s) mínimo(s).\nSalário mínimo vigente: R$ ${formatarMoeda(salarioMinimo)}`,
];
export const receiptText = (receipt, amounts) => receiptParts(receipt, amounts).map(part => part.text ?? part).join('');

export const receiptFileName = ({ socio, mes }) => `recibo_prolabore_${socio.trim().split(' ')[0]}_${monthLabel(mes).replace('/', '-')}.pdf`;

export function hasReceiptContent(receipt) {
  const blank = emptyReceipt(receipt.mes);
  return [...TEXTS, 'bruto'].some(key => receipt[key] !== blank[key]);
}

/** O rascunho guardado, ou null se não servir. Aberto em outro mês, já vem no mês novo (`month`). */
export function restoreReceipt(draft, month) {
  const receipt = draft?.receipt;
  const saved = new Date(draft?.savedAt);
  if (draft?.version !== 1 || !receipt || Number.isNaN(saved.getTime())) return null;
  if (TEXTS.some(key => typeof receipt[key] !== 'string') || !Number.isFinite(receipt.bruto) || !MONTH.test(receipt.mes) || receipt.mes < FIRST_MONTH) return null;
  const savedMonth = `${saved.getFullYear()}-${String(saved.getMonth() + 1).padStart(2, '0')}`;
  return savedMonth === month ? receipt : moveMonth(receipt, month);
}
