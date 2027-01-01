// Configuração guardada da capa de post de um imóvel. Vem do navegador, então tudo é conferido e limitado aqui:
// textos curtos, selos ligados ou não, IDs de fotos do Drive, o enquadramento de cada foto em cada layout, as páginas do
// carrossel e se as fotos entram realçadas. Capas guardadas antes de cada novidade voltam como estavam.

const LAYOUT_SLOTS = { sq: 1, pt: 1, vt: 3 };
const FORMATS = [...Object.keys(LAYOUT_SLOTS), 'ca']; // ca: carrossel, que começa pela capa retrato
const TAGS = ['preco', 'doc', 'novo', 'exclusivo', 'fgts', 'mcmv', 'pronto', 'vendido'];
const CAPTION_STYLES = ['completa', 'curta', 'whatsapp'];
const MAX_CAROUSEL_PHOTOS = 8;
const VALUE_KEYS = ['entrada', 'parcelas', 'cidade', 'bairro', 'preco', 'botao'];
const MAX_PHOTOS = 3;
export const MAX_CAPTION_LENGTH = 2200; // limite de legenda do Instagram
const DRIVE_ID = /^[A-Za-z0-9_-]{1,200}$/;

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const bounded = (value, min, max, fallback) => {
  const number = Number(value);
  return value !== null && value !== '' && Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};
const frameOf = frame => ({ z: bounded(frame?.z, 1, 3, 1), x: bounded(frame?.x, -5000, 5000, 0), y: bounded(frame?.y, -5000, 5000, 0) });
const driveId = id => (typeof id === 'string' && DRIVE_ID.test(id) ? id : null);
const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// pages nulo: o carrossel ainda não foi montado. Cada foto entra uma vez só.
function carouselOf(input) {
  const ids = new Set();
  const pages = Array.isArray(input?.pages) ? input.pages.flatMap(page => {
    const id = driveId(page?.id);
    if (!id || ids.has(id)) return [];
    ids.add(id);
    return [{ id, label: text(page.label, 40), frame: frameOf(page.frame) }];
  }).slice(0, MAX_CAROUSEL_PHOTOS) : null;
  return { pages, closing: input?.closing !== false };
}

export function sanitizePostCoverSettings(input) {
  if (!isObject(input)) return null;
  const frames = Object.fromEntries(Object.entries(LAYOUT_SLOTS).map(([layout, count]) => [layout, Array.from({ length: count }, (_, index) => frameOf(input.frames?.[layout]?.[index]))]));
  const price = Number(input.propertyPrice);
  return {
    version: 1,
    layoutId: FORMATS.includes(input.layoutId) ? input.layoutId : 'sq',
    values: Object.fromEntries(VALUE_KEYS.map(key => [key, text(input.values?.[key], 120)])),
    showEntrada: input.showEntrada !== false,
    showParcelas: input.showParcelas !== false,
    tags: Object.fromEntries(TAGS.map(id => [id, input.tags?.[id] === true])),
    photos: Array.from({ length: MAX_PHOTOS }, (_, index) => driveId(input.photos?.[index])),
    frames,
    enhance: input.enhance === true,
    caption: typeof input.caption === 'string' ? input.caption.slice(0, MAX_CAPTION_LENGTH) : null,
    captionStyle: CAPTION_STYLES.includes(input.captionStyle) ? input.captionStyle : 'completa',
    carousel: carouselOf(input.carousel),
    propertyPrice: input.propertyPrice !== null && Number.isFinite(price) && price > 0 ? price : null,
  };
}

export const postCoverResponse = record => (record
  ? { settings: sanitizePostCoverSettings(record.settings), updatedAt: record.updatedAt, updatedByName: record.updatedByName || '' }
  : null);

// O que a lista de capas precisa para desenhar cada uma: sem a legenda nem o carrossel.
export function postCoverSummary(record) {
  const { caption: _caption, captionStyle: _style, carousel: _carousel, ...settings } = sanitizePostCoverSettings(record.settings) || sanitizePostCoverSettings({});
  return { propertyId: record.propertyId, settings, updatedAt: record.updatedAt, updatedByName: record.updatedByName || '' };
}
