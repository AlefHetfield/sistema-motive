import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { fetchPropertyDrivePhotos, propertyDriveImageUrl } from '../services/api';
import { downloadPhoto, downloadPhotosZip, safeFileName, zipEntryNames } from '../utils/photoDownload';

const oneDecimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const fileSize = bytes => (bytes >= 1048576 ? `${oneDecimal.format(bytes / 1048576)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const plural = (count, singular, pluralForm) => `${count} ${Number(count) === 1 ? singular : pluralForm}`;

// Fotos de um imóvel, usadas pelo mapa e pelas tarefas: a capa do site, as fotos da pasta do Drive e o
// download de uma foto ou de todas em um .zip. `property` pode chegar depois (null enquanto carrega).
export default function usePropertyPhotos(property, { title = '', toastOptions } = {}) {
  const propertyId = property?.id;
  const folder = property?.driveFolderUrl || '';
  // A lista guarda de qual imóvel e pasta ela é: trocar de imóvel volta a carregar, sem mostrar as fotos do anterior.
  const listKey = propertyId ? `${propertyId}|${folder}` : '';
  const [list, setList] = useState({ key: '', files: [] });
  const [failedPhotoIds, setFailedPhotoIds] = useState(() => new Set());
  const [photoDownload, setPhotoDownload] = useState(null);
  const isLoadingPhotos = Boolean(folder) && list.key !== listKey;
  const drivePhotos = list.key === listKey ? list.files : [];

  useEffect(() => {
    if (!folder) return undefined;
    let active = true;
    fetchPropertyDrivePhotos(propertyId)
      .then(result => active && setList({ key: listKey, files: Array.isArray(result.files) ? result.files : [] }))
      .catch(() => active && setList({ key: listKey, files: [] }));
    return () => { active = false; };
  }, [folder, listKey, propertyId]);

  const siteCover = property?.photoUrl ? [{ id: 'site-cover', name: property.title, url: property.photoUrl }] : [];
  const driveGallery = drivePhotos.map(file => ({ id: file.id, name: file.name, url: propertyDriveImageUrl(file.id), downloadable: true }));
  const gallery = [...siteCover, ...driveGallery].filter(photo => !failedPhotoIds.has(photo.id));
  const storedCover = property?.photoUrl || (property?.driveCoverFileId ? propertyDriveImageUrl(property.driveCoverFileId) : '');
  if (!gallery.length && !siteCover.length && !isLoadingPhotos && storedCover && !failedPhotoIds.has('cover')) gallery.push({ id: 'cover', name: property.title, url: storedCover });
  const photoFailed = id => setFailedPhotoIds(current => new Set(current).add(id));

  // Download das fotos do Drive (a capa do site fica de fora: é de outro endereço e já costuma estar na pasta).
  const photoFilePrefix = safeFileName([property?.code, title || property?.title].filter(Boolean).join(' - '), 'Imovel');
  const drivePhotosBytes = drivePhotos.reduce((sum, file) => sum + (Number(file.size) || 0), 0);
  const downloadAllHint = `Baixar ${plural(driveGallery.length, 'foto', 'fotos')} do Drive${drivePhotosBytes ? ` (${fileSize(drivePhotosBytes)})` : ''} em um arquivo .zip`;
  const downloadAllPhotos = async () => {
    if (photoDownload || !driveGallery.length) return;
    const total = driveGallery.length;
    setPhotoDownload({ done: 0, total });
    try {
      const { saved, failed } = await downloadPhotosZip({ photos: driveGallery, zipName: `${photoFilePrefix} - fotos.zip`, onProgress: done => setPhotoDownload({ done, total }) });
      if (!saved) toast.error('Não foi possível baixar as fotos. Tente novamente.', toastOptions);
      else if (failed) toast.warning(`${saved} de ${total} fotos baixadas. ${failed === 1 ? '1 foto não pôde ser baixada.' : `${failed} fotos não puderam ser baixadas.`}`, toastOptions);
      else toast.success(`${plural(saved, 'foto baixada', 'fotos baixadas')} em um arquivo .zip.`, toastOptions);
    } catch {
      toast.error('Não foi possível baixar as fotos. Tente novamente.', toastOptions);
    } finally {
      setPhotoDownload(null);
    }
  };
  const downloadSinglePhoto = async photo => {
    const [name] = zipEntryNames([photo]);
    try {
      await downloadPhoto({ url: photo.url, fileName: property?.code ? `${safeFileName(property.code)} - ${name}` : name });
    } catch {
      toast.error('Não foi possível baixar a foto. Tente novamente.', toastOptions);
    }
  };
  const photoDownloadLabel = photoDownload ? `Baixando ${photoDownload.done} de ${photoDownload.total}` : 'Baixar fotos';

  return { gallery, driveGallery, isLoadingPhotos, photoFailed, photoDownload, downloadAllPhotos, downloadSinglePhoto, downloadAllHint, photoDownloadLabel };
}
