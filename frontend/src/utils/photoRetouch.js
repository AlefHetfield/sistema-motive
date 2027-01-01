// Retoques presos à foto original, em frações dela (0 a 1): apagar um objeto pequeno e clarear ou escurecer um canto.
// - heals: [{ x, y, w, h, sx, sy }]: a área e o canto do pedaço da própria foto que entra no lugar.
// - lights: [{ x, y, w, h, a }]: a área (em elipse) e a força, de -1 (escurece) a 1 (clareia).
// As contas aceitam um recorte da foto (`region`), para a foto grande não precisar caber inteira na memória duas vezes.

export const MAX_HEALS = 12;
export const MAX_LIGHTS = 8;
export const MAX_HEAL_SIDE = 0.35; // área grande demais não tem de onde copiar sem aparecer
const MIN_SIDE = 0.006;
const FULL_LIGHT = 1.5; // quantos pontos de exposição vale a força 1, no meio da área

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smooth = t => t * t * (3 - 2 * t);
const rounded = value => Math.round(value * 1e5) / 1e5;
const numbers = (value, keys) => Boolean(value) && typeof value === 'object' && keys.every(key => typeof value[key] === 'number' && Number.isFinite(value[key]));

const boxOf = (value, maxSide = 1) => {
  const x = clamp(value.x, 0, 1), y = clamp(value.y, 0, 1);
  return { x: rounded(x), y: rounded(y), w: rounded(Math.min(maxSide, clamp(value.x + value.w, 0, 1) - x)), h: rounded(Math.min(maxSide, clamp(value.y + value.h, 0, 1) - y)) };
};
const visible = box => box.w >= MIN_SIDE && box.h >= MIN_SIDE;

export const sanitizeHeals = value => (Array.isArray(value) ? value : []).filter(item => numbers(item, ['x', 'y', 'w', 'h', 'sx', 'sy'])).map(item => {
  const box = boxOf(item, MAX_HEAL_SIDE);
  return { ...box, sx: rounded(clamp(item.sx, 0, 1 - box.w)), sy: rounded(clamp(item.sy, 0, 1 - box.h)) };
}).filter(visible).slice(0, MAX_HEALS);

export const sanitizeLights = value => (Array.isArray(value) ? value : []).filter(item => numbers(item, ['x', 'y', 'w', 'h', 'a']))
  .map(item => ({ ...boxOf(item), a: rounded(clamp(item.a, -1, 1)) })).filter(visible).slice(0, MAX_LIGHTS);

// A área em pixels inteiros de uma foto W × H.
const pixelBox = (W, H, box) => {
  const x = clamp(Math.round(box.x * W), 0, W - 1), y = clamp(Math.round(box.y * H), 0, H - 1);
  return { x, y, w: clamp(Math.round(box.w * W), 1, W - x), h: clamp(Math.round(box.h * H), 1, H - y) };
};
const bandOf = ({ w, h }) => Math.max(1, Math.round(Math.min(w, h) * 0.06)); // faixa em volta usada para acertar a cor

// Retângulo que cobre tudo o que um retoque lê e escreve, para pedir só esse pedaço da foto.
const around = (W, H, boxes, margin) => {
  const x = Math.max(0, Math.min(...boxes.map(box => box.x)) - margin), y = Math.max(0, Math.min(...boxes.map(box => box.y)) - margin);
  return { x, y, width: Math.min(W, Math.max(...boxes.map(box => box.x + box.w)) + margin) - x, height: Math.min(H, Math.max(...boxes.map(box => box.y + box.h)) + margin) - y };
};
export function healBounds(W, H, heal) {
  const target = pixelBox(W, H, heal);
  const source = { ...target, x: clamp(Math.round(heal.sx * W), 0, W - target.w), y: clamp(Math.round(heal.sy * H), 0, H - target.h) };
  return around(W, H, [target, source], bandOf(target) + 1);
}
export const lightBounds = (W, H, light) => around(W, H, [pixelBox(W, H, light)], 0);

const whole = ({ width, height }) => ({ x: 0, y: 0, W: width, H: height });

// ===== Apagar =====

const GRID = 20;

// A diferença de cor entre o lugar e o pedaço copiado, medida em volta e espalhada para dentro (como uma película
// esticada na moldura): é o que faz a emenda sumir mesmo quando a luz cai de um lado para o outro da parede.
function colorFilm(data, width, height, target, dx, dy) {
  const side = GRID + 2;
  const film = new Float32Array(side * side * 3), known = new Uint8Array(side * side);
  const band = bandOf(target);
  const measure = (cell, x0, x1, y0, y1) => {
    let count = 0;
    const sum = [0, 0, 0];
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        if (x < 0 || y < 0 || x >= width || y >= height || x + dx < 0 || y + dy < 0 || x + dx >= width || y + dy >= height) continue;
        const i = (y * width + x) * 4, j = ((y + dy) * width + x + dx) * 4;
        for (let c = 0; c < 3; c += 1) sum[c] += data[i + c] - data[j + c];
        count += 1;
      }
    }
    if (!count) return;
    known[cell] = 1;
    for (let c = 0; c < 3; c += 1) film[cell * 3 + c] = sum[c] / count;
  };
  const { x, y, w, h } = target;
  for (let k = 0; k < GRID; k += 1) {
    const x0 = x + Math.floor((k * w) / GRID), x1 = Math.max(x0 + 1, x + Math.floor(((k + 1) * w) / GRID));
    const y0 = y + Math.floor((k * h) / GRID), y1 = Math.max(y0 + 1, y + Math.floor(((k + 1) * h) / GRID));
    measure(k + 1, x0, x1, y - band, y);
    measure((side - 1) * side + k + 1, x0, x1, y + h, y + h + band);
    measure((k + 1) * side, x - band, x, y0, y1);
    measure((k + 1) * side + side - 1, x + w, x + w + band, y0, y1);
  }
  const mean = [0, 0, 0];
  let total = 0;
  for (let cell = 0; cell < side * side; cell += 1) if (known[cell]) { total += 1; for (let c = 0; c < 3; c += 1) mean[c] += film[cell * 3 + c]; }
  const inside = (column, row) => column > 0 && row > 0 && column <= GRID && row <= GRID;
  for (let cell = 0; cell < side * side; cell += 1) if (!known[cell]) for (let c = 0; c < 3; c += 1) film[cell * 3 + c] = total ? mean[c] / total : 0;
  const near = [-1, 1, -side, side];
  for (let pass = 0; pass < 160; pass += 1) {
    for (let row = 1; row <= GRID; row += 1) {
      for (let column = 1; column <= GRID; column += 1) {
        const cell = row * side + column;
        for (let c = 0; c < 3; c += 1) {
          let sum = 0, count = 0;
          // Na borda da foto não há o que medir: esse lado não puxa a película.
          for (const step of near) if (known[cell + step] || inside((cell + step) % side, Math.floor((cell + step) / side))) { sum += film[(cell + step) * 3 + c]; count += 1; }
          film[cell * 3 + c] = sum / count;
        }
      }
    }
  }
  for (let k = 1; k <= GRID; k += 1) {
    for (const [edge, neighbor] of [[k, k + side], [(side - 1) * side + k, (side - 2) * side + k], [k * side, k * side + 1], [k * side + side - 1, k * side + side - 2]]) {
      if (!known[edge]) for (let c = 0; c < 3; c += 1) film[edge * 3 + c] = film[neighbor * 3 + c];
    }
  }
  return { film, side };
}

/** Refaz as áreas marcadas, no lugar. `region`: de que parte da foto inteira (W × H) são estes pixels. */
export function healPhoto(pixels, heals, region = whole(pixels)) {
  const { data, width, height } = pixels;
  heals.forEach(heal => {
    const full = pixelBox(region.W, region.H, heal);
    const target = { ...full, x: full.x - region.x, y: full.y - region.y };
    const dx = clamp(Math.round(heal.sx * region.W), 0, region.W - full.w) - full.x, dy = clamp(Math.round(heal.sy * region.H), 0, region.H - full.h) - full.y;
    const { x: x0, y: y0, w, h } = target;
    const piece = new Uint8ClampedArray(w * h * 3); // antes de escrever: a origem pode encostar na área
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = ((y0 + y + dy) * width + x0 + x + dx) * 4, o = (y * w + x) * 3;
        piece[o] = data[i]; piece[o + 1] = data[i + 1]; piece[o + 2] = data[i + 2];
      }
    }
    const { film, side } = colorFilm(data, width, height, target, dx, dy);
    const feather = Math.max(1, Math.min(w, h) * 0.08);
    const open = { left: full.x > 0, top: full.y > 0, right: full.x + w < region.W, bottom: full.y + h < region.H };
    for (let y = 0; y < h; y += 1) {
      const fy = ((y + 0.5) / h) * GRID + 0.5, r0 = Math.floor(fy), ay = fy - r0;
      for (let x = 0; x < w; x += 1) {
        const fx = ((x + 0.5) / w) * GRID + 0.5, c0 = Math.floor(fx), ax = fx - c0;
        const edge = Math.min(open.left ? x + 1 : Infinity, open.right ? w - x : Infinity, open.top ? y + 1 : Infinity, open.bottom ? h - y : Infinity);
        const mix = smooth(clamp(edge / feather, 0, 1));
        // Nos quatro cantos da moldura não há medida: vale a da ponta mais próxima.
        const cell = (column, row) => (clamp(row, column < 1 || column > GRID ? 1 : 0, column < 1 || column > GRID ? GRID : side - 1)) * side + column;
        const a = cell(c0, r0) * 3, b = cell(c0 + 1, r0) * 3, c = cell(c0, r0 + 1) * 3, d = cell(c0 + 1, r0 + 1) * 3;
        const i = ((y0 + y) * width + x0 + x) * 4, o = (y * w + x) * 3;
        for (let channel = 0; channel < 3; channel += 1) {
          const shade = (film[a + channel] * (1 - ax) + film[b + channel] * ax) * (1 - ay) + (film[c + channel] * (1 - ax) + film[d + channel] * ax) * ay;
          data[i + channel] += (piece[o + channel] + shade - data[i + channel]) * mix;
        }
      }
    }
  });
  return pixels;
}

// Ruído que se repete sempre igual: a mesma área dá sempre o mesmo resultado.
const scatter = index => ((index * 0.754877666) % 1);

/**
 * De onde copiar para apagar `box`: o lugar cuja volta mais se parece com a volta da área (mesma textura e luz), sem
 * outro objeto dentro e, no empate, o mais perto. Devolve { sx, sy } em frações. `pixels`: a foto reduzida (uns 640 px).
 */
export function findHealSource(pixels, box) {
  const { data, width: W, height: H } = pixels;
  const target = pixelBox(W, H, box);
  const { x, y, w, h } = target;
  const ring = Math.max(2, Math.round(Math.min(w, h) * 0.2));
  const edge = [], inner = [];
  for (let k = 0; k < 260; k += 1) {
    const along = scatter(k + 1), depth = 1 + Math.floor(scatter(k * 3 + 2) * ring);
    const px = Math.round(x + along * (w - 1)), py = Math.round(y + along * (h - 1));
    edge.push([[px, y - depth], [px, y + h - 1 + depth], [x - depth, py], [x + w - 1 + depth, py]][k % 4]);
  }
  for (let k = 0; k < 90; k += 1) inner.push([Math.round(x + scatter(k + 1) * (w - 1)), Math.round(y + scatter(k * 2 + 1.5) * (h - 1))]);
  const ringPoints = edge.filter(([px, py]) => px >= 0 && py >= 0 && px < W && py < H);
  const reach = Math.max(3 * Math.max(w, h), 0.4 * Math.max(W, H));

  const score = (dx, dy) => {
    if (Math.abs(dx) < w && Math.abs(dy) < h) return Infinity; // encostaria no próprio objeto
    if (x + dx < 0 || y + dy < 0 || x + dx + w > W || y + dy + h > H) return Infinity;
    let count = 0;
    const sum = [0, 0, 0], squares = [0, 0, 0], own = [0, 0, 0], ownSquares = [0, 0, 0];
    for (const [px, py] of ringPoints) {
      const qx = px + dx, qy = py + dy;
      if (qx < 0 || qy < 0 || qx >= W || qy >= H) continue;
      const i = (py * W + px) * 4, j = (qy * W + qx) * 4;
      for (let c = 0; c < 3; c += 1) {
        const diff = data[i + c] - data[j + c];
        sum[c] += diff; squares[c] += diff * diff;
        own[c] += data[j + c]; ownSquares[c] += data[j + c] ** 2;
      }
      count += 1;
    }
    if (count < ringPoints.length * 0.6 || !count) return Infinity;
    let cost = 0, ringSpread = 0;
    const center = own.map(value => value / count);
    for (let c = 0; c < 3; c += 1) {
      const mean = sum[c] / count;
      cost += squares[c] / count - mean * mean + 0.1 * mean * mean;
      ringSpread += ownSquares[c] / count - center[c] ** 2;
    }
    let spread = 0;
    for (const [px, py] of inner) {
      const j = ((py + dy) * W + px + dx) * 4;
      for (let c = 0; c < 3; c += 1) spread += (data[j + c] - center[c]) ** 2;
    }
    return (cost + 0.6 * Math.max(0, spread / inner.length - ringSpread)) * (1 + 0.35 * (Math.hypot(dx, dy) / reach)) + Math.hypot(dx, dy) / reach;
  };

  const left = Math.max(-x, -Math.round(reach)), right = Math.min(W - x - w, Math.round(reach));
  const top = Math.max(-y, -Math.round(reach)), bottom = Math.min(H - y - h, Math.round(reach));
  const step = Math.max(2, Math.floor(Math.min(w, h) / 6), Math.ceil(Math.sqrt(((right - left) * (bottom - top)) / 5000)));
  let places = [];
  for (let dy = top; dy <= bottom; dy += step) for (let dx = left; dx <= right; dx += step) { const cost = score(dx, dy); if (cost < Infinity) places.push({ dx, dy, cost }); }
  places = places.sort((a, b) => a.cost - b.cost).slice(0, 4);
  let best = places[0];
  for (const place of places) {
    for (let dy = place.dy - step; dy <= place.dy + step; dy += 1) for (let dx = place.dx - step; dx <= place.dx + step; dx += 1) { const cost = score(dx, dy); if (cost < best.cost) best = { dx, dy, cost }; }
  }
  // Sem lugar que sirva (foto minúscula ou área enorme): copia do lado que tem mais espaço.
  if (!best) return { sx: clamp(box.x > 0.5 ? box.x - box.w : box.x + box.w, 0, 1 - box.w), sy: clamp(box.y, 0, 1 - box.h) };
  return { sx: rounded(clamp(box.x + best.dx / W, 0, 1 - box.w)), sy: rounded(clamp(box.y + best.dy / H, 0, 1 - box.h)) };
}

// ===== Clarear um canto =====

const LEVELS = 48;

/** Clareia ou escurece cada área, com força total no meio e nenhuma na beirada. Clarear nunca estoura o branco. */
export function lightPhoto(pixels, lights, region = whole(pixels)) {
  const { data, width, height } = pixels;
  lights.forEach(light => {
    const cx = (light.x + light.w / 2) * region.W - region.x, cy = (light.y + light.h / 2) * region.H - region.y;
    const rx = (light.w * region.W) / 2, ry = (light.h * region.H) / 2;
    const curves = Array.from({ length: LEVELS + 1 }, (_, level) => {
      const gain = 2 ** (light.a * FULL_LIGHT * (level / LEVELS));
      // Ao clarear, o que já é claro sobe menos: janela e parede branca não viram mancha.
      return Float32Array.from({ length: 256 }, (__, value) => (gain > 1 ? value + (255 * (1 - (1 - value / 255) ** gain) - value) * (1 - (0.65 * value) / 255) : value * gain));
    });
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(height, Math.ceil(cy + ry)); y += 1) {
      for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(width, Math.ceil(cx + rx)); x += 1) {
        const distance = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
        if (distance >= 1) continue;
        const force = smooth(Math.min(1, (1 - distance) / 0.7)) * LEVELS;
        const level = Math.floor(force), rest = force - level;
        const low = curves[level], high = curves[Math.min(LEVELS, level + 1)];
        const i = (y * width + x) * 4;
        for (let c = 0; c < 3; c += 1) { const value = data[i + c]; data[i + c] = low[value] + (high[value] - low[value]) * rest; }
      }
    }
  });
  return pixels;
}
