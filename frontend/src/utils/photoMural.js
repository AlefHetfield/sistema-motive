// A entrada do editor de fotos: os imóveis em grupos, com o trabalho em andamento primeiro.
import { OFFERED_STATUSES } from '../components/properties/propertyConstants.js';
import { matchesSearch } from './postCoverMural.js';


/**
 * edited: alguém já ajustou alguma foto. redo: alguma foto do anúncio precisa ser feita de novo. fresh: ninguém abriu ainda.
 * automatic: vistas, todas no automático. folderless: sem pasta de fotos. Vendidos e inativos só aparecem na busca.
 * desks: o resumo que vem da API ({ propertyId, ok, fix, redo, edited, updatedAt }).
 */
export function deskGroups(properties, desks, query = '') {
  const byId = new Map(desks.map(desk => [desk.propertyId, desk]));
  const groups = { redo: [], edited: [], fresh: [], automatic: [], folderless: [] };
  for (const property of properties) {
    if (query.trim() ? !matchesSearch(property, query) : !OFFERED_STATUSES.includes(property.status)) continue;
    const desk = byId.get(property.id) || null;
    const group = !property.driveFolderUrl ? 'folderless' : !desk ? 'fresh' : desk.edited ? 'edited' : desk.redo ? 'redo' : 'automatic';
    groups[group].push({ property, desk });
  }
  const recent = (a, b) => new Date(b.desk.updatedAt || 0) - new Date(a.desk.updatedAt || 0);
  const newest = (a, b) => new Date(b.property.createdAt || 0) - new Date(a.property.createdAt || 0);
  groups.redo.sort((a, b) => b.desk.redo - a.desk.redo || recent(a, b));
  groups.edited.sort(recent);
  groups.automatic.sort(recent);
  groups.fresh.sort(newest);
  groups.folderless.sort(newest);
  return groups;
}
