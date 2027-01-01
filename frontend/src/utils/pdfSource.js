// Abre os documentos do Editor de PDF e desenha as páginas. `engine` é o navegador (pdfEngine.js); os testes usam outro.
import { placeImage } from './pdfDesk.js';

const IMAGE = /\.(jpe?g|png|webp|gif|bmp|avif|hei[cf])$/i;
const fail = message => Object.assign(new Error(message), { friendly: true });

export const kindOf = file => (file.type === 'application/pdf' || /\.pdf$/i.test(file.name) ? 'pdf' : file.type.startsWith('image/') || IMAGE.test(file.name) ? 'image' : '');

let count = 0;
const base = (file, kind) => { count += 1; return { id: `source${count}`, kind, name: file.name, size: file.size, file, locked: false, signed: false }; };

async function openPdf(file, { engine, askPassword }) {
  const pdfjs = await engine.pdfjs();
  const task = pdfjs.getDocument({ ...pdfjs.options, data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
  const source = base(file, 'pdf');
  let skipped = false;
  task.onPassword = (answer, reason) => {
    source.locked = true;
    askPassword({ name: file.name, wrong: reason === 2 }).then(password => {
      if (password === null) { skipped = true; task.destroy(); } else answer(password);
    });
  };
  let pdf;
  try { pdf = await task.promise; } catch {
    if (skipped) return null;
    throw fail('Este PDF está com defeito ou não é um PDF.');
  }
  source.sizes = await Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
    const { width, height } = (await pdf.getPage(index + 1)).getViewport({ scale: 1 });
    return { width, height };
  }));
  source.signed = Boolean((await pdf.getMetadata().catch(() => null))?.info?.IsSignaturesPresent);
  source.render = async (number, width, { print = false } = {}) => {
    const page = await pdf.getPage(number);
    const viewport = page.getViewport({ scale: width / source.sizes[number - 1].width });
    const canvas = engine.canvas(Math.round(viewport.width), Math.round(viewport.height));
    // "print" não depende de a aba estar à vista, e a geração continua em segundo plano.
    await page.render({ canvasContext: canvas.getContext('2d'), canvas: null, viewport, intent: print ? 'print' : 'display' }).promise;
    page.cleanup();
    return canvas;
  };
  source.close = () => { task.destroy(); };
  return source;
}

async function openImage(file, { engine }) {
  const source = base(file, 'image');
  let picture;
  try {
    picture = await engine.decode(file);
    if (!picture.width || !picture.height) throw new Error('imagem vazia');
  } catch {
    throw fail(/hei[cf]/i.test(`${file.type} ${file.name}`) ? 'Foto HEIC do iPhone não abre neste navegador. Mande como JPG, ou adicione direto pelo iPhone.' : 'Esta imagem não abriu. Use JPG, PNG ou WebP.');
  }
  const pixels = { width: picture.width, height: picture.height };
  picture.close?.();
  const { sheet, box } = placeImage(pixels.width, pixels.height);
  Object.assign(source, { sizes: [sheet], pixels, box });
  /** A foto em pé, com até `width` pixels de largura. */
  source.picture = async width => {
    const image = await engine.decode(file);
    const scale = Math.min(1, width / image.width);
    const canvas = engine.canvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image.image || image, 0, 0, canvas.width, canvas.height);
    image.close?.();
    return canvas;
  };
  source.render = async (_, width) => {
    const scale = width / sheet.width;
    const photo = await source.picture(Math.round(box.width * scale));
    const canvas = engine.canvas(Math.round(width), Math.round(sheet.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(photo, box.x * scale, box.y * scale, box.width * scale, box.height * scale);
    return canvas;
  };
  source.close = () => {};
  return source;
}

/**
 * Abre um PDF ou uma foto. Devolve { id, kind, name, size, file, sizes, locked, signed, render, close }, com uma medida por página,
 * em pontos; null se a pessoa pulou a senha. Erros com `friendly` já vêm com a frase para a tela.
 */
export async function openSource(file, options) {
  const kind = kindOf(file);
  if (!kind) throw fail(/\.(docx?|odt|xlsx?|pptx?)$/i.test(file.name) ? 'Salve como PDF no Word ou no Excel e adicione de novo.' : 'Só entram PDF e fotos (JPG, PNG ou WebP).');
  if (!file.size) throw fail('O arquivo está vazio.');
  return kind === 'pdf' ? openPdf(file, options) : openImage(file, options);
}
