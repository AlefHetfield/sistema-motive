// O que a página de imóveis mostra: busca, filtros, ordenação, área visível no mapa e o que fica guardado ao sair da tela.
import { PROPERTY_STATUSES } from '../components/properties/propertyConstants.js';
import { propertyLandConfiguration } from './landConfiguration.js';
import { hasPropertyPhoto } from './propertyCover.js';
import { accentless, informed, propertyAvailability } from './propertyDisplay.js';

// priceBands: faixas da régua separadas por vírgula. pending: 'availability' (confirmar) ou 'incomplete' (cadastro com falta).
export const initialFilters = { search: '', status: '', city: '', propertyType: '', bedrooms: '', floorGroup: '', suite: '', landConfiguration: '', minPrice: '', maxPrice: '', priceBands: '', favorites: '', pending: '' };

export const PROPERTY_SORTS = [
  { value: 'favorites', label: 'Favoritos primeiro' },
  { value: 'price-asc', label: 'Menor preço' },
  { value: 'price-desc', label: 'Maior preço' },
  { value: 'recent', label: 'Mais recentes' },
];

const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
const digitsOf = value => String(value || '').replace(/\D/g, '');

// Todas as palavras precisam aparecer, em qualquer ordem e sem diferenciar acento.
export const matchesPropertySearch = (property, query) => {
  const search = normalize(query);
  if (!search) return true;
  const text = normalize([property.code, property.title, property.address, property.neighborhood, property.city, property.ownerName].filter(Boolean).join(' '));
  if (search.split(/\s+/).every(word => text.includes(word))) return true;
  // Telefone do proprietário: só quando a busca é número, senão o código SO0040 acharia telefones com 0040.
  const digits = digitsOf(search);
  return digits.length >= 3 && !/[a-z]/.test(search) && digitsOf(property.ownerWhatsapp).includes(digits);
};

export const priceFilterNumber = value => {
  const digits = digitsOf(value);
  return digits ? Number(digits) : null;
};

// Régua de preços: o valor de cima entra na faixa ("200 a 250 mil" inclui 250 mil), como em um orçamento.
export const PRICE_BANDS = [
  { key: '0-200', min: 0, max: 200, label: 'até 200 mil', short: 'até 200' },
  { key: '200-250', min: 200, max: 250, label: '200 a 250 mil', short: '200–250' },
  { key: '250-300', min: 250, max: 300, label: '250 a 300 mil', short: '250–300' },
  { key: '300-400', min: 300, max: 400, label: '300 a 400 mil', short: '300–400' },
  { key: '400-600', min: 400, max: 600, label: '400 a 600 mil', short: '400–600' },
  { key: '600', min: 600, max: Infinity, label: 'mais de 600 mil', short: '600+' },
];
export const priceBandOf = property => {
  const price = Number(property.price);
  if (!(price > 0)) return '';
  return PRICE_BANDS.find(band => price <= band.max * 1000).key;
};
const chosenBands = value => {
  const keys = String(value || '').split(',');
  return PRICE_BANDS.filter(band => keys.includes(band.key));
};
const bandList = bands => bands.map(band => band.key).join(',');

// Faixa e valor digitado dizem a mesma coisa: usar um limpa o outro.
export const togglePriceBand = (filters, key) => {
  const chosen = chosenBands(filters.priceBands).map(band => band.key);
  const next = chosen.includes(key) ? chosen.filter(item => item !== key) : [...chosen, key];
  return { ...filters, minPrice: '', maxPrice: '', priceBands: bandList(chosenBands(next.join(','))) };
};
export const setFilter = (filters, field, value) => ({ ...filters, [field]: value, ...(['minPrice', 'maxPrice'].includes(field) ? { priceBands: '' } : {}) });

// Faixas vizinhas viram uma só: "R$ 250 a 400 mil".
export const priceBandsLabel = filters => {
  const ranges = [];
  for (const { min, max } of chosenBands(filters.priceBands)) {
    if (ranges.length && ranges.at(-1).max === min) ranges.at(-1).max = max;
    else ranges.push({ min, max });
  }
  return ranges.map(({ min, max }) => {
    if (!min && max === Infinity) return 'Qualquer valor informado';
    if (!min) return `Até R$ ${max} mil`;
    return max === Infinity ? `Mais de R$ ${min} mil` : `R$ ${min} a ${max} mil`;
  }).join(' ou ');
};

// O que falta no cadastro para o imóvel poder ser oferecido. Abaixo de R$ 50 mil costuma ser erro de digitação.
const SUSPICIOUS_PRICE = 50000;
export const propertyGaps = property => {
  const price = Number(property.price);
  return [
    hasPropertyPhoto(property) ? '' : 'foto',
    !(price > 0) ? 'valor' : price < SUSPICIOUS_PRICE ? 'valor muito baixo' : '',
    property.propertyType ? '' : 'tipo',
    informed(property.bedrooms) || ['terreno', 'lote', 'comercial'].includes(accentless(property.propertyType)) ? '' : 'dormitórios',
  ].filter(Boolean);
};
const isIncomplete = property => propertyGaps(property).length > 0;
export const needsConfirmation = property => propertyAvailability(property.lastAvailabilityCheck).stale;

export const propertyFilter = filters => {
  const bands = chosenBands(filters.priceBands).map(band => band.key);
  const minPrice = priceFilterNumber(filters.minPrice);
  const maxPrice = priceFilterNumber(filters.maxPrice);
  return property => {
    if (!matchesPropertySearch(property, filters.search)) return false;
    if (filters.favorites && !property.isFavorite) return false;
    if (filters.status && property.status !== filters.status) return false;
    if (filters.city && property.city !== filters.city) return false;
    if (filters.propertyType && property.propertyType !== filters.propertyType) return false;
    if (filters.bedrooms && Number(property.bedrooms || 0) < Number(filters.bedrooms)) return false;
    if (filters.floorGroup === 'ground' && (property.floor === null || property.floor === undefined || Number(property.floor) !== 0)) return false;
    if (filters.floorGroup === 'upper' && (property.floor === null || property.floor === undefined || Number(property.floor) < 1)) return false;
    if (filters.floorGroup === 'unknown' && property.floor !== null && property.floor !== undefined) return false;
    if (filters.suite === 'yes' && (property.suites === null || property.suites === undefined || Number(property.suites) < 1)) return false;
    if (filters.suite === 'no' && Number(property.suites || 0) > 0) return false;
    if (filters.landConfiguration === 'unknown' && propertyLandConfiguration(property)) return false;
    if (filters.landConfiguration && filters.landConfiguration !== 'unknown' && propertyLandConfiguration(property) !== filters.landConfiguration) return false;
    const hasPrice = property.price !== null && property.price !== undefined && property.price !== '' && Number.isFinite(Number(property.price));
    if ((minPrice !== null || maxPrice !== null) && !hasPrice) return false;
    if (minPrice !== null && Number(property.price) < minPrice) return false;
    if (maxPrice !== null && Number(property.price) > maxPrice) return false;
    if (bands.length && !bands.includes(priceBandOf(property))) return false;
    if (filters.pending === 'availability' && !needsConfirmation(property)) return false;
    if (filters.pending === 'incomplete' && !isIncomplete(property)) return false;
    return true;
  };
};

const byTitle = (first, second) => String(first.title || '').localeCompare(String(second.title || ''), 'pt-BR');
// Sem preço fica sempre no fim, na ordem crescente ou na decrescente.
const byPrice = direction => (first, second) => {
  const [a, b] = [Number(first.price) || 0, Number(second.price) || 0];
  if (!(a > 0) || !(b > 0)) return Number(b > 0) - Number(a > 0);
  return (a - b) * direction;
};
// Incompletos no fim, menos entre os mais recentes: quem acabou de cadastrar precisa achar o imóvel.
const completeFirst = (first, second) => Number(isIncomplete(first)) - Number(isIncomplete(second));
const comparators = {
  favorites: (first, second) => Number(Boolean(second.isFavorite)) - Number(Boolean(first.isFavorite)) || completeFirst(first, second) || byPrice(1)(first, second),
  'price-asc': (first, second) => completeFirst(first, second) || byPrice(1)(first, second),
  'price-desc': (first, second) => completeFirst(first, second) || byPrice(-1)(first, second),
  recent: (first, second) => (Date.parse(second.createdAt) || 0) - (Date.parse(first.createdAt) || 0),
};
export const sortProperties = (items, sort) => {
  const compare = comparators[sort] || comparators.favorites;
  return [...items].sort((first, second) => compare(first, second) || byTitle(first, second));
};

// Sem coordenada não entra no mapa (Number(null) daria 0 e jogaria o pin no meio do oceano).
export const hasCoordinates = property => [property.latitude, property.longitude]
  .every(value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)));

export const isInArea = (property, area) => hasCoordinates(property)
  && Number(property.latitude) <= area.north && Number(property.latitude) >= area.south
  && Number(property.longitude) <= area.east && Number(property.longitude) >= area.west;

// A lista só segue o mapa depois que alguém mexe nele: na vista de abertura ela fica completa. Com todos os pins na
// tela também, inclusive com os imóveis sem localização.
export const propertiesInArea = (properties, area) => {
  if (!area || area.opening || properties.every(property => !hasCoordinates(property) || isInArea(property, area))) return properties;
  return properties.filter(property => isInArea(property, area));
};

// Tudo guardado só na aba do navegador (sessionStorage) e por usuário: sobrevive a recarregar e trocar de tela,
// mas ninguém abre o sistema no dia seguinte com um filtro esquecido. picked: imóveis separados para o cliente.
const storageKey = userId => `motive:mapa-imoveis:${userId ?? 'anonimo'}`;
const VIEWS = ['photos', 'split', 'map'];

export function loadCatalogView(storage, userId) {
  let saved = null;
  try { saved = JSON.parse(storage.getItem(storageKey(userId))); } catch { /* Sem armazenamento, começa do zero. */ }
  const filters = { ...initialFilters };
  for (const field of Object.keys(filters)) if (typeof saved?.filters?.[field] === 'string') filters[field] = saved.filters[field];
  filters.priceBands = bandList(chosenBands(filters.priceBands));
  if (!['availability', 'incomplete'].includes(filters.pending)) filters.pending = '';
  return {
    filters,
    sort: PROPERTY_SORTS.some(item => item.value === saved?.sort) ? saved.sort : 'favorites',
    followMap: typeof saved?.followMap === 'boolean' ? saved.followMap : true,
    view: VIEWS.includes(saved?.view) ? saved.view : 'split',
    picked: Array.isArray(saved?.picked) ? [...new Set(saved.picked.filter(id => Number.isInteger(id) && id > 0))] : [],
  };
}

export function saveCatalogView(storage, userId, view) {
  try { storage.setItem(storageKey(userId), JSON.stringify(view)); } catch { /* A tela funciona sem guardar. */ }
}

const PENDING_PARAMS = { availability: 'disponibilidade', incomplete: 'cadastro' };

// Endereço da tela de Imóveis já filtrada por situação e pendência (Dashboard).
export function propertiesLink({ status, pending } = {}) {
  const params = new URLSearchParams();
  if (status) params.set('situacao', status);
  if (pending) params.set('pendencia', PENDING_PARAMS[pending]);
  const query = params.toString();
  return query ? `/properties-map?${query}` : '/properties-map';
}

// O caminho de volta: os filtros que o endereço pede, ou null quando não pede nada válido.
export function readPropertiesLink(params) {
  const status = PROPERTY_STATUSES.find(item => item === params.get('situacao')) || '';
  const pending = Object.keys(PENDING_PARAMS).find(key => PENDING_PARAMS[key] === params.get('pendencia')) || '';
  return status || pending ? { ...initialFilters, status, pending } : null;
}

export function withoutPropertiesLink(params) {
  const next = new URLSearchParams(params);
  ['situacao', 'pendencia'].forEach(name => next.delete(name));
  return next;
}
