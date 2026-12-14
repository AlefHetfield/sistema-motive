// Álbum do Google Fotos como fonte das fotos do imóvel: o link é reconhecido (e o do Drive continua valendo), a
// página pública do álbum vira a lista de fotos sem os vídeos, o álbum fora do ar é avisado como tal e a foto é
// servida mesmo depois de o servidor reiniciar. Nada sai para a rede: o fetch é simulado com uma página de exemplo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchGooglePhoto, listGooglePhotosAlbum, normalizeGooglePhotosAlbumUrl, parseAlbumPage } from '../api/googlePhotos.js';
import { normalizePhotoSourceUrl, readPropertyPhotos } from '../api/propertyPhotoSource.js';

const ALBUM_ID = `AF1Qip${'A'.repeat(66)}`;
const photoId = n => `AF1Qip${String(n).padStart(38, 'x')}`;
const image = n => `https://lh3.googleusercontent.com/pw/IMG${n}${'z'.repeat(40)}`;
const item = (n, [width, height], extra = { 15: 1 }) => [photoId(n), [image(n), width, height, null, null, null, null, null, [null, null, 1], [123]], 1786723165328, 'dedup', -10800000, 1796831467814, ['AF1QipDONO'], [[2]], 2, extra];
const albumPage = ({ items, title = 'Casa Teste - fotos', more = '' }) => `<!doctype html><html><head><title>${title} - Google Fotos</title></head><body>
<script nonce="x">AF_initDataCallback({key: 'ds:0', hash: '1', data:[null,[["outra coisa"]]], sideChannel: {}});</script>
<script nonce="x">AF_initDataCallback({key: 'ds:1', hash: '2', data:${JSON.stringify([null, items, more, [ALBUM_ID, title, [1786723165000]], null, 0])}, sideChannel: {}});</script>
</body></html>`;
const PAGE = albumPage({
  items: [
    item(1, [2048, 1536]),
    item(2, [1080, 1920], { 15: 2, 76647426: [8085, null, 1080, 1920] }), // vídeo
    item(3, [1536, 2048]),
    [photoId(4), ['https://exemplo.com/foto.jpg', 800, 600]], // endereço de fora do Google: ignorado
  ],
});

// fetch simulado: o link curto redireciona para a página do álbum, que devolve PAGE.
const SHARE = `https://photos.google.com/share/${ALBUM_ID}?key=CHAVE123`;
function mockFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), redirect: options.redirect });
    const answer = routes(String(url));
    if (!answer) return new Response('não encontrado', { status: 404 });
    return answer;
  };
  return calls;
}
const redirect = location => new Response(null, { status: 302, headers: { location } });
const html = body => new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
const jpeg = (bytes = 'jpeg') => new Response(bytes, { status: 200, headers: { 'content-type': 'image/jpeg' } });

test('reconhece o link curto e o da página do álbum; o do Drive continua valendo', () => {
  assert.equal(normalizeGooglePhotosAlbumUrl('https://photos.app.goo.gl/fggvwsCoEusAkPMm6'), 'https://photos.app.goo.gl/fggvwsCoEusAkPMm6');
  assert.equal(normalizeGooglePhotosAlbumUrl('  http://photos.app.goo.gl/fggvwsCoEusAkPMm6/ '), 'https://photos.app.goo.gl/fggvwsCoEusAkPMm6');
  assert.equal(normalizeGooglePhotosAlbumUrl(`https://photos.google.com/u/0/share/${ALBUM_ID}?key=CHAVE123&hl=pt`), SHARE);
  assert.equal(normalizeGooglePhotosAlbumUrl(`https://photos.google.com/share/${ALBUM_ID}`), null, 'Sem a chave, ninguém abre');
  assert.equal(normalizeGooglePhotosAlbumUrl(`https://photos.google.com/album/${ALBUM_ID}`), null, 'Álbum não compartilhado');
  assert.equal(normalizeGooglePhotosAlbumUrl('https://photos.app.goo.gl/'), null);
  assert.equal(normalizeGooglePhotosAlbumUrl('https://evil.example/photos.app.goo.gl/abc123'), null);
  assert.equal(normalizeGooglePhotosAlbumUrl('fggvwsCoEusAkPMm6'), null, 'Só o código não é link de álbum');
  assert.equal(normalizePhotoSourceUrl('https://photos.app.goo.gl/fggvwsCoEusAkPMm6'), 'https://photos.app.goo.gl/fggvwsCoEusAkPMm6');
  assert.equal(normalizePhotoSourceUrl('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp?usp=sharing'), 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp');
  assert.equal(normalizePhotoSourceUrl('https://exemplo.com/fotos'), null);
});

test('a página do álbum vira a lista de fotos, na ordem, sem os vídeos', () => {
  const album = parseAlbumPage(PAGE);
  assert.equal(album.title, 'Casa Teste - fotos');
  assert.equal(album.more, false);
  assert.deepEqual(album.photos.map(photo => [photo.id, photo.width, photo.height]), [[photoId(1), 2048, 1536], [photoId(3), 1536, 2048]]);
  assert.equal(album.photos[0].url, image(1), 'Endereço sem o tamanho no fim');
  assert.equal(parseAlbumPage(albumPage({ items: [item(1, [10, 10])], more: 'TOKEN' })).more, true, 'Avisa quando o álbum tem mais páginas');
  assert.deepEqual(parseAlbumPage(albumPage({ items: null })).photos, [], 'Álbum vazio');
  assert.equal(parseAlbumPage('<html>página de login</html>'), null);
  assert.equal(parseAlbumPage("AF_initDataCallback({key: 'ds:1', hash: '2', data:[quebrado, sideChannel: {}});"), null);
});

test('lista do álbum no formato da do Drive, seguindo o link curto só dentro do Google Fotos', async () => {
  const calls = mockFetch(url => (url === 'https://photos.app.goo.gl/AbCdEf123' ? redirect(SHARE) : url === SHARE ? html(PAGE) : null));
  const { title, files } = await listGooglePhotosAlbum('https://photos.app.goo.gl/AbCdEf123', { fresh: true });
  assert.equal(title, 'Casa Teste - fotos');
  assert.deepEqual(files, [
    { id: photoId(1), name: 'Foto 01.jpg', mimeType: 'image/jpeg', imageMediaMetadata: { width: 2048, height: 1536 } },
    { id: photoId(3), name: 'Foto 02.jpg', mimeType: 'image/jpeg', imageMediaMetadata: { width: 1536, height: 2048 } },
  ]);
  assert.ok(calls.every(call => call.redirect === 'manual'), 'Os redirecionamentos passam pela conferência');
  // Guardada por 10 minutos: a segunda leitura não vai à rede.
  const before = calls.length;
  await listGooglePhotosAlbum('https://photos.app.goo.gl/AbCdEf123');
  assert.equal(calls.length, before);
});

test('álbum que deixou de ser compartilhado aparece como fora do alcance, e redirecionamento estranho é recusado', async () => {
  mockFetch(url => (url.startsWith('https://photos.app.goo.gl/Fechado') ? redirect('https://accounts.google.com/ServiceLogin?continue=x') : null));
  assert.deepEqual(await readPropertyPhotos('https://photos.app.goo.gl/Fechado1'), { files: [], folder: 'unreachable' });
  mockFetch(url => (url.startsWith('https://photos.app.goo.gl/Sumiu') ? new Response('', { status: 404 }) : null));
  assert.deepEqual(await readPropertyPhotos('https://photos.app.goo.gl/Sumiu123'), { files: [], folder: 'unreachable' });
  mockFetch(url => (url.startsWith('https://photos.app.goo.gl/Desvio') ? redirect('http://169.254.169.254/latest') : null));
  await assert.rejects(listGooglePhotosAlbum('https://photos.app.goo.gl/Desvio1', { fresh: true }), error => error.code === 'unreadable' && error.status === 502);
  mockFetch(url => (url.startsWith('https://photos.app.goo.gl/Mudou') ? html('<html>outra página</html>') : null));
  await assert.rejects(listGooglePhotosAlbum('https://photos.app.goo.gl/Mudou1', { fresh: true }), /Google pode ter mudado a página/);
  mockFetch(url => (url.startsWith('https://photos.app.goo.gl/Vazio') ? html(albumPage({ items: [] })) : null));
  assert.deepEqual(await readPropertyPhotos('https://photos.app.goo.gl/Vazio1'), { files: [], folder: 'empty' });
});

test('a foto sai original; miniatura no tamanho pedido; HEIC vira JPG', async () => {
  const requested = [];
  mockFetch(url => {
    requested.push(url);
    if (url === 'https://photos.app.goo.gl/Fotos1') return html(PAGE);
    if (url === `${image(1)}=d`) return jpeg('original');
    if (url === `${image(1)}=w400-h400`) return jpeg('mini');
    if (url === `${image(3)}=d`) return new Response('heic', { status: 200, headers: { 'content-type': 'image/heif' } });
    if (url === `${image(3)}=s0`) return jpeg('jpg grande');
    return null;
  });
  await listGooglePhotosAlbum('https://photos.app.goo.gl/Fotos1', { fresh: true });
  assert.equal(await (await fetchGooglePhoto(photoId(1))).text(), 'original');
  assert.equal(await (await fetchGooglePhoto(photoId(1), { size: 400 })).text(), 'mini');
  assert.equal(await (await fetchGooglePhoto(photoId(3))).text(), 'jpg grande');
  await assert.rejects(fetchGooglePhoto('../../etc/passwd'), error => error.status === 400);
});

test('depois de reiniciar, ou com o endereço vencido, a foto é achada de novo no álbum', async () => {
  const unknown = photoId(77);
  let pageVersion = 1;
  const located = [];
  mockFetch(url => {
    if (url === 'https://photos.app.goo.gl/NovoAlbum1') return html(albumPage({ items: [item(77, [800, 600])] }).replaceAll('IMG77', pageVersion === 1 ? 'IMG77' : 'NOVO77'));
    if (url === `${image(77)}=d`) return pageVersion === 1 ? jpeg('primeira') : new Response('', { status: 403 });
    if (url === `${image(77).replace('IMG77', 'NOVO77')}=d`) return jpeg('endereço novo');
    return null;
  });
  const locate = async (id, { fresh }) => {
    located.push(fresh);
    const { files } = await listGooglePhotosAlbum('https://photos.app.goo.gl/NovoAlbum1', { fresh });
    return files.some(file => file.id === id);
  };
  assert.equal(await (await fetchGooglePhoto(unknown, { locate })).text(), 'primeira');
  assert.deepEqual(located, [false], 'Procurou o álbum uma vez');
  pageVersion = 2; // o Google trocou o endereço da imagem
  assert.equal(await (await fetchGooglePhoto(unknown, { locate })).text(), 'endereço novo');
  assert.deepEqual(located, [false, true], 'Leu o álbum de novo, sem a lista guardada');
  await assert.rejects(fetchGooglePhoto(photoId(99), { locate: async () => false }), error => error.status === 404);
});
