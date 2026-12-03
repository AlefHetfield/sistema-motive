// Download das fotos do imóvel: o .zip abre em qualquer descompactador, mantém a ordem e os bytes,
// dá nomes seguros e segue mesmo quando alguma foto falha. Nada sai para a rede: o fetch é simulado.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crc32 } from 'node:zlib';
import { createZip, downloadPhoto, downloadPhotosZip, safeFileName, zipEntryNames } from '../src/utils/photoDownload.js';

// Lê o .zip pelo diretório central, como os descompactadores fazem, e confere cada arquivo.
const readZip = async blob => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const end = bytes.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50, 'Fim do diretório central no lugar certo');
  const count = view.getUint16(end + 10, true);
  let position = view.getUint32(end + 16, true);
  assert.equal(position + view.getUint32(end + 12, true), end, 'Tamanho do diretório central confere');
  const decoder = new TextDecoder();
  const files = [];
  for (let index = 0; index < count; index += 1) {
    assert.equal(view.getUint32(position, true), 0x02014b50);
    assert.equal(view.getUint16(position + 10, true), 0, 'Sem compressão');
    const crc = view.getUint32(position + 16, true);
    const size = view.getUint32(position + 24, true);
    const nameLength = view.getUint16(position + 28, true);
    const offset = view.getUint32(position + 42, true);
    const name = decoder.decode(bytes.subarray(position + 46, position + 46 + nameLength));
    assert.equal(view.getUint32(offset, true), 0x04034b50, `Cabeçalho local de ${name}`);
    assert.equal(view.getUint32(offset + 14, true), crc, 'CRC igual no cabeçalho local');
    const localName = view.getUint16(offset + 26, true);
    const data = bytes.subarray(offset + 30 + localName, offset + 30 + localName + size);
    assert.equal(crc32(data) >>> 0, crc, `CRC de ${name} confere com o conteúdo`);
    files.push({ name, data: Buffer.from(data) });
    position += 46 + nameLength;
  }
  return files;
};

test('o .zip guarda os arquivos com os bytes e nomes originais', async () => {
  const first = Buffer.from('foto um'.repeat(1000));
  const second = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0, 255]);
  const files = await readZip(createZip([{ name: 'sala.jpg', data: first }, { name: 'quarto 2.jpg', data: second }], new Date(2026, 11, 3, 14, 30)));
  assert.deepEqual(files.map(file => file.name), ['sala.jpg', 'quarto 2.jpg']);
  assert.ok(files[0].data.equals(first));
  assert.ok(files[1].data.equals(second));
  assert.equal((await readZip(createZip([]))).length, 0);
});

test('nomes seguros, com extensão e sem repetir', () => {
  assert.equal(safeFileName('AP0196 - Jardim Recanto dos Sonhos / Sumaré: "novo"'), 'AP0196 - Jardim Recanto dos Sonhos Sumare novo');
  assert.equal(safeFileName('  \u0007..  '), 'arquivo');
  assert.equal(safeFileName('', 'Imovel'), 'Imovel');
  assert.deepEqual(zipEntryNames([{ name: 'Fachada.JPG' }, { name: 'fachada.jpg' }, { name: 'Cozinha' }, { name: '' }, { name: 'Sala.png' }, { name: 'Fachada.jpg' }]),
    ['Fachada.JPG', 'fachada (2).jpg', 'Cozinha.jpg', 'foto 4.jpg', 'Sala.png', 'Fachada (3).jpg']);
});

test('baixa todas em ordem, mostra o progresso e segue se uma falhar', async () => {
  const photos = [1, 2, 3, 4, 5, 6].map(number => ({ url: `https://api.exemplo.invalid/drive-image/f${number}`, name: `foto ${number}.jpg` }));
  const requests = [];
  const fetchImpl = async (url, options) => {
    requests.push({ url, credentials: options.credentials });
    const number = Number(url.at(-1));
    await new Promise(resolve => setTimeout(resolve, (7 - number) * 3)); // as primeiras demoram mais
    if (number === 4) return new Response('erro', { status: 502 });
    return new Response(`conteudo ${number}`, { status: 200 });
  };
  const progress = [];
  const saved = [];
  const result = await downloadPhotosZip({ photos, zipName: 'AP0196 - fotos.zip', onProgress: (done, total) => progress.push([done, total]), fetchImpl, save: (blob, name) => saved.push({ blob, name }) });
  assert.deepEqual(result, { saved: 5, failed: 1 });
  assert.ok(requests.every(request => request.credentials === 'include'), 'Envia o login (as fotos passam pela API)');
  assert.deepEqual(progress.map(([done]) => done), [1, 2, 3, 4, 5, 6]);
  assert.ok(progress.every(([, total]) => total === 6));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].name, 'AP0196 - fotos.zip');
  const files = await readZip(saved[0].blob);
  assert.deepEqual(files.map(file => file.name), ['foto 1.jpg', 'foto 2.jpg', 'foto 3.jpg', 'foto 5.jpg', 'foto 6.jpg'], 'Mantém a ordem da pasta e pula a que falhou');
  assert.equal(files[2].data.toString(), 'conteudo 3');
});

test('nada é salvo quando nenhuma foto vem', async () => {
  const saved = [];
  const result = await downloadPhotosZip({ photos: [{ url: 'x1', name: 'a.jpg' }], zipName: 'z.zip', fetchImpl: async () => { throw new Error('offline'); }, save: () => saved.push(1) });
  assert.deepEqual(result, { saved: 0, failed: 1 });
  assert.equal(saved.length, 0);
});

test('uma foto só: salva com o nome pedido ou avisa o erro', async () => {
  const saved = [];
  await downloadPhoto({ url: 'f1', fileName: 'AP0196 - sala.jpg', fetchImpl: async () => new Response('jpg'), save: (blob, name) => saved.push(name) });
  assert.deepEqual(saved, ['AP0196 - sala.jpg']);
  await assert.rejects(downloadPhoto({ url: 'f2', fileName: 'x.jpg', fetchImpl: async () => new Response('', { status: 404 }), save: () => saved.push('não') }));
  assert.equal(saved.length, 1);
});
