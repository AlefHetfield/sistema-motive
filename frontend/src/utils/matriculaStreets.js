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

const CONNECTORS = new Set(['de', 'da', 'do', 'das', 'dos']);

export function normalizeText(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

// Words in a comparable form: abbreviations spelled out, "de/da/do" dropped and "06" read as "6".
export function nameWords(value) {
  const words = normalizeText(value).split(' ').filter(Boolean)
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
// With exactNumbers, "6" finds "Rua 06" but not "Rua 60".
export function matchesWords(words, queryWords, exactNumbers = false) {
  return queryWords.every(query => {
    const whole = exactNumbers && /^\d+$/.test(query);
    return words.some(word => whole ? word === query : word.startsWith(query));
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
