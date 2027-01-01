// As imagens das folhas na tela: desenhadas duas de cada vez, primeiro as que a pessoa está vendo agora, e guardadas.
import { pdfEngine } from './pdfEngine.js';

const AT_ONCE = 2;
const LARGE = 600;
const KEEP_LARGE = 6;
const images = new Map(); // source.id → Map(chave → promessa do endereço)
const waiting = [];
const large = [];
let running = 0;

function next() {
  while (running < AT_ONCE && waiting.length) {
    const work = waiting.pop();
    running += 1;
    work().finally(() => { running -= 1; next(); });
  }
}
const forget = (sourceId, key) => { images.get(sourceId)?.get(key)?.then(url => URL.revokeObjectURL(url), () => {}); images.get(sourceId)?.delete(key); };

/** O endereço da imagem da página, com `width` pixels de largura. */
export function pageImage(source, number, width) {
  if (!images.has(source.id)) images.set(source.id, new Map());
  const known = images.get(source.id), key = `${number}@${width}`;
  if (!known.has(key)) {
    const drawing = new Promise((resolve, reject) => {
      waiting.push(async () => {
        try {
          const canvas = await source.render(number, width);
          resolve(URL.createObjectURL(await pdfEngine.blob(canvas, 0.86)));
          canvas.width = 0;
        } catch (error) { reject(error); }
      });
    });
    known.set(key, drawing);
    drawing.catch(() => known.delete(key));
    if (width > LARGE) { large.push([source.id, key]); while (large.length > KEEP_LARGE) forget(...large.shift()); }
    next();
  }
  return known.get(key);
}
export function releaseImages(sourceId) {
  [...(images.get(sourceId)?.keys() || [])].forEach(key => forget(sourceId, key));
  images.delete(sourceId);
}
