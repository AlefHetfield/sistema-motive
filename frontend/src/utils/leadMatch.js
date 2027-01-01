// O cruzamento de quem procura com os imóveis. Conta só o que a pessoa disse, e uma diferença pequena aparece com o motivo.
import { OFFERED_STATUSES } from '../components/properties/propertyConstants.js';
import { roundMoney } from './leadList.js';
import { LEAD_PROPERTY_TYPES } from './leadOptions.js';
import { accentless } from './propertyDisplay.js';
import { clientMessage } from './propertyShare.js';

// Até quanto acima do valor máximo ainda vale mostrar.
const PRICE_MARGIN = 1.1;
const WITHOUT_BEDROOMS = ['terreno', 'comercial'];
const KNOWN_TYPES = [...LEAD_PROPERTY_TYPES.map(accentless), 'outro'];

/** '' quando o cadastro não diz o tipo. */
function typeKey(value) {
  const type = accentless(value).trim();
  return type === 'lote' ? 'terreno' : KNOWN_TYPES.includes(type) ? type : '';
}
/** "SUMARE", "Sumaré/SP" e "Sumaré - SP" são a mesma cidade. */
const cityKey = value => accentless(value).trim().replace(/\s*[/,(–-]\s*[a-z]{2}\)?$/, '').replace(/[^a-z]/g, '');

// A lista cruza todos com todos: o tipo e a cidade de cada cadastro são lidos uma vez só.
const known = new WeakMap();
function once(record, read) {
  if (!known.has(record)) known.set(record, read(record));
  return known.get(record);
}
const placeOf = property => ({ type: typeKey(property.propertyType), city: cityKey(property.city) });
const wishOf = lead => ({ types: lead.propertyTypes.map(typeKey), cities: lead.cities.map(cityKey), some: Boolean(lead.propertyTypes.length || lead.cities.length || lead.bedrooms || lead.maxPrice) });

/** null: não serve. `reason` vazio: serve; senão, a única diferença. `far`: o quanto ela pesa; cadastro incompleto é o que mais pesa. */
export function matchProperty(lead, property) {
  const wish = once(lead, wishOf);
  if (!wish.some || !OFFERED_STATUSES.includes(property.status)) return null;
  const { type, city } = once(property, placeOf);
  const reasons = [];
  let far = 2;
  if (wish.types.length) {
    if (!type) reasons.push('sem tipo no cadastro');
    else if (!wish.types.includes(type)) return null;
  }
  if (wish.cities.length) {
    if (!city) reasons.push('sem cidade no cadastro');
    else if (!wish.cities.includes(city)) return null;
  }
  if (lead.bedrooms && !WITHOUT_BEDROOMS.includes(type)) {
    const missing = lead.bedrooms - Number(property.bedrooms);
    if (!Number(property.bedrooms)) reasons.push('sem quartos no cadastro');
    else if (missing > 1) return null;
    else if (missing === 1) { reasons.push('1 quarto a menos'); far = 1; }
  }
  if (lead.maxPrice) {
    const price = Number(property.price);
    if (!price) reasons.push('sem preço no cadastro');
    else if (price > Math.round(lead.maxPrice * PRICE_MARGIN)) return null;
    else if (price > lead.maxPrice) { reasons.push(`${roundMoney(price - lead.maxPrice)} acima`); far = price / lead.maxPrice - 1; }
  }
  return reasons.length > 1 ? null : { reason: reasons[0] || '', far: reasons.length && far };
}

/** O que mudou no imóvel desde o último contato com a pessoa: "Novo", "Baixou R$ 20 mil" ou ''. */
export function propertyNews(lead, property) {
  const since = new Date(lead.lastContactAt || lead.createdAt);
  if (new Date(property.createdAt) > since) return 'Novo';
  return property.priceDroppedAt && new Date(property.priceDroppedAt) > since && property.previousPrice > property.price ? `Baixou ${roundMoney(property.previousPrice - property.price)}` : '';
}

/** Ainda está escolhendo: quem está em "Fechando" já tem o seu imóvel. */
export const isLooking = lead => ['NEW', 'TALKING', 'VISITING'].includes(lead.stage);

/** Os imóveis para uma pessoa: os que servem, os que quase servem e quantos dos que servem são novidade. */
export function offersFor(lead, properties) {
  const found = properties.flatMap(property => {
    const match = matchProperty(lead, property);
    return match ? [{ property, reason: match.reason, far: match.far, news: propertyNews(lead, property) }] : [];
  }).sort((a, b) => a.far - b.far || Boolean(b.news) - Boolean(a.news) || String(b.property.createdAt).localeCompare(String(a.property.createdAt)) || b.property.id - a.property.id);
  const fits = found.filter(item => !item.reason);
  return { fits, near: found.filter(item => item.reason), news: fits.filter(item => item.news).length };
}
export function offersLabel({ fits, near }) {
  const count = fits.length || near.length, one = count === 1;
  return count ? `${count} ${one ? 'imóvel' : 'imóveis'} ${fits.length ? '' : 'quase '}${one ? 'serve' : 'servem'}` : '';
}

/** As pessoas para um imóvel. `asked`: é o imóvel que chamou a atenção dela, e aparece mesmo fora de oferta. */
export function leadsFor(property, leads) {
  const rank = item => (item.asked ? 0 : item.reason ? 2 : 1);
  return leads.filter(isLooking).flatMap(lead => {
    const asked = lead.propertyId === property.id;
    const match = matchProperty(lead, property);
    return asked || match ? [{ lead, asked, reason: asked ? '' : match.reason }] : [];
  }).sort((a, b) => rank(a) - rank(b) || b.lead.id - a.lead.id);
}

/** Vale avisar quem procura: o imóvel é novo, baixou de preço ou voltou a ser oferecido. `before`: como estava, ou null se é novo. */
export function worthTelling(before, after) {
  const offered = property => OFFERED_STATUSES.includes(property.status);
  return offered(after) && (!before || !offered(before) || (Number(after.price) > 0 && Number(after.price) < Number(before.price)));
}

/** O que falta a pessoa dizer para o cruzamento acertar mais. */
export const wishGaps = lead => [!lead.propertyTypes.length && 'tipo', !lead.cities.length && 'cidade', !lead.maxPrice && 'valor máximo'].filter(Boolean);

/** O que se manda no WhatsApp: a mesma mensagem de "Separar para o cliente", sem endereço nem proprietário. */
export function offerMessage(lead, property, { reason = '', asked = false } = {}) {
  const what = asked ? 'Este é o imóvel que chamou a sua atenção' : reason ? 'Este imóvel chega perto do que você procura' : 'Este imóvel combina com o que você procura';
  return clientMessage([property], `Olá, ${lead.name.split(' ')[0]}! ${what}:`);
}
