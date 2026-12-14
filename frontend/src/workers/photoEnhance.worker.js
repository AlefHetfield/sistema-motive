// Trabalho pesado do editor de fotos, fora da tela principal: abrir as fotos, analisar, gerar a prévia do
// resultado e exportar em JPG (com a marca d'água, se pedida). As contas sobre os pixels ficam em utils/photoEnhance.js.
// Mensagens: { id, type, payload } → { id, ok, result } ou { id, ok: false, error, code }.
import { ANALYSIS_SIZE, SKY_MASK_SIZE, analyzePixels, defaultSettings, downscalePixels, enhancePixels, fitSize, rotationFill, skyMaskPixels } from '../utils/photoEnhance.js';
import { watermarkRect } from '../utils/watermark.js';

const PREVIEW_SIZE = 1600;
const THUMB_SIZE = 320;
const KEEP_PREVIEWS = 3; // prévias abertas guardadas (cada uma tem uns 8 MB)
const previews = new Map();
const logos = new Map(); // logo da marca d'água, aberto uma vez por endereço

const failure = (message, code) => Object.assign(new Error(message), { code });
const context2d = canvas => canvas.getContext('2d', { willReadFrequently: true });

// A orientação do celular (EXIF) já vem aplicada. Navegadores antigos não conhecem a opção: tenta sem ela.
async function decode(blob) {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    try {
      return await createImageBitmap(blob);
    } catch {
      throw failure('O navegador não conseguiu abrir esta foto. Use JPG, PNG ou WebP (fotos HEIC do iPhone: exporte como JPG).', 'unsupported');
    }
  }
}

function scaledCanvas(source, maxSide) {
  const { width, height } = fitSize(source.width, source.height, maxSide);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, width, height);
  return canvas;
}

function renderCanvas(source, analysis, settings) {
  const { width, height } = source;
  const canvas = new OffscreenCanvas(width, height);
  const context = context2d(canvas);
  context.imageSmoothingQuality = 'high';
  const degrees = settings.adjust.rot || 0;
  if (degrees) {
    const scale = rotationFill(width, height, degrees);
    context.translate(width / 2, height / 2);
    context.rotate((degrees * Math.PI) / 180);
    context.scale(scale, scale);
    context.drawImage(source, -width / 2, -height / 2);
    context.setTransform(1, 0, 0, 1, 0, 0);
  } else {
    context.drawImage(source, 0, 0);
  }
  const image = context.getImageData(0, 0, width, height);
  const sky = settings.steps.sky && analysis.skyFound ? skyMaskPixels(downscalePixels(image, SKY_MASK_SIZE)) : null;
  enhancePixels(image, analysis, settings, sky);
  context.putImageData(image, 0, 0);
  return canvas;
}

function openLogo(url) {
  if (!logos.has(url)) {
    const request = fetch(url)
      .then(response => {
        if (!response.ok) throw new Error();
        return response.blob();
      })
      .then(blob => createImageBitmap(blob))
      .catch(() => {
        logos.delete(url);
        throw failure("Não foi possível carregar o logo da marca d'água. Tente novamente.", 'watermark');
      });
    logos.set(url, request);
  }
  return logos.get(url);
}

// O logo vai por cima da foto já tratada, com a opacidade escolhida.
async function stampWatermark(canvas, watermark) {
  const logo = await openLogo(watermark.url);
  const { x, y, width, height } = watermarkRect(canvas.width, canvas.height, logo.width, logo.height, watermark);
  const context = canvas.getContext('2d');
  context.save();
  context.globalAlpha = watermark.opacity;
  context.imageSmoothingQuality = 'high';
  context.drawImage(logo, x, y, width, height);
  context.restore();
}

const handlers = {
  async analyze({ blob, thumbnail }) {
    const bitmap = await decode(blob);
    try {
      const small = scaledCanvas(bitmap, ANALYSIS_SIZE);
      const analysis = analyzePixels(context2d(small).getImageData(0, 0, small.width, small.height));
      const thumb = thumbnail ? await scaledCanvas(bitmap, THUMB_SIZE).convertToBlob({ type: 'image/jpeg', quality: 0.82 }) : null;
      return { result: { analysis, thumb, width: bitmap.width, height: bitmap.height } };
    } finally {
      bitmap.close();
    }
  },

  async open({ key, blob }) {
    const bitmap = await decode(blob);
    const preview = scaledCanvas(bitmap, PREVIEW_SIZE);
    const original = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    previews.delete(key);
    previews.set(key, preview);
    while (previews.size > KEEP_PREVIEWS) previews.delete(previews.keys().next().value);
    const before = await createImageBitmap(preview);
    return { result: { before, original }, transfer: [before] };
  },

  render({ key, analysis, settings }) {
    const preview = previews.get(key);
    if (!preview) throw failure('A prévia desta foto foi fechada.', 'closed');
    const after = renderCanvas(preview, analysis, settings).transferToImageBitmap();
    return { result: { after }, transfer: [after] };
  },

  // Sem `analysis`, a foto é analisada aqui; sem `settings`, vai a correção automática (é o caso da capa de post).
  // original: sai sem nenhuma edição, só no tamanho pedido. watermark: { url, position, size, opacity } para sair
  // com a marca d'água.
  async export({ blob, analysis, settings, maxSide, quality, watermark = null, original = false }) {
    const bitmap = await decode(blob);
    let used = original ? null : analysis;
    if (!used && !original) {
      const small = scaledCanvas(bitmap, ANALYSIS_SIZE);
      used = analyzePixels(context2d(small).getImageData(0, 0, small.width, small.height));
    }
    const source = scaledCanvas(bitmap, maxSide);
    bitmap.close();
    const output = original ? source : renderCanvas(source, used, settings || defaultSettings(used));
    if (watermark) await stampWatermark(output, watermark);
    const jpeg = await output.convertToBlob({ type: 'image/jpeg', quality });
    return { result: { blob: jpeg, width: output.width, height: output.height, analysis: used } };
  },

  close({ key }) {
    previews.delete(key);
    return { result: null };
  },
};

self.onmessage = async ({ data: { id, type, payload } }) => {
  try {
    const handler = handlers[type];
    if (!handler) throw failure(`Pedido desconhecido: ${type}`, 'unknown');
    const { result, transfer = [] } = await handler(payload);
    self.postMessage({ id, ok: true, result }, transfer);
  } catch (error) {
    self.postMessage({ id, ok: false, error: error?.message || 'Não foi possível tratar a foto.', code: error?.code || 'failed' });
  }
};
