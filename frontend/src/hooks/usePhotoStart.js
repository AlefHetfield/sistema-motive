import { useEffect, useState } from 'react';
import { fetchPropertyDetails, fetchPropertyDrivePhotos, fetchPropertyPhotoEdits } from '../services/api';
import { photoEditMap } from '../utils/photoEditStore';

const NO_FILES = { files: [], selection: null, message: '' };

// As fotos da pasta do Drive ou do álbum e, quando não há nenhuma, o motivo (ver photoSourceNotice).
async function loadPhotos(property) {
  if (!property.driveFolderUrl) return { ...NO_FILES, status: 'missing' };
  try {
    const result = await fetchPropertyDrivePhotos(property.id);
    const files = Array.isArray(result.files) ? result.files : [];
    if (files.length) return { status: 'ok', files, selection: result.selection || null, message: '' };
    return { ...NO_FILES, status: result.folder === 'unreachable' ? 'unreachable' : 'empty' };
  } catch (error) {
    return { ...NO_FILES, status: 'error', message: error.message || '' };
  }
}

// Fotos do computador escolhidas na tela de imóveis: abrem na mesa avulsa, uma vez.
let handed = [];
export const handFiles = files => { handed = [...files]; };

/** O que a mesa precisa para abrir: o imóvel, as fotos dele, os ajustes guardados e as fotos trazidas do computador. */
export default function usePhotoStart(propertyId) {
  const [locals] = useState(() => handed);
  const [start, setStart] = useState(propertyId ? { status: 'loading' } : { status: 'ready', property: null, source: { ...NO_FILES, status: '' }, saved: new Map() });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { handed = []; }, []);
  useEffect(() => {
    if (!propertyId) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    (async () => {
      try {
        const property = await fetchPropertyDetails(propertyId, { signal });
        const [source, saved] = await Promise.all([loadPhotos(property), fetchPropertyPhotoEdits(property.id, { signal }).then(photoEditMap)]);
        if (!signal.aborted) setStart({ status: 'ready', property, source, saved });
      } catch (error) {
        if (!signal.aborted) setStart({ status: 'error', error: error.message || 'Não foi possível carregar o imóvel.' });
      }
    })();
    return () => controller.abort();
  }, [propertyId, attempt]);
  return { start: { ...start, locals }, retry: () => { setStart({ status: 'loading' }); setAttempt(count => count + 1); } };
}
