// Foto de capa do imóvel. Parte dos cadastros veio do Google My Maps, e o Google não deixa outros sites mostrarem
// aquelas fotos; outros têm no campo o link de uma pasta, que não é imagem. Nesses, a capa vem da pasta do Drive.
export const showablePhotoUrl = value => {
  try {
    const { protocol, hostname, pathname } = new URL(value);
    if (!['http:', 'https:'].includes(protocol)) return '';
    if (hostname === 'mymaps.usercontent.google.com' || (hostname === 'drive.google.com' && pathname.startsWith('/drive/'))) return '';
    return value;
  } catch {
    return '';
  }
};

export const hasPropertyPhoto = property => Boolean(showablePhotoUrl(property.photoUrl) || property.driveCoverFileId || property.driveFolderUrl);

// Fila das buscas na pasta: poucas de cada vez, e cada imóvel uma vez só enquanto o sistema está aberto. Uma falha
// não fica guardada, para dar para tentar de novo.
export function createCoverLookup(fetchFirstPhoto, limit = 4) {
  const found = new Map();
  const waiting = [];
  let running = 0;
  const next = () => {
    while (running < limit && waiting.length) {
      const { property, resolve } = waiting.shift();
      running += 1;
      Promise.resolve().then(() => fetchFirstPhoto(property)).then(id => id || null, () => undefined).then(id => {
        running -= 1;
        resolve(id);
        next();
      });
    }
  };
  return property => {
    const key = `${property.id}|${property.driveFolderUrl}`;
    if (!found.has(key)) {
      const search = new Promise(resolve => { waiting.push({ property, resolve }); });
      found.set(key, search);
      search.then(id => { if (id === undefined) found.delete(key); });
      next();
    }
    return found.get(key);
  };
}
