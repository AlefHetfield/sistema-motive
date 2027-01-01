// O Editor de PDF com documentos de verdade, feitos aqui: o que entra, o que sai e o limite de tamanho.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { jsPDF } from 'jspdf';
import * as pdfLib from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildPdf, jpegOrientation } from '../src/utils/pdfBuild.js';
import { sheetsOf } from '../src/utils/pdfDesk.js';
import { kindOf, openSource } from '../src/utils/pdfSource.js';

const root = fileURLToPath(new URL('.', createRequire(import.meta.url).resolve('pdfjs-dist/package.json').replace(/^(\w:)?/, match => (match ? `file:///${match}` : 'file://')))).replaceAll('\\', '/');
const engine = {
  pdfjs: async () => ({ getDocument: pdfjs.getDocument, options: { standardFontDataUrl: `${root}standard_fonts/`, wasmUrl: `${root}wasm/`, verbosity: 0 } }),
  pdfLib: async () => pdfLib,
  canvas: createCanvas,
  decode: async file => { const image = await loadImage(Buffer.from(await file.arrayBuffer())); return { image, width: image.width, height: image.height }; },
  jpeg: async (canvas, quality) => new Uint8Array(await canvas.encode('jpeg', Math.round(quality * 100))),
};
const MB = 1024 * 1024;
const asFile = (bytes, name, type = 'application/pdf') => new File([bytes], name, { type });
const open = (file, askPassword = async () => null) => openSource(file, { engine, askPassword });
const build = async (sources, { pages = sources.flatMap(sheetsOf), ...options } = {}) => {
  const result = await buildPdf(pages, Object.fromEntries(sources.map(source => [source.id, source])), { engine, ...options });
  return { ...result, pdf: await pdfjs.getDocument({ data: result.bytes.slice(), verbosity: 0, ...(await engine.pdfjs()).options }).promise };
};
const textOf = async (pdf, number) => (await (await pdf.getPage(number)).getTextContent()).items.map(item => item.str).join('');

async function textPdf(words, { image } = {}) {
  const pdf = await pdfLib.PDFDocument.create();
  const font = await pdf.embedFont(pdfLib.StandardFonts.Helvetica);
  for (const word of words) {
    const page = pdf.addPage([595, 842]);
    page.drawText(word, { x: 60, y: 760, size: 24, font });
    if (image) page.drawImage(await pdf.embedJpg(image), { x: 0, y: 0, width: 595, height: 700 });
  }
  return asFile(await pdf.save(), 'Extrato.pdf');
}
// Foto com muito detalhe, para pesar como a de um celular.
function photo(width, height, quality = 92) {
  const canvas = createCanvas(width, height), context = canvas.getContext('2d');
  const pixels = context.createImageData(width, height);
  let seed = 7;
  for (let at = 0; at < pixels.data.length; at += 4) { seed = (seed * 16807) % 2147483647; const gray = 120 + (seed % 90); pixels.data.set([gray, gray, gray - 20, 255], at); }
  context.putImageData(pixels, 0, 0);
  context.fillStyle = '#d00';
  context.fillRect(0, 0, width / 2, height / 10);
  return canvas.encodeSync('jpeg', quality);
}
const withOrientation = (jpeg, value) => {
  const exif = Buffer.from([0xFF, 0xE1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4D, 0x4D, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, value, 0, 0, 0, 0, 0, 0]);
  return Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]);
};
const locked = (owner = false) => {
  const pdf = new jsPDF({ encryption: { userPassword: owner ? '' : '123', ownerPassword: 'dono', userPermissions: ['print'] } });
  pdf.text('Holerite', 20, 30);
  return asFile(new Uint8Array(pdf.output('arraybuffer')), 'Holerite.pdf');
};

test('junta na ordem da mesa, gira e mantém o texto como texto', async () => {
  const source = await open(await textPdf(['um', 'dois', 'tres']));
  const [one, two, three] = sheetsOf(source);
  const { pdf, asImage, reduced, fits } = await build([source], { pages: [three, { ...one, turn: 1 }, { ...two, turn: -1 }], title: 'Processo' });
  assert.deepEqual([await textOf(pdf, 1), await textOf(pdf, 2), await textOf(pdf, 3)], ['tres', 'um', 'dois']);
  assert.deepEqual([(await pdf.getPage(1)).rotate, (await pdf.getPage(2)).rotate, (await pdf.getPage(3)).rotate], [0, 90, 270]);
  assert.deepEqual([asImage, reduced, fits], [0, 0, true]);
  assert.equal((await pdf.getMetadata()).info.Title, 'Processo');
});

test('a folha que já vinha girada no PDF continua certa e gira a partir dali', async () => {
  const pdf = await pdfLib.PDFDocument.create();
  pdf.addPage([595, 842]).setRotation(pdfLib.degrees(90));
  const source = await open(asFile(await pdf.save(), 'Deitado.pdf'));
  assert.deepEqual(source.sizes, [{ width: 842, height: 595 }]);
  const [page] = sheetsOf(source);
  assert.equal((await (await build([source], { pages: [{ ...page, turn: 1 }] })).pdf.getPage(1)).rotate, 180);
});

test('as fontes do documento não se repetem em cada página', async () => {
  const pdf = new jsPDF();
  for (let page = 0; page < 20; page += 1) { if (page) pdf.addPage(); pdf.text(`Linha ${page}`, 20, 30); }
  const bytes = new Uint8Array(pdf.output('arraybuffer'));
  const source = await open(asFile(bytes, 'Longo.pdf'));
  assert.ok((await build([source])).bytes.length < bytes.length * 1.2);
});

test('foto em pé entra com a qualidade que veio; a deitada pelo celular é endireitada', async () => {
  const jpeg = photo(600, 800);
  assert.deepEqual([jpegOrientation(jpeg), jpegOrientation(withOrientation(jpeg, 6)), jpegOrientation(new Uint8Array(3))], [1, 6, 1]);
  const upright = await open(asFile(jpeg, 'RG.jpg', 'image/jpeg'));
  const { bytes, pdf } = await build([upright]);
  assert.ok(Buffer.from(bytes).includes(jpeg.subarray(200, 1200)), 'os bytes da foto são os mesmos');
  assert.deepEqual((await pdf.getPage(1)).getViewport({ scale: 1 }).width.toFixed(0), '595');
  const turned = withOrientation(jpeg, 6);
  const source = await open(asFile(turned, 'CNH.jpg', 'image/jpeg'));
  assert.ok(!Buffer.from((await build([source])).bytes).includes(jpeg.subarray(200, 1200)), 'a foto é desenhada de novo, em pé');
});

test('PDF com senha: pede de novo se estiver errada, sai como imagem e sem senha', async () => {
  const asked = [], answers = ['errada', '123'];
  const source = await open(locked(), async question => { asked.push(question.wrong); return answers.shift(); });
  assert.deepEqual(asked, [false, true]);
  const { pdf, asImage } = await build([source]);
  assert.deepEqual([pdf.numPages, asImage, await textOf(pdf, 1)], [1, 1, '']);
  assert.equal(await open(locked(), async () => null), null, 'quem não sabe a senha pula o arquivo');
});

test('PDF protegido contra cópia, sem senha para abrir, também entra', async () => {
  const source = await open(locked(true), async () => assert.fail('não pede senha'));
  const { pdf, asImage } = await build([source]);
  assert.deepEqual([pdf.numPages, asImage], [1, 1]);
});

test('o limite tira nitidez só das páginas pesadas', async () => {
  const text = await open(await textPdf(['contrato']));
  const heavy = await open(asFile(photo(2400, 3200), 'Foto.jpg', 'image/jpeg'));
  const free = await build([text, heavy]);
  assert.ok(free.bytes.length > 2 * MB, `a foto pesa ${free.bytes.length}`);
  const { bytes, pdf, reduced, fits } = await build([text, heavy], { limit: 2 * MB });
  assert.ok(bytes.length <= 2 * MB, `ficou com ${bytes.length}`);
  assert.deepEqual([reduced, fits, await textOf(pdf, 1)], [1, true, 'contrato']);
  const same = await build([text], { limit: 2 * MB });
  assert.equal(same.reduced, 0, 'quem já cabe não muda');
});

test('página de PDF digitalizada também fica mais leve, e quem não cabe avisa', async () => {
  const scan = await open(await textPdf(['a', 'b'], { image: photo(2000, 2600) }));
  const { reduced, fits, bytes } = await build([scan], { limit: 2 * MB });
  assert.deepEqual([reduced, fits], [2, true]);
  assert.ok(bytes.length <= 2 * MB);
  const tiny = await build([scan], { limit: 40 * 1024 });
  assert.equal(tiny.fits, false);
  assert.ok(tiny.bytes.length < bytes.length, 'mesmo assim, sai no menor ajuste');
});

test('o que não dá para abrir é recusado com uma frase que ajuda', async () => {
  const refused = (file, pattern) => assert.rejects(open(file), error => error.friendly && pattern.test(error.message));
  await refused(asFile('x', 'contrato.docx', ''), /Salve como PDF no Word/);
  await refused(asFile('x', 'musica.mp3', 'audio/mpeg'), /Só entram PDF e fotos/);
  await refused(asFile('não é um pdf', 'falso.pdf'), /com defeito/);
  await refused(asFile('', 'vazio.pdf'), /vazio/);
  await refused(asFile('x', 'IMG_1.HEIC', ''), /HEIC/);
  assert.deepEqual([kindOf({ name: 'A.PDF', type: '' }), kindOf({ name: 'a.jpeg', type: '' })], ['pdf', 'image']);
});
