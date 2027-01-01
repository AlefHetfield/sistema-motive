import { useEffect, useSyncExternalStore } from 'react';
import { propertyDriveImageUrl } from '../../services/api';
import { createCoverPhotos } from '../../utils/coverPhotos';
import { editFor, onPhotoEditsChange } from '../../utils/photoEditStore';
import { isDefaultSettings } from '../../utils/photoEnhance';
import { createPhotoWorker } from '../../utils/photoEnhanceClient';
import { openBlob } from './coverAssets';

const ENHANCE_SIZE = 3072; // dá para o zoom de 3× sem perder nitidez

/** As fotos da capa com o mesmo tratamento do editor de fotos, feito em um worker. */
export function newCoverPhotos(files) {
  const names = new Map(files.map(file => [file.id, file.name]));
  let worker = null;
  return createCoverPhotos({
    fetchPhoto: async id => {
      const response = await fetch(propertyDriveImageUrl(id), { credentials: 'include' });
      if (!response.ok) throw new Error('Não foi possível baixar a foto do imóvel.');
      return { blob: await response.blob(), name: names.get(id) || '' };
    },
    openImage: openBlob,
    treat: async ({ blob, edit, enhance }) => {
      worker ??= createPhotoWorker();
      return (await worker.call('export', { blob, analysis: edit?.analysis || null, settings: edit?.settings || null, original: !enhance, maxSide: ENHANCE_SIZE, quality: .92 })).blob;
    },
    editFor,
    wasEdited: edit => Boolean(edit && !isDefaultSettings(edit.settings, edit.analysis)),
    closeTreat: () => { worker?.terminate(); worker = null; },
  });
}

/** keys: as fotos que aparecem agora. Devolve { [chave]: { image, status, treating, failed, edited, hides, name } }. */
export default function useCoverPhotos(library, { keys, enhance, propertyId }) {
  const photos = useSyncExternalStore(library.subscribe, library.snapshot);
  const wanted = keys.join(' ');
  useEffect(() => { library.keep(); return library.release; }, [library]);
  useEffect(() => { library.setEnhance(enhance); }, [library, enhance]);
  useEffect(() => { library.want(wanted ? wanted.split(' ') : []); }, [library, wanted]);
  // Mudanças feitas no editor de fotos aberto em outra aba chegam na hora.
  useEffect(() => (propertyId ? onPhotoEditsChange((changed, edits) => { if (changed === String(propertyId)) library.mergeEdits(edits); }) : undefined), [library, propertyId]);
  return photos;
}
