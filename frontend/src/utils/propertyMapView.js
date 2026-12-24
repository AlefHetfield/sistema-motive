// O que o mapa de imóveis mostra: busca, filtros, ordenação, área visível e o que fica guardado ao sair da tela.
import { propertyLandConfiguration } from './landConfiguration.js';

export const initialFilters = { search: '', status: '', city: '', propertyType: '', bedrooms: '', floorGroup: '', suite: '', landConfiguration: '', minPrice: '', maxPrice: '', favorites: '' };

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

export const propertyFilter = filters => {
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
const comparators = {
  favorites: (first, second) => Number(Boolean(second.isFavorite)) - Number(Boolean(first.isFavorite)) || byPrice(1)(first, second),
  'price-asc': byPrice(1),
  'price-desc': byPrice(-1),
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

// Com todos os pins na tela a lista fica completa, inclusive com os imóveis sem localização. Na vista de abertura
// eles também aparecem, senão sumiriam da lista antes de alguém mexer no mapa.
export const propertiesInArea = (properties, area) => {
  if (!area || properties.every(property => !hasCoordinates(property) || isInArea(property, area))) return properties;
  if (area.opening) return properties.filter(property => !hasCoordinates(property) || isInArea(property, area));
  return properties.filter(property => isInArea(property, area));
};

// Filtros guardados só na aba do navegador (sessionStorage) e por usuário: sobrevivem a recarregar e trocar de tela,
// mas ninguém abre o sistema no dia seguinte com um filtro esquecido.
const storageKey = userId => `motive:mapa-imoveis:${userId ?? 'anonimo'}`;

export function loadMapView(storage, userId) {
  let saved = null;
  try { saved = JSON.parse(storage.getItem(storageKey(userId))); } catch { /* Sem armazenamento, começa do zero. */ }
  const filters = { ...initialFilters };
  for (const field of Object.keys(filters)) if (typeof saved?.filters?.[field] === 'string') filters[field] = saved.filters[field];
  return {
    filters,
    sort: PROPERTY_SORTS.some(item => item.value === saved?.sort) ? saved.sort : 'favorites',
    followMap: typeof saved?.followMap === 'boolean' ? saved.followMap : true,
  };
}

export function saveMapView(storage, userId, view) {
  try { storage.setItem(storageKey(userId), JSON.stringify(view)); } catch { /* A tela funciona sem guardar. */ }
}
