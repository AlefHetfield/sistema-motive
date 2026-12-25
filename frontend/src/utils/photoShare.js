// Compartilhar várias fotos pelo celular (WhatsApp, galeria): os navegadores do Android recusam muitos arquivos de
// uma vez, então as fotos vão em grupos. No iPhone e no iPad vão todas juntas.
const isApple = ({ userAgent = '', maxTouchPoints = 0 }) => /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);

export const shareLimits = (device = navigator) => (isApple(device)
  ? { maxFiles: Infinity, maxBytes: Infinity } : { maxFiles: 10, maxBytes: 45 * 1024 * 1024 });

export function shareBatches(files, { maxFiles, maxBytes }) {
  const batches = [];
  let bytes = 0;
  files.forEach(file => {
    const current = batches.at(-1);
    if (current && current.length < maxFiles && bytes + file.size <= maxBytes) {
      current.push(file);
      bytes += file.size;
    } else {
      batches.push([file]);
      bytes = file.size;
    }
  });
  return batches;
}
