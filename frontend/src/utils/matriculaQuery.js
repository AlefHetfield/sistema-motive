// O campo único do Buscador de Matrículas: lê o que a pessoa escreveu e devolve o que dá para buscar com aquilo.
import { initialFilters } from './matriculaSearchParams.js';
import { matchStreetSuggestions, matchesWords, nameWords, normalizeText, parseStreet } from './matriculaStreets.js';

export const FIELD_LABELS = { street: 'Rua', number: 'Número', neighborhood: 'Bairro', block: 'Quadra', lot: 'Lote', registration: 'Matrícula', fiscal: 'Indicador fiscal', q: 'Texto' };
const FIELDS = Object.keys(FIELD_LABELS);

/** Um nome escolhido na lista vale só ele, não todos os que têm aquelas palavras. Na busca, isso é o nome entre aspas. */
export const exactName = name => `"${name}"`;
export const plainName = value => value.replace(/^"(.*)"$/, '$1');

const NUMBER = String.raw`\d[\d.]*(?:\s?-\s?\p{L}{1,2}|\p{L})?`;
const LOT = String.raw`\d+\p{L}{0,2}\d*(?:\s?-\s?[\p{L}\d]{1,3})?`;
const START = String.raw`(?<![\p{L}\d])`, END = String.raw`(?![\p{L}\d])`;
// "Rua Q, 11" e "Avenida L 5" são nomes de rua, não quadra e lote.
const NOT_STREET = String.raw`(?<!(?:^|[^\p{L}])(?:rua|r|av|avenida|al|alameda|travessa|tv)\.?\s)`;
const rule = (field, source) => [field, new RegExp(source, 'iu')];
const RULES = [
  rule('registration', `${START}(?:matr[ií]culas?|matr?)\\.?\\s*(?:n[º°o.]{0,2}\\s*)?:?\\s*(\\d[\\d.]*)${END}`),
  rule('fiscal', `${START}(?:(?:indicador|inscri[cç][aã]o)(?:\\s+(?:fiscal|municipal|imobili[aá]ria|cadastral))?)\\s*:?\\s*(\\d[\\d.\\-/]*)${END}`),
  rule('fiscal', String.raw`(?<![\d.])(\d+(?:\.\d+){2,}(?:[.-]\d+)*|\d{9,}(?:[.-]\d+)*)(?!\d)`),
  rule('block', `${START}(?:quadra|qdra|qda|qd)\\.?\\s*:?\\s*(${LOT}|\\p{L}{1,2})${END}`),
  rule('block', `${START}${NOT_STREET}q\\.?\\s*:?\\s*(${LOT})${END}`),
  rule('lot', `${START}(?:lote|lt)\\.?\\s*:?\\s*(${LOT}|\\p{L}{1,2})${END}`),
  rule('lot', `${START}${NOT_STREET}l\\.?\\s*:?\\s*(${LOT})${END}`),
  rule('number', `${START}(s\\s*/\\s*n[º°o]?|sem n[uú]mero)${END}`),
  rule('number', `${START}(?:n[uú]mero|num\\.?|n[º°]\\.?|n\\.)\\s*:?\\s*(${NUMBER})${END}`),
];
// Como os bairros começam na base.
const PLACE_TYPES = new Set(['jardim', 'jardins', 'parque', 'residencial', 'vila', 'loteamento', 'nucleo', 'condominio', 'conjunto', 'chacara', 'chacaras', 'bairro', 'recanto', 'altos', 'portal', 'sitio', 'fazenda']);
const PLACE_START = '(?:jardim|jardins|jds?|parque|pq|residencial|res|vila|vl|loteamento|lot|n[uú]cleo|condom[ií]nio|cond|conjunto|ch[aá]caras?|bairro|recanto)';
const LONE_NUMBER = new RegExp(`^${NUMBER}$`, 'iu');
const TRAILING_NUMBER = new RegExp(`^(.+?)\\s+(${NUMBER})$`, 'iu');
const NUMBER_INSIDE = new RegExp(`^(.+\\s${NUMBER})\\s+(\\p{L}.*)$`, 'iu');

const clean = (field, text) => (field === 'registration' ? text.replace(/\./g, '') : tidy(text));
const tidy = value => value.replace(/\s*-\s*/g, '-').trim();
const streetKey = name => { const { type, key } = parseStreet(name); return `${type}|${key}`; };
const isOnlyType = name => !parseStreet(name).type && (/^(?:rua|avenida|travessa|alameda|rodovia|estrada|praca|via|viela|largo)$/.test(parseStreet(name).key) || PLACE_TYPES.has(nameWords(name).join(' ')));
// "Bairro Bordon" e "Bordon" são a mesma procura.
const placeWords = name => { const words = nameWords(name); return words.length > 1 && words[0] === 'bairro' ? words.slice(1) : words; };

// As duas cidades com quase toda a base.
const AWAY = new Set(['sumare', 'hortolandia']);

/** Os bairros com aquelas palavras; primeiro o nome igual, depois os maiores. */
export function matchNeighborhoods(neighborhoods, query, city, limit = 4) {
  const words = placeWords(query);
  if (words.join('').length < 2) return [];
  const same = place => (placeWords(place.name).join(' ') === words.join(' ') ? 0 : 1);
  return neighborhoods.filter(place => (!city || place.city === city) && matchesWords(nameWords(place.name), words))
    .sort((a, b) => same(a) - same(b) || b.total - a.total).slice(0, limit);
}

// Um pedaço sem rótulo é rua, bairro ou, se a base não conhece, um texto qualquer.
function nameField(name, catalog) {
  if (parseStreet(name).type) return 'street';
  if (PLACE_TYPES.has(nameWords(name)[0])) return 'neighborhood';
  if (!catalog.streets.length) return 'street';
  const streets = matchStreetSuggestions(catalog.streets, name, '', 1), places = matchNeighborhoods(catalog.neighborhoods, name, '', 1);
  if (streets.length && places.length) return streets[0].key === parseStreet(name).key || placeWords(places[0].name).join(' ') !== placeWords(name).join(' ') ? 'street' : 'neighborhood';
  return streets.length ? 'street' : places.length ? 'neighborhood' : 'q';
}

// O texto inteiro em campos: { patch, numbers (soltos, sem nada que diga o que são), last (o nome que está sendo escrito) }.
function readFields(text, catalog) {
  const patch = {}, numbers = [];
  let rest = ` ${text.replace(/["“”]/g, '').replace(/\s+/g, ' ')} `.replace(/(?:\bcep:?\s*)?\b\d{5}-\d{3}\b/gi, ' ');
  for (const [field, pattern] of RULES) {
    if (patch[field]) continue;
    rest = rest.replace(pattern, (_, found) => { patch[field] = field === 'number' && !/\d/.test(found) ? 's/n' : clean(field, found); return ' , '; });
  }
  // A cidade no fim de um pedaço, sem vírgula: "Vila Exemplo Hortolândia".
  const endsWithCity = part => catalog.cities.find(item => normalizeText(part).endsWith(` ${item.value}`));
  const parts = rest.split(/[,;]|\s[-–]\s/).flatMap(part => part
    // "Rua Jatobá 120 Jd Basilicata": o bairro começa no meio, depois de uma rua ou de um número.
    .replace(new RegExp(`^(\\s*(?:rua|r\\.?|av\\.?|avenida|alameda|travessa)\\s+\\S.*?)\\s(?=${PLACE_START}\\.?\\s)`, 'iu'), '$1,')
    .replace(new RegExp(`^(.*\\d\\S*)\\s(?=${PLACE_START}\\.?\\s)`, 'iu'), '$1,').split(',')).map(part => part.trim()).filter(Boolean)
    // "Rua Jatobá 120 Centro": o que vem depois do número é um bairro da base, e o que vem antes, uma rua dela.
    .flatMap(part => {
      const [, address, tail] = NUMBER_INSIDE.exec(part) || [];
      const street = address && TRAILING_NUMBER.exec(address)?.[1];
      if (!street || isOnlyType(street) || catalog.streets.some(item => item.key === parseStreet(part).key)) return [part];
      const place = endsWithCity(tail) ? tail.slice(0, -endsWithCity(tail).label.length) : tail;
      return matchStreetSuggestions(catalog.streets, street, '', 1).length && matchNeighborhoods(catalog.neighborhoods, place, '', 1).length ? [address, tail] : [part];
    });
  const loose = [];
  let last = null;
  const name = value => {
    let field = nameField(value, catalog);
    if (field === 'street' && patch.street && !parseStreet(value).type) field = 'neighborhood';
    if (patch[field]) { if (field !== 'q') return; patch.q += ` ${value}`; } else patch[field] = value;
    last = { field, value };
  };
  for (let part of parts) {
    const city = catalog.cities.find(item => item.value === normalizeText(part));
    if (city) { patch.city = city.value; continue; }
    if (/^sp$/i.test(part) || !/[\p{L}\d]/u.test(part)) continue;
    if (LONE_NUMBER.test(part)) { numbers.push(tidy(part)); continue; }
    const town = endsWithCity(part);
    if (town && !isOnlyType(part.slice(0, -town.label.length).trim())) { patch.city = town.value; part = part.slice(0, -town.label.length).trim(); }
    const [, head, number] = TRAILING_NUMBER.exec(part) || [];
    const known = head && (catalog.streets.some(street => `${street.type}|${street.key}` === streetKey(part) || street.key === parseStreet(part).key) && !parseStreet(head).type
      || catalog.neighborhoods.some(place => nameWords(place.name).join(' ') === nameWords(part).join(' ')));
    if (head && !isOnlyType(head) && !known) { name(head); loose.push(tidy(number)); } else name(part);
  }
  return { patch, numbers: [...loose, ...numbers], last };
}

// Com o que já se sabe, o que um número solto pode ser, do mais provável ao menos.
function numberFields(known, value) {
  const fields = [];
  if (known.street && !known.number) fields.push('number');
  if (known.block) fields.push('lot');
  if (known.neighborhood && !known.block) fields.push('block');
  if (known.street && !known.block && !known.neighborhood) fields.push('block');
  if (known.street && known.number && !known.block) fields.push('number');
  // Número de casa com cinco algarismos ou mais quase não existe na base: é a matrícula.
  if (/^[\d.]+$/.test(value)) fields[value.replace(/\./g, '').length > 4 ? 'unshift' : 'push']('registration');
  return fields.length ? fields : ['q'];
}

/** Junta o que foi lido ao que já estava na busca. Outra rua, outro bairro ou outra matrícula começa uma busca nova. */
export function applyPatch(filters, patch) {
  const fresh = { ...initialFilters, city: filters.city };
  const single = filters.registration || filters.fiscal || filters.q;
  let base = filters;
  if (patch.registration || patch.fiscal || patch.q || single || (patch.street && filters.street) || (patch.neighborhood && filters.neighborhood)) base = fresh;
  else if (patch.street || patch.neighborhood) base = { ...filters, block: '', lot: '', number: patch.street ? '' : filters.number };
  else if (patch.block) base = { ...filters, lot: '' };
  return { ...base, ...patch };
}

/**
 * O que dá para buscar com o texto: [{ id, kind, patch, name?, total?, city? }], a leitura mais provável primeiro. `kind`: 'read' (o
 * texto como foi escrito), 'street' ou 'neighborhood' (um nome da base; com `city`, de outra cidade que não a escolhida).
 * `filters`: a busca que já está na tela.
 */
export function readSearch(text, { streets = [], neighborhoods = [], cities = [] }, filters = initialFilters) {
  if (!text.trim()) return [];
  const { patch, numbers, last } = readFields(text, { streets, neighborhoods, cities });
  const options = [];
  const add = option => { const id = `${option.kind}:${JSON.stringify(option.patch)}`; if (!options.some(item => item.id === id)) options.push({ id, ...option }); };
  const settle = (fields, spare) => {
    const settled = { ...fields };
    for (const number of spare) {
      const named = Object.keys(fields).some(field => field !== 'city');
      const [field] = numberFields(named ? { ...settled } : { ...filters, ...settled }, number);
      if (!settled[field]) settled[field] = clean(field, number);
    }
    return settled;
  };
  const onlyNumber = numbers.length === 1 && !Object.keys(patch).some(field => field !== 'city');
  if (onlyNumber) for (const field of numberFields(filters, numbers[0])) add({ kind: 'read', patch: { ...patch, [field]: clean(field, numbers[0]) } });
  else {
    const full = settle(patch, numbers);
    if (FIELDS.some(field => full[field])) add({ kind: 'read', patch: full });
  }
  if (last) {
    const city = patch.city ?? filters.city;
    const without = { ...patch };
    delete without[last.field];
    const typedStreet = Boolean(parseStreet(last.value).type), typedPlace = PLACE_TYPES.has(nameWords(last.value)[0]);
    const offerStreet = (street, away) => add({ kind: 'street', name: street.name, ...(away && { city: away.label }), patch: settle({ ...without, ...(away && { city: away.value }), street: exactName(street.name) }, numbers) });
    const offerPlace = (place, away) => add({ kind: 'neighborhood', name: place.name, total: place.total, ...(away && { city: away.label }), patch: settle({ ...without, ...(away && { city: away.value }), neighborhood: exactName(place.name) }, numbers) });
    const here = typedPlace || without.street ? [] : matchStreetSuggestions(streets, last.value, city, 5);
    here.forEach(street => offerStreet(street));
    if (!typedStreet && !without.neighborhood) matchNeighborhoods(neighborhoods, last.value, city).forEach(place => offerPlace(place));
    // A cidade veio do botão, não do texto: o nome pode ser da outra.
    if (city && !patch.city) for (const away of cities.filter(item => item.value !== city && AWAY.has(item.value))) {
      if (!here.length && !typedPlace && !without.street) matchStreetSuggestions(streets, last.value, away.value, 3).forEach(street => offerStreet(street, away));
      if (!typedStreet && !without.neighborhood) matchNeighborhoods(neighborhoods, last.value, away.value, 2).forEach(place => offerPlace(place, away));
    }
  }
  return options;
}

/** Os campos preenchidos, na ordem em que se fala um endereço: [[campo, texto]]. */
export const filledFields = filters => FIELDS.filter(field => filters[field]?.trim()).map(field => [field, plainName(filters[field])]);

/** O que vai para o servidor: matrícula e indicador fiscal são únicos, e a cidade escolhida não pode escondê-los. */
export const requestOf = filters => (filters.registration || filters.fiscal ? { ...filters, city: '' } : filters);
