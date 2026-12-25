// Contas do zoom da foto grande do editor. box: a área onde a foto aparece, em pixels; ratio: largura ÷ altura da
// foto; view: { zoom, x, y }, com x e y o quanto o centro da foto saiu do centro da área.
export const MAX_ZOOM = 4;
export const FIT_VIEW = Object.freeze({ zoom: 1, x: 0, y: 0 });

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// A foto aproximada não se solta das bordas da área.
export function clampView({ zoom, x, y }, box, ratio) {
  const next = clamp(zoom, 1, MAX_ZOOM);
  if (next < 1.01) return FIT_VIEW;
  const width = Math.min(box.width, box.height * ratio) * next;
  const roomX = Math.max(0, (width - box.width) / 2), roomY = Math.max(0, (width / ratio - box.height) / 2);
  return { zoom: next, x: clamp(x, -roomX, roomX), y: clamp(y, -roomY, roomY) };
}

// Aproxima ou afasta mantendo parado o ponto da foto que está em point (a partir do centro da área).
export function zoomAt(view, zoom, point, box, ratio) {
  const next = clamp(zoom, 1, MAX_ZOOM);
  const factor = next / view.zoom;
  return clampView({ zoom: next, x: point.x - (point.x - view.x) * factor, y: point.y - (point.y - view.y) * factor }, box, ratio);
}
