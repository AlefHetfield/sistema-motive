// Corte, perspectiva, giro e áreas borradas das fotos do editor. Tudo em frações da foto (0 a 1), para a prévia e o
// arquivo final darem o mesmo resultado em qualquer tamanho. A ordem no tratamento é: borrar (na foto original),
// girar e corrigir a perspectiva, realçar e, por último, cortar.
// - crop: { x, y, w, h, ratio } no quadro já girado e com a perspectiva corrigida.
// - blurs: [{ x, y, w, h }] na foto original: girar ou cortar depois não descobre a área.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const rounded = value => Math.round(value * 1e5) / 1e5;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const isBox = value => Boolean(value) && typeof value === 'object' && ['x', 'y', 'w', 'h'].every(key => finite(value[key]));

// ===== Corte =====

export const CROP_RATIOS = Object.freeze([
  { id: 'free', label: 'Livre', hint: 'Qualquer formato', value: null },
  { id: '4:3', label: '4:3', hint: 'Portais (foto deitada)', value: 4 / 3 },
  { id: '16:9', label: '16:9', hint: 'Capa larga e vídeo', value: 16 / 9 },
  { id: '1:1', label: '1:1', hint: 'Quadrada', value: 1 },
  { id: '4:5', label: '4:5', hint: 'Feed do Instagram', value: 4 / 5 },
  { id: '9:16', label: '9:16', hint: 'Stories e reels', value: 9 / 16 },
]);
const MIN_CROP = 0.05;
const ratioValue = id => CROP_RATIOS.find(item => item.id === id)?.value || null;

export function sanitizeCrop(value) {
  if (!isBox(value)) return null;
  const w = clamp(value.w, MIN_CROP, 1), h = clamp(value.h, MIN_CROP, 1);
  if (w > 0.999 && h > 0.999) return null; // a foto inteira
  return {
    x: rounded(clamp(value.x, 0, 1 - w)), y: rounded(clamp(value.y, 0, 1 - h)), w: rounded(w), h: rounded(h),
    ratio: CROP_RATIOS.some(item => item.id === value.ratio) ? value.ratio : 'free',
  };
}

export function moveBox(box, dx, dy) {
  return { ...box, x: clamp(box.x + dx, 0, 1 - box.w), y: clamp(box.y + dy, 0, 1 - box.h) };
}

// O maior corte do formato pedido que cabe na foto, em volta do centro dado. aspect: largura ÷ altura da foto.
export function ratioCrop(ratio, aspect, center = { x: 0.5, y: 0.5 }) {
  const value = ratioValue(ratio);
  const wide = value ? value / aspect : 1; // largura ÷ altura do corte, em frações da foto
  const w = Math.min(1, wide), h = Math.min(1, 1 / wide);
  return moveBox({ x: center.x - w / 2, y: center.y - h / 2, w, h, ratio }, 0, 0);
}

// handle: n, s, e, w e os cantos (ne, nw, se, sw). O lado ou canto oposto fica parado; com formato fixo, só cantos.
export function resizeCrop(crop, handle, dx, dy, aspect) {
  const value = ratioValue(crop.ratio);
  const left = handle.includes('w'), right = handle.includes('e'), top = handle.includes('n'), bottom = handle.includes('s');
  if (value && !((left || right) && (top || bottom))) return crop;
  const x1 = crop.x + crop.w, y1 = crop.y + crop.h;
  const roomX = left ? x1 : 1 - crop.x, roomY = top ? y1 : 1 - crop.y;
  let w = left || right ? clamp(crop.w + (left ? -dx : dx), MIN_CROP, roomX) : crop.w;
  let h = top || bottom ? clamp(crop.h + (top ? -dy : dy), MIN_CROP, roomY) : crop.h;
  if (value) {
    const wide = value / aspect;
    // Vale o lado que a pessoa puxou mais; depois, o que cabe até a borda.
    w = Math.abs(w - crop.w) >= Math.abs(h - crop.h) * wide ? w : h * wide;
    w = clamp(w, MIN_CROP * Math.max(1, wide), Math.min(roomX, roomY * wide));
    h = w / wide;
  }
  return { ...crop, x: left ? x1 - w : crop.x, y: top ? y1 - h : crop.y, w, h };
}

// O corte em pixels inteiros de uma foto width × height.
export function cropRect(width, height, crop) {
  if (!crop) return { x: 0, y: 0, width, height };
  const x = clamp(Math.round(crop.x * width), 0, width - 1), y = clamp(Math.round(crop.y * height), 0, height - 1);
  return { x, y, width: clamp(Math.round(crop.w * width), 1, width - x), height: clamp(Math.round(crop.h * height), 1, height - y) };
}

// Lado maior com que a foto inteira é tratada para o corte sair com maxSide: até o tamanho da original e um limite
// que cabe na memória do celular.
const MAX_WORK_SIDE = 5120;
export function renderSourceSide(width, height, crop, maxSide) {
  const full = Math.max(width, height);
  if (!crop) return Math.min(full, maxSide);
  const cropped = Math.max(crop.w * width, crop.h * height);
  return Math.round(Math.min(full, (maxSide * full) / cropped, Math.max(maxSide, MAX_WORK_SIDE)));
}

// ===== Giro e perspectiva =====

// Quanto a perspectiva 1 (o máximo do controle) aproxima um lado da foto do outro.
export const PERSPECTIVE_RANGE = 0.3;

// Zoom para a foto girada continuar cobrindo o quadro inteiro, sem cantos vazios.
export const rotationFill = (width, height, degrees) => {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  return Math.max((width * cos + height * sin) / width, (width * sin + height * cos) / height);
};

const multiply = (a, b) => Array.from({ length: 9 }, (_, i) => {
  const row = Math.floor(i / 3) * 3, column = i % 3;
  return a[row] * b[column] + a[row + 1] * b[column + 3] + a[row + 2] * b[column + 6];
});

export const applyMatrix = (m, x, y) => {
  const d = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d];
};

export function invertMatrix([a, b, c, d, e, f, g, h, i]) {
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
  const determinant = a * A + b * B + c * C;
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(value => value / determinant);
}

// Números da correção de perspectiva k: z é o zoom que evita canto vazio e shift centraliza o que sobra na altura.
const keystoneNumbers = k => ({ z: 1 - Math.abs(k), shift: k / (1 + Math.abs(k)) });

// Matriz que leva cada ponto do resultado (em pixels) ao ponto da foto original de onde ele vem. O giro é o mesmo do
// canvas (graus, em volta do centro). persp > 0 abre a parte de baixo (paredes que fecham para baixo, câmera
// apontada para o chão); persp < 0, a de cima (fachadas).
export function geometryMatrix(width, height, { rot = 0, persp = 0 }) {
  const cx = width / 2, cy = height / 2;
  const toCenter = [1 / cx, 0, -1, 0, 1 / cy, -1, 0, 0, 1];
  const toPixels = [cx, 0, cx, 0, cy, cy, 0, 0, 1];
  const k = persp * PERSPECTIVE_RANGE;
  const { z, shift } = keystoneNumbers(k);
  const keystone = multiply(toPixels, multiply([z, 0, 0, 0, z + shift * k, shift, 0, k, 1], toCenter));
  const angle = (-rot * Math.PI) / 180;
  const scale = rotationFill(width, height, rot);
  const cos = Math.cos(angle) / scale, sin = Math.sin(angle) / scale;
  const turn = [cos, -sin, cx - cos * cx + sin * cy, sin, cos, cy - sin * cx - cos * cy, 0, 0, 1];
  return multiply(turn, keystone);
}

// Refaz a foto pela matriz (resultado → original), misturando os 4 pixels vizinhos. O canvas só faz giro e escala.
export function warpPixels({ data, width: W, height: H }, matrix) {
  const out = new Uint8ClampedArray(W * H * 4);
  const [a, b, c, d, e, f, g, h, i] = matrix;
  for (let y = 0; y < H; y += 1) {
    const py = y + 0.5;
    for (let x = 0; x < W; x += 1) {
      const px = x + 0.5;
      const w = g * px + h * py + i;
      const sx = clamp((a * px + b * py + c) / w - 0.5, 0, W - 1), sy = clamp((d * px + e * py + f) / w - 0.5, 0, H - 1);
      const x0 = sx | 0, y0 = sy | 0;
      const ax = sx - x0, ay = sy - y0;
      const right = x0 < W - 1 ? 4 : 0, down = y0 < H - 1 ? W * 4 : 0;
      const s = (y0 * W + x0) * 4, o = (y * W + x) * 4;
      const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
      out[o] = data[s] * w00 + data[s + right] * w10 + data[s + down] * w01 + data[s + down + right] * w11;
      out[o + 1] = data[s + 1] * w00 + data[s + right + 1] * w10 + data[s + down + 1] * w01 + data[s + down + right + 1] * w11;
      out[o + 2] = data[s + 2] * w00 + data[s + right + 2] * w10 + data[s + down + 2] * w01 + data[s + down + right + 2] * w11;
      out[o + 3] = 255;
    }
  }
  return { data: out, width: W, height: H };
}

// Paredes, portas e batentes que fecham para cima ou para baixo: numa foto assim, a inclinação das linhas verticais
// cresce do meio para os lados. Testa cada valor de perspectiva e fica com o que alinha mais linhas. Devolve
// { keystone, rotation } (a perspectiva e o giro que deixam as linhas retas); keystone 0 quando não há certeza.
const MAX_EDGES = 6000;
const MAX_SUGGESTION = 0.6; // corrigir tudo numa foto muito inclinada cortaria demais: o resto fica para o controle
const NOTHING = Object.freeze({ keystone: 0, rotation: 0 });
export function estimatePerspective({ data, width: W, height: H }) {
  const gray = new Float32Array(W * H);
  for (let i = 0; i < W * H; i += 1) gray[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
  const edges = [];
  for (let y = 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      const i = y * W + x;
      const gx = gray[i - W + 1] + 2 * gray[i + 1] + gray[i + W + 1] - gray[i - W - 1] - 2 * gray[i - 1] - gray[i + W - 1];
      const gy = gray[i + W - 1] + 2 * gray[i + W] + gray[i + W + 1] - gray[i - W - 1] - 2 * gray[i - W] - gray[i - W + 1];
      const magnitude = Math.hypot(gx, gy);
      if (magnitude < 90 || Math.abs(gy) > Math.abs(gx) * 0.5) continue; // até uns 27° da vertical
      edges.push([(2 * (x + 0.5)) / W - 1, (2 * (y + 0.5)) / H - 1, Math.atan(gy / gx), Math.min(magnitude, 400)]);
    }
  }
  if (edges.length < 200) return NOTHING;
  const step = Math.max(1, Math.floor(edges.length / MAX_EDGES));
  const sample = step > 1 ? edges.filter((_, index) => index % step === 0) : edges;
  const degree = Math.PI / 180;
  const aspect = W / H;
  // Inclinação que sobra em cada linha depois de corrigir com k, em histograma de 0,5 em 0,5 grau (de -12° a +12°).
  const leftover = (k, [u, v, angle]) => {
    const { z, shift } = keystoneNumbers(k);
    return (angle - Math.atan((aspect * k * u) / (z - k * (v - shift)))) / degree;
  };
  const vote = k => {
    const bins = new Float32Array(49);
    sample.forEach(edge => {
      const bin = Math.round((leftover(k, edge) + 12) * 2);
      if (bin >= 0 && bin < 49) bins[bin] += edge[3];
    });
    let best = 1, score = 0;
    for (let i = 1; i < 48; i += 1) {
      const sum = bins[i - 1] + bins[i] + bins[i + 1];
      if (sum > score) { score = sum; best = i; }
    }
    return { k, score, tilt: best / 2 - 12 };
  };
  const steps = Math.round(PERSPECTIVE_RANGE * 100);
  const votes = Array.from({ length: 2 * steps + 1 }, (_, index) => vote((index - steps) / 100));
  const top = votes.reduce((best, item) => (item.score > best.score ? item : best));
  if (top.score < votes[steps].score * 1.25) return NOTHING; // corrigir quase não alinha mais linhas
  const close = votes.filter(item => item.score >= top.score * 0.97 && Math.abs(item.k - top.k) <= 0.03);
  const k = close.reduce((sum, item) => sum + item.k * item.score, 0) / close.reduce((sum, item) => sum + item.score, 0);
  let left = 0, right = 0, total = 0, tilt = 0;
  sample.forEach(edge => {
    const rest = leftover(k, edge);
    if (Math.abs(rest - top.tilt) > 1.2) return;
    total += edge[3];
    tilt += rest * edge[3];
    if (edge[0] < -0.2) left += edge[3];
    if (edge[0] > 0.2) right += edge[3];
  });
  // Só vale com linhas dos dois lados da foto: de um lado só, pode ser um objeto torto.
  if (!total || left < total * 0.12 || right < total * 0.12) return NOTHING;
  const keystone = Math.round((k / PERSPECTIVE_RANGE) * 20) / 20; // no passo do controle
  if (Math.abs(keystone) < 0.1) return NOTHING;
  const rotation = -Math.round((tilt / total) * 10) / 10;
  return { keystone: clamp(keystone, -MAX_SUGGESTION, MAX_SUGGESTION), rotation: Math.abs(rotation) < 0.3 ? 0 : clamp(rotation, -10, 10) };
}

// ===== Áreas borradas =====

export const MAX_BLURS = 20;
const MIN_BLUR = 0.004;
const BLUR_CELLS = 5; // manchas no lado maior da área: poucas, para não dar para ler placa nem reconhecer rosto

export function sanitizeBlurs(value) {
  if (!Array.isArray(value)) return [];
  return value.filter(isBox).map(box => {
    const x = clamp(box.x, 0, 1), y = clamp(box.y, 0, 1);
    return { x: rounded(x), y: rounded(y), w: rounded(clamp(box.x + box.w, 0, 1) - x), h: rounded(clamp(box.y + box.h, 0, 1) - y) };
  }).filter(box => box.w >= MIN_BLUR && box.h >= MIN_BLUR).slice(0, MAX_BLURS);
}

// A área em pixels inteiros, sempre cobrindo tudo o que foi marcado.
export function blurRect(W, H, box) {
  const x = clamp(Math.floor(box.x * W), 0, W - 1), y = clamp(Math.floor(box.y * H), 0, H - 1);
  return { x, y, width: clamp(Math.ceil((box.x + box.w) * W), x + 1, W) - x, height: clamp(Math.ceil((box.y + box.h) * H), y + 1, H) - y };
}

// Troca cada área por poucas manchas de cor (a média de blocos grandes, com passagem suave entre elas), no lugar.
export function blurPixels(pixels, blurs) {
  const { data, width: W, height: H } = pixels;
  blurs.forEach(box => {
    const { x: x0, y: y0, width: w, height: h } = blurRect(W, H, box);
    const cell = Math.max(w, h) / BLUR_CELLS;
    const columns = Math.max(1, Math.round(w / cell)), rows = Math.max(1, Math.round(h / cell));
    const sums = new Float64Array(columns * rows * 4);
    for (let y = 0; y < h; y += 1) {
      const row = Math.min(rows - 1, Math.floor((y * rows) / h)) * columns;
      for (let x = 0; x < w; x += 1) {
        const target = (row + Math.min(columns - 1, Math.floor((x * columns) / w))) * 4, i = ((y0 + y) * W + x0 + x) * 4;
        sums[target] += data[i]; sums[target + 1] += data[i + 1]; sums[target + 2] += data[i + 2]; sums[target + 3] += 1;
      }
    }
    const color = (column, row, channel) => { const i = (row * columns + column) * 4; return sums[i + channel] / Math.max(1, sums[i + 3]); };
    for (let y = 0; y < h; y += 1) {
      const fy = clamp(((y + 0.5) * rows) / h - 0.5, 0, rows - 1), r0 = Math.floor(fy), r1 = Math.min(rows - 1, r0 + 1), ay = fy - r0;
      for (let x = 0; x < w; x += 1) {
        const fx = clamp(((x + 0.5) * columns) / w - 0.5, 0, columns - 1), c0 = Math.floor(fx), c1 = Math.min(columns - 1, c0 + 1), ax = fx - c0;
        const i = ((y0 + y) * W + x0 + x) * 4;
        for (let channel = 0; channel < 3; channel += 1) {
          data[i + channel] = (color(c0, r0, channel) * (1 - ax) + color(c1, r0, channel) * ax) * (1 - ay)
            + (color(c0, r1, channel) * (1 - ax) + color(c1, r1, channel) * ax) * ay;
        }
      }
    }
  });
  return pixels;
}

// ===== Da tela para a foto original, e de volta =====

// Pontos em frações: "view" é a foto como aparece (girada, corrigida e cortada); "source", a original.
export function photoTransform({ width, height, rot = 0, persp = 0, crop = null }) {
  const matrix = geometryMatrix(width, height, { rot, persp });
  const inverse = invertMatrix(matrix);
  const box = crop || { x: 0, y: 0, w: 1, h: 1 };
  return {
    toSource(x, y) {
      const [sx, sy] = applyMatrix(matrix, (box.x + x * box.w) * width, (box.y + y * box.h) * height);
      return [sx / width, sy / height];
    },
    toView(x, y) {
      const [vx, vy] = applyMatrix(inverse, x * width, y * height);
      return [(vx / width - box.x) / box.w, (vy / height - box.y) / box.h];
    },
  };
}

// Área da foto original que cobre todo o retângulo desenhado na tela (girada, ela fica um pouco maior).
export function blurFromView(transform, { x, y, w, h }) {
  const corners = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([cx, cy]) => transform.toSource(cx, cy));
  const xs = corners.map(corner => corner[0]), ys = corners.map(corner => corner[1]);
  const left = Math.min(...xs), top = Math.min(...ys);
  return { x: left, y: top, w: Math.max(...xs) - left, h: Math.max(...ys) - top };
}
