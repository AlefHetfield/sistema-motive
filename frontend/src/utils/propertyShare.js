// O que se manda ao cliente. Só bairro e cidade: o endereço exato, o proprietário e o captador ficam com a imobiliária.
import { accentless, cleanPropertyTitle, propertyCardTitle, propertySubtitle, squareMeters } from './propertyDisplay.js';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const plural = (count, singular, pluralForm) => `${count} ${Number(count) === 1 ? singular : pluralForm}`;

export const propertyPrice = (property, missing = 'Valor sob consulta') => (Number(property.price) > 0 ? currency.format(property.price) : missing);
export const propertyName = property => cleanPropertyTitle(property.title) || propertyCardTitle(property);

// As características principais, só com o que foi informado.
export const propertyFacts = property => {
  if (['terreno', 'lote'].includes(accentless(property.propertyType))) {
    const land = squareMeters(property.landArea) || squareMeters(property.area);
    return land ? [`terreno de ${land}`] : [];
  }
  return [
    Number(property.bedrooms) > 0 ? `${property.bedrooms} dorm.` : null,
    Number(property.suites) > 0 ? plural(property.suites, 'suíte', 'suítes') : null,
    Number(property.parkingSpaces) > 0 ? plural(property.parkingSpaces, 'vaga', 'vagas') : null,
    squareMeters(property.area),
  ].filter(Boolean);
};

// O campo do anúncio às vezes guarda o link da pasta de fotos no Drive, que é da equipe: não é anúncio nem vai ao cliente.
const isGoogleFolder = value => /^https?:\/\/(drive|photos|docs)\.google\.com\/|^https?:\/\/photos\.app\.goo\.gl\//i.test(String(value || '').trim());
export const listingUrl = property => (property.sourceUrl && !isGoogleFolder(property.sourceUrl) ? property.sourceUrl : '');
export const photoFolderUrl = property => property.driveFolderUrl || (isGoogleFolder(property.sourceUrl) ? property.sourceUrl : '');

export const propertyShareText = property => {
  const facts = propertyFacts(property).join(' · ');
  const region = [property.neighborhood, property.city].filter(Boolean).join(', ');
  return [
    `🏡 *${propertyName(property)}*${property.code ? ` (${property.code})` : ''}`,
    propertySubtitle(property),
    `💰 ${propertyPrice(property)}`,
    facts ? `📐 ${facts}` : '',
    region ? `📍 ${region}` : '',
    listingUrl(property) ? `🔗 ${listingUrl(property)}` : '',
  ].filter(Boolean).join('\n');
};

export const defaultOpening = count => (count === 1 ? 'Olá! Separei este imóvel para você:' : `Olá! Separei estes ${count} imóveis para você:`);
export const clientMessage = (properties, opening = '') => [opening.trim(), ...properties.map(propertyShareText)].filter(Boolean).join('\n\n');
// Sem número: o WhatsApp abre e a pessoa escolhe a conversa.
export const whatsappLink = text => `https://wa.me/?text=${encodeURIComponent(text)}`;
