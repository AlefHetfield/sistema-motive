import { Bath, BedDouble, Car, LandPlot, Ruler, ShowerHead } from 'lucide-react';
import { AVAILABILITY_REVIEW_DAYS } from '../components/properties/propertyConstants.js';

// Como um imóvel aparece nas telas (ficha do mapa e janela de dados nas tarefas): título limpo, endereço,
// subtítulo, disponibilidade e as métricas principais.

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const formatDate = value => value ? new Date(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : 'Não confirmada';
export const accentless = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');
export const informed = value => value !== null && value !== undefined && value !== '';

export const cleanPropertyTitle = value => String(value || '')
  .replace(/^\s*\d+(?:[.,]\d+)?\s*[-–]\s*/i, '')
  .replace(/\s*[-–]\s*\d+\s*(?:dorm(?:it[oó]rios?)?|quartos?).*$/i, '')
  .replace(/\s*,?\s*R\$\s*[\d.\s]+(?:,\d{2})?\s*$/i, '')
  .replace(/\s+/g, ' ')
  .trim();

const cleanCondominiumName = value => {
  const candidate = String(value || '')
    .split(/\s+\*\s+|\s+\|\s+|[.;]/)[0]
    .replace(/\s+[-–—]\s+.*$/, '')
    .replace(/\s+\d+\s*(?:dorm(?:it[oó]rios?)?|quartos?|metros?|m²).*$/i, '')
    .replace(/\s+\d+[º°]\s*(?:andar)?.*$/i, '')
    .replace(/\s+(?:em|no|na)\s+(?:sumar[eé]|hortol[aâ]ndia|nova odessa|americana|paul[ií]nia|campinas|monte mor).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!candidate || candidate.length < 3 || candidate.length > 70) return '';
  if (/^(?:fechado|com|possui|valor|mensal|r\$|de|e)\b/i.test(candidate)) return '';
  return candidate;
};

const condominiumFromProperty = property => {
  const addressAndDescription = [property.address, property.description].filter(Boolean).join(' | ');
  const condominium = addressAndDescription.match(/\bcondom[ií]nio\s+(.{3,120})/i);
  const condominiumName = cleanCondominiumName(condominium?.[1]);
  if (condominiumName) return condominiumName;
  const residential = String(property.description || '').match(/\bresidencial\s+(.{3,120})/i);
  return cleanCondominiumName(residential?.[1]);
};

export const propertyCardTitle = property => {
  const type = String(property.propertyType || '').toLocaleLowerCase('pt-BR');
  const condominium = condominiumFromProperty(property);
  const storedTitle = cleanPropertyTitle(property.title);
  const titleWasAutomaticallyGenerated = storedTitle.localeCompare(String(property.neighborhood || ''), 'pt-BR', { sensitivity: 'base' }) === 0;
  if (storedTitle && !titleWasAutomaticallyGenerated) return storedTitle;
  if (type.includes('apartamento')) return condominium || property.neighborhood || storedTitle || 'Apartamento';
  if ((type.includes('casa') || type.includes('sobrado')) && condominium) return condominium;
  return property.neighborhood || storedTitle || property.propertyType || 'Imóvel';
};

// O endereço vindo do site já costuma trazer bairro e cidade: só acrescenta o que falta.
// Importações antigas gravaram o texto "Endereço não informado" no lugar do endereço.
const addressWords = value => accentless(value).split(/[^a-z0-9]+/).filter(word => word.length > 2);
export const propertyAddressLines = property => {
  const rawStreet = String(property.address || '').trim();
  const street = /^endere[cç]o n[aã]o informado\.?$/i.test(rawStreet) ? '' : rawStreet;
  const streetWords = new Set(addressWords(street));
  // Já está no endereço se todas as palavras aparecem nele, em qualquer ordem
  // ("Porto Belo Condomínio" dentro de "CONDOMÍNIO PORTO BELO - Rua ...").
  const alreadyInStreet = value => {
    const words = addressWords(value);
    return words.length > 0 && words.every(word => streetWords.has(word));
  };
  const area = [property.neighborhood, property.city]
    .map(value => String(value || '').trim())
    .filter((value, index, list) => value && !alreadyInStreet(value) && list.findIndex(item => accentless(item) === accentless(value)) === index);
  return { street, area: area.join(' · ') };
};

export const propertyMapsUrl = property => {
  const hasCoordinates = informed(property.latitude) && informed(property.longitude);
  const query = hasCoordinates ? `${property.latitude},${property.longitude}` : [property.address, property.neighborhood, property.city].filter(Boolean).join(', ');
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : '';
};

// Mesmo critério do Dashboard: nunca confirmada ou confirmada há AVAILABILITY_REVIEW_DAYS dias ou mais.
export const propertyAvailability = value => {
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return { label: 'Disponibilidade nunca confirmada', stale: true };
  const now = new Date();
  const days = Math.max(0, Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())) / 86400000));
  const when = days === 0 ? 'hoje' : days === 1 ? 'ontem' : days < 60 ? `há ${days} dias` : days < 365 ? `há ${Math.floor(days / 30)} meses` : 'há mais de um ano';
  return { label: `Disponibilidade confirmada ${when}`, title: `Confirmada em ${formatDate(value)}`, stale: days >= AVAILABILITY_REVIEW_DAYS };
};

export const propertySubtitle = property => [
  property.propertyType,
  property.propertyType === 'Apartamento' && informed(property.floor) ? (Number(property.floor) === 0 ? 'Térreo' : `${property.floor}º andar`) : null,
  property.condition,
].filter((value, index, list) => value && list.findIndex(item => accentless(item) === accentless(value)) === index).join(' · ');

export const squareMeters = value => (informed(value) && Number(value) > 0 ? `${number.format(value)} m²` : null);

// As métricas mudam conforme o tipo: terreno não tem dormitório, casa mostra o terreno etc.
// withBathrooms: a janela de dados do imóvel tem espaço para os banheiros também em casas.
export const propertyMetrics = (property, { withBathrooms = false } = {}) => {
  const type = accentless(property.propertyType);
  const bedrooms = { icon: BedDouble, label: 'Dorm.', value: property.bedrooms };
  const suites = { icon: Bath, label: 'Suítes', value: property.suites };
  const bathrooms = informed(property.bathrooms) ? [{ icon: ShowerHead, label: 'Banh.', value: property.bathrooms }] : [];
  const parking = { icon: Car, label: 'Vagas', value: property.parkingSpaces };
  const area = { icon: Ruler, label: 'Área', value: squareMeters(property.area) };
  const land = squareMeters(property.landArea) ? [{ icon: LandPlot, label: 'Terreno', value: squareMeters(property.landArea) }] : [];
  if (type === 'lote' || type === 'terreno') return [{ icon: LandPlot, label: 'Terreno', value: squareMeters(property.landArea) || squareMeters(property.area) }];
  if (type === 'comercial') return [area, ...bathrooms, parking];
  if (type === 'apartamento') return [bedrooms, suites, ...bathrooms, parking, area];
  return [bedrooms, suites, ...(withBathrooms ? bathrooms : []), parking, area, ...land];
};
