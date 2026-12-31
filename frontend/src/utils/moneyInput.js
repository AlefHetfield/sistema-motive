// Campos de dinheiro: a pessoa digita só números e os dois últimos são os centavos.
const twoDigits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };

/** "123456" → "1.234,56". `maxDigits`: acima disso devolve null, e o campo fica como estava. */
export function maskMoney(value, maxDigits = Infinity) {
  const digits = String(value ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if (digits.length > maxDigits) return null;
  return digits ? (Number(digits) / 100).toLocaleString('pt-BR', twoDigits) : '';
}

/** O valor que veio do banco, no formato do campo; vazio quando não há valor (zero é um valor). */
export function moneyFromNumber(value) {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) return '';
  return Number(value).toLocaleString('pt-BR', twoDigits);
}

/** "1.234,56" → "1234.56", sem passar por número: os centavos ficam exatos. Vazio → null. */
export function parseMoney(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return null;
  const padded = digits.padStart(3, '0');
  return `${padded.slice(0, -2)}.${padded.slice(-2)}`;
}
