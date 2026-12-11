// Configuração guardada da capa de post de um imóvel. Vem do navegador, então tudo é conferido e limitado aqui:
// textos curtos, selos ligados ou não, IDs de fotos do Drive, o enquadramento de cada foto em cada layout e se as
// fotos entram realçadas (capas guardadas antes do realce existir voltam sem realce, como estavam).

const LAYOUT_SLOTS = { sq: 1, vt: 3 };
const VALUE_KEYS = ['entrada', 'parcelas', 'cidade', 'bairro', 'preco', 'botao'];
const MAX_PHOTOS = 3;
export const MAX_CAPTION_LENGTH = 2200; // limite de legenda do Instagram
const DRIVE_ID = /^[A-Za-z0-9_-]{1,200}$/;

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const bounded = (value, min, max, fallback) => {
  const number = Number(value);
  return value !== null && value !== '' && Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};
const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function sanitizePostCoverSettings(input) {
  if (!isObject(input)) return null;
  const frames = Object.fromEntries(Object.entries(LAYOUT_SLOTS).map(([layout, count]) => [layout, Array.from({ length: count }, (_, index) => {
    const frame = input.frames?.[layout]?.[index];
    return { z: bounded(frame?.z, 1, 3, 1), x: bounded(frame?.x, -5000, 5000, 0), y: bounded(frame?.y, -5000, 5000, 0) };
  })]));
  const price = Number(input.propertyPrice);
  return {
    version: 1,
    layoutId: Object.hasOwn(LAYOUT_SLOTS, input.layoutId) ? input.layoutId : 'sq',
    values: Object.fromEntries(VALUE_KEYS.map(key => [key, text(input.values?.[key], 120)])),
    showEntrada: input.showEntrada !== false,
    showParcelas: input.showParcelas !== false,
    tags: { preco: input.tags?.preco === true, doc: input.tags?.doc === true },
    photos: Array.from({ length: MAX_PHOTOS }, (_, index) => {
      const id = input.photos?.[index];
      return typeof id === 'string' && DRIVE_ID.test(id) ? id : null;
    }),
    frames,
    enhance: input.enhance === true,
    caption: typeof input.caption === 'string' ? input.caption.slice(0, MAX_CAPTION_LENGTH) : null,
    propertyPrice: input.propertyPrice !== null && Number.isFinite(price) && price > 0 ? price : null,
  };
}

export const postCoverResponse = record => (record
  ? { settings: sanitizePostCoverSettings(record.settings), updatedAt: record.updatedAt, updatedByName: record.updatedByName || '' }
  : null);
