// Quais fotos do imóvel vão para o anúncio e em que ordem. Fica guardado no imóvel, para toda a equipe (a API usa
// as mesmas regras para conferir). Sem nada guardado, vale a ordem da pasta, com todas as fotos.
// selection: { order: [ids no anúncio, na ordem], hidden: [ids fora do anúncio], rooms?: { id: cômodo } } ou null.

export const MAX_SELECTION = 1000; // fotos que a pasta do Drive lista de uma vez
const PHOTO_ID = /^[A-Za-z0-9_-]{1,200}$/;

const uniqueIds = (list, taken = new Set()) => list.filter(id => {
  if (typeof id !== 'string' || !PHOTO_ID.test(id) || taken.has(id)) return false;
  taken.add(id);
  return true;
}).slice(0, MAX_SELECTION);

const MAX_ROOM = 40;
const cleanRooms = value => Object.fromEntries(Object.entries(value && typeof value === 'object' && !Array.isArray(value) ? value : {})
  .filter(([id, room]) => PHOTO_ID.test(id) && typeof room === 'string').map(([id, room]) => [id, room.replace(/\s+/g, ' ').trim().slice(0, MAX_ROOM)])
  .filter(([, room]) => room).slice(0, MAX_SELECTION));

// `rooms` só aparece quando há algum cômodo marcado.
export function sanitizePhotoSelection(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.order) || !Array.isArray(value.hidden)) return null;
  const taken = new Set();
  const order = uniqueIds(value.order, taken);
  const hidden = uniqueIds(value.hidden, taken);
  const rooms = cleanRooms(value.rooms);
  return order.length || hidden.length ? { order, hidden, ...(Object.keys(rooms).length ? { rooms } : {}) } : null;
}

// Fotos da pasta separadas: listed (no anúncio, na ordem), hidden (fora) e fresh (ids que chegaram à pasta depois
// de alguém ordenar; entram no fim do anúncio). Foto que saiu da pasta é ignorada. Cada foto leva o cômodo (`room`), se marcado.
export function arrangePhotos(files, selection) {
  const saved = sanitizePhotoSelection(selection);
  if (!saved) return { listed: [...files], hidden: [], fresh: new Set() };
  const byId = new Map(files.map(file => [file.id, saved.rooms?.[file.id] ? { ...file, room: saved.rooms[file.id] } : file]));
  const pick = ids => ids.map(id => byId.get(id)).filter(Boolean);
  const known = new Set([...saved.order, ...saved.hidden]);
  const added = files.filter(file => !known.has(file.id));
  return { listed: [...pick(saved.order), ...added], hidden: pick(saved.hidden), fresh: new Set(added.map(file => file.id)) };
}

// ===== A tira do editor: primeiro as fotos do anúncio, depois as que ficam fora (hidden) =====

export function movePhoto(photos, key, targetKey) {
  const from = photos.findIndex(photo => photo.key === key);
  const to = photos.findIndex(photo => photo.key === targetKey);
  if (from < 0 || to < 0 || from === to || photos[from].hidden || photos[to].hidden) return photos;
  const next = [...photos];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

const setHidden = (photos, key, hidden) => {
  const photo = photos.find(item => item.key === key);
  if (!photo || Boolean(photo.hidden) === hidden) return photos;
  const rest = photos.filter(item => item !== photo);
  const listed = rest.filter(item => !item.hidden);
  return [...listed, { ...photo, hidden }, ...rest.filter(item => item.hidden)];
};
export const hidePhoto = (photos, key) => setHidden(photos, key, true);
export const showPhoto = (photos, key) => setHidden(photos, key, false);

// O que gravar no imóvel. folderIds: as fotos na ordem da pasta. null: está na ordem da pasta, com todas.
export function selectionOf(photos, folderIds) {
  const drive = photos.filter(photo => photo.source === 'drive');
  const order = drive.filter(photo => !photo.hidden).map(photo => photo.driveId);
  const hidden = drive.filter(photo => photo.hidden).map(photo => photo.driveId);
  const rooms = Object.fromEntries(drive.filter(photo => photo.room).map(photo => [photo.driveId, photo.room]));
  if (!Object.keys(rooms).length && !hidden.length && order.length === folderIds.length && order.every((id, index) => id === folderIds[index])) return null;
  return { order, hidden, ...(Object.keys(rooms).length ? { rooms } : {}) };
}
