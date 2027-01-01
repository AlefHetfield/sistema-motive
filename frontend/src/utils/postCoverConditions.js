// Entrada e parcela para a capa, calculadas pelo simulador do sistema para um perfil de comprador.
import { MUNICIPAL_LIMITS } from '../data/municipalLimits.js';
import { moneyFromNumber } from './moneyInput.js';
import { formatMoneyInput } from './postCover.js';
import { INITIAL_FORM, parseCurrency } from './simulatorForm.js';

const plain = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** O formulário do simulador para o imóvel e o perfil, ou `error` com o que falta. */
export function suggestionForm(property, { income, age, modality }, today = new Date()) {
  if (!(Number(property?.price) > 0)) return { error: 'O imóvel está sem valor no cadastro.' };
  if (!(parseCurrency(income) > 0)) return { error: 'Informe a renda para calcular.' };
  if (!(Number(age) >= 18)) return { error: 'Informe uma idade a partir de 18 anos.' };
  // O cadastro do imóvel não tem o estado: os imóveis são de São Paulo.
  const municipality = MUNICIPAL_LIMITS.SP.find(([name]) => plain(name) === plain(property.city))?.[0] || '';
  if (modality === 'MCMV' && !municipality) return { error: 'O Minha Casa, Minha Vida depende da cidade, e a do imóvel não foi reconhecida.' };
  const two = value => String(value).padStart(2, '0');
  // Aniversário hoje; 29 de fevereiro vira 28 para a data existir em qualquer ano.
  const day = today.getMonth() === 1 ? Math.min(28, today.getDate()) : today.getDate();
  return {
    form: {
      ...INITIAL_FORM, modality, income, uf: 'SP', municipality, propertyValue: moneyFromNumber(Number(property.price)),
      birthDate: `${two(day)}/${two(today.getMonth() + 1)}/${today.getFullYear() - Number(age)}`,
      propertyCondition: property.condition === 'Novo' ? 'Novo' : 'Usado',
    },
  };
}

const roundUp = (value, step) => Math.ceil(Number((value / step).toFixed(6))) * step;
/** Arredondadas para cima: a capa nunca promete menos do que a simulação. */
export const suggestedConditions = result => ({
  entrada: formatMoneyInput(String(roundUp(result.requiredEntry, 100))),
  parcelas: formatMoneyInput(String(roundUp(result.installment.total, 10))),
});
