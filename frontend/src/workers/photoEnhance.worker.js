// Trabalho pesado do editor de fotos, fora da tela principal: abrir as fotos, analisar, gerar a prévia do
// resultado e exportar em JPG (com a marca d'água, se pedida). As contas sobre os pixels ficam em utils/photoEnhance.js.
// Mensagens: { id, type, payload } → { id, ok, result } ou { id, ok: false, error, code }.
import { ANALYSIS_SIZE, SKY_MASK_SIZE, analyzePixels, defaultSettings, downscalePixels, enhancePixels, fitSize, skyMaskPixels } from '../utils/photoEnhance.js';
import { blurPixels, blurRect, cropRect, geometryMatrix, renderSourceSide, rotationFill, warpPixels } from '../utils/photoGeometry.js';
import { photoSignature } from '../utils/photoDesk.js';
import { findHealSource, healBounds, healPhoto, lightBounds, lightPhoto } from '../utils/photoRetouch.js';
import { watermarkRect } from '../utils/watermark.js';

const PREVIEW_SIZE = 1600;
const THUMB_SIZE = 400; // o mesmo da miniatura do Drive
const HEAL_SEARCH_SIZE = 640; // foto em que se procura de onde copiar para apagar um objeto
const KEEP_PREVIEWS = 3; // prévias abertas guardadas (cada uma tem uns 8 MB)
const previews = new Map();
let detail = null; // { key, canvas }: a foto aberta em resolução maior, para conferir de perto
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

// As áreas borradas entram antes de tudo, numa cópia: o que vem depois já não tem como mostrar o que havia ali.
function withBlurs(source, blurs) {
  if (!blurs?.length) return source;
  const canvas = new OffscreenCanvas(source.width, source.height);
  const context = context2d(canvas);
  context.drawImage(source, 0, 0);
  blurs.forEach(box => {
    const { x, y, width, height } = blurRect(source.width, source.height, box);
    context.putImageData(blurPixels(context.getImageData(x, y, width, height), [{ x: 0, y: 0, w: 1, h: 1 }]), x, y);
  });
  return canvas;
}

// Apagar e clarear um canto, depois do borrado: o que está escondido não tem como ser copiado para outro lugar. `photo` só
// é copiada se ainda não foi.
function withRetouch(photo, settings) {
  const blurred = withBlurs(photo, settings.blurs);
  const { heals = [], lights = [] } = settings;
  if (!heals.length && !lights.length) return blurred;
  const { width: W, height: H } = photo;
  const canvas = blurred === photo ? new OffscreenCanvas(W, H) : blurred;
  const context = context2d(canvas);
  if (blurred === photo) context.drawImage(photo, 0, 0);
  const change = ({ x, y, width, height }, apply) => context.putImageData(apply(context.getImageData(x, y, width, height), { x, y, W, H }), x, y);
  heals.forEach(heal => change(healBounds(W, H, heal), (pixels, region) => healPhoto(pixels, [heal], region)));
  lights.forEach(light => change(lightBounds(W, H, light), (pixels, region) => lightPhoto(pixels, [light], region)));
  return canvas;
}

function cropCanvas(canvas, crop) {
  if (!crop) return canvas;
  const { x, y, width, height } = cropRect(canvas.width, canvas.height, crop);
  const output = new OffscreenCanvas(width, height);
  output.getContext('2d').drawImage(canvas, x, y, width, height, 0, 0, width, height);
  return output;
}

function renderCanvas(photo, analysis, settings) {
  const { width, height } = photo;
  const source = withRetouch(photo, settings);
  const canvas = new OffscreenCanvas(width, height);
  const context = context2d(canvas);
  context.imageSmoothingQuality = 'high';
  const degrees = settings.adjust.rot || 0;
  if (settings.adjust.persp) {
    context.drawImage(source, 0, 0);
    const { data } = warpPixels(context.getImageData(0, 0, width, height), geometryMatrix(width, height, settings.adjust));
    context.putImageData(new ImageData(data, width, height), 0, 0);
  } else if (degrees) {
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
  return cropCanvas(canvas, settings.crop);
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

  // detailSide: abre também em resolução maior (uma foto por vez), para o zoom.
  async open({ key, blob, detailSide = 0 }) {
    if (detailSide) detail = null; // solta a anterior antes de abrir outra
    const bitmap = await decode(blob);
    const preview = scaledCanvas(bitmap, detailSide || PREVIEW_SIZE);
    const original = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    if (detailSide) detail = { key, canvas: preview };
    else {
      previews.delete(key);
      previews.set(key, preview);
      while (previews.size > KEEP_PREVIEWS) previews.delete(previews.keys().next().value);
    }
    const before = await createImageBitmap(preview);
    return { result: { before, original }, transfer: [before] };
  },

  // original: sem realce nem corte, só com as áreas borradas.
  async render({ key, analysis, settings, original = false, detailed = false }) {
    const preview = detailed ? (detail?.key === key ? detail.canvas : null) : previews.get(key);
    if (!preview) throw failure('A prévia desta foto foi fechada.', 'closed');
    const after = await createImageBitmap(original ? withBlurs(preview, settings.blurs) : renderCanvas(preview, analysis, settings));
    return { result: { after }, transfer: [after] };
  },

  // A foto da mesa de luz, a partir da miniatura: o resultado em JPG e o resumo que acha as fotos parecidas.
  async thumb({ blob, analysis, settings, original = false }) {
    const bitmap = await decode(blob);
    const small = scaledCanvas(bitmap, THUMB_SIZE);
    bitmap.close();
    const signature = photoSignature(context2d(small).getImageData(0, 0, small.width, small.height));
    const output = original ? withBlurs(small, settings.blurs) : renderCanvas(small, analysis, settings);
    return { result: { blob: await output.convertToBlob({ type: 'image/jpeg', quality: 0.85 }), signature } };
  },

  // A foto aberta em cada estilo, bem pequena: [settings] → [ImageBitmap].
  async styles({ key, analysis, options, size }) {
    const preview = previews.get(key);
    if (!preview) throw failure('A prévia desta foto foi fechada.', 'closed');
    const small = scaledCanvas(preview, size);
    const pictures = await Promise.all(options.map(settings => createImageBitmap(renderCanvas(small, analysis, settings))));
    return { result: { pictures }, transfer: pictures };
  },

  // De onde copiar para apagar a área `box`, já com o borrado e o que foi apagado antes.
  async healSource({ key, box, settings }) {
    const preview = previews.get(key);
    if (!preview) throw failure('A prévia desta foto foi fechada.', 'closed');
    const small = withRetouch(scaledCanvas(preview, HEAL_SEARCH_SIZE), { blurs: settings.blurs, heals: settings.heals });
    return { result: findHealSource(context2d(small).getImageData(0, 0, small.width, small.height), box) };
  },

  // Sem `analysis`, a foto é analisada aqui; sem `settings`, vai a correção automática (é o caso da capa de post).
  // original: sai sem realce nem corte, só com as áreas borradas, no tamanho pedido. watermark: { url, position, size, opacity } para sair
  // com a marca d'água.
  async export({ blob, analysis, settings, maxSide, quality, watermark = null, original = false }) {
    const bitmap = await decode(blob);
    let used = original ? null : analysis;
    if (!used && !original) {
      const small = scaledCanvas(bitmap, ANALYSIS_SIZE);
      used = analyzePixels(context2d(small).getImageData(0, 0, small.width, small.height));
    }
    const source = scaledCanvas(bitmap, renderSourceSide(bitmap.width, bitmap.height, original ? null : settings?.crop, maxSide));
    bitmap.close();
    const output = original ? withBlurs(source, settings?.blurs) : renderCanvas(source, used, settings || defaultSettings(used));
    if (watermark) await stampWatermark(output, watermark);
    const jpeg = await output.convertToBlob({ type: 'image/jpeg', quality });
    return { result: { blob: jpeg, width: output.width, height: output.height, analysis: used } };
  },

  close({ key }) {
    previews.delete(key);
    if (detail?.key === key) detail = null;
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
