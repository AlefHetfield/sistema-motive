// As matrículas vistas há pouco, neste aparelho e por pessoa.
const LIMIT = 8;
const FIELDS = ['id', 'matricula', 'matriculaDisponivel', 'endereco', 'numero', 'lote', 'quadra', 'bairro', 'cidade'];
const keyOf = userId => `matriculas:vistas:${userId}`;

export function readRecent(userId) {
  try { const list = JSON.parse(localStorage.getItem(keyOf(userId))); return Array.isArray(list) ? list.filter(item => item && FIELDS.slice(3).every(field => typeof item[field] === 'string')) : []; } catch { return []; }
}
export function addRecent(userId, record) {
  const list = [Object.fromEntries(FIELDS.map(field => [field, record[field]])), ...readRecent(userId).filter(item => item.id !== record.id)].slice(0, LIMIT);
  try { localStorage.setItem(keyOf(userId), JSON.stringify(list)); } catch { /* sem espaço: a busca funciona igual */ }
  return list;
}
export function clearRecent(userId) { try { localStorage.removeItem(keyOf(userId)); } catch { /* nada guardado */ } }
