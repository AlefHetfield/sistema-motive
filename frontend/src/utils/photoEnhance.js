// Realce automático de fotos de imóveis (clarear, janelas, balanço de branco, endireitar e céu), feito no navegador.
// Aqui ficam só as contas sobre os pixels, no formato do ImageData ({ data: RGBA, width, height }): o worker
// (workers/photoEnhance.worker.js) abre, gira e redimensiona as fotos, e os testes rodam estas funções no Node.
// A análise e os ajustes são números simples, guardados no imóvel (a API usa as mesmas regras para conferir).
import { safeFileName } from './photoDownload.js';
import { estimatePerspective, sanitizeBlurs, sanitizeCrop } from './photoGeometry.js';
import { sanitizeHeals, sanitizeLights } from './photoRetouch.js';

export { estimatePerspective, rotationFill } from './photoGeometry.js';

export const ANALYSIS_SIZE = 400; // lado maior da imagem analisada (o mesmo da miniatura do Drive)
export const SKY_MASK_SIZE = 180;

export const ENHANCE_STEPS = Object.freeze([
  { id: 'bright', label: 'Clarear', hint: 'Acerta a exposição e abre as sombras.' },
  { id: 'win', label: 'Luz das janelas', hint: 'Recupera janelas e partes estouradas de luz.' },
  { id: 'wb', label: 'Balanço de branco', hint: 'Tira o tom amarelado ou azulado da luz.' },
  { id: 'straight', label: 'Endireitar', hint: 'Deixa paredes, portas e batentes na vertical.' },
  { id: 'persp', label: 'Perspectiva', hint: 'Desfaz as paredes que fecham para cima ou para baixo, comuns em foto de grande angular.' },
  { id: 'sky', label: 'Céu azul', hint: 'Para fachadas e áreas externas: troca o céu branco por azul.' },
]);

const decimal = (value, digits) => value.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = (value, text) => `${value > 0 ? '+' : ''}${text}`;
const percent = value => signed(value, String(Math.round(value * 100)));

// auto: fica junto da correção automática (os outros ficam no ajuste fino, recolhido).
export const ADJUSTMENTS = Object.freeze([
  { id: 'amt', label: 'Intensidade do realce', min: 0, max: 1, step: 0.05, format: value => `${Math.round(value * 100)}%`, auto: true },
  { id: 'exp', label: 'Exposição', min: -1.5, max: 1.5, step: 0.05, format: value => `${signed(value, decimal(value, 2))} EV` },
  { id: 'con', label: 'Contraste', min: -0.5, max: 0.8, step: 0.05, format: percent },
  { id: 'clar', label: 'Definição', min: 0, max: 1, step: 0.05, format: percent },
  { id: 'sh', label: 'Sombras', min: -0.5, max: 1, step: 0.05, format: percent },
  { id: 'hl', label: 'Realces', min: -0.5, max: 1, step: 0.05, format: percent },
  { id: 'temp', label: 'Temperatura', min: -1, max: 1, step: 0.05, format: percent },
  { id: 'tint', label: 'Matiz', min: -1, max: 1, step: 0.05, format: percent },
  { id: 'vib', label: 'Vibração', min: -0.5, max: 1, step: 0.05, format: percent },
  { id: 'sharp', label: 'Nitidez', min: 0, max: 1, step: 0.05, format: percent },
  { id: 'rot', label: 'Rotação', min: -10, max: 10, step: 0.1, format: value => `${decimal(value, 1)}°` },
  { id: 'persp', label: 'Perspectiva', min: -1, max: 1, step: 0.05, format: percent },
  { id: 'skyAmt', label: 'Intensidade do céu', min: 0, max: 1, step: 0.05, format: percent, requires: 'sky' },
]);

// A definição, a vibração e a rotação partem do que a análise da foto encontrou (defaultSettings).
export const DEFAULT_ADJUSTMENTS = Object.freeze({ amt: 1, exp: 0, con: 0.08, clar: 0.35, sh: 0, hl: 0, temp: 0, tint: 0, vib: 0.15, sharp: 0.25, rot: 0, persp: 0, skyAmt: 0.85 });
// O que a intensidade do realce gradua além da correção automática: o acabamento que o automático põe.
const FINISH = ['con', 'clar', 'vib', 'sharp'];

// Tamanhos de saída. "Portais" fica leve para subir em ZAP, Viva Real e OLX; "Alta" é para impressão e site.
export const EXPORT_PRESETS = Object.freeze([
  { id: 'portal', label: 'Portais e redes', detail: '1920 px, arquivo leve', maxSide: 1920, quality: 0.86 },
  { id: 'high', label: 'Alta qualidade', detail: 'até 4096 px', maxSide: 4096, quality: 0.92 },
]);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const fitSize = (width, height, maxSide) => {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
};

// Redução por média de área, para a máscara do céu (pequena, então pode ser feita sem canvas).
export function downscalePixels(pixels, maxSide) {
  const { width: W, height: H, data } = pixels;
  const { width, height } = fitSize(W, H, maxSide);
  if (width === W && height === H) return pixels;
  const out = new Uint8ClampedArray(width * height * 4);
  const sx = W / width;
  const sy = H / height;
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let r = 0, g = 0, b = 0, count = 0;
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) {
          const i = (yy * W + xx) * 4;
          r += data[i]; g += data[i + 1]; b += data[i + 2]; count += 1;
        }
      }
      const o = (y * width + x) * 4;
      out[o] = r / count; out[o + 1] = g / count; out[o + 2] = b / count; out[o + 3] = 255;
    }
  }
  return { data: out, width, height };
}

// Inclinação da foto pelas bordas quase verticais (paredes, portas, batentes). Devolve a rotação que endireita,
// em graus, no sentido da rotação do canvas; 0 quando não há bordas suficientes ou a foto já está reta.
export function estimateTilt({ data, width: W, height: H }) {
  const gray = new Float32Array(W * H);
  for (let i = 0; i < W * H; i += 1) gray[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
  const bins = new Float32Array(81); // -10° a +10°, de 0,25 em 0,25
  for (let y = 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      const i = y * W + x;
      const gx = gray[i - W + 1] + 2 * gray[i + 1] + gray[i + W + 1] - gray[i - W - 1] - 2 * gray[i - 1] - gray[i + W - 1];
      const gy = gray[i + W - 1] + 2 * gray[i + W] + gray[i + W + 1] - gray[i - W - 1] - 2 * gray[i - W] - gray[i - W + 1];
      const magnitude = Math.hypot(gx, gy);
      if (magnitude < 90 || Math.abs(gx) < 1e-3) continue;
      const angle = (Math.atan(gy / gx) * 180) / Math.PI;
      if (Math.abs(angle) > 10) continue;
      bins[Math.round((angle + 10) * 4)] += magnitude;
    }
  }
  let best = 40, total = 0;
  for (let i = 0; i < 81; i += 1) {
    total += bins[i];
    if (bins[i] > bins[best]) best = i;
  }
  if (total < 1e4) return 0;
  let sum = 0, weight = 0;
  for (let k = -2; k <= 2; k += 1) {
    const j = best + k;
    if (j >= 0 && j < 81) { sum += bins[j] * (j / 4 - 10); weight += bins[j]; }
  }
  const angle = sum / weight;
  return Math.abs(angle) < 0.3 ? 0 : -Math.round(angle * 10) / 10 || 0;
}

// Céu: área clara e neutra (ou azulada) ligada à borda de cima. Teto branco também passa por esse teste,
// por isso o "Céu azul" começa desligado e a pessoa liga só nas fotos externas.
export function skyMaskPixels({ data, width: W, height: H }) {
  const candidate = new Uint8Array(W * H);
  const mask = new Float32Array(W * H);
  const limit = H * 0.7;
  for (let y = 0; y < limit; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = y * W + x;
      const r = data[i * 4] / 255, g = data[i * 4 + 1] / 255, b = data[i * 4 + 2] / 255;
      const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const saturation = Math.max(r, g, b) - Math.min(r, g, b);
      if (L > 0.55 && (saturation < 0.2 || (b >= r && b >= g * 0.95))) candidate[i] = 1;
    }
  }
  const queue = [];
  for (let x = 0; x < W; x += 1) if (candidate[x]) { mask[x] = 1; queue.push(x); }
  while (queue.length) {
    const i = queue.pop();
    const x = i % W;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
      if (j < 0 || j >= W * H || mask[j] || !candidate[j]) continue;
      const delta = Math.abs(data[i * 4] - data[j * 4]) + Math.abs(data[i * 4 + 1] - data[j * 4 + 1]) + Math.abs(data[i * 4 + 2] - data[j * 4 + 2]);
      if (delta < 40) { mask[j] = 1; queue.push(j); }
    }
  }
  let area = 0, maxY = 0;
  for (let i = 0; i < W * H; i += 1) if (mask[i]) { area += 1; maxY = Math.max(maxY, Math.floor(i / W)); }
  if (area < W * H * 0.04) return null;
  for (let pass = 0; pass < 2; pass += 1) { // suaviza a borda da máscara
    const source = new Float32Array(mask);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        let sum = 0, count = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const yy = y + dy, xx = x + dx;
            if (yy >= 0 && yy < H && xx >= 0 && xx < W) { sum += source[yy * W + xx]; count += 1; }
          }
        }
        mask[y * W + x] = sum / count;
      }
    }
  }
  return { mask, width: W, height: H, horizon: (maxY + 1) / H };
}

// Versão das contas da análise. Análise guardada de uma versão anterior é refeita quando a foto é usada de novo,
// para as fotos já verificadas também ganharem o realce melhorado (os ajustes de cada pessoa continuam).
export const ANALYSIS_VERSION = 4;
export const isCurrentAnalysis = analysis => analysis?.version === ANALYSIS_VERSION;

const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// Histograma de valores entre 0 e 1, para tirar percentis sem ordenar.
const BINS = 1024;
function histogramOf(values, count) {
  const histogram = new Uint32Array(BINS);
  for (let i = 0; i < count; i += 1) histogram[Math.min(BINS - 1, Math.max(0, Math.round(values[i] * (BINS - 1))))] += 1;
  return histogram;
}
function percentileOf(histogram, count, p) {
  let sum = 0;
  for (let i = 0; i < BINS; i += 1) { sum += histogram[i]; if (sum >= count * p) return i / (BINS - 1); }
  return 1;
}

// Balanço de branco pelas superfícies quase neutras (paredes, teto, piso claro). A média da foto inteira erra
// quando há muito céu, grama ou madeira: a grama deixava a foto roxa e o céu azul, amarelada. Aqui entram só os
// pixels menos coloridos, em algumas voltas (a cada volta, com a cor já corrigida). A correção é parcial e deixa
// um pouco do tom quente da luz, que fica mais acolhedor que o branco frio; diferença pequena não é corrigida.
const WB_IGNORE = 0.03; // desvio (em log) abaixo do qual a cor fica como está
function whiteBalance(data) {
  const n = data.length / 4;
  const rs = new Float32Array(n), gs = new Float32Array(n), bs = new Float32Array(n);
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const L = luma(r, g, b);
    if (L < 0.15 || Math.max(r, g, b) > 0.96 || Math.min(r, g, b) < 0.02) continue; // escuro (ruído) ou estourado
    rs[count] = r; gs[count] = g; bs[count] = b; count += 1;
  }
  const result = { gains: [1, 1, 1], cast: 0, confidence: 0 };
  if (count < n * 0.05 || count < 200) return result;
  const chroma = new Float32Array(count);
  let gains = [1, 1, 1], threshold = 1;
  for (let pass = 0; pass < 4; pass += 1) {
    for (let i = 0; i < count; i += 1) {
      const r = rs[i] * gains[0], g = gs[i] * gains[1], b = bs[i] * gains[2];
      const max = Math.max(r, g, b);
      chroma[i] = (max - Math.min(r, g, b)) / max;
    }
    // Na primeira volta, com a luz muito amarelada, até a parede branca está colorida: o limite acompanha a foto.
    threshold = Math.max(0.03, percentileOf(histogramOf(chroma, count), count, 0.25));
    let sr = 0, sg = 0, sb = 0, weight = 0;
    for (let i = 0; i < count; i += 1) {
      if (chroma[i] > threshold) continue;
      const w = luma(rs[i], gs[i], bs[i]); // superfície clara e neutra pesa mais
      sr += rs[i] * gains[0] * w; sg += gs[i] * gains[1] * w; sb += bs[i] * gains[2] * w; weight += w;
    }
    if (!weight) return result;
    const average = [sr / weight, sg / weight, sb / weight];
    const gray = luma(...average);
    gains = gains.map((gain, c) => gain * (gray / average[c]));
  }
  // Depois da correção, ainda não há nada perto de neutro: a foto não tem parede ou teto claro para servir de
  // referência, e a cor fica como está.
  const confidence = clamp((0.2 - threshold) / 0.12, 0, 1);
  const cast = Math.max(...gains.map(gain => Math.abs(Math.log(gain))));
  result.cast = cast;
  result.confidence = confidence;
  if (cast < WB_IGNORE || !confidence) return result;
  // Quanto do tom fica: um pouco de amarelo (luz quente) fica, azulado quase nada. Tom forte cai quase todo.
  const warm = gains[2] > gains[0]; // azul precisa subir: a luz estava amarelada
  const residual = warm ? Math.min(cast * 0.6, 0.08) : Math.min(cast * 0.2, 0.03);
  const strength = (1 - residual / cast) * confidence;
  const partial = gains.map(gain => clamp(gain ** strength, 0.8, 1.25));
  const level = luma(...partial);
  result.gains = partial.map(gain => gain / level);
  return result;
}

// O que a foto precisa: pontos de preto e branco, curva de brilho, ganhos de cor, quanto recuperar de luz
// e de sombra, inclinação e se há céu. `pixels` é a foto reduzida (até ANALYSIS_SIZE).
// Cada correção só age quando a foto precisa: foto já clara, com cor certa e sombras abertas fica quase igual.
export function analyzePixels(pixels) {
  const { data } = pixels;
  const n = data.length / 4;
  const { gains, cast } = whiteBalance(data);
  const lum = new Float32Array(n), top = new Float32Array(n), bottom = new Float32Array(n);
  let hot = 0, saturation = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const r0 = data[i], g0 = data[i + 1], b0 = data[i + 2];
    if (luma(r0, g0, b0) > 242) hot += 1;
    const r = Math.min(1, (r0 / 255) * gains[0]), g = Math.min(1, (g0 / 255) * gains[1]), b = Math.min(1, (b0 / 255) * gains[2]);
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    lum[p] = luma(r, g, b); top[p] = max; bottom[p] = min;
    saturation += max ? (max - min) / max : 0;
  }
  // Pontos de preto e branco pelos canais (não pela luz média), para nenhum canal estourar e mudar a cor do
  // branco. Diferença pequena não muda nada.
  const black = percentileOf(histogramOf(bottom, n), n, 0.002);
  const white = percentileOf(histogramOf(top, n), n, 0.997);
  const blackPoint = black < 0.015 ? 0 : Math.min(black, 0.04);
  const whitePoint = white > 0.94 ? 1 : Math.max(white, 0.6);
  const normalize = L => clamp((L - blackPoint) / (whitePoint - blackPoint), 0, 1);
  const lumHistogram = histogramOf(lum, n);
  let brightness = 0, before = 0;
  for (let i = 0; i < n; i += 1) { brightness += normalize(lum[i]); before += lum[i]; }
  brightness /= n;
  before /= n;
  // Brilho: foto de imóvel fica melhor clara. A escura clareia até o meio e a média ganha um pouco de luz; a que
  // já é clara fica como está. Nunca escurece: a primeira versão escurecia as fotos claras, que já estavam boas,
  // e escurecer foto estourada só deixa o branco cinza. Os pontos de preto e branco dão contraste.
  const target = before < 0.6 ? clamp(before + 0.09, 0.52, 0.6) : before;
  const gamma = clamp(Math.log(target) / Math.log(clamp(brightness, 0.02, 0.98)), 0.5, 1.12);
  // Sombras: abre a parte mais escura da foto (já com o brilho acertado), como as sombras duras do sol.
  const shadow = normalize(percentileOf(lumHistogram, n, 0.1)) ** gamma;
  const shadowLift = clamp((0.24 - shadow) * 1.4, 0, 0.3);
  // Janelas: recupera quando há área estourada de verdade; abaixo disso, puxar os claros só deixa o branco cinza.
  const hotRatio = hot / n;
  const highlightRecovery = clamp((hotRatio - 0.015) * 3, 0, 0.45);
  // Vibração automática: deixa céu, grama e madeira mais vivos; menos na foto que já tem cor forte.
  const meanSaturation = saturation / n;
  const vibrance = Math.round(clamp((0.5 - meanSaturation) * 1.1, 0.15, 0.4) * 100) / 100;
  // Definição: um pouco mais na foto chapada (dia nublado, luz de frente), menos na que já tem contraste. Fica
  // contida: em parede lisa, definição demais realça mancha e emenda de tinta.
  let spread = 0;
  for (let i = 0; i < n; i += 1) spread += (normalize(lum[i]) - brightness) ** 2;
  const perspective = estimatePerspective(pixels);
  const clarity = Math.round(clamp(0.3 + (0.22 - Math.sqrt(spread / n)) * 1.2, 0.25, 0.42) * 100) / 100;
  return {
    version: ANALYSIS_VERSION,
    blackPoint, whitePoint, gamma, gains, cast,
    highlightRecovery, shadowLift, vibrance, clarity,
    rotation: estimateTilt(pixels),
    // Perspectiva sugerida e o giro que combina com ela (0: nenhuma parede fechando). Só entra se a pessoa ligar.
    keystone: perspective.keystone, keystoneRotation: perspective.rotation,
    brightness, hotRatio,
    skyFound: Boolean(skyMaskPixels(downscalePixels(pixels, SKY_MASK_SIZE))),
    aspect: Math.round((pixels.width / pixels.height) * 1000) / 1000, // largura ÷ altura, já na orientação certa
  };
}

const SKY_TOP = [48, 116, 206];
const SKY_HORIZON = [188, 218, 244];

// Aplica a correção nos pixels (já girados), no lugar. `sky` é a máscara de skyMaskPixels ou null.
// Desfoque de caixa numa linha ou coluna (soma corrida), da luz da foto em 0 a 255.
function blurPass(source, target, length, lines, step, lineStep, radius) {
  const size = 2 * radius + 1;
  for (let line = 0; line < lines; line += 1) {
    const start = line * lineStep;
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) sum += source[start + clamp(k, 0, length - 1) * step];
    for (let x = 0; x < length; x += 1) {
      target[start + x * step] = sum / size;
      sum += source[start + Math.min(length - 1, x + radius + 1) * step] - source[start + Math.max(0, x - radius) * step];
    }
  }
}

// Definição (contraste local): cada ponto se afasta um pouco da média da vizinhança, o que realça textura e volume
// sem mexer no contraste geral. Age nos meios-tons e quase nada perto do preto e do branco, e a diferença é
// limitada, para não criar halo no céu nem estourar. O raio acompanha o tamanho da foto, para a prévia e o
// arquivo final ficarem iguais. A média da vizinhança é feita numa cópia pequena da luz da foto (blocos de alguns
// pixels), o que dá o mesmo resultado num desfoque desse tamanho e cabe na memória do celular mesmo na foto grande.
export function applyClarity(pixels, amount) {
  const { data: d, width: W, height: H } = pixels;
  const radius = Math.max(2, Math.round(Math.max(W, H) * 0.012));
  const block = Math.max(1, Math.floor(radius / 3));
  const w = Math.ceil(W / block), h = Math.ceil(H / block);
  const sums = new Float32Array(w * h), counts = new Uint16Array(w * h);
  for (let y = 0; y < H; y += 1) {
    const row = Math.floor(y / block) * w;
    for (let x = 0; x < W; x += 1) {
      const i = (y * W + x) * 4, cell = row + Math.floor(x / block);
      sums[cell] += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      counts[cell] += 1;
    }
  }
  const blurred = new Float32Array(w * h);
  for (let cell = 0; cell < w * h; cell += 1) blurred[cell] = sums[cell] / counts[cell];
  const r = Math.max(1, Math.round(radius / block));
  for (let pass = 0; pass < 3; pass += 1) {
    blurPass(blurred, sums, w, h, 1, w, r);
    blurPass(sums, blurred, h, w, w, 1, r);
  }
  for (let y = 0; y < H; y += 1) {
    const fy = clamp((y + 0.5) / block - 0.5, 0, h - 1);
    const y0 = Math.floor(fy), y1 = Math.min(h - 1, y0 + 1), ay = fy - y0;
    for (let x = 0; x < W; x += 1) {
      const fx = clamp((x + 0.5) / block - 0.5, 0, w - 1);
      const x0 = Math.floor(fx), x1 = Math.min(w - 1, x0 + 1), ax = fx - x0;
      const around = (blurred[y0 * w + x0] * (1 - ax) + blurred[y0 * w + x1] * ax) * (1 - ay)
        + (blurred[y1 * w + x0] * (1 - ax) + blurred[y1 * w + x1] * ax) * ay;
      const i = (y * W + x) * 4;
      const light = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      const L = light / 255;
      const mid = 4 * L * (1 - L);
      const delta = amount * 2 * clamp(light - around, -30, 30) * mid * Math.sqrt(mid);
      d[i] += delta; d[i + 1] += delta; d[i + 2] += delta;
    }
  }
  return pixels;
}

// A intensidade (adjust.amt) aproxima o realce da foto original: gradua a correção automática e o acabamento que
// o automático pôs (contraste, definição, vibração e nitidez). Em 0, só valem a rotação, o céu e o que a pessoa
// mexeu à mão.
export function enhancePixels(pixels, analysis, { steps, adjust }, sky = null) {
  const { data: d, width: W, height: H } = pixels;
  const amount = clamp(adjust.amt ?? 1, 0, 1);
  const auto = defaultSettings(analysis).adjust;
  const finish = Object.fromEntries(FINISH.map(id => [id, Math.max(0, (adjust[id] ?? 0) - (auto[id] ?? 0) * (1 - amount))]));
  if (adjust.con < 0) finish.con = adjust.con; // contraste negativo é sempre escolha da pessoa
  const blackPoint = steps.bright ? analysis.blackPoint * amount : 0;
  const whitePoint = steps.bright ? 1 - (1 - analysis.whitePoint) * amount : 1;
  const gamma = steps.bright ? 1 + (analysis.gamma - 1) * amount : 1;
  const gains = steps.wb ? analysis.gains.map(gain => 1 + (gain - 1) * amount) : [1, 1, 1];
  const tone = [1 + adjust.temp * 0.14, 1 - adjust.tint * 0.09, 1 - adjust.temp * 0.14];
  const contrast = 1 + finish.con;
  const exposure = 2 ** adjust.exp;
  const curvesWith = channelGains => [0, 1, 2].map(channel => {
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let v = (i / 255) * channelGains[channel] * tone[channel];
      v = clamp(((v - blackPoint) / (whitePoint - blackPoint)) * exposure, 0, 1) ** gamma;
      const s = v < 0.5 ? 0.5 * (2 * v) ** contrast : 1 - 0.5 * (2 * (1 - v)) ** contrast;
      curve[i] = clamp(s, 0, 1);
    }
    return curve;
  });
  const curves = curvesWith(gains);
  // A correção de cor some no quase branco (os três canais altos): céu branco, lâmpada e janela não ganham tom.
  // Parede creme ou amarelada tem um canal mais baixo e continua sendo corrigida.
  const colorCorrected = gains.some(gain => gain !== 1);
  const [R1, G1, B1] = colorCorrected ? curvesWith([1, 1, 1]) : curves;
  const whiteKeep = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) {
    const t = clamp((i / 255 - 0.86) / 0.12, 0, 1);
    whiteKeep[i] = t * t * (3 - 2 * t);
  }
  const shadows = adjust.sh + (steps.bright ? analysis.shadowLift * amount : 0);
  const highlights = adjust.hl + (steps.win ? analysis.highlightRecovery * amount : 0);
  // Curva de luz: sombras sobem e quase-brancos descem (o branco puro fica). A recuperação das janelas só age
  // nos tons claros: sem a proteção, uma foto com muita janela estourada ficava com o cômodo mais escuro.
  const ratio = new Float32Array(257);
  for (let i = 0; i <= 256; i += 1) {
    const L = Math.max(1e-4, i / 256);
    const t = clamp((L - 0.35) / 0.4, 0, 1);
    const protect = t * t * (3 - 2 * t);
    const next = L + shadows * 1.6 * L * (1 - L) * (1 - L) - highlights * 1.5 * L * L * (1 - L) * protect;
    ratio[i] = Math.max(0, next) / L;
  }
  const vibrance = finish.vib;
  const skyAmount = sky && steps.sky ? adjust.skyAmt : 0;
  const [R, G, B] = curves;
  for (let y = 0; y < H; y += 1) {
    let fy = 0, y0 = 0, y1 = 0, skyR = 0, skyG = 0, skyB = 0;
    if (skyAmount) {
      fy = (y / H) * sky.height - 0.5;
      y0 = Math.max(0, Math.floor(fy));
      y1 = Math.min(sky.height - 1, y0 + 1);
      fy = Math.max(0, fy - y0);
      const t = Math.min(1, y / H / Math.max(0.1, sky.horizon));
      skyR = SKY_TOP[0] + (SKY_HORIZON[0] - SKY_TOP[0]) * t;
      skyG = SKY_TOP[1] + (SKY_HORIZON[1] - SKY_TOP[1]) * t;
      skyB = SKY_TOP[2] + (SKY_HORIZON[2] - SKY_TOP[2]) * t;
    }
    for (let x = 0; x < W; x += 1) {
      const i = (y * W + x) * 4;
      let r = R[d[i]], g = G[d[i + 1]], b = B[d[i + 2]];
      if (colorCorrected) {
        const keep = whiteKeep[Math.min(d[i], d[i + 1], d[i + 2])];
        if (keep) { r += (R1[d[i]] - r) * keep; g += (G1[d[i + 1]] - g) * keep; b += (B1[d[i + 2]] - b) * keep; }
      }
      const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const q = ratio[(L * 256) | 0];
      r *= q; g *= q; b *= q;
      if (vibrance) {
        const max = Math.max(r, g, b), min = Math.min(r, g, b), average = (r + g + b) / 3;
        // A vibração aviva o que tem cor (céu, grama, madeira) e deixa quieto o quase neutro: parede, teto e piso
        // claros não ficam amarelados. Perto do branco ela some: o céu claro não estoura nem vira mancha lisa.
        const chroma = max > 0 ? (max - min) / max : 0;
        const colored = clamp((chroma - 0.12) / 0.18, 0, 1);
        const near = clamp((max - 0.85) / 0.15, 0, 1);
        const amount = 1 + vibrance * colored * colored * (3 - 2 * colored) * (1 - chroma) * (1 - near * near);
        r = average + (r - average) * amount;
        g = average + (g - average) * amount;
        b = average + (b - average) * amount;
      }
      r *= 255; g *= 255; b *= 255;
      if (skyAmount) {
        const fx = Math.max(0, (x / W) * sky.width - 0.5);
        const x0 = Math.floor(fx), x1 = Math.min(sky.width - 1, x0 + 1), ax = fx - x0;
        const m = sky.mask;
        const value = ((m[y0 * sky.width + x0] * (1 - ax) + m[y0 * sky.width + x1] * ax) * (1 - fy)
          + (m[y1 * sky.width + x0] * (1 - ax) + m[y1 * sky.width + x1] * ax) * fy) * skyAmount;
        if (value > 0.01) {
          const texture = (L - 0.85) * 60; // mantém um pouco das nuvens e da textura
          r += (skyR + texture - r) * value;
          g += (skyG + texture - g) * value;
          b += (skyB + texture - b) * value;
        }
      }
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  if (finish.clar > 0) applyClarity(pixels, finish.clar);
  if (finish.sharp > 0) {
    const source = new Uint8ClampedArray(d);
    const strength = finish.sharp * 0.9;
    const row = W * 4;
    for (let y = 1; y < H - 1; y += 1) {
      for (let x = 1; x < W - 1; x += 1) {
        const i = (y * W + x) * 4;
        for (let c = 0; c < 3; c += 1) {
          const v = source[i + c];
          d[i + c] = v + strength * (4 * v - source[i + c - 4] - source[i + c + 4] - source[i + c - row] - source[i + c + row]);
        }
      }
    }
  }
  return pixels;
}

// ===== Ajustes de cada foto =====

// Giro automático: o que combina com a perspectiva quando ela está ligada; nenhum com o "Endireitar" desligado.
const autoRotation = (steps, analysis) => (steps.straight ? (steps.persp ? analysis?.keystoneRotation : analysis?.rotation) || 0 : 0);

// crop e blurs (corte e áreas borradas): ver photoGeometry.js. heals e lights (apagar e clarear um canto): ver photoRetouch.js.
export const defaultSettings = analysis => ({
  steps: { bright: true, win: true, wb: true, straight: true, persp: false, sky: false },
  adjust: {
    ...DEFAULT_ADJUSTMENTS, vib: analysis?.vibrance ?? DEFAULT_ADJUSTMENTS.vib, clar: analysis?.clarity ?? DEFAULT_ADJUSTMENTS.clar,
    rot: analysis?.rotation || 0,
  },
  crop: null,
  blurs: [],
  heals: [],
  lights: [],
});

// O céu e a perspectiva só ligam quando a análise achou o que corrigir.
export const stepAvailable = (stepId, analysis) => (stepId === 'sky' ? Boolean(analysis?.skyFound) : stepId === 'persp' ? Boolean(analysis?.keystone) : true);

export function toggleStep(settings, analysis, stepId) {
  const on = !settings.steps[stepId];
  if (on && !stepAvailable(stepId, analysis)) return settings;
  const steps = { ...settings.steps, [stepId]: on };
  const adjust = { ...settings.adjust };
  if (stepId === 'straight') adjust.rot = autoRotation(steps, analysis);
  if (stepId === 'persp') {
    adjust.persp = on ? analysis.keystone : 0;
    // O giro automático acompanha a perspectiva; o que a pessoa fez à mão fica.
    if (Math.abs(settings.adjust.rot - autoRotation(settings.steps, analysis)) < 1e-9) adjust.rot = autoRotation(steps, analysis);
  }
  return { ...settings, steps, adjust };
}

export const changeAdjustment = (settings, id, value) => ({ ...settings, adjust: { ...settings.adjust, [id]: value } });

// Luz, cor, giro e perspectiva estão no automático? (O corte, as áreas borradas e os retoques não contam.)
export function isAutomatic(settings, analysis) {
  const base = defaultSettings(analysis);
  return Object.keys(base.steps).every(id => settings.steps[id] === base.steps[id])
    && Object.keys(base.adjust).every(id => Math.abs(settings.adjust[id] - base.adjust[id]) < 1e-9);
}
export const hasFraming = settings => Boolean(settings?.crop || settings?.blurs?.length || settings?.heals?.length || settings?.lights?.length);
export const isDefaultSettings = (settings, analysis) => !hasFraming(settings) && isAutomatic(settings, analysis);

// O que é de cada foto e não vem do automático nem de outra foto.
const framingOf = settings => ({ crop: settings.crop || null, blurs: settings.blurs || [], heals: settings.heals || [], lights: settings.lights || [] });
// "Voltar ao automático": o corte, as áreas borradas e os retoques ficam (uma placa borrada não pode reaparecer sem querer).
export const resetToAutomatic = (settings, analysis) => ({ ...defaultSettings(analysis), ...framingOf(settings) });

// Ajustes e análise que vieram de fora (guardados no navegador): só os campos conhecidos, dentro dos limites.
const finite = value => typeof value === 'number' && Number.isFinite(value);

export function sanitizeAnalysis(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const numbers = ['blackPoint', 'whitePoint', 'gamma', 'highlightRecovery', 'shadowLift', 'rotation', 'brightness', 'hotRatio'];
  if (!numbers.every(key => finite(value[key])) || !Array.isArray(value.gains) || value.gains.length !== 3 || !value.gains.every(finite)) return null;
  if (!(value.whitePoint > value.blackPoint)) return null;
  return {
    blackPoint: clamp(value.blackPoint, 0, 0.1), whitePoint: clamp(value.whitePoint, 0.55, 1), gamma: clamp(value.gamma, 0.42, 1.15),
    gains: value.gains.map(gain => clamp(gain, 0.7, 1.45)), highlightRecovery: clamp(value.highlightRecovery, 0, 0.7),
    shadowLift: clamp(value.shadowLift, 0, 0.35), rotation: clamp(value.rotation, -10, 10), brightness: clamp(value.brightness, 0, 1),
    hotRatio: clamp(value.hotRatio, 0, 1), skyFound: value.skyFound === true,
    // Versão 1 (a primeira) não tinha estes campos: a foto é analisada de novo quando for usada.
    version: Number.isInteger(value.version) && value.version > 0 ? Math.min(value.version, 1000) : 1,
    cast: finite(value.cast) ? clamp(value.cast, 0, 2) : 0,
    vibrance: finite(value.vibrance) ? clamp(value.vibrance, 0, 0.5) : DEFAULT_ADJUSTMENTS.vib,
    clarity: finite(value.clarity) ? clamp(value.clarity, 0, 1) : DEFAULT_ADJUSTMENTS.clar,
    keystone: finite(value.keystone) ? clamp(value.keystone, -1, 1) : 0,
    keystoneRotation: finite(value.keystoneRotation) ? clamp(value.keystoneRotation, -10, 10) : 0,
    // Opcionais: formato (da miniatura) e lado maior da foto original (da pasta do Drive), para a saúde da foto.
    aspect: finite(value.aspect) && value.aspect > 0 ? clamp(value.aspect, 0.2, 5) : null,
    longSide: finite(value.longSide) && value.longSide >= 1 ? Math.min(100000, Math.round(value.longSide)) : null,
  };
}

export function sanitizeSettings(value, analysis) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const base = defaultSettings(analysis);
  const steps = Object.fromEntries(Object.keys(base.steps).map(id => [id, typeof value.steps?.[id] === 'boolean' ? value.steps[id] : base.steps[id]]));
  if (!analysis?.skyFound) steps.sky = false;
  const adjust = Object.fromEntries(ADJUSTMENTS.map(item => [item.id, finite(value.adjust?.[item.id]) ? clamp(value.adjust[item.id], item.min, item.max) : base.adjust[item.id]]));
  return { steps, adjust, crop: sanitizeCrop(value.crop), blurs: sanitizeBlurs(value.blurs), heals: sanitizeHeals(value.heals), lights: sanitizeLights(value.lights) };
}

// "Usar nas outras fotos": vai o que a pessoa mudou em relação ao automático (+0,3 EV continua +0,3 EV), somado
// ao automático de cada foto, que tem a própria vibração e definição. Cada foto continua com a própria inclinação,
// a perspectiva, o corte, as áreas borradas, os retoques e o céu como estavam (o céu azul de uma fachada não pinta o teto das
// fotos internas).
export function copySettings(source, sourceAnalysis, target, analysis) {
  const sourceBase = defaultSettings(sourceAnalysis);
  const base = defaultSettings(analysis);
  const steps = { ...source.steps, sky: target.steps.sky && Boolean(analysis?.skyFound), persp: target.steps.persp };
  const adjust = Object.fromEntries(ADJUSTMENTS.map(item => {
    const value = base.adjust[item.id] + (source.adjust[item.id] - sourceBase.adjust[item.id]);
    return [item.id, Math.round(clamp(value, item.min, item.max) * 1e6) / 1e6];
  }));
  return {
    steps, adjust: { ...adjust, rot: autoRotation(steps, analysis), persp: target.adjust.persp, skyAmt: target.adjust.skyAmt },
    ...framingOf(target),
  };
}

// O que a análise encontrou, para mostrar nas miniaturas e no painel.
export const PHOTO_ISSUES = Object.freeze({
  dark: { label: 'escura', color: 'bg-indigo-500' },
  windows: { label: 'janelas estouradas', color: 'bg-amber-400' },
  color: { label: 'cor desequilibrada', color: 'bg-rose-500' },
  tilt: { label: 'inclinada', color: 'bg-sky-500' },
});

export function photoIssues(analysis) {
  if (!analysis) return [];
  const issues = [];
  if (analysis.brightness < 0.38) issues.push({ id: 'dark', label: PHOTO_ISSUES.dark.label });
  if (analysis.hotRatio > 0.03) issues.push({ id: 'windows', label: PHOTO_ISSUES.windows.label });
  if (Math.max(...analysis.gains) - Math.min(...analysis.gains) > 0.07) issues.push({ id: 'color', label: PHOTO_ISSUES.color.label });
  if (analysis.rotation) issues.push({ id: 'tilt', label: `${PHOTO_ISSUES.tilt.label} ${decimal(Math.abs(analysis.rotation), 1)}°` });
  return issues;
}

// ===== Saúde das fotos =====
// O realce resolve foto um pouco escura, janela estourada, cor e inclinação. O que ele não resolve pede foto nova:
// resolução baixa (foto mandada pelo WhatsApp perde qualidade), muito escura ou com boa parte estourada de luz.
// Foto em pé não é problema: nas redes sociais ela fica melhor assim.
export const MIN_LONG_SIDE = 1024;
export const MIN_LISTING_PHOTOS = 8;
const VERY_DARK = 0.2;
const VERY_BLOWN = 0.2;

export const REDO_REASONS = Object.freeze({
  lowres: { label: 'resolução baixa', hint: `Menos de ${MIN_LONG_SIDE} px no lado maior: fica borrada em tela cheia. Foto repassada pelo WhatsApp perde qualidade: peça a original, ou que seja enviada como documento.` },
  verydark: { label: 'muito escura', hint: 'Clarear demais deixa a foto granulada. Refaça com as luzes acesas e as janelas abertas.' },
  blown: { label: 'muito estourada', hint: 'Boa parte da foto ficou branca de luz e não dá para recuperar. Refaça fora do contraluz.' },
});

// { grade: 'ok' | 'fix' (o realce resolve) | 'redo' (melhor refazer), redo: [motivos], fix: [problemas] }
export function photoHealth(analysis) {
  if (!analysis) return null;
  const redo = [];
  if (analysis.longSide && analysis.longSide < MIN_LONG_SIDE) redo.push('lowres');
  if (analysis.brightness < VERY_DARK) redo.push('verydark');
  if (analysis.hotRatio > VERY_BLOWN) redo.push('blown');
  const fix = photoIssues(analysis).map(issue => issue.id)
    .filter(id => !(id === 'dark' && redo.includes('verydark')) && !(id === 'windows' && redo.includes('blown')));
  return { grade: redo.length ? 'redo' : fix.length ? 'fix' : 'ok', redo, fix };
}

// Resumo das fotos de um imóvel. analyses: a análise de cada foto da pasta (null = ainda não verificada).
export function photoHealthSummary(analyses) {
  const summary = { total: analyses.length, checked: 0, ok: 0, fix: 0, redo: 0, reasons: {}, fewPhotos: analyses.length > 0 && analyses.length < MIN_LISTING_PHOTOS };
  analyses.forEach(analysis => {
    const health = photoHealth(analysis);
    if (!health) return;
    summary.checked += 1;
    summary[health.grade] += 1;
    health.redo.forEach(reason => { summary.reasons[reason] = (summary.reasons[reason] || 0) + 1; });
  });
  return summary;
}

// "2 com resolução baixa, 1 muito escura"
const REASON_COUNTS = {
  lowres: () => 'com resolução baixa',
  verydark: n => (n === 1 ? 'muito escura' : 'muito escuras'),
  blown: n => (n === 1 ? 'muito estourada' : 'muito estouradas'),
};
export function redoReasonsText(reasons) {
  return Object.keys(REDO_REASONS).filter(id => reasons[id]).map(id => `${reasons[id]} ${REASON_COUNTS[id](reasons[id])}`).join(', ');
}

// ===== Nomes dos arquivos =====
// Número na ordem da pasta (os portais sobem nessa ordem) e o nome original, sem acentos: "AP-123 - 03 - sala.jpg".
const withoutExtension = name => String(name || '').replace(/\.[a-z0-9]{2,5}$/i, '');

// Sem index (foto fora do anúncio), sai sem número. Com o cômodo marcado no editor, ele entra no lugar do nome original.
export function enhancedPhotoName({ index = null, name, code = '', room = '' }) {
  const number = Number.isInteger(index) ? String(index + 1).padStart(2, '0') : '';
  return `${[code ? safeFileName(code) : '', number, safeFileName(room || withoutExtension(name), 'foto')].filter(Boolean).join(' - ')}.jpg`;
}

// O .zip diz como as fotos saíram: com marca d'água, originais (sem edição) ou editadas.
export const enhancedZipName = (property, { watermark = false, original = false } = {}) => `${safeFileName([property?.code, property?.title].filter(Boolean).join(' - '), 'Fotos')} - ${watermark ? "fotos com marca d'água" : original ? 'fotos originais' : 'fotos editadas'}.zip`;
