import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeMatriculaData, encodeMatriculaData } from './matriculaData.js';
import { guessNumber } from '../frontend/src/utils/matriculaPlan.js';
import { matchesWords, nameWords, normalizeText, parseStreet, streetRelevance } from '../frontend/src/utils/matriculaStreets.js';

const PAGE_SIZE = 24;
const NEARBY_LIMIT = 6;
// The plan draws whole blocks while they are few; beyond that it lists neighborhoods and blocks to choose from.
const PLAN_BLOCKS = 12;
const PLAN_RECORDS = 900;
const PLAN_LOOSE = 60;
const PLAN_PLACES = 60;
const GUESS_BLOCKS = 60;
// From 6 digits the start of a fiscal indicator is enough: a lot's indicator finds its units (.01, .02)
// and a fiscal block ("1.135.1038") its lots. Shorter values must be the whole indicator.
const FISCAL_PREFIX_MIN = 6;
const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
// Blocks go 1, 2, 10 and A, B, Z, AA, AB.
const LETTERS = /^[a-z]+$/i;
const compareBlocks = (a, b) => (LETTERS.test(a) && LETTERS.test(b) ? a.length - b.length : 0) || collator.compare(a, b);
// Searches meaning "sem número". The base also records these properties as 0 or blank.
const WITHOUT_NUMBER_QUERIES = new Set(['sn', 's', 'semnumero', 'semn', 'snumero', 'snr', 'snro']);

export const normalize = normalizeText;

// The street name without its type, in the form the search compares: "R. Dr. Paulo" -> "doutor paulo".
export function streetKey(value) {
  return parseStreet(value).key;
}

function identifier(value) {
  return normalize(value).replace(/\s/g, '').replace(/^0+(?=\d)/, '');
}

// House numbers inside a source value: "120-A" -> 120, "482 e 650" -> 482 and 650, "1.486" -> 1486.
// Digits glued to a letter ("C1", "s/n3") describe units or lots, and 0 means no number.
export function numberParts(value) {
  const text = normalize(String(value ?? '').replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1'));
  return [...text.matchAll(/(?<![a-z\d])0*(\d+)/g)].map(match => match[1]).filter(part => part !== '0');
}

// Ids that compare equal share a rank, so later sort keys decide between them.
function rankIds(count, compare) {
  const ids = Array.from({ length: count }, (_, id) => id).sort(compare);
  const ranks = new Uint32Array(count);
  let rank = 0;
  ids.forEach((id, index) => {
    if (index && compare(ids[index - 1], id) !== 0) rank++;
    ranks[id] = rank;
  });
  return ranks;
}

const blankLast = (a, b) => Number(!a) - Number(!b);

// A name in quotes stands for that name only, not for every name with those words.
const isExact = value => /^".*"$/.test(value);

// A small number per dictionary value (1/0 for a test). A plain loop, because Uint8Array.from(array, fn)
// walks the iterator protocol and leaves garbage for every one of up to 169 thousand values on each search.
function byValue(values, compute) {
  const result = new Uint8Array(values.length);
  for (let index = 0; index < values.length; index++) result[index] = compute(values[index], index);
  return result;
}

export function createMatriculaSearch(dataset) {
  const { rows, dictionaries, columns, rowCount } = decodeMatriculaData(dataset.version === 2 ? dataset : encodeMatriculaData(dataset));
  const normalized = dictionaries.map(values => values.map(normalize));
  const streets = dictionaries[3].map(parseStreet);
  const streetWords = streets.map(street => street.key.split(' '));
  const neighborhoodWords = dictionaries[7].map(nameWords);
  const keys = dictionaries.map((values, column) => [0, 1, 4, 5, 6].includes(column) ? values.map(identifier)
    : column === 3 ? streets.map(street => street.key) : column === 7 ? neighborhoodWords.map(words => words.join(' ')) : normalized[column]);
  // Spellings of one street ("Rua Dr. Paulo", "R. Doutor Paulo") share an identity: same type and name.
  const streetIdentity = streets.map(street => street.key && `${street.type}|${street.key}`);
  const houseNumbers = dictionaries[4].map(numberParts);
  const numbered = Uint8Array.from(houseNumbers, parts => parts.length > 0);
  // "s/n", "s/nº", "0" and blank; values like "C120" have no house number but are not "sem número" either.
  const withoutNumber = Uint8Array.from(dictionaries[4], value => !/[1-9]/.test(value));
  const cityLabels = new Map();
  const streetCatalog = new Map();
  const spellingCounts = new Uint32Array(dictionaries[3].length);
  // Neighborhood, city and block as small numbers, so a block of the base fits in one integer key.
  const groupIds = column => { const ids = new Map(); return Uint16Array.from(keys[column], key => { if (!ids.has(key)) ids.set(key, ids.size); return ids.get(key); }); };
  const [neighborhoodGroup, cityGroup, blockGroup] = [7, 8, 6].map(groupIds);
  const placeKey = offset => neighborhoodGroup[rows[offset + 7]] * 64 + cityGroup[rows[offset + 8]];
  const blockKey = offset => placeKey(offset) * 4096 + blockGroup[rows[offset + 6]];
  const neighborhoodSpellings = new Uint32Array(dictionaries[7].length);
  const neighborhoodTotals = new Map();
  let unavailable = 0;
  for (let row = 0; row < rowCount; row++) {
    const offset = row * 10;
    const cityId = rows[offset + 8];
    const city = keys[8][cityId];
    const streetId = rows[offset + 3];
    const identity = streetIdentity[streetId];
    if (identity) {
      let street = streetCatalog.get(identity);
      if (!street) {
        street = { spellings: new Set(), cities: new Set() };
        streetCatalog.set(identity, street);
      }
      street.spellings.add(streetId);
      street.cities.add(city);
      spellingCounts[streetId]++;
    }
    if (city && city !== '0' && !cityLabels.has(city)) cityLabels.set(city, dictionaries[8][cityId]);
    neighborhoodSpellings[rows[offset + 7]]++;
    if (keys[7][rows[offset + 7]] && city && city !== '0') {
      const place = placeKey(offset);
      const known = neighborhoodTotals.get(place);
      if (known) known.total++; else neighborhoodTotals.set(place, { group: neighborhoodGroup[rows[offset + 7]], city, total: 1 });
    }
    const registration = keys[0][rows[offset]];
    if (!registration || registration === '0') unavailable++;
  }
  const cities = [...cityLabels].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  // Each street is suggested once, under the spelling most used in the base.
  const displayName = new Map([...streetCatalog].map(([identity, street]) => [identity,
    dictionaries[3][[...street.spellings].reduce((best, id) => spellingCounts[id] > spellingCounts[best] ? id : best)]]));
  // A neighborhood goes by its most used spelling too.
  const neighborhoodNames = [];
  dictionaries[7].forEach((_, id) => { const group = neighborhoodGroup[id], best = neighborhoodNames[group]; if (best === undefined || neighborhoodSpellings[id] > neighborhoodSpellings[best]) neighborhoodNames[group] = id; });
  const neighborhoodName = group => dictionaries[7][neighborhoodNames[group]].trim();
  const metadata = {
    total: rowCount, source: dataset.source, sheet: dataset.sheet, importedAt: dataset.importedAt,
    cities, unavailable,
    streets: [...streetCatalog].map(([identity, street]) => ({ name: displayName.get(identity), cities: [...street.cities] }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    neighborhoods: [...neighborhoodTotals.values()].map(({ group, city, total }) => ({ name: neighborhoodName(group), city, total }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'pt-BR')),
  };

  // Rows are scanned in one fixed order: street, city, house number (no number last), block and lot.
  // Spellings of a street share a rank, so their records stay together.
  const streetRank = rankIds(dictionaries[3].length, (a, b) => blankLast(keys[3][a], keys[3][b])
    || collator.compare(keys[3][a], keys[3][b]) || collator.compare(streets[a].type, streets[b].type));
  const cityRank = rankIds(dictionaries[8].length, (a, b) => {
    const known = id => keys[8][id] && keys[8][id] !== '0';
    return Number(!known(a)) - Number(!known(b)) || collator.compare(keys[8][a], keys[8][b]);
  });
  // "s/n", "0" and blank are one group, ordered by block and lot.
  const numberRank = rankIds(dictionaries[4].length, (a, b) => numbered[b] - numbered[a]
    || (numbered[a] ? Number(houseNumbers[a][0]) - Number(houseNumbers[b][0]) || collator.compare(keys[4][a], keys[4][b]) : 0));
  const identifierRank = column => rankIds(dictionaries[column].length, (a, b) => blankLast(keys[column][a], keys[column][b])
    || collator.compare(keys[column][a], keys[column][b]));
  const blockRank = identifierRank(6);
  const lotRank = identifierRank(5);
  const order = Uint32Array.from({ length: rowCount }, (_, row) => row).sort((a, b) => {
    const left = a * 10;
    const right = b * 10;
    return streetRank[rows[left + 3]] - streetRank[rows[right + 3]]
      || cityRank[rows[left + 8]] - cityRank[rows[right + 8]]
      || numberRank[rows[left + 4]] - numberRank[rows[right + 4]]
      || blockRank[rows[left + 6]] - blockRank[rows[right + 6]]
      || lotRank[rows[left + 5]] - lotRank[rows[right + 5]]
      || a - b;
  });
  // Reused by every search, which runs synchronously, so matching rows never allocate arrays of up to
  // 171 thousand items. Nothing that refers to them leaves search().
  const matchedRows = new Uint32Array(rowCount);
  const matchedGroups = new Uint8Array(rowCount);
  const rankedRows = new Uint32Array(rowCount);

  // Finds the rows of a search. `matches` points into the shared buffers and only lasts until the next scan.
  function scan(params) {
      const get = key => typeof params[key] === 'string' ? params[key].trim().slice(0, 180) : '';
      const q = normalize(get('q'));
      const streetQuery = parseStreet(get('street'));
      const street = streetQuery.key;
      const neighborhoodQuery = nameWords(get('neighborhood'));
      const neighborhood = neighborhoodQuery.join(' ');
      const city = normalize(get('city'));
      const number = identifier(get('number'));
      const lot = identifier(get('lot'));
      const block = identifier(get('block'));
      const registration = identifier(get('registration'));
      const fiscal = identifier(get('fiscal'));
      if (!(q || street || neighborhood || number || lot || block || registration || fiscal)) return null;
      const tokens = [...new Set(q.split(' ').filter(Boolean))];
      // Evaluate filters once per distinct field, then scan integer references.
      // Free-text tokens may match different columns, just as in the original search.
      const filters = [[5, lot], [6, block], [0, registration]]
        .filter(([, value]) => value)
        .map(([column, value]) => [column, byValue(keys[column], key => key === value)]);
      if (fiscal) {
        const prefix = fiscal.length >= FISCAL_PREFIX_MIN;
        filters.push([1, byValue(keys[1], key => key === fiscal || (prefix && key.startsWith(fiscal)))]);
      }
      // The city is checked last, so records the same search finds in other cities can be counted.
      const acceptedCities = city ? byValue(keys[8], key => key === city) : null;
      const otherCityCounts = city ? new Uint32Array(keys[8].length) : null;
      // Street and neighborhood match by words, in any order, with abbreviations spelled out.
      if (street) {
        const words = street.split(' ');
        filters.push([3, isExact(get('street'))
          ? byValue(streets, name => name.key === street && (!streetQuery.type || name.type === streetQuery.type))
          : byValue(streetWords, name => matchesWords(name, words, true))]);
      }
      if (neighborhood) filters.push([7, isExact(get('neighborhood'))
        ? byValue(keys[7], key => key === neighborhood)
        : byValue(neighborhoodWords, name => matchesWords(name, neighborhoodQuery, true))]);
      const textMatches = tokens.map(token => normalized.map(values => byValue(values, value => value.includes(token))));
      // A typed number also finds "120-A" or "118 e 120"; "s/n" finds every record without a number.
      const withoutNumberSearch = WITHOUT_NUMBER_QUERIES.has(number);
      const numericSearch = /^\d+$/.test(number);
      const acceptedNumbers = number ? byValue(keys[4], (key, id) => withoutNumberSearch
        ? withoutNumber[id] : key === number || (numericSearch && houseNumbers[id].includes(number))) : null;
      // With a street or neighborhood, count what the other filters find so a miss on the number is not a dead end.
      const context = number && (street || neighborhood) ? { total: 0, withoutNumber: 0, numbers: new Set() } : null;
      // The typed street first (same type, then any type), then names starting with it, then the rest.
      const streetGroup = street ? byValue(streets, name => streetRelevance(name, streetQuery)) : null;
      const groupSizes = [0, 0, 0, 0];
      let total = 0;
      scan: for (let index = 0; index < rowCount; index++) {
        const row = order[index];
        const offset = row * 10;
        for (let filter = 0; filter < filters.length; filter++) {
          const [column, accepted] = filters[filter];
          if (!accepted[rows[offset + column]]) continue scan;
        }
        for (let token = 0; token < textMatches.length; token++) {
          let found = false;
          for (let column = 0; column < 10; column++) {
            if (textMatches[token][column][rows[offset + column]]) { found = true; break; }
          }
          if (!found) continue scan;
        }
        const numberId = rows[offset + 4];
        if (acceptedCities && !acceptedCities[rows[offset + 8]]) {
          if (!acceptedNumbers || acceptedNumbers[numberId]) otherCityCounts[rows[offset + 8]]++;
          continue;
        }
        if (acceptedNumbers) {
          if (context) {
            context.total++;
            if (numbered[numberId]) context.numbers.add(numberId);
            if (withoutNumber[numberId]) context.withoutNumber++;
          }
          if (!acceptedNumbers[numberId]) continue;
        }
        const group = streetGroup ? streetGroup[rows[offset + 3]] : 0;
        matchedRows[total] = row;
        matchedGroups[total] = group;
        groupSizes[group]++;
        total++;
      }
      // Rows were found in index order; a stable counting sort puts the street groups in order.
      // With no street, or every row in one group, the found order already is the final one.
      let matches = matchedRows;
      if (!groupSizes.includes(total)) {
        const next = [0, groupSizes[0], groupSizes[0] + groupSizes[1], groupSizes[0] + groupSizes[1] + groupSizes[2]];
        for (let index = 0; index < total; index++) rankedRows[next[matchedGroups[index]]++] = matchedRows[index];
        matches = rankedRows;
      }
      const suggestions = [];
      const suggested = new Set();
      for (let index = 0; index < total && suggestions.length < 6; index++) {
        const identity = streetIdentity[rows[matches[index] * 10 + 3]];
        if (identity && !suggested.has(identity)) {
          suggested.add(identity);
          suggestions.push(displayName.get(identity));
        }
      }
      return {
        total, matches, suggestions, withoutNumberSearch, number: numericSearch ? Number(number) : 0,
        numberContext: context && {
          total: context.total, withoutNumber: context.withoutNumber, withoutNumberSearch,
          nearby: numericSearch ? nearbyNumbers(context.numbers, acceptedNumbers, Number(number)) : [],
        },
        cityContext: otherCityCounts && otherCities(otherCityCounts),
      };
  }

  function toRecord(row) {
    const offset = row * 10;
    const registration = keys[0][rows[offset]];
    return {
      id: row + 2, sourceRow: row + 2,
      ...Object.fromEntries(columns.map((column, index) => [column, dictionaries[index][rows[offset + index]]])),
      matriculaDisponivel: Boolean(registration && registration !== '0'),
    };
  }

  const placeOf = offset => {
    const city = keys[8][rows[offset + 8]];
    return { name: neighborhoodName(neighborhoodGroup[rows[offset + 7]]), city: cityLabels.has(city) ? city : '', cityLabel: cityLabels.get(city) || '' };
  };
  // Records without a neighborhood or a block cannot be placed in the plan.
  const isPlaced = offset => { const block = keys[6][rows[offset + 6]]; return Boolean(keys[7][rows[offset + 7]] && block && block !== '0'); };

  // Whole blocks, with the rows the search found marked. `wanted`: block key -> rows found in it.
  function drawBlocks(wanted, marked) {
    const blocks = new Map([...wanted.keys()].map(key => [key, null]));
    for (let index = 0; index < rowCount; index++) {
      const row = order[index], offset = row * 10;
      if (!isPlaced(offset)) continue;
      const key = blockKey(offset);
      if (!blocks.has(key)) continue;
      if (!blocks.get(key)) blocks.set(key, { ...placeOf(offset), block: dictionaries[6][rows[offset + 6]].trim(), records: [] });
      const record = toRecord(row);
      if (marked.has(row)) record.match = true;
      blocks.get(key).records.push(record);
    }
    return [...blocks.values()];
  }

  // Counts found rows by block and by neighborhood, keeping the order of the search.
  function groupRows(found) {
    const places = new Map(), blocks = new Map(), loose = [];
    for (let index = 0; index < found.length; index++) {
      const row = found[index], offset = row * 10, place = placeKey(offset);
      if (!places.has(place)) places.set(place, { row, total: 0, blocks: new Map() });
      const known = places.get(place);
      known.total++;
      if (!isPlaced(offset)) { if (loose.length < PLAN_LOOSE) loose.push(row); known.loose = (known.loose || 0) + 1; continue; }
      const key = blockKey(offset);
      blocks.set(key, (blocks.get(key) || 0) + 1);
      known.blocks.set(key, { row, total: (known.blocks.get(key)?.total || 0) + 1 });
    }
    return { places, blocks, loose };
  }

  return {
    metadata,
    search(params = {}) {
      const page = Math.min(100000, Math.max(1, Number.parseInt(typeof params.page === 'string' ? params.page : '', 10) || 1));
      const pageSize = PAGE_SIZE;
      const found = scan(params);
      if (!found) return { results: [], total: 0, page: 1, pages: 0, pageSize, suggestions: [], withoutNumberSearch: false, numberContext: null, cityContext: null, needsQuery: true };
      const { total, matches, suggestions, withoutNumberSearch, numberContext, cityContext } = found;
      const pages = Math.ceil(total / pageSize);
      const currentPage = Math.min(page, pages || 1);
      return {
        total, page: currentPage, pages, pageSize, suggestions, needsQuery: false, withoutNumberSearch, numberContext, cityContext,
        // Past `total` the shared buffers hold rows from earlier searches.
        results: Array.from(matches.subarray((currentPage - 1) * pageSize, Math.min(currentPage * pageSize, total)), toRecord),
      };
    },
    /**
     * The same search as a plan: the whole blocks where the records are, or, when there are too many, the neighborhoods
     * and blocks to choose from. For a house number the base does not have, `guess` holds the blocks where it should be.
     */
    plan(params = {}) {
      const found = scan(params);
      if (!found) return { total: 0, needsQuery: true, places: [], otherPlaces: 0, blocks: null, loose: [], looseTotal: 0, guess: [], numberContext: null, cityContext: null };
      const { total, numberContext, cityContext, withoutNumberSearch, number } = found;
      const rowsFound = found.matches.subarray(0, total);
      const { places, blocks, loose } = groupRows(rowsFound);
      const placed = [...blocks.values()].reduce((sum, count) => sum + count, 0);
      const draw = blocks.size > 0 && blocks.size <= PLAN_BLOCKS && placed <= PLAN_RECORDS;
      const listed = [...places.values()].sort((a, b) => b.total - a.total);
      const response = {
        total, needsQuery: false, withoutNumberSearch, numberContext, cityContext, guess: [],
        otherPlaces: Math.max(0, listed.length - PLAN_PLACES),
        places: listed.slice(0, PLAN_PLACES).map(place => ({
          ...placeOf(place.row * 10), total: place.total, loose: place.loose || 0,
          blocks: listed.length > 1 && !draw ? [] : [...place.blocks.values()].map(({ row, total: count }) => ({ name: dictionaries[6][rows[row * 10 + 6]].trim(), total: count }))
            .sort((a, b) => compareBlocks(a.name, b.name)),
          blockCount: place.blocks.size,
        })),
        blocks: draw ? drawBlocks(blocks, new Set(rowsFound)) : null,
        loose: loose.map(toRecord), looseTotal: total - placed,
      };
      // The rest of the search without the number, to see where it would fall. Reuses the buffers, so it comes last.
      if (!total && number && numberContext?.total) {
        const around = scan({ ...params, number: '' });
        const near = around.matches.slice(0, around.total);
        const nearBlocks = groupRows(near).blocks;
        if (nearBlocks.size && nearBlocks.size <= GUESS_BLOCKS) response.guess = drawBlocks(nearBlocks, new Set(near))
          .map(block => ({ ...block, ...guessNumber(block.records, number) })).filter(block => block.between);
      }
      return response;
    },
  };

  // What the search finds outside the selected city: per known city (most results first) and without a city.
  // Records without a city are only reachable by searching all cities.
  function otherCities(counts) {
    const byCity = new Map();
    let withoutCity = 0;
    counts.forEach((count, id) => {
      if (!count) return;
      const key = keys[8][id];
      if (cityLabels.has(key)) byCity.set(key, (byCity.get(key) || 0) + count);
      else withoutCity += count;
    });
    if (!byCity.size && !withoutCity) return null;
    return {
      withoutCity,
      cities: [...byCity].map(([value, total]) => ({ value, label: cityLabels.get(value), total }))
        .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'pt-BR')),
    };
  }

  // The closest registered numbers, listed in ascending order, one entry per spelling.
  function nearbyNumbers(numberIds, acceptedNumbers, target) {
    const candidates = new Map();
    for (const id of numberIds) {
      if (acceptedNumbers[id] || candidates.has(keys[4][id])) continue;
      const parts = houseNumbers[id].map(Number);
      candidates.set(keys[4][id], {
        value: dictionaries[4][id].trim(), first: parts[0],
        distance: Math.min(...parts.map(part => Math.abs(part - target))),
      });
    }
    return [...candidates.values()].sort((a, b) => a.distance - b.distance || a.first - b.first)
      .slice(0, NEARBY_LIMIT).sort((a, b) => a.first - b.first || collator.compare(a.value, b.value)).map(item => item.value);
  }
}

let searchIndex;
export function getMatriculaSearch() {
  if (!searchIndex) {
    const bytes = fs.readFileSync(new URL('./data/matriculas.json.gz', import.meta.url));
    searchIndex = createMatriculaSearch(JSON.parse(gunzipSync(bytes).toString('utf8')));
  }
  return searchIndex;
}
