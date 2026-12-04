// The submitted search lives in the page address, so it survives leaving the page, works with the
// browser's back button and can be sent to a colleague. Portuguese names keep shared links readable.

export const initialFilters = { street: '', number: '', neighborhood: '', city: 'sumare', lot: '', block: '', registration: '', fiscal: '', q: '' };

const PARAMS = {
  street: 'rua', number: 'numero', neighborhood: 'bairro', city: 'cidade', lot: 'lote',
  block: 'quadra', registration: 'matricula', fiscal: 'indicador', q: 'texto',
};
const ALL_CITIES = 'todas';
const MAX_LENGTH = 180;

export function hasSearchQuery(filters) {
  return Object.entries(filters).some(([key, value]) => key !== 'city' && value.trim());
}

// Sumaré, the default city, is left out of the address; "all cities" is written as cidade=todas.
export function searchToParams(filters, page = 1) {
  const params = new URLSearchParams();
  for (const [key, name] of Object.entries(PARAMS)) {
    const value = filters[key].trim();
    if (key === 'city') {
      if (value !== initialFilters.city) params.set(name, value || ALL_CITIES);
    } else if (value) params.set(name, value);
  }
  if (page > 1) params.set('pagina', String(page));
  return params;
}

// The search an address holds, or null when it holds none.
export function paramsToSearch(params) {
  const filters = { ...initialFilters };
  for (const [key, name] of Object.entries(PARAMS)) {
    const value = (params.get(name) || '').trim().slice(0, MAX_LENGTH);
    if (key !== 'city') filters[key] = value;
    else if (params.has(name)) filters.city = value === ALL_CITIES ? '' : value;
  }
  if (!hasSearchQuery(filters)) return null;
  return { filters, page: Math.max(1, Number.parseInt(params.get('pagina'), 10) || 1) };
}
