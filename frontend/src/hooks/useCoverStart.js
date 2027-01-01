import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { fetchPropertyDetails, fetchPropertyDrivePhotos, fetchPropertyPhotoEdits, fetchPropertyPostCover } from '../services/api';
import { photoEditMap, takeCoverHandoff } from '../utils/photoEditStore';
import { arrangePhotos } from '../utils/photoSelection';

// Fotos do imóvel (pasta do Drive ou álbum do Google Fotos) e, quando não há nenhuma, o motivo (ver photoSourceNotice).
async function loadPhotos(property) {
  if (!property.driveFolderUrl) return { status: 'missing', files: [] };
  try {
    const result = await fetchPropertyDrivePhotos(property.id);
    const files = Array.isArray(result.files) ? result.files : [];
    // Na ordem do anúncio; as que ficam fora dele vão para o fim, mas ainda podem ser escolhidas.
    const { listed, hidden } = arrangePhotos(files, result.selection);
    if (files.length) return { status: 'ok', files: [...listed, ...hidden.map(file => ({ ...file, hidden: true }))] };
    return { status: result.folder === 'unreachable' ? 'unreachable' : 'empty', files: [] };
  } catch {
    return { status: 'error', files: [] };
  }
}

/** Tudo o que a capa precisa antes de abrir: o imóvel, as fotos, a capa guardada e o que veio do editor de fotos. */
export default function useCoverStart(propertyId) {
  const [start, setStart] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    (async () => {
      if (!propertyId) {
        await null;
        if (!signal.aborted) setStart({ status: 'ready', property: null, photos: { status: '', files: [] }, saved: null, edits: new Map(), handoff: takeCoverHandoff('') });
        return;
      }
      try {
        const property = await fetchPropertyDetails(propertyId, { signal });
        const [photos, saved, edits] = await Promise.all([
          loadPhotos(property),
          fetchPropertyPostCover(property.id, { signal }),
          fetchPropertyPhotoEdits(property.id, { signal }).then(photoEditMap).catch(error => {
            if (!signal.aborted && error?.name !== 'AbortError') toast.warning('Os ajustes do editor de fotos não carregaram.', { description: 'Se alguma foto tem área borrada, abra a capa de novo antes de publicar.' });
            return new Map();
          }),
        ]);
        if (signal.aborted) return;
        // Vindo do editor, o estado das fotos de lá vale mais que o guardado (a gravação pode não ter terminado).
        const handoff = takeCoverHandoff(propertyId);
        photoEditMap(handoff?.edits).forEach((entry, driveId) => edits.set(driveId, entry));
        setStart({ status: 'ready', property, photos, saved, edits, handoff });
      } catch (error) {
        if (!signal.aborted) setStart({ status: 'error', error: error.message || 'Não foi possível carregar o imóvel.' });
      }
    })();
    return () => controller.abort();
  }, [propertyId, attempt]);
  return { start, retry: () => { setStart({ status: 'loading' }); setAttempt(count => count + 1); } };
}
