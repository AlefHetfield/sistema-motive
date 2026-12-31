import { useEffect, useRef, useState } from 'react';
import { fetchPropertyDrivePhotos, propertyDriveImageUrl, propertyDriveThumbUrl } from '../services/api';
import { arrangePhotos } from '../utils/photoSelection';
import { createCoverLookup, showablePhotoUrl } from '../utils/propertyCover';

// A primeira foto do anúncio, na ordem definida no editor.
const lookup = createCoverLookup(async property => {
  const { files, selection } = await fetchPropertyDrivePhotos(property.id);
  const all = Array.isArray(files) ? files : [];
  return (arrangePhotos(all, selection).listed[0] || all[0])?.id;
});

// Capa de um imóvel: a do site, a do Drive já guardada ou, por último, a primeira da pasta, buscada só quando o
// lugar dela aparece na tela. `ref` vai no elemento que ocupa esse lugar.
export default function usePropertyCover(property) {
  const ref = useRef(null);
  const site = showablePhotoUrl(property.photoUrl);
  const stored = property.driveCoverFileId;
  const key = `${property.id}|${site}|${stored}|${property.driveFolderUrl}`;
  const [failed, setFailed] = useState({ key, count: 0 });
  const [found, setFound] = useState({ key, id: undefined });
  const failures = failed.key === key ? failed.count : 0;
  const foundId = found.key === key ? found.id : undefined;
  const fromDrive = id => (id ? [propertyDriveThumbUrl(id), propertyDriveImageUrl(id)] : []);
  const known = [site, ...fromDrive(stored)].filter(Boolean);
  const sources = [...known, ...(foundId === stored ? [] : fromDrive(foundId))];
  const canSearch = Boolean(property.driveFolderUrl) && failures >= known.length && foundId === undefined;

  useEffect(() => {
    if (!canSearch) return undefined;
    let current = true;
    const search = () => lookup(property).then(id => { if (current) setFound({ key, id: id || null }); });
    if (typeof IntersectionObserver === 'undefined' || !ref.current) {
      search();
      return () => { current = false; };
    }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      search();
    }, { rootMargin: '300px' });
    observer.observe(ref.current);
    return () => { current = false; observer.disconnect(); };
  // A busca depende só do que está em key; o imóvel pode chegar em outro objeto a cada atualização da lista.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSearch, key]);

  return { ref, url: sources[failures] || '', searching: canSearch, onError: () => setFailed({ key, count: failures + 1 }) };
}
