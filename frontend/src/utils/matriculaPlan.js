// A planta de uma quadra a partir dos registros: os lotes em ordem, separados pelos lados que dão para cada rua.
// A base não diz onde os lados ficam no mapa; diz a ordem dos lotes e a rua de cada um.
import { normalizeText, parseStreet } from './matriculaStreets.js';

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
// Lotes seguidos sem a rua, no máximo, para ela ainda contar como o mesmo lado. Na esquina oposta é outro lado.
const GAP = 6;
// Quanto a numeração anda por lote. Acima disso há quase sempre um número errado na base, e a estimativa falha.
const MAX_STEP = 20;

const lotKey = value => normalizeText(value).replace(/\s/g, '').replace(/^0+(?=\d)/, '');
// "04-A", "B" e "12 e 13" são lotes; "Sistema de Lazer 01" e "Área Verde" são áreas.
const isLot = value => /^\s*(?:\d|[a-z]{1,2}\s*(?:-?\s*\d+\w*)?\s*$)/i.test(value);
const streetId = ({ type, key }) => key && `${type}|${key}`;
// "Rua 07", "Rua B" e "Rua Onze": nome de planta, quase sempre o antigo.
const isPlanName = key => /^(?:\d+\w?|[a-z]{1,2})$/.test(key);
export const hasHouseNumber = record => /[1-9]/.test(record.numero);

/** Os lotes da quadra, em ordem, cada um com os registros que tem: { key, label, records, match }. */
export function lotsOf(records) {
  const lots = new Map();
  for (const record of records) {
    const key = isLot(record.lote) ? lotKey(record.lote) : `area ${normalizeText(record.lote) || record.id}`;
    if (!lots.has(key)) lots.set(key, { key, label: record.lote.trim(), lot: isLot(record.lote), records: [], match: false });
    const lot = lots.get(key);
    lot.records.push(record);
    lot.match ||= Boolean(record.match);
  }
  return [...lots.values()].sort((a, b) => Number(b.lot) - Number(a.lot) || collator.compare(a.key, b.key));
}

/**
 * Os lados da quadra: [{ names, lots }]. Ruas que se alternam de um lote para o outro dão para o mesmo lado; em geral são
 * o nome antigo e o atual da mesma rua. Em `names`, o nome mais usado vem primeiro e os de planta ("Rua 07") no fim.
 */
export function sidesOf(lots) {
  const numbered = lots.filter(lot => lot.lot), areas = lots.filter(lot => !lot.lot);
  const places = new Map();
  numbered.forEach((lot, index) => lot.records.forEach(record => {
    const id = streetId(parseStreet(record.endereco));
    if (!id) return;
    if (!places.has(id)) places.set(id, []);
    if (places.get(id).at(-1) !== index) places.get(id).push(index);
  }));
  const spans = [];
  for (const indexes of places.values()) {
    let from = indexes[0], to = from;
    for (const index of indexes.slice(1)) {
      if (index - to > GAP) { spans.push([from, to]); from = index; }
      to = index;
    }
    spans.push([from, to]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const ranges = [];
  for (const [from, to] of spans) {
    const last = ranges.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to); else ranges.push([from, to]);
  }
  // Lote sem rua fica no lado de quem vem antes dele.
  const sides = ranges.map(([from], index) => numbered.slice(index ? from : 0, ranges[index + 1]?.[0]));
  if (!ranges.length && numbered.length) sides.push(numbered);
  return [...sides.map(side => ({ names: namesOf(side), lots: side })), ...(areas.length ? [{ names: namesOf(areas), lots: areas, areas: true }] : [])];
}

function namesOf(lots) {
  const names = new Map();
  for (const record of lots.flatMap(lot => lot.records)) {
    const street = parseStreet(record.endereco);
    if (!street.key) continue;
    const known = names.get(streetId(street)) || { plan: isPlanName(street.key), count: 0, spellings: new Map() };
    known.count += 1;
    known.spellings.set(record.endereco, (known.spellings.get(record.endereco) || 0) + 1);
    names.set(streetId(street), known);
  }
  return [...names.values()].sort((a, b) => a.plan - b.plan || b.count - a.count)
    .map(({ spellings }) => [...spellings].sort((a, b) => b[1] - a[1])[0][0].trim());
}

const numberOf = record => Number(/\d+/.exec(record.numero.replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1'))?.[0] || 0);

/**
 * Entre quais lotes deve ficar um número que a base não tem: no lado da rua buscada (`match`), os dois vizinhos seguidos
 * com número do mesmo lado da rua (par ou ímpar) que ele separa. { between: [chave, chave], numbers: [menor, maior] } ou nulo.
 */
export function guessNumber(records, number) {
  let best = null;
  for (const side of sidesOf(lotsOf(records))) {
    if (side.areas || !side.lots.some(lot => lot.match)) continue;
    const known = side.lots.flatMap((lot, index) => {
      const value = lot.records.filter(hasHouseNumber).map(numberOf).find(item => item && item % 2 === number % 2);
      return value ? [{ key: lot.key, index, value }] : [];
    });
    for (let index = 1; index < known.length; index += 1) {
      const [a, b] = [known[index - 1], known[index]];
      const [low, high] = a.value < b.value ? [a.value, b.value] : [b.value, a.value];
      if (number <= low || number >= high || high - low > MAX_STEP * (b.index - a.index)) continue;
      if (!best || high - low < best.numbers[1] - best.numbers[0]) best = { between: [a.key, b.key], numbers: [low, high] };
    }
  }
  return best;
}
