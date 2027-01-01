// As partes do contrato, o que falta em cada uma e o rascunho guardado no navegador.
import { currency, hasAmount, integerToWords, longDate, moneyToWords } from './contractText.js';

export const PARTS = [
  { id: 'vendedores', label: 'Vendedores', short: 'Vend.' },
  { id: 'compradores', label: 'Compradores', short: 'Compr.' },
  { id: 'imovel', label: 'Imóvel', short: 'Imóvel' },
  { id: 'valores', label: 'Pagamento', short: 'Pagto.' },
  { id: 'contrato', label: 'Data e registro', short: 'Data' },
];
export const GROUPS = { vendedores: 'vendedor', compradores: 'comprador' };

// Na ordem em que o contrato escreve; é a mesma do formulário.
export const PERSON_LABELS = { nome: 'nome completo', estadoCivil: 'estado civil', rg: 'RG', orgaoEmissor: 'órgão emissor', ufRg: 'UF do RG', cpf: 'CPF', endereco: 'endereço' };
export const PROPERTY_LABELS = { categoria: 'tipo do imóvel', endereco: 'endereço do imóvel', matricula: 'número da matrícula', cartorio: 'cartório' };
export const SOURCES = [
  { key: 'sinal', label: 'Sinal' },
  { key: 'fgts', label: 'FGTS' },
  { key: 'recursosProprios', label: 'Recursos próprios' },
  { key: 'financiamento', label: 'Financiamento' },
];
const MAX_VALUE = 999999999.99;

export function validCpf(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) return false;
  const digit = length => {
    const sum = [...digits.slice(0, length)].reduce((total, n, i) => total + Number(n) * (length + 1 - i), 0);
    const result = sum * 10 % 11;
    return result === 10 ? 0 : result;
  };
  return digit(9) === Number(digits[9]) && digit(10) === Number(digits[10]);
}

const cents = value => Math.round((Number(value) || 0) * 100);
/** Quanto falta (positivo) ou sobra (negativo) para a soma do pagamento dar o valor do imóvel. */
export const paymentGap = valores => (cents(valores.valorImovel) - SOURCES.reduce((sum, { key }) => sum + cents(valores[key]), 0)) / 100;

const validDate = date => {
  const parsed = new Date(`${date}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
};
export const personTitle = (group, index, count) => (count > 1 ? `${index + 1}º ${GROUPS[group]}` : GROUPS[group]);

/**
 * O que impede de gerar o contrato, na ordem do formulário. `missing`: ainda vazio; sem ele, está preenchido e errado.
 * Lista vazia: o servidor aceita.
 */
export function contractProblems(data) {
  const problems = [];
  const empty = value => !String(value ?? '').trim();
  const add = (part, field, label, message, more) => problems.push({ part, field, label, message, missing: true, ...more });
  const wrong = { missing: false };

  for (const group of Object.keys(GROUPS)) data[group].forEach((person, index) => {
    const owner = personTitle(group, index, data[group].length);
    for (const [key, label] of Object.entries(PERSON_LABELS)) {
      const field = `${group}.${index}.${key}`;
      if (empty(person[key])) add(group, field, label, `Falta ${key === 'ufRg' ? 'a' : 'o'} ${label}.`, { owner });
      else if (key === 'cpf' && !validCpf(person.cpf)) add(group, field, label, 'CPF inválido. Confira os números.', { owner, ...wrong });
      else if (key === 'ufRg' && !/^[A-Z]{2}$/.test(person.ufRg)) add(group, field, label, 'Use duas letras, como SP.', { owner, ...wrong });
    }
  });

  if (empty(data.imovel.descricao)) for (const [key, label] of Object.entries(PROPERTY_LABELS)) {
    if (empty(data.imovel[key])) add('imovel', `imovel.${key}`, label, `Falta o ${label}.`);
  }

  const { valores } = data;
  for (const [key, label] of [['valorImovel', 'valor do imóvel'], ...SOURCES.map(item => [item.key, item.label]), ['reservaDocumentacao', 'Reserva para documentação']]) {
    const value = Number(valores[key]);
    if (!Number.isFinite(value) || value < 0 || value > MAX_VALUE) add('valores', `valores.${key}`, label, 'Informe um valor entre zero e R$ 999.999.999,99.', wrong);
    else if (key === 'valorImovel' && !value) add('valores', 'valores.valorImovel', label, 'Falta o valor do imóvel.');
  }
  const gap = paymentGap(valores);
  if (valores.valorImovel > 0 && Math.abs(gap) > 0.01) {
    add('valores', 'valores.soma', gap > 0 ? `${currency(gap)} no pagamento` : 'a soma do pagamento', gap > 0 ? `Faltam ${currency(gap)} para dar o valor do imóvel.` : `A soma passa ${currency(-gap)} do valor do imóvel.`, { missing: gap > 0 });
  }
  const financed = hasAmount(valores.financiamento);
  if (financed && empty(valores.banco)) add('valores', 'valores.banco', 'banco', 'Falta o banco.');
  if (financed && (!Number.isInteger(valores.prazoDias) || valores.prazoDias < 1 || valores.prazoDias > 730)) add('valores', 'valores.prazoDias', 'prazo do financiamento', 'Informe de 1 a 730 dias.', wrong);

  if (empty(data.contrato.cidade)) add('contrato', 'contrato.cidade', 'cidade do contrato', 'Falta a cidade.');
  if (!validDate(data.contrato.data)) add('contrato', 'contrato.data', 'data do contrato', 'Informe uma data válida.', { missing: empty(data.contrato.data) });
  return problems;
}

/** Cada parte com o que falta e quanto já foi feito (0 a 1). O que já vem preenchido (SSP, SP, banco, prazo) não conta como feito. */
export function partProgress(data, problems = contractProblems(data)) {
  const totals = {
    ...Object.fromEntries(Object.keys(GROUPS).map(group => [group, data[group].length * 5])),
    imovel: String(data.imovel.descricao || '').trim() ? 1 : 4,
    valores: 2,
    contrato: 2,
  };
  return PARTS.map(part => {
    const pending = problems.filter(problem => problem.part === part.id).length;
    // Sem o valor do imóvel ainda não há soma para conferir.
    const left = part.id === 'valores' && !(data.valores.valorImovel > 0) ? 2 : pending;
    return { ...part, pending, done: Math.max(0, totals[part.id] - left) / totals[part.id] };
  });
}

/** A lista do que falta, para mandar a quem tem os documentos. */
export function requestText(problems, data) {
  const groups = new Map();
  for (const problem of problems) {
    const [group, index] = problem.field.split('.');
    const name = GROUPS[group] && data[group][index].nome.trim();
    const title = problem.owner ? `${problem.owner[0].toLocaleUpperCase('pt-BR')}${problem.owner.slice(1)}${name ? ` (${name})` : ''}` : PARTS.find(part => part.id === problem.part).label;
    groups.set(title, [...(groups.get(title) || []), problem.missing ? problem.label : `${problem.label} (conferir)`]);
  }
  return ['Para o contrato, falta:', ...[...groups].map(([title, labels]) => `${title}: ${labels.join(', ')}`)].join('\n');
}

// As linhas do pagamento, com as palavras do modelo do contrato (conferidas em scripts/verify-contract-text.mjs).
const amount = (key, valores) => ({ field: key, text: `${currency(valores[key] || 0)} (${moneyToWords(valores[key] || 0)})` });
export const paymentLines = valores => [
  [amount('sinal', valores), ', pagos ao vendedor como sinal;'],
  [amount('fgts', valores), ', pagos através do FGTS;'],
  [amount('recursosProprios', valores), ', pagos através de recursos próprios;'],
  [amount('financiamento', valores), ', pagos através de financiamento bancário a ser obtido junto a instituição financeira ', { field: 'banco', text: valores.banco }, ' ou outro agente financeiro livremente escolhido pelos COMPRADOR(ES), com vencimento máximo em até ', { field: 'prazoDias', text: valores.prazoDias ? `${valores.prazoDias} (${integerToWords(valores.prazoDias)})` : '' }, ' dias a contar da assinatura do presente instrumento;'],
].filter(([{ field }]) => hasAmount(valores[field]));
export const reserveLine = valores => ['A caráter de informação, será reservado o valor de ', amount('reservaDocumentacao', valores), ' do comprador para as despesas necessárias para registro e documentação do imóvel'];
export const dateLine = contrato => (validDate(contrato.data) && contrato.cidade.trim() ? longDate(contrato.data, contrato.cidade.trim()) : '');

export function isContractDraft(draft) {
  const data = draft?.data;
  if (draft?.version !== 1 || !data?.imovel || !data?.valores || !data?.contrato) return false;
  for (const group of ['vendedores', 'compradores']) {
    if (!Array.isArray(data[group]) || data[group].length < 1 || data[group].length > 2) return false;
    if (data[group].some(person => !person || ['nome', 'cpf', 'rg', 'orgaoEmissor', 'ufRg', 'estadoCivil', 'genero', 'endereco'].some(key => typeof person[key] !== 'string'))) return false;
  }
  if (['categoria', 'matricula', 'cartorio', 'endereco', 'descricao'].some(key => typeof data.imovel[key] !== 'string')) return false;
  if (['valorImovel', 'sinal', 'fgts', 'recursosProprios', 'financiamento', 'reservaDocumentacao', 'prazoDias'].some(key => !Number.isFinite(data.valores[key]))) return false;
  return typeof data.valores.banco === 'string' && typeof data.contrato.cidade === 'string' && typeof data.contrato.data === 'string';
}

export function contractPropertyLabel(property) {
  const clean = String(property.title || '').replace(/^\s*\d+\s*[-–]\s*/, '').replace(/\s*[-–]\s*\d+\s*(?:dorm|quartos).*$/i, '').replace(/\s*,?\s*R\$.*$/, '').trim();
  const condo = /apartamento|condom/i.test(property.propertyType || '') || /condom[ií]nio/i.test([property.title, property.address, property.additionalInformation].join(' '));
  return [property.code, condo ? clean || property.neighborhood : property.neighborhood || clean, property.ownerName,
    property.price != null ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(property.price) : ''].filter(Boolean).join(' - ');
}
