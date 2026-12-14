// Marca d'água nas fotos dos imóveis: o logo da Motive por cima da foto, onde, de que tamanho e quão forte.
// As contas servem à prévia do editor (em %) e à foto exportada (em pixels), e dão o mesmo lugar nas duas.
// Cada pessoa tem o seu jeito, guardado neste navegador com o usuário: o padrão é o modelo da Motive
// (no centro, com 41% do lado menor da foto e 15% de opacidade, medidos numa foto marcada pela equipe).

export const WATERMARK_POSITIONS = Object.freeze([
  { id: 'top-left', label: 'Em cima, à esquerda', column: 0, row: 0 },
  { id: 'top', label: 'Em cima, no meio', column: 1, row: 0 },
  { id: 'top-right', label: 'Em cima, à direita', column: 2, row: 0 },
  { id: 'left', label: 'No meio, à esquerda', column: 0, row: 1 },
  { id: 'center', label: 'No centro', column: 1, row: 1 },
  { id: 'right', label: 'No meio, à direita', column: 2, row: 1 },
  { id: 'bottom-left', label: 'Embaixo, à esquerda', column: 0, row: 2 },
  { id: 'bottom', label: 'Embaixo, no meio', column: 1, row: 2 },
  { id: 'bottom-right', label: 'Embaixo, à direita', column: 2, row: 2 },
]);

// size: largura do logo em fração do lado menor da foto (assim ele fica igual em foto deitada e em pé).
export const WATERMARK_SIZE = Object.freeze({ min: 0.15, max: 0.8, step: 0.01 });
export const WATERMARK_OPACITY = Object.freeze({ min: 0.05, max: 1, step: 0.01 });
export const WATERMARK_DEFAULTS = Object.freeze({ enabled: false, position: 'center', size: 0.41, opacity: 0.15 });
const MARGIN = 0.04; // distância das bordas, em fração do lado menor

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const rounded = value => Math.round(value * 100) / 100;
const numberIn = (value, { min, max }, fallback) => (Number.isFinite(value) ? rounded(clamp(value, min, max)) : fallback);

export function sanitizeWatermark(value) {
  const source = value && typeof value === 'object' ? value : {};
  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : WATERMARK_DEFAULTS.enabled,
    position: WATERMARK_POSITIONS.some(item => item.id === source.position) ? source.position : WATERMARK_DEFAULTS.position,
    size: numberIn(source.size, WATERMARK_SIZE, WATERMARK_DEFAULTS.size),
    opacity: numberIn(source.opacity, WATERMARK_OPACITY, WATERMARK_DEFAULTS.opacity),
  };
}

// O jeito de usar (posição, tamanho e opacidade) é o padrão? Ligada ou desligada não conta.
export const isDefaultWatermarkStyle = settings => settings.position === WATERMARK_DEFAULTS.position
  && settings.size === WATERMARK_DEFAULTS.size && settings.opacity === WATERMARK_DEFAULTS.opacity;

export const watermarkStorageKey = userId => `motive:marca-dagua:v1:${userId ?? 'sem-usuario'}`;

export function readWatermark(userId, storage = globalThis.localStorage) {
  try {
    return sanitizeWatermark(JSON.parse(storage?.getItem(watermarkStorageKey(userId)) || 'null'));
  } catch {
    return sanitizeWatermark(null);
  }
}

export function saveWatermark(userId, settings, storage = globalThis.localStorage) {
  try {
    storage?.setItem(watermarkStorageKey(userId), JSON.stringify(sanitizeWatermark(settings)));
    return true;
  } catch {
    return false; // navegador sem espaço ou em modo privado: vale só até fechar a página
  }
}

// Onde o logo fica numa foto photoWidth × photoHeight, em pixels: { x, y, width, height }. Nunca passa da foto.
export function watermarkRect(photoWidth, photoHeight, logoWidth, logoHeight, settings) {
  const { position, size } = sanitizeWatermark(settings);
  const place = WATERMARK_POSITIONS.find(item => item.id === position);
  const shorter = Math.min(photoWidth, photoHeight);
  const margin = shorter * MARGIN;
  const aspect = logoHeight / logoWidth;
  let width = shorter * size;
  let height = width * aspect;
  const fit = Math.min(1, (photoWidth - 2 * margin) / width, (photoHeight - 2 * margin) / height);
  width *= fit;
  height *= fit;
  const along = (index, total, length) => [margin, (total - length) / 2, total - margin - length][index];
  return { x: along(place.column, photoWidth, width), y: along(place.row, photoHeight, height), width, height };
}

// Pedido para o worker carimbar a foto exportada (null: sem marca d'água). url: endereço completo do logo.
export const watermarkJob = (settings, url) => {
  const clean = sanitizeWatermark(settings);
  return clean.enabled && url ? { url, position: clean.position, size: clean.size, opacity: clean.opacity } : null;
};
