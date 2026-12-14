// Álbuns do Google Fotos compartilhados por link, como fonte das fotos de um imóvel (no lugar da pasta do Drive).
// Desde 2025 o Google não tem API oficial para ler um álbum compartilhado: o sistema abre a página pública do
// álbum (a mesma que abre no navegador, sem login) e tira dela a lista de fotos. Se o Google mudar essa página, a
// leitura falha com uma mensagem clara, e os imóveis com pasta do Drive não são afetados. Vídeos ficam de fora.

const SHORT_HOST = 'photos.app.goo.gl';
const ALBUM_HOST = 'photos.google.com';
const IMAGE_HOST = 'lh3.googleusercontent.com';
const SIGN_IN_HOST = 'accounts.google.com';
export const GOOGLE_PHOTO_ID = /^AF1Qip[\w-]{20,120}$/;
const VIDEO_MARK = '76647426'; // chave que só aparece nos dados dos vídeos
const ALBUM_TTL = 10 * 60 * 1000;
const MAX_ALBUMS = 200;
const MAX_PHOTOS = 20000;
const MAX_REDIRECTS = 4;
const TIMEOUT = 20000;
const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.5',
};

const failure = (message, status, code) => Object.assign(new Error(message), { status, code });
const unreachable = () => failure('O sistema não consegue abrir o álbum do Google Fotos. Confira se o link está certo e se o álbum continua compartilhado por link.', 422, 'unreachable');
const unreadable = () => failure('Não foi possível ler o álbum do Google Fotos agora. Se continuar, o Google pode ter mudado a página do álbum.', 502, 'unreadable');

// Link curto (photos.app.goo.gl/…) ou o da página do álbum (photos.google.com/share/…?key=…). Álbum que não está
// compartilhado (photos.google.com/album/…) não serve: só a conta dona abre.
export function normalizeGooglePhotosAlbumUrl(value) {
  let url;
  try {
    url = new URL(String(value || '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  if (host === SHORT_HOST) {
    const id = url.pathname.match(/^\/([A-Za-z0-9_-]{6,})\/?$/)?.[1];
    return id ? `https://${SHORT_HOST}/${id}` : null;
  }
  if (host === ALBUM_HOST) {
    const albumId = url.pathname.match(/^\/(?:u\/\d+\/)?share\/([\w-]{20,})\/?$/)?.[1];
    const key = url.searchParams.get('key');
    return albumId && key && /^[\w-]+$/.test(key) ? `https://${ALBUM_HOST}/share/${albumId}?key=${key}` : null;
  }
  return null;
}

export const isGooglePhotosAlbumUrl = value => Boolean(normalizeGooglePhotosAlbumUrl(value));

const isPlainObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const imageUrlOf = value => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === IMAGE_HOST ? `${url.origin}${url.pathname}` : null;
  } catch {
    return null;
  }
};

// Os dados da página vêm em blocos AF_initDataCallback({key: 'ds:N', …, data: […], sideChannel: {}}). O do álbum
// tem as fotos em data[1] (cada uma: [id, [endereço, largura, altura, …], …]), o fim da lista em data[2] (vazio:
// não há mais páginas) e o álbum em data[3] ([id do álbum, título, …]).
// Devolve { title, more, photos: [{ id, url, width, height }] } ou null se a página não tem o álbum.
export function parseAlbumPage(html) {
  const text = String(html || '');
  for (const match of text.matchAll(/AF_initDataCallback\(\{key: 'ds:\d+'/g)) {
    const dataAt = text.indexOf('data:', match.index);
    const end = text.indexOf(', sideChannel:', dataAt);
    if (dataAt < 0 || end < 0) continue;
    let data;
    try {
      data = JSON.parse(text.slice(dataAt + 5, end));
    } catch {
      continue;
    }
    if (!Array.isArray(data) || !Array.isArray(data[3]) || !GOOGLE_PHOTO_ID.test(String(data[3][0] || ''))) continue;
    const photos = [];
    for (const item of Array.isArray(data[1]) ? data[1] : []) {
      if (!Array.isArray(item) || !GOOGLE_PHOTO_ID.test(String(item[0] || '')) || !Array.isArray(item[1])) continue;
      if (item.some(part => isPlainObject(part) && Object.hasOwn(part, VIDEO_MARK))) continue;
      const url = imageUrlOf(item[1][0]);
      const [width, height] = [Number(item[1][1]), Number(item[1][2])];
      if (!url || !(width > 0) || !(height > 0)) continue;
      photos.push({ id: item[0], url, width, height });
    }
    return { title: typeof data[3][1] === 'string' ? data[3][1] : '', more: Boolean(data[2]), photos };
  }
  return null;
}

// Segue os redirecionamentos só dentro do Google Fotos (o link curto leva à página do álbum). Ir para o login
// quer dizer que o álbum não está compartilhado.
async function fetchAlbumPage(albumUrl) {
  let url = albumUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let response;
    try {
      response = await fetch(url, { redirect: 'manual', headers: BROWSER_HEADERS, signal: AbortSignal.timeout(TIMEOUT) });
    } catch {
      throw unreadable();
    }
    if (response.status >= 300 && response.status < 400) {
      const next = new URL(response.headers.get('location') || '', url);
      if (next.hostname === SIGN_IN_HOST) throw unreachable();
      if (next.protocol !== 'https:' || ![SHORT_HOST, ALBUM_HOST].includes(next.hostname)) throw unreadable();
      url = next.href;
      continue;
    }
    if ([400, 403, 404, 410].includes(response.status)) throw unreachable();
    if (!response.ok) throw unreadable();
    return response.text();
  }
  throw unreadable();
}

const albums = new Map(); // link → { expiresAt, request }
const photoUrls = new Map(); // id da foto → endereço da imagem (sem tamanho)

function remember(photos) {
  if (photoUrls.size + photos.length > MAX_PHOTOS) photoUrls.clear();
  photos.forEach(photo => photoUrls.set(photo.id, photo.url));
}

// Fotos do álbum, na ordem dele, no formato da lista do Drive ({ id, name, mimeType, imageMediaMetadata }).
// A lista fica guardada por 10 minutos; fresh: lê de novo. Devolve { title, more, files }.
export async function listGooglePhotosAlbum(albumUrl, { fresh = false } = {}) {
  const url = normalizeGooglePhotosAlbumUrl(albumUrl);
  if (!url) throw failure('Informe o link de um álbum compartilhado do Google Fotos.', 400, 'invalid');
  const cached = albums.get(url);
  if (cached && !fresh && cached.expiresAt > Date.now()) return cached.request;
  const request = (async () => {
    const album = parseAlbumPage(await fetchAlbumPage(url));
    if (!album) throw unreadable();
    remember(album.photos);
    const digits = String(album.photos.length).length < 2 ? 2 : String(album.photos.length).length;
    return {
      title: album.title,
      more: album.more,
      files: album.photos.map((photo, index) => ({
        id: photo.id,
        name: `Foto ${String(index + 1).padStart(digits, '0')}.jpg`,
        mimeType: 'image/jpeg',
        imageMediaMetadata: { width: photo.width, height: photo.height },
      })),
    };
  })();
  if (albums.size >= MAX_ALBUMS) albums.clear();
  albums.set(url, { expiresAt: Date.now() + ALBUM_TTL, request });
  request.catch(() => { if (albums.get(url)?.request === request) albums.delete(url); });
  return request;
}

const VIEWABLE = /^image\/(jpeg|png|webp|gif)/i;

// Foto do álbum: a original (=d) ou, se o navegador não abre o formato (HEIC), em JPG no tamanho cheio (=s0);
// com size, a miniatura com o lado maior em size px. locate(id, { fresh }): acha o álbum da foto quando o
// servidor ainda não conhece (depois de reiniciar) ou quando o endereço venceu.
export async function fetchGooglePhoto(photoId, { size = null, locate = null } = {}) {
  if (!GOOGLE_PHOTO_ID.test(String(photoId || ''))) throw failure('Foto do Google Fotos inválida.', 400, 'invalid');
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (!photoUrls.has(photoId) || attempt > 0) {
      if (!locate) break;
      await locate(photoId, { fresh: attempt > 0 });
    }
    const base = photoUrls.get(photoId);
    if (!base) break;
    let expired = false;
    for (const suffix of size ? [`=w${size}-h${size}`] : ['=d', '=s0']) {
      let response;
      try {
        response = await fetch(`${base}${suffix}`, { headers: BROWSER_HEADERS, signal: AbortSignal.timeout(TIMEOUT) });
      } catch {
        throw failure('Não foi possível carregar a foto do Google Fotos.', 502, 'unreadable');
      }
      if (response.status === 403 || response.status === 404) { expired = true; break; }
      if (!response.ok) throw failure('Não foi possível carregar a foto do Google Fotos.', 502, 'unreadable');
      if (size || suffix === '=s0' || VIEWABLE.test(response.headers.get('content-type') || '')) return response;
    }
    if (!expired) break;
    photoUrls.delete(photoId);
  }
  throw failure('A foto não está mais no álbum do Google Fotos.', 404, 'missing');
}
