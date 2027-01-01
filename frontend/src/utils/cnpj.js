// CNPJ com números ou, desde julho de 2026, com letras nas doze primeiras posições.
const clean = value => String(value ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 14);

/** "11222333000181" → "11.222.333/0001-81", também pela metade. */
export function maskCnpj(value) {
  const text = clean(value);
  return [[0, 2, ''], [2, 5, '.'], [5, 8, '.'], [8, 12, '/'], [12, 14, '-']]
    .map(([from, to, mark]) => (text.length > from ? mark + text.slice(from, to) : '')).join('');
}

// Cada letra vale o código dela menos 48, como manda a Receita; para os números dá o próprio número.
const digit = text => {
  const sum = [...text].reverse().reduce((total, character, index) => total + (character.charCodeAt(0) - 48) * (2 + index % 8), 0);
  return sum % 11 < 2 ? 0 : 11 - sum % 11;
};

export function validCnpj(value) {
  const text = clean(value);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(text) || /^(.)\1+$/.test(text)) return false;
  const first = digit(text.slice(0, 12));
  return text.slice(12) === `${first}${digit(text.slice(0, 12) + first)}`;
}
