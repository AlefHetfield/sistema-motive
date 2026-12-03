// Baixar fotos do imóvel: busca cada foto (já autorizadas pela API) e monta um .zip no próprio navegador.
// As pastas têm poucas dezenas de fotos e alguns MB, então cabe na memória e dá para mostrar o progresso.
// Fotos JPEG já são comprimidas: o .zip só guarda os arquivos (sem compressão), que é rápido e compatível.

let crcTable;
const crc32 = bytes => {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let value = n;
      for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xEDB88320 ^ (value >>> 1) : value >>> 1;
      crcTable[n] = value >>> 0;
    }
  }
  let crc = 0xFFFFFFFF;
  for (let index = 0; index < bytes.length; index += 1) crc = crcTable[(crc ^ bytes[index]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
};

const dosDateTime = date => ({
  time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
  date: ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
});

// entries: [{ name, data: Uint8Array }] → Blob .zip
export const createZip = (entries, modified = new Date()) => {
  const encoder = new TextEncoder();
  const { time, date } = dosDateTime(modified);
  const files = [];
  const directory = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const encodedName = encoder.encode(name);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // nomes em UTF-8
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, encodedName.length, true);
    files.push(local.buffer, encodedName, data);

    const header = new DataView(new ArrayBuffer(46));
    header.setUint32(0, 0x02014b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 20, true);
    header.setUint16(8, 0x0800, true);
    header.setUint16(12, time, true);
    header.setUint16(14, date, true);
    header.setUint32(16, crc, true);
    header.setUint32(20, data.length, true);
    header.setUint32(24, data.length, true);
    header.setUint16(28, encodedName.length, true);
    header.setUint32(42, offset, true);
    directory.push(header.buffer, encodedName);
    offset += 30 + encodedName.length + data.length;
  }
  const directorySize = directory.reduce((sum, part) => sum + part.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...files, ...directory, end.buffer], { type: 'application/zip' });
};

// Nome de arquivo aceito em Windows, Mac e celular; sem acentos, para não embaralhar em descompactadores antigos.
export const safeFileName = (value, fallback = 'arquivo') => [...String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '')]
  .map(character => (character < ' ' ? ' ' : character)).join('')
  .replace(/[\\/:*?"<>|]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/^\.+/, '')
  .slice(0, 90)
  .trim() || fallback;

const IMAGE_EXTENSION = /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp|tiff?)$/i;

// Nomes dentro do .zip: o nome da foto no Drive, sem repetir ("foto.jpg", "foto (2).jpg").
export const zipEntryNames = photos => {
  const used = new Map();
  return photos.map((photo, index) => {
    const name = safeFileName(photo.name, `foto ${index + 1}`);
    const withExtension = IMAGE_EXTENSION.test(name) ? name : `${name}.jpg`;
    const key = withExtension.toLocaleLowerCase('pt-BR');
    const count = (used.get(key) || 0) + 1;
    used.set(key, count);
    return count === 1 ? withExtension : withExtension.replace(/(\.[^.]+)$/, ` (${count})$1`);
  });
};

export const saveBlob = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

const fetchPhotoBytes = async (url, fetchImpl) => {
  const response = await fetchImpl(url, { credentials: 'include' });
  if (!response.ok) throw new Error('Foto indisponível.');
  return new Uint8Array(await response.arrayBuffer());
};

// photos: [{ url, name }]. Baixa 4 por vez, mantém a ordem e segue mesmo se alguma falhar.
export const downloadPhotosZip = async ({ photos, zipName, onProgress, fetchImpl = fetch, save = saveBlob }) => {
  const results = new Array(photos.length).fill(null);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < photos.length) {
      const index = next;
      next += 1;
      try {
        results[index] = await fetchPhotoBytes(photos[index].url, fetchImpl);
      } catch {
        results[index] = null;
      }
      done += 1;
      onProgress?.(done, photos.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, photos.length) }, worker));
  const names = zipEntryNames(photos);
  const entries = photos.flatMap((_, index) => results[index] ? [{ name: names[index], data: results[index] }] : []);
  if (entries.length) save(createZip(entries), zipName);
  return { saved: entries.length, failed: photos.length - entries.length };
};

export const downloadPhoto = async ({ url, fileName, fetchImpl = fetch, save = saveBlob }) => {
  const response = await fetchImpl(url, { credentials: 'include' });
  if (!response.ok) throw new Error('Não foi possível baixar a foto.');
  save(await response.blob(), fileName);
};
