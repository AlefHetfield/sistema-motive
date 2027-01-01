// Gera o PDF de um arquivo da mesa. Páginas de PDF são copiadas como são; fotos e páginas protegidas entram como imagem.
import { quarterTurns } from './pdfDesk.js';

const PLAIN = { dpi: 200, quality: 0.88 };
const PHOTO = { dpi: 300, quality: 0.92 };
// Do mais nítido ao mais leve. Abaixo do último, documento fica ilegível.
const LEVELS = [{ dpi: 250, quality: 0.86 }, { dpi: 200, quality: 0.8 }, { dpi: 150, quality: 0.72 }, { dpi: 120, quality: 0.62 }, { dpi: 100, quality: 0.52 }, { dpi: 88, quality: 0.45 }];
const weightOf = level => level.dpi ** 2 * level.quality;

/** A rotação que o celular gravou na foto (1 a 8); 1 quando não há. */
export function jpegOrientation(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 4 || view.getUint16(0) !== 0xFFD8) return 1;
  for (let at = 2; at + 10 < bytes.length && view.getUint8(at) === 0xFF;) {
    const marker = view.getUint16(at), length = view.getUint16(at + 2);
    if (marker === 0xFFDA) break;
    if (marker === 0xFFE1 && view.getUint32(at + 4) === 0x45786966) {
      const start = at + 10, end = Math.min(bytes.length, at + 2 + length), little = view.getUint16(start) === 0x4949;
      const list = start + view.getUint32(start + 4, little);
      if (list + 2 > end) return 1;
      for (let index = 0, entries = view.getUint16(list, little); index < entries; index += 1) {
        const entry = list + 2 + index * 12;
        if (entry + 12 > end) return 1;
        if (view.getUint16(entry, little) === 0x0112) { const value = view.getUint16(entry + 8, little); return value >= 1 && value <= 8 ? value : 1; }
      }
      return 1;
    }
    at += 2 + length;
  }
  return 1;
}

/** Uma folha desenhada: { bytes, sheet, box } em JPEG. */
async function drawn(page, source, level, engine) {
  const sheet = source.sizes[page.number - 1];
  const box = source.box || { x: 0, y: 0, width: sheet.width, height: sheet.height };
  const width = Math.round(box.width / 72 * level.dpi);
  const canvas = source.kind === 'image' ? await source.picture(width) : await source.render(page.number, width, { print: true });
  const bytes = await engine.jpeg(canvas, level.quality);
  canvas.width = 0; // o Safari demora a devolver a memória dos canvas
  return { bytes, sheet, box };
}

/** A foto com a qualidade que veio, ou null se ela precisa ser desenhada de novo para ficar em pé. */
async function photoAsIs(source) {
  const bytes = new Uint8Array(await source.file.arrayBuffer());
  const jpeg = bytes[0] === 0xFF && bytes[1] === 0xD8;
  return jpeg && jpegOrientation(bytes) === 1 ? { bytes, sheet: source.sizes[0], box: source.box } : null;
}

/**
 * Gera o PDF. `limit`, em bytes: o arquivo perde só a nitidez necessária para caber (0 não mexe em nada).
 * Devolve { bytes, asImage (páginas protegidas que viraram imagem), reduced (páginas que perderam nitidez), fits }.
 */
export async function buildPdf(pages, sources, { engine, title = '', limit = 0, onProgress } = {}) {
  const { PDFDocument, degrees } = await engine.pdfLib();
  const originals = new Map();
  const original = source => {
    if (!originals.has(source.id)) originals.set(source.id, source.locked ? Promise.resolve(null) : source.file.arrayBuffer().then(bytes => PDFDocument.load(bytes, { updateMetadata: false })).catch(() => null));
    return originals.get(source.id);
  };
  const assemble = async parts => {
    const output = await PDFDocument.create();
    if (title) output.setTitle(title);
    // As páginas do mesmo documento vão juntas: uma a uma, as fontes se repetiriam em cada página.
    const copies = new Map();
    for (const source of new Set(pages.map(page => sources[page.source]))) {
      const wanted = pages.filter((page, index) => page.source === source.id && !parts[index]);
      if (!wanted.length) continue;
      const copied = await output.copyPages(await original(source), wanted.map(page => page.number - 1));
      wanted.forEach((page, index) => copies.set(page.id, copied[index]));
    }
    for (const [index, page] of pages.entries()) {
      const part = parts[index];
      let sheet = copies.get(page.id);
      if (part) {
        sheet = output.addPage([part.sheet.width, part.sheet.height]);
        sheet.drawImage(await output.embedJpg(part.bytes), part.box);
      } else output.addPage(sheet);
      sheet.setRotation(degrees((sheet.getRotation().angle + quarterTurns(page.turn) * 90) % 360));
    }
    return output.save();
  };

  // ===== Com a qualidade que veio =====
  const total = pages.length;
  let asImage = 0;
  const plain = [];
  for (const [index, page] of pages.entries()) {
    onProgress?.(index, total);
    const source = sources[page.source];
    if (source.kind === 'image') plain.push(await photoAsIs(source) || await drawn(page, source, PHOTO, engine));
    else if (await original(source)) plain.push(null);
    else { asImage += 1; plain.push(await drawn(page, source, PLAIN, engine)); }
  }
  let bytes = await assemble(plain);
  if (!limit || bytes.length <= limit) return { bytes, asImage, reduced: 0, fits: true };

  // ===== Para caber no limite =====
  const weights = [];
  for (const [index, page] of pages.entries()) {
    if (plain[index]) { weights.push(plain[index].bytes.length); continue; }
    const alone = await PDFDocument.create();
    alone.addPage((await alone.copyPages(await original(sources[page.source]), [page.number - 1]))[0]);
    weights.push((await alone.save()).length);
  }
  let reduced = 0;
  for (let at = limit / bytes.length > 0.6 ? 0 : 1; at < LEVELS.length;) {
    const level = LEVELS[at];
    const parts = [];
    reduced = 0;
    for (const [index, page] of pages.entries()) {
      onProgress?.(index, total);
      const lighter = await drawn(page, sources[page.source], level, engine);
      // Página leve (só texto) fica maior como imagem: continua como é.
      const worth = lighter.bytes.length < weights[index] * 0.95;
      if (worth) reduced += 1;
      parts.push(worth ? lighter : plain[index]);
    }
    bytes = await assemble(parts);
    if (bytes.length <= limit) return { bytes, asImage, reduced, fits: true };
    // Pula os ajustes que, pela conta, ainda não caberiam.
    const need = limit / bytes.length * weightOf(level);
    const next = LEVELS.findIndex((item, index) => index > at && weightOf(item) <= need);
    at = at === LEVELS.length - 1 ? LEVELS.length : next === -1 ? LEVELS.length - 1 : next;
  }
  return { bytes, asImage, reduced, fits: false };
}
