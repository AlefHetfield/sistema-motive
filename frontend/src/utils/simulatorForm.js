import { MUNICIPAL_LIMITS } from '../data/municipalLimits.js';
import { calculateHousingSimulation } from './housingSimulator.js';
import { moneyFromNumber } from './moneyInput.js';

// O formato do formulário é o mesmo gravado no cadastro do cliente (inputSnapshot): não renomear campos.
export const INITIAL_FORM = {
  bank: 'CAIXA',
  modality: 'SBPE',
  birthDate: '',
  income: '',
  // MCMV e Pró-Cotista: a maioria dos clientes tem 3 anos de FGTS, então a simulação já começa em "Sim".
  fgts3y: true,
  previousSubsidy: 'no',
  uf: '',
  municipality: '',
  propertyValue: '',
  downPayment: '',
  // Preenchido quando a pessoa diz quanto quer financiar; `downPayment` é então o resto do imóvel (ver applyChange).
  financedAmount: '',
  propertyCondition: 'Usado',
  system: 'PRICE',
  term: '',
  targetInstallment: '',
  relationship: 'b1',
};

const MONEY_FIELDS = ['income', 'propertyValue', 'downPayment', 'financedAmount', 'targetInstallment'];

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const wholeCurrency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const twoDecimals = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const oneDecimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
export const money = value => currency.format(value || 0);
export const wholeMoney = value => wholeCurrency.format(value || 0);
export const rate = value => `${twoDecimals.format(value || 0)}%`;
export const share = value => `${oneDecimal.format(value || 0)}%`;

/** Aceita número, "350.000,00" e os formatos de simulações antigas ("350.000", "350000"). */
export function parseCurrency(value) {
  if (typeof value === 'number') return value;
  const clean = String(value || '').replace(/[^\d,.-]/g, '');
  if (!clean) return 0;
  if (clean.includes(',')) return Number(clean.replace(/\./g, '').replace(',', '.')) || 0;
  const dots = clean.match(/\./g)?.length || 0;
  return Number(dots > 1 || /\.\d{3}$/.test(clean) ? clean.replace(/\./g, '') : clean) || 0;
}

/** Valor em reais no formato do campo; zero e vazio ficam em branco. */
export const moneyField = value => (parseCurrency(value) ? moneyFromNumber(parseCurrency(value)) : '');

/** "20/05/1990" → "1990-05-20"; vazio quando a data não existe. */
export function dateToISO(value) {
  const match = String(value).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return '';
  const [, day, month, year] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  if (date.getDate() !== Number(day) || date.getMonth() !== Number(month) - 1 || date.getFullYear() !== Number(year)) return '';
  return `${year}-${month}-${day}`;
}

export function maskDate(value) {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
}

/** "420" → "35 anos"; "167" → "13 anos e 11 meses"; "8" → "8 meses". */
export function yearsText(months) {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [years && `${years} ${years === 1 ? 'ano' : 'anos'}`, rest && `${rest} ${rest === 1 ? 'mês' : 'meses'}`].filter(Boolean);
  return parts.join(' e ');
}

const restOfProperty = (form, part) => Math.max(0, parseCurrency(form.propertyValue) - part);

/**
 * A alteração de um campo. A entrada e o valor financiado são os dois lados da mesma conta: o último preenchido fica
 * como está, mesmo que o valor do imóvel mude, e o outro é calculado. O cálculo usa sempre `downPayment`.
 */
export function applyChange(form, updates) {
  const next = { ...form, ...updates };
  const financed = parseCurrency(next.financedAmount);
  if ('downPayment' in updates) next.financedAmount = '';
  else if (financed > 0) next.downPayment = moneyField(restOfProperty(next, financed));
  else if ('financedAmount' in updates) next.downPayment = '';
  return next;
}

/** O campo "Valor financiado": o que foi digitado ou, com a entrada preenchida, o resto do imóvel. */
export function financedField(form) {
  const entry = parseCurrency(form.downPayment);
  return form.financedAmount || (entry > 0 ? moneyField(restOfProperty(form, entry)) : '');
}

/** A entrada pedida, direto ou pelo valor financiado; `null` quando vale a menor possível. */
export function informedEntry(form) {
  const financed = parseCurrency(form.financedAmount);
  return financed > 0 ? restOfProperty(form, financed) : parseCurrency(form.downPayment) || null;
}

export function municipalityOf(form) {
  const item = (MUNICIPAL_LIMITS[form.uf] || []).find(([name]) => name === form.municipality);
  return item ? { uf: form.uf, name: item[0], limit: item[1] } : null;
}

/** O cálculo de sempre (housingSimulator.js) a partir do que está escrito nos campos. */
export function simulate(form) {
  return calculateHousingSimulation({
    ...form,
    birthDate: dateToISO(form.birthDate),
    income: parseCurrency(form.income),
    propertyValue: parseCurrency(form.propertyValue),
    downPayment: parseCurrency(form.downPayment),
    targetInstallment: parseCurrency(form.targetInstallment),
  }, municipalityOf(form));
}

/** Passou dos 80 anos e 6 meses, ou da última faixa do seguro: nenhuma linha atende. */
export const tooOld = result => result.mipRate == null || result.maxTerm < 1;

const MISSING = {
  birthDate: { label: 'data de nascimento', message: 'Informe a data de nascimento.' },
  income: { label: 'renda familiar', message: 'Informe a renda familiar.' },
  propertyValue: { label: 'valor do imóvel', message: 'Informe o valor do imóvel.' },
  municipality: { label: 'município', message: 'Escolha o município do imóvel.' },
};

/**
 * O que falta ou está errado para calcular a linha escolhida. O município só é pedido no Minha Casa, Minha Vida, e
 * nem lá quando a idade, a renda ou o valor do imóvel já estão fora do programa.
 */
export function readinessOf(form) {
  const birthValid = Boolean(dateToISO(form.birthDate));
  const propertyValue = parseCurrency(form.propertyValue);
  const missing = [
    !birthValid && 'birthDate',
    !(parseCurrency(form.income) > 0) && 'income',
    !(propertyValue > 0) && 'propertyValue',
  ].filter(Boolean);
  const mcmv = form.bank === 'CAIXA' && form.modality === 'MCMV';
  if (mcmv && !municipalityOf(form)) {
    const result = missing.length ? null : simulate(form);
    const outside = result && (tooOld(result) || result.alerts.some(alert => ['mcmv-income', 'mcmv-value'].includes(alert.code)));
    if (!outside) missing.push('municipality');
  }

  const errors = {};
  if (form.birthDate.length === 10 && !birthValid) errors.birthDate = 'Essa data não existe. Use dia/mês/ano.';
  if (propertyValue > 0 && parseCurrency(form.downPayment) > propertyValue) errors.downPayment = 'A entrada é maior que o valor do imóvel.';
  if (propertyValue > 0 && parseCurrency(form.financedAmount) > propertyValue) errors.financedAmount = 'O valor financiado é maior que o do imóvel.';
  const blocking = missing[0] || Object.keys(errors)[0] || null;
  return { missing: missing.map(key => ({ key, ...MISSING[key] })), errors, blocking, ready: !blocking };
}

/** "Falta a renda familiar", "Faltam 3 dados". */
export const missingText = missing => (missing.length === 1 ? `Falta ${missing[0].key === 'municipality' || missing[0].key === 'propertyValue' ? 'o' : 'a'} ${missing[0].label}` : `Faltam ${missing.length} dados`);

/**
 * O formulário de uma simulação salva. Com o Bradesco desligado, a que foi salva nele volta como SBPE da CAIXA: o
 * resultado gravado continua à vista, mas qualquer alteração é calculada na CAIXA.
 */
export function restoreForm(input, bradescoEnabled) {
  if (!input) return INITIAL_FORM;
  const form = { ...INITIAL_FORM, ...input };
  for (const field of MONEY_FIELDS) form[field] = moneyField(form[field]);
  form.term = form.term ? String(form.term) : '';
  if (form.bank === 'BRADESCO' && !bradescoEnabled) Object.assign(form, { bank: 'CAIXA', modality: 'SBPE' });
  return form;
}
