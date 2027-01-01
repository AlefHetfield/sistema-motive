// Shared by the API search (api/matriculaSearch.js) and the street autocomplete,
// so a name typed in either place is read the same way.

const STREET_TYPES = new Map(Object.entries({
  r: 'rua', rua: 'rua', av: 'avenida', ave: 'avenida', avenida: 'avenida',
  trav: 'travessa', tv: 'travessa', travessa: 'travessa', al: 'alameda', alameda: 'alameda',
  rod: 'rodovia', rodovia: 'rodovia', est: 'estrada', estr: 'estrada', estrada: 'estrada',
  pc: 'praca', pca: 'praca', praca: 'praca', via: 'via', viela: 'viela', servidao: 'servidao',
  caminho: 'caminho', passagem: 'passagem', largo: 'largo', beco: 'beco',
}));

// The base writes the same title both ways ("Dr." and "Doutor", "Jd." and "Jardim").
// Single letters and words like "com" are left alone: the base uses them as initials and street names.
const ABBREVIATIONS = new Map(Object.entries({
  dr: 'doutor', dra: 'doutora', prof: 'professor', profa: 'professora', eng: 'engenheiro', engo: 'engenheiro',
  ver: 'vereador', cel: 'coronel', pe: 'padre', sto: 'santo', sta: 'santa', gen: 'general', cap: 'capitao',
  ten: 'tenente', maj: 'major', sgt: 'sargento', dep: 'deputado', pres: 'presidente', gov: 'governador',
  sen: 'senador', pref: 'prefeito', mons: 'monsenhor', min: 'ministro', cmte: 'comandante', comend: 'comendador',
  mal: 'marechal', brig: 'brigadeiro', alm: 'almirante', sr: 'senhor', sra: 'senhora', nsa: 'nossa', dna: 'dona',
  jd: 'jardim', jds: 'jardins', pq: 'parque', res: 'residencial', vl: 'vila', cj: 'conjunto', conj: 'conjunto',
  chac: 'chacara', cond: 'condominio', lot: 'loteamento', nuc: 'nucleo', hab: 'habitacional', ind: 'industrial',
}));

// The base writes "7 de Setembro" and "Sete de Setembro", "Rua 11" and "Rua Onze": both are read with digits.
const NUMBER_WORDS = ['um', 'dois', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove', 'vinte'];
const NUMBERS = new Map([...NUMBER_WORDS.map((word, index) => [word, index + 1]), ['primeiro', 1], ['catorze', 14], ['trinta', 30]]);
const SPELLED = new Map(NUMBER_WORDS.map((word, index) => [String(index + 1), word]));
// Months that begin with a number: in "25 de dez", "dez" is not 10.
const MONTHS = new Map([['7', 'setembro'], ['9', 'novembro'], ['10', 'dezembro']]);

function withDigits(words) {
  const result = [];
  for (let index = 0; index < words.length; index += 1) {
    const value = NUMBERS.get(words[index]);
    const unit = value >= 20 && words[index + 1] === 'e' ? NUMBERS.get(words[index + 2]) : 0;
    if (unit && unit < 10) { result.push(String(value + unit)); index += 2; } else result.push(value ? String(value) : words[index]);
  }
  return result;
}

const CONNECTORS = new Set(['de', 'da', 'do', 'das', 'dos']);

export function normalizeText(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

// Words in a comparable form: abbreviations spelled out, "de/da/do" dropped, "06" and "seis" read as "6".
export function nameWords(value) {
  const words = withDigits(normalizeText(value).split(' ').filter(Boolean))
    .map(word => /^\d+$/.test(word) ? word.replace(/^0+(?=\d)/, '') : ABBREVIATIONS.get(word) || word);
  const meaningful = words.filter(word => !CONNECTORS.has(word));
  return meaningful.length ? meaningful : words;
}

// "R. Dr. Paulo" -> { type: 'rua', key: 'doutor paulo' }. Repeated types ("Rua Av. Fuad") are all removed,
// but a name made only of a type word ("Rua") is kept as the name.
export function parseStreet(value) {
  let words = nameWords(value);
  let type = '';
  while (words.length > 1 && STREET_TYPES.has(words[0])) {
    type ||= STREET_TYPES.get(words[0]);
    words = words.slice(1);
  }
  return { type, key: words.join(' ') };
}

// Every searched word must begin a word of the name, so "dr" no longer matches "Rodrigues".
// With exactNumbers, "6" finds "Rua 06" but not "Rua 60". Words still being typed count too: "quinz" finds "15" and
// "25 de dez" finds "25 de Dezembro". In "sete de set", though, "7" answers only for "sete".
export function matchesWords(words, queryWords, exactNumbers = false) {
  return queryWords.every((query, index) => {
    const whole = exactNumbers && /^\d+$/.test(query);
    if (index && words.includes(MONTHS.get(query))) return true;
    return words.some(word => whole ? word === query : word.startsWith(query) || (query.length > 3 && !queryWords.includes(word) && SPELLED.get(word)?.startsWith(query)));
  });
}

// 0: same type and name, 1: same name, 2: name starting with the search, 3: other matches.
export function streetRelevance(street, query) {
  if (street.key === query.key) return query.type && street.type === query.type ? 0 : 1;
  return street.key.startsWith(query.key) ? 2 : 3;
}

export function prepareStreetCatalog(streets) {
  return streets.map(street => ({ ...street, ...parseStreet(street.name) }));
}

export function matchStreetSuggestions(catalog, query, city, limit = 8) {
  if (normalizeText(query).length < 2) return [];
  const parsed = parseStreet(query);
  const queryWords = parsed.key.split(' ');
  return catalog.filter(street => (!city || street.cities.includes(city)) && matchesWords(street.key.split(' '), queryWords))
    .map(street => ({ street, relevance: streetRelevance(street, parsed) }))
    .sort((a, b) => a.relevance - b.relevance || a.street.name.localeCompare(b.street.name, 'pt-BR'))
    .slice(0, limit).map(({ street }) => street);
}
