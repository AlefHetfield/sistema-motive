// O que o navegador empresta ao Editor de PDF. As bibliotecas só baixam quando um documento entra.
const files = import.meta.glob(['../../node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}', '../../node_modules/pdfjs-dist/wasm/*.wasm'], { query: '?url', import: 'default', eager: true });
const addressOf = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split('/').at(-1), url]));

// Fontes que o PDF cita sem trazer e o leitor das imagens JPEG 2000, comuns em digitalizações: sem eles, a página sai em branco.
class LocalFiles {
  async fetch({ filename }) {
    const response = await fetch(addressOf[filename]);
    if (!response.ok) throw new Error(`Não foi possível baixar ${filename}.`);
    return new Uint8Array(await response.arrayBuffer());
  }
}

let reader;
const loadReader = async () => {
  // A versão "legacy" funciona também em iPhones e Androids mais antigos.
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.min.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return { getDocument: pdfjs.getDocument, options: { worker: new pdfjs.PDFWorker(), StandardFontDataFactory: LocalFiles, WasmFactory: LocalFiles, useWorkerFetch: false } };
};

export const pdfEngine = {
  pdfjs: () => { reader ??= loadReader().catch(error => { reader = null; throw error; }); return reader; },
  pdfLib: () => import('pdf-lib'),
  canvas: (width, height) => Object.assign(document.createElement('canvas'), { width, height }),
  decode: file => createImageBitmap(file, { imageOrientation: 'from-image' }),
  blob: (canvas, quality) => new Promise((resolve, reject) => { canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('O navegador ficou sem memória para desenhar a página.'))), 'image/jpeg', quality); }),
  jpeg: async (canvas, quality) => new Uint8Array(await (await pdfEngine.blob(canvas, quality)).arrayBuffer()),
};
