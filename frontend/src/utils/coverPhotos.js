// As fotos de uma capa aberta: baixa as do Drive, abre as do computador e trata cada uma (realce do editor de fotos ou
// só as áreas borradas). Não conhece a tela: quem desenha lê `snapshot()` e é avisado por `subscribe()`.
// Uma foto é uma chave: o ID do Drive ou `local:N`.
const LOADS_AT_ONCE = 3;
const SPARE_PHOTOS = 6; // fotos do Drive que saíram da capa e continuam à mão, para desfazer na hora

const blursOf = edit => edit?.settings?.blurs || [];

/**
 * fetchPhoto(id) → { blob, name }; openImage(blob) → { image, close() }; treat({ blob, edit, enhance }) → blob;
 * editFor(entry) → { analysis, settings } | null; wasEdited(edit) → a pessoa mexeu na foto no editor.
 */
export function createCoverPhotos({ fetchPhoto, openImage, treat, editFor, wasEdited, closeTreat = () => {} }) {
  const photos = new Map();
  const listeners = new Set();
  let edits = new Map(); // ajustes do editor, por ID do Drive
  let enhance = false;
  let wanted = [];
  let localCount = 0;
  let loading = 0;
  let closing = null;
  let shot = {};

  const editOf = photo => (photo.local ? photo.edit : editFor(edits.get(photo.key))) || null;
  const hides = photo => blursOf(editOf(photo)).length > 0;
  // A análise entra na assinatura: quando o editor analisa a foto de novo, ela é refeita. Sem realce, só contam as áreas borradas.
  const signatureOf = photo => {
    const edit = editOf(photo);
    return !enhance ? `blur:${JSON.stringify(blursOf(edit))}` : edit ? JSON.stringify([edit.analysis, edit.settings]) : 'auto';
  };
  const needsTreat = photo => enhance || hides(photo);
  // A versão tratada que vale agora: a realçada ou, com o realce desligado, a que só tem as áreas borradas.
  const shownOf = photo => (photo.treated && photo.treated.enhance === enhance && needsTreat(photo) ? photo.treated : photo.original);

  const publish = () => {
    shot = Object.fromEntries([...photos.values()].map(photo => [photo.key, {
      image: shownOf(photo)?.image || null, status: photo.status, name: photo.name,
      treating: Boolean(photo.job), failed: photo.failed === signatureOf(photo), edited: enhance && Boolean(photo.treated?.enhance && photo.treated.edited), hides: hides(photo),
    }]));
    listeners.forEach(listener => listener());
  };

  const forget = photo => {
    photo.original?.close();
    photo.treated?.close();
    photo.job = null;
    photos.delete(photo.key);
  };

  // Resolve com a versão tratada de agora, ou null se não deu certo.
  const treatPhoto = photo => {
    const signature = signatureOf(photo);
    if (photo.treated?.signature === signature) return Promise.resolve(photo.treated);
    if (photo.job?.signature === signature) return photo.job.promise;
    const job = { signature };
    const mode = enhance;
    photo.job = job;
    job.promise = (async () => {
      const edit = editOf(photo);
      const opened = await openImage(await treat({ blob: photo.blob, edit, enhance: mode }));
      if (photo.job !== job) { opened.close(); return null; }
      photo.treated?.close();
      photo.treated = { ...opened, signature, enhance: mode, edited: wasEdited(edit) };
      photo.failed = null;
      return photo.treated;
    })().catch(error => {
      if (photo.job === job && error?.code !== 'closed') photo.failed = signature;
      return null;
    }).finally(() => {
      if (photo.job === job) { photo.job = null; publish(); }
    });
    return job.promise;
  };
  const treatWanted = () => {
    for (const key of wanted) {
      const photo = photos.get(key);
      if (photo?.status === 'ready' && needsTreat(photo) && photo.failed !== signatureOf(photo)) treatPhoto(photo);
    }
  };

  const open = async (photo, load) => {
    try {
      const { blob, name } = await load();
      const original = await openImage(blob);
      if (photos.get(photo.key) !== photo) { original.close(); return false; }
      Object.assign(photo, { blob, original, name: name || photo.name, status: 'ready' });
      return true;
    } catch {
      photo.status = 'error';
      return false;
    }
  };
  const loadNext = () => {
    while (loading < LOADS_AT_ONCE) {
      const photo = wanted.map(key => photos.get(key)).find(item => item?.status === 'waiting');
      if (!photo) return;
      photo.status = 'loading';
      loading += 1;
      photo.opening = open(photo, () => fetchPhoto(photo.key)).finally(() => { loading -= 1; treatWanted(); loadNext(); publish(); });
    }
  };
  const addDrive = key => photos.set(key, { key, local: false, name: '', status: 'waiting' });
  const refresh = () => { treatWanted(); loadNext(); publish(); };

  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    snapshot: () => shot,
    /** As fotos que aparecem agora. As do Drive que saíram ficam por perto; as mais antigas são soltas. */
    want(keys) {
      wanted = [...keys];
      const spare = [...photos.values()].filter(photo => !photo.local && !wanted.includes(photo.key));
      spare.slice(0, Math.max(0, spare.length - SPARE_PHOTOS)).forEach(forget);
      wanted.forEach(key => { if (!photos.has(key) && !key.startsWith('local:')) addDrive(key); });
      refresh();
    },
    /** Foto do computador: a chave sai na hora; `opened` diz se o navegador conseguiu abrir a imagem. */
    addLocal(blob, name, edit = null) {
      localCount += 1;
      const photo = { key: `local:${localCount}`, local: true, name, edit, status: 'loading' };
      photos.set(photo.key, photo);
      photo.opening = open(photo, async () => ({ blob, name })).finally(refresh);
      publish();
      return { key: photo.key, opened: photo.opening };
    },
    retry(key) {
      const photo = photos.get(key);
      if (photo?.status !== 'error' || photo.local) return;
      addDrive(key);
      refresh();
    },
    setEnhance(on) { if (on !== enhance) { enhance = on; refresh(); } },
    setEdits(map) { edits = new Map(map); refresh(); },
    mergeEdits(changes) { changes.forEach((entry, key) => edits.set(key, entry)); refresh(); },
    /**
     * As imagens prontas para exportar, por chave. Espera o que ainda está baixando ou sendo tratado; a que não pôde ser
     * realçada entra como está, mas foto com área borrada nunca sai sem o borrado. `nameOf(key)`: como chamar a foto no aviso.
     */
    async ready(keys, nameOf = () => 'Uma foto') {
      const images = {};
      for (const key of keys) {
        let photo = photos.get(key);
        while (photo && ['waiting', 'loading'].includes(photo.status)) {
          await (photo.opening || new Promise(resolve => setTimeout(resolve, 50)));
          photo = photos.get(key);
        }
        if (photo?.status !== 'ready') throw new Error(`${nameOf(key)} não carregou. Tente de novo ou troque a foto.`);
        if (needsTreat(photo)) {
          await treatPhoto(photo);
          if (hides(photo) && photo.treated?.signature !== signatureOf(photo)) throw new Error(`${nameOf(key)} tem uma área borrada que não pôde ser aplicada. Tente de novo ou troque a foto.`);
        }
        images[key] = shownOf(photo).image;
      }
      return images;
    },
    /** `release` fecha tudo logo depois, a não ser que `keep` seja chamado (o React monta duas vezes no desenvolvimento). */
    keep() { clearTimeout(closing); },
    release() { closing = setTimeout(() => { [...photos.values()].forEach(forget); listeners.clear(); closeTreat(); }, 0); },
  };
}
