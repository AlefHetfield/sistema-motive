// Como um imóvel do mapa aparece no cadastro do cliente: "CA0123 - Jardim Bela Vista".
const cleanTitle = value => String(value || '')
  .replace(/^\s*\d+(?:[.,]\d+)?\s*[-–]\s*/i, '')
  .replace(/\s*[-–]\s*\d+\s*(?:dorm(?:it[oó]rios?)?|quartos?).*$/i, '')
  .replace(/\s*,?\s*R\$\s*[\d.\s]+(?:,\d{2})?\s*$/i, '')
  .replace(/\s+/g, ' ')
  .trim();

// Em condomínio e apartamento o nome do condomínio diz mais que o bairro.
export function propertyPlaceName(property) {
  const type = String(property?.propertyType || '').toLocaleLowerCase('pt-BR');
  const condominium = cleanTitle(property?.title);
  const neighborhood = String(property?.neighborhood || '').trim();
  const clues = [property?.title, property?.address, property?.description, property?.additionalInformation].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');
  const inCondominium = type.includes('apartamento') || type.includes('condom') || /condom[ií]nio|\bcond\b/.test(clues);
  return inCondominium ? condominium || neighborhood : neighborhood || condominium;
}

const code = property => property.code || property.propertyType || 'Imóvel';
export const clientPropertyLabel = property => [code(property), propertyPlaceName(property)].filter(Boolean).join(' - ');

const price = value => (Number.isFinite(Number(value)) && value !== null ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(Number(value)) : '');

export const propertyOption = property => ({
  value: String(property.id),
  label: [code(property), propertyPlaceName(property) || 'Bairro/condomínio não informado', String(property.ownerName || '').trim(), price(property.price)].filter(Boolean).join(' - '),
  searchText: [property.code, property.title, property.neighborhood, property.address, property.ownerName, property.price].filter(Boolean).join(' '),
});
