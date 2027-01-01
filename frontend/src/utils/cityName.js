// Como a cidade dos clientes é escrita: com a grafia da lista de municípios do Simulador, e sem "/SP".
// Usado também pela API (Dockerfile).
import { MUNICIPAL_LIMITS } from '../data/municipalLimits.js';
import { clientName, lower, upper } from './clientName.js';

const HOME = 'SP';
const WITH_STATE = /^(.+?)([\s/,(–-]+)([a-z]{2})\)?$/i;
// "Santa Barbara Doeste" e "Santa Bárbara d'Oeste" são a mesma.
const key = name => lower(name.normalize('NFD').replace(/[^\p{L}]/gu, ''));

let cities;
const allCities = () => {
  if (!cities) {
    cities = new Map();
    Object.entries(MUNICIPAL_LIMITS).forEach(([uf, list]) => list.forEach(([name]) => cities.set(key(name), [...(cities.get(key(name)) || []), { uf, name }])));
  }
  return cities;
};

// Iporã (PR) e Iporá (GO) só diferem no acento: sem o acento nem o estado, não há como saber qual é.
function findCity(text, uf) {
  const found = allCities().get(key(text)) || [];
  const chosen = found.find(city => city.uf === uf) || found.find(city => lower(city.name) === lower(text));
  return chosen || (new Set(found.map(city => city.name)).size === 1 ? found[0] : null);
}

/** A cidade no padrão: "SUMARE", "sumaré" e "Sumaré/SP" viram "Sumaré". Outro estado continua junto: "Poços de Caldas/MG". */
export function cityName(value) {
  const text = String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const whole = findCity(text);
  if (whole) return whole.name;
  if (Object.hasOwn(MUNICIPAL_LIMITS, upper(text))) return upper(text);
  const [, name, separator, state] = text.match(WITH_STATE) || [];
  const uf = upper(state || '');
  if (!Object.hasOwn(MUNICIPAL_LIMITS, uf)) return clientName(text);
  const city = findCity(name, uf);
  if (!city && !separator.trim()) return clientName(text);
  return uf === HOME && city ? city.name : `${city?.name || clientName(name)}/${uf}`;
}
