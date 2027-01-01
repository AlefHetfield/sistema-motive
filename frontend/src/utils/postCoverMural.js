// O mural de capas: cada imóvel em um grupo, com o que mais precisa de atenção primeiro.
import { OFFERED_STATUSES } from '../components/properties/propertyConstants.js';
import { emptyFrame, formatCoverPrice, propertyCoverValues } from './postCover.js';

const plain = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** O valor do cadastro não é mais o da capa guardada. */
export const priceChanged = (property, cover) => Number(cover?.settings.propertyPrice) > 0 && Number(property.price) > 0 && cover.settings.propertyPrice !== property.price;

export const matchesSearch = (property, query) => {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const text = plain([property.code, property.title, property.neighborhood, property.city, property.address].join(' '));
  return words.every(word => text.includes(word));
};

/**
 * outdated: o preço mudou depois da capa. missing: à venda e ainda sem capa. ready: as outras capas guardadas.
 * Imóvel que não está à venda não pede capa nova nem atualização.
 */
export function coverGroups(properties, covers, query = '') {
  const byId = new Map(covers.map(cover => [cover.propertyId, cover]));
  const groups = { outdated: [], missing: [], ready: [] };
  for (const property of properties) {
    if (!matchesSearch(property, query)) continue;
    const cover = byId.get(property.id) || null;
    const offered = OFFERED_STATUSES.includes(property.status);
    if (cover) groups[offered && priceChanged(property, cover) ? 'outdated' : 'ready'].push({ property, cover });
    else if (offered) groups.missing.push({ property, cover: null });
  }
  const recent = (a, b) => new Date(b.cover.updatedAt) - new Date(a.cover.updatedAt);
  groups.outdated.sort(recent);
  groups.ready.sort(recent);
  // Com pasta de fotos a arte sai pronta; sem ela, depende de fotos do computador.
  const ready = ({ property }) => Number(Boolean(property.driveFolderUrl));
  groups.missing.sort((a, b) => ready(b) - ready(a) || new Date(b.property.createdAt || 0) - new Date(a.property.createdAt || 0));
  return groups;
}

/** A arte quadrada de um imóvel no mural: a guardada (com o valor de agora) ou a que sairia do cadastro. */
export function muralArt(property, cover, image) {
  const settings = cover?.settings;
  return {
    layout: 'sq',
    values: settings ? { ...settings.values, preco: priceChanged(property, cover) ? formatCoverPrice(property.price) : settings.values.preco } : { ...propertyCoverValues(property), botao: 'Saiba mais' },
    showEntrada: settings?.showEntrada ?? false, showParcelas: settings?.showParcelas ?? false, tags: settings?.tags || {},
    photos: [image], emptyText: 'Sem foto', frames: [settings?.frames.sq[0] || emptyFrame()],
  };
}
