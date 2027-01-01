// A mesa de luz do editor: as fotos do anúncio vistas em conjunto (cômodos, o que falta, parecidas e filtros).
import { photoHealth } from './photoEnhance.js';

// ===== Cômodos =====

// Na ordem em que um anúncio costuma apresentar o imóvel.
export const ROOMS = Object.freeze(['Fachada', 'Sala', 'Varanda', 'Cozinha', 'Área gourmet', 'Suíte', 'Quarto', 'Escritório', 'Banheiro', 'Lavanderia', 'Quintal', 'Garagem', 'Lazer', 'Vista', 'Planta']);
const place = room => (ROOMS.includes(room) ? ROOMS.indexOf(room) : ROOMS.length);

// O banheiro vem antes da suíte: "banheiro da suíte" é foto do banheiro.
const GUESSES = [
  ['Banheiro', /^(banheiros?|wc|lavabo)$/], ['Lavanderia', /^(lavanderia|servico)$/], ['Área gourmet', /^(gourmet|churrasqueira)$/], ['Suíte', /^suites?$/],
  ['Cozinha', /^cozinhas?$/], ['Sala', /^(salas?|living)$/], ['Quarto', /^(quartos?|dormitorios?|dorm)$/], ['Fachada', /^(fachada|frente)$/], ['Varanda', /^(varanda|sacada)$/],
  ['Garagem', /^garage(m|ns)$/], ['Quintal', /^(quintal|jardim)$/], ['Lazer', /^(lazer|piscina)$/], ['Escritório', /^escritorio$/], ['Vista', /^vista$/], ['Planta', /^planta$/],
];
/** O cômodo escrito no nome do arquivo, ou '' ("IMG-2024" não diz nada). */
export function guessRoom(name) {
  const words = String(name || '').replace(/\.[a-z0-9]{2,5}$/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/);
  return GUESSES.find(([, pattern]) => words.some(word => pattern.test(word)))?.[0] || '';
}

/** Ordem do anúncio por cômodo; sem nome vai para o fim. A ordem dentro de cada cômodo é a que já estava. */
export function sortByRoom(photos) {
  const rank = photo => (photo.hidden ? 1000 : photo.room ? place(photo.room) : 500);
  const sorted = photos.map((photo, index) => ({ photo, index })).sort((a, b) => rank(a.photo) - rank(b.photo) || a.index - b.index).map(item => item.photo);
  return sorted.every((photo, index) => photo === photos[index]) ? photos : sorted;
}

const countRooms = photos => photos.reduce((counts, photo) => (photo.room && !photo.hidden ? counts.set(photo.room, (counts.get(photo.room) || 0) + 1) : counts), new Map());
export const roomCounts = photos => [...countRooms(photos)].map(([room, count]) => ({ room, count })).sort((a, b) => place(a.room) - place(b.room));

/** O que o cadastro diz que o imóvel tem e nenhuma foto mostra: [{ room, count }]. Só com algum cômodo já marcado. */
export function missingRooms(property, photos) {
  const counts = countRooms(photos);
  const type = String(property?.propertyType || '');
  if (!counts.size || !/casa|sobrado|apart|cobertura|kit|studio|ch[aá]cara|s[ií]tio/i.test(type)) return [];
  const have = room => counts.get(room) || 0;
  const ground = /casa|sobrado|ch[aá]cara|s[ií]tio/i.test(type);
  const suites = Math.max(0, (property.suites || 0) - have('Suíte'));
  const wanted = { Fachada: ground ? 1 : 0, Sala: 1, Cozinha: 1, Suíte: have('Suíte') + suites, Quarto: (property.bedrooms || 0) - have('Suíte') - suites, Banheiro: 1, Garagem: ground && property.parkingSpaces ? 1 : 0 };
  return ROOMS.filter(room => wanted[room] > have(room)).map(room => ({ room, count: wanted[room] - have(room) }));
}

// ===== Fotos parecidas =====

// Um resumo pequeno da foto: onde clareia e escurece de um quadro para o outro (nas duas direções) e as cores por região.
const average = ({ data, width, height }, columns, rows) => {
  const cells = new Float32Array(columns * rows * 4);
  for (let y = 0; y < height; y += 1) {
    const row = Math.min(rows - 1, Math.floor((y * rows) / height)) * columns;
    for (let x = 0; x < width; x += 1) {
      const cell = (row + Math.min(columns - 1, Math.floor((x * columns) / width))) * 4, i = (y * width + x) * 4;
      cells[cell] += data[i]; cells[cell + 1] += data[i + 1]; cells[cell + 2] += data[i + 2]; cells[cell + 3] += 1;
    }
  }
  return Array.from({ length: columns * rows }, (_, cell) => [0, 1, 2].map(c => cells[cell * 4 + c] / Math.max(1, cells[cell * 4 + 3])));
};
const light = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
export function photoSignature(pixels) {
  const wide = average(pixels, 9, 8).map(light), tall = average(pixels, 8, 9).map(light);
  let bits = '';
  for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) bits += (wide[y * 9 + x + 1] > wide[y * 9 + x] ? '1' : '0') + (tall[(y + 1) * 8 + x] > tall[y * 8 + x] ? '1' : '0');
  return { bits, colors: average(pixels, 4, 4).flat().map(Math.round), wide: pixels.width >= pixels.height };
}
const alike = (a, b) => {
  if (a.wide !== b.wide) return false;
  let different = 0, distance = 0;
  for (let i = 0; i < a.bits.length; i += 1) different += a.bits[i] === b.bits[i] ? 0 : 1;
  a.colors.forEach((value, i) => { distance += Math.abs(value - b.colors[i]); });
  // Medido em fotos reais: a mesma cena de novo fica abaixo de 52; cenas diferentes do mesmo imóvel, acima de 60.
  return different <= 42 && different + distance / a.colors.length <= 52;
};
/** Chave de cada foto repetida (e da primeira do grupo) → chave da primeira. Só entre as fotos do anúncio. */
export function similarPhotos(photos, signatures) {
  const found = new Map(), firsts = [];
  photos.filter(photo => !photo.hidden && signatures[photo.key]).forEach(photo => {
    const first = firsts.find(key => alike(signatures[key], signatures[photo.key]));
    if (!first) { firsts.push(photo.key); return; }
    found.set(first, first).set(photo.key, first);
  });
  return found;
}

// ===== Filtros e marcação =====

/** Os recortes da mesa que têm foto: [{ id, label, keys }]. `edited(photo)`: tem ajuste feito por alguém. */
export function deskFilters(photos, { similar, edited }) {
  const listed = photos.filter(photo => !photo.hidden);
  const named = listed.some(photo => photo.room);
  const pick = test => new Set(listed.filter(test).map(photo => photo.key));
  return [
    { id: 'redo', label: 'Para refazer', keys: pick(photo => photoHealth(photo.analysis)?.grade === 'redo') },
    { id: 'similar', label: 'Parecidas', keys: pick(photo => similar.has(photo.key)) },
    { id: 'edited', label: 'Com ajuste', keys: pick(edited) },
    { id: 'unnamed', label: 'Sem cômodo', keys: named ? pick(photo => !photo.room) : new Set() },
  ].filter(filter => filter.keys.size);
}

/** As chaves entre duas fotos da lista, para marcar com Shift. */
export function rangeBetween(photos, from, to) {
  const a = photos.findIndex(photo => photo.key === from), b = photos.findIndex(photo => photo.key === to);
  return a < 0 || b < 0 ? [to] : photos.slice(Math.min(a, b), Math.max(a, b) + 1).map(photo => photo.key);
}

// ===== Prumo =====

const SHORT_LINE = 12; // pixels

/** Quantos graus girar para o risco de `a` a `b` (pixels na tela) ficar na vertical ou na horizontal, o mais perto. */
export function plumbTurn(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (Math.hypot(dx, dy) < SHORT_LINE) return null;
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return Math.round(angle / 90) * 90 - angle;
}
