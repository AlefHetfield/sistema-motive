// Como o contrato escreve pessoas, imóvel, valores e datas: a API usa para gerar o Word (Dockerfile) e a página de
// Contratos para mostrar o texto enquanto se preenche. Mudar aqui muda o documento.
const UNITS = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
const TEENS = ['dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const TENS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const HUNDREDS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const underThousand = (number) => {
  if (!number) return '';
  if (number === 100) return 'cem';
  const parts = [];
  const hundreds = Math.floor(number / 100);
  const remainder = number % 100;
  if (hundreds) parts.push(HUNDREDS[hundreds]);
  if (remainder) {
    if (hundreds) parts.push('e');
    if (remainder < 10) parts.push(UNITS[remainder]);
    else if (remainder < 20) parts.push(TEENS[remainder - 10]);
    else {
      parts.push(TENS[Math.floor(remainder / 10)]);
      if (remainder % 10) parts.push('e', UNITS[remainder % 10]);
    }
  }
  return parts.join(' ');
};

export const integerToWords = (number) => {
  if (number === 0) return 'zero';
  const scales = [
    { value: 1_000_000_000, singular: 'um bilhão', plural: 'bilhões' },
    { value: 1_000_000, singular: 'um milhão', plural: 'milhões' },
    { value: 1_000, singular: 'mil', plural: 'mil' },
  ];
  let remainder = number;
  const chunks = [];
  for (const scale of scales) {
    const amount = Math.floor(remainder / scale.value);
    remainder %= scale.value;
    if (!amount) continue;
    if (amount === 1) chunks.push(scale.singular);
    else chunks.push(`${underThousand(amount)} ${scale.plural}`);
  }
  if (remainder) chunks.push(underThousand(remainder));
  if (chunks.length === 1) return chunks[0];
  return `${chunks.slice(0, -1).join(', ')} e ${chunks.at(-1)}`;
};

export const moneyToWords = (value) => {
  const centsTotal = Math.round(Number(value) * 100);
  const reais = Math.floor(centsTotal / 100);
  const cents = centsTotal % 100;
  const parts = [];
  if (reais || !cents) parts.push(`${integerToWords(reais)} ${reais === 1 ? 'real' : 'reais'}`);
  if (cents) parts.push(`${integerToWords(cents)} ${cents === 1 ? 'centavo' : 'centavos'}`);
  return parts.join(' e ');
};

export const currency = (value) => new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
}).format(value).replace(/\u00a0/g, ' ');

/** O contrato só cita o que tem valor: item do pagamento ou reserva zerada não aparece. */
export const hasAmount = (value) => Math.round(Number(value) * 100) > 0;

export const longDate = (isoDate, city) => {
  const [year, month, day] = isoDate.split('-').map(Number);
  return `${city}, ${day} de ${MONTHS[month - 1]} de ${year}.`;
};

// Um trecho é texto fixo ou { field, text }: o campo do formulário que o escreve.
const part = (field, text) => ({ field, text });
export const partsText = (parts) => parts.map(item => (typeof item === 'string' ? item : item.text)).join('');

/** `last`: a última pessoa termina a frase; antes dela, a frase continua ("…, 102; e FULANO, …"). */
export const personParts = (person, last = true) => {
  const female = person.genero === 'F';
  const registered = female ? 'inscrita' : 'inscrito';
  const resident = female ? 'residente e domiciliada' : 'residente e domiciliado';
  return [
    part('nome', person.nome.toUpperCase()), ', ', part('estadoCivil', person.estadoCivil.toLowerCase()),
    `, ${registered} na cédula de identidade RG nº `, part('rg', person.rg), ' ', part('orgaoEmissor', person.orgaoEmissor), '/', part('ufRg', person.ufRg),
    `, ${registered} no CPF sob nº `, part('cpf', person.cpf), `; ${resident} à `, part('endereco', person.endereco.replace(/[\s.]+$/, '')), last ? '.' : '; e ',
  ];
};

/** A descrição jurídica, quando informada, entra no lugar do texto montado com os outros campos. */
export const propertyParts = (property) => {
  if (property.descricao) return [part('descricao', property.descricao)];
  return [
    'Um(a) ', part('categoria', property.categoria.toLowerCase()), ' localizado(a) à ', part('endereco', property.endereco),
    ', objeto da matrícula nº ', part('matricula', property.matricula), ', do ', part('cartorio', property.cartorio), ', assim descrito e caracterizado, denominado “imóvel”.',
  ];
};
