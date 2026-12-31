import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { fetchPropertyDrivePhotos, fetchPropertyPhotoEdits, propertyDriveImageUrl } from '../services/api';
import { downloadPhoto, downloadPhotosZip, safeFileName, zipEntryNames } from '../utils/photoDownload';
import { photoHealthSummary } from '../utils/photoEnhance';
import { photoEditMap } from '../utils/photoEditStore';
import { photoEditorSupported } from '../utils/photoEnhanceClient';
import { checkPropertyPhotos, downloadEnhancedPhotosZip, preferredPreset } from '../utils/propertyPhotoTools';
import { watermarkJob } from '../utils/watermark';
import { photoSourceNames } from '../utils/photoSource';
import { arrangePhotos } from '../utils/photoSelection';
import { showablePhotoUrl } from '../utils/propertyCover';
import useWatermarkSettings, { WATERMARK_LOGO_URL } from './useWatermarkSettings';
import usePhotoOutput from './usePhotoOutput';

const oneDecimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const fileSize = bytes => (bytes >= 1048576 ? `${oneDecimal.format(bytes / 1048576)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const plural = (count, singular, pluralForm) => `${count} ${Number(count) === 1 ? singular : pluralForm}`;
const DOWNLOADED = {
  original: ['foto baixada', 'fotos baixadas'],
  enhanced: ['foto realçada baixada', 'fotos realçadas baixadas'],
  watermark: ["foto com marca d'água baixada", "fotos com marca d'água baixadas"],
};
// O que o download faz, para o aviso de erro ("Não foi possível …") e o andamento no botão.
const DOING = {
  original: { failed: 'baixar as fotos', progress: 'Baixando' },
  enhanced: { failed: 'realçar as fotos', progress: 'Realçando' },
  watermark: { failed: "pôr a marca d'água nas fotos", progress: 'Preparando' },
};
const photoList = result => ({ files: Array.isArray(result.files) ? result.files : [], selection: result.selection || null });
// Fotos do anúncio, na ordem. Se todas foram deixadas de fora, valem todas.
const adPhotosOf = ({ files, selection }) => {
  const { listed } = arrangePhotos(files, selection);
  return listed.length ? listed : files;
};
export const downloadProgressLabel = ({ kind, done, total }) => `${DOING[kind]?.progress || 'Baixando'} ${done} de ${total}`;

// Fotos de um imóvel, usadas pelo mapa e pelas tarefas: a capa do site, as fotos da pasta do Drive, o download de
// uma foto ou de todas em um .zip (originais ou realçadas, com os ajustes guardados no imóvel, e com ou sem a marca
// d'água no jeito que a pessoa escolheu no editor) e a saúde das fotos.
// As fotos vêm na ordem do anúncio definida no editor; as que ficam fora dele vão para o fim da galeria e não entram
// nas realçadas nem na saúde das fotos.
// As fotos ainda não analisadas são verificadas em segundo plano, pela miniatura. `property` pode chegar depois.
export default function usePropertyPhotos(property, { title = '', toastOptions } = {}) {
  const propertyId = property?.id;
  const folder = property?.driveFolderUrl || '';
  // A lista guarda de qual imóvel e pasta ela é: trocar de imóvel volta a carregar, sem mostrar as fotos do anterior.
  const listKey = propertyId ? `${propertyId}|${folder}` : '';
  const [list, setList] = useState({ key: '', files: [], selection: null });
  const [failedPhotoIds, setFailedPhotoIds] = useState(() => new Set());
  const [photoDownload, setPhotoDownload] = useState(null); // { kind: 'original' | 'enhanced' | 'watermark', done, total }
  const [watermark] = useWatermarkSettings();
  const [output] = usePhotoOutput();
  const [edits, setEdits] = useState({ key: '', map: new Map(), checking: false });
  const [enhancedAvailable] = useState(photoEditorSupported);
  const isLoadingPhotos = Boolean(folder) && list.key !== listKey;
  const { listed, hidden } = arrangePhotos(list.key === listKey ? list.files : [], list.selection);
  const drivePhotos = [...listed, ...hidden];
  const adPhotos = listed.length ? listed : drivePhotos;

  useEffect(() => {
    if (!folder) return undefined;
    let active = true;
    fetchPropertyDrivePhotos(propertyId)
      .then(result => active && setList({ key: listKey, ...photoList(result) }))
      .catch(() => active && setList({ key: listKey, files: [], selection: null }));
    return () => { active = false; };
  }, [folder, listKey, propertyId]);

  // Ajustes e análise guardados no imóvel; o que falta analisar é verificado aqui mesmo e fica guardado.
  useEffect(() => {
    const files = list.key === listKey ? list.files : [];
    if (!propertyId || !files.length) return undefined;
    const controller = new AbortController();
    let active = true;
    (async () => {
      let map;
      try {
        map = photoEditMap(await fetchPropertyPhotoEdits(propertyId, { signal: controller.signal }));
      } catch {
        return;
      }
      if (!active) return;
      const missing = enhancedAvailable && files.some(file => !map.has(file.id));
      setEdits({ key: listKey, map, checking: missing });
      if (!missing) return;
      const checked = await checkPropertyPhotos({ propertyId, files, known: map, signal: controller.signal });
      if (active) setEdits({ key: listKey, map: checked, checking: false });
    })();
    return () => { active = false; controller.abort(); };
  }, [list, listKey, propertyId, enhancedAvailable]);
  const photoEdits = edits.key === listKey ? edits.map : null;
  const photoHealth = drivePhotos.length && photoEdits
    ? { ...photoHealthSummary(adPhotos.map(file => photoEdits.get(file.id)?.analysis || null)), checking: edits.checking }
    : null;

  const sitePhoto = showablePhotoUrl(property?.photoUrl);
  const siteCover = sitePhoto ? [{ id: 'site-cover', name: property.title, url: sitePhoto }] : [];
  const driveGallery = drivePhotos.map(file => ({ id: file.id, name: file.name, url: propertyDriveImageUrl(file.id), downloadable: true }));
  const gallery = [...siteCover, ...driveGallery].filter(photo => !failedPhotoIds.has(photo.id));
  const storedCover = sitePhoto || (property?.driveCoverFileId ? propertyDriveImageUrl(property.driveCoverFileId) : '');
  if (!gallery.length && !siteCover.length && !isLoadingPhotos && storedCover && !failedPhotoIds.has('cover')) gallery.push({ id: 'cover', name: property.title, url: storedCover });
  const photoFailed = id => setFailedPhotoIds(current => new Set(current).add(id));

  // Download das fotos do Drive (a capa do site fica de fora: é de outro endereço e já costuma estar na pasta).
  const photoFilePrefix = safeFileName([property?.code, title || property?.title].filter(Boolean).join(' - '), 'Imovel');
  const drivePhotosBytes = drivePhotos.reduce((sum, file) => sum + (Number(file.size) || 0), 0);
  const sourceNames = photoSourceNames(folder);
  const downloadAllHint = `Baixar ${plural(driveGallery.length, 'foto', 'fotos')} ${sourceNames.from}${drivePhotosBytes ? ` (${fileSize(drivePhotosBytes)})` : ''} em um arquivo .zip`;
  // Originais: do jeito que estão no Drive. Realçadas: clareadas e com a cor acertada, com os ajustes do imóvel.
  // Com marca d'água: o logo no jeito escolhido no editor (mesmo com a marca desligada lá), sobre as realçadas ou,
  // se a pessoa escolheu as originais no editor, sobre as fotos sem realce.
  const only = hidden.length && listed.length ? `Só as ${listed.length} do anúncio, na ordem dele. ` : '';
  const blurred = Boolean(photoEdits) && drivePhotos.some(file => photoEdits.get(file.id)?.settings?.blurs.length);
  const downloadOptions = enhancedAvailable && driveGallery.length ? {
    enhanced: `${only}Clareadas, com a cor e as janelas acertadas e os ajustes do editor. JPG ${preferredPreset().id === 'portal' ? 'para portais (1920 px)' : 'em alta qualidade'}.`,
    watermark: `${only}${output === 'original' ? 'Originais, sem realce' : 'Realçadas'}, com o logo da Motive do jeito que você deixou no editor de fotos.`,
    original: `Todas, do jeito que estão ${sourceNames.inPlace}${drivePhotosBytes ? ` (${fileSize(drivePhotosBytes)})` : ''}.${blurred ? ' Aqui aparece o que foi borrado no editor.' : ''}`,
  } : null;
  const downloadAllPhotos = async (kind = 'original') => {
    if (photoDownload || !driveGallery.length) return;
    let total = kind === 'original' ? driveGallery.length : adPhotos.length;
    setPhotoDownload({ kind, done: 0, total });
    const report = ({ saved, failed }, what) => {
      if (!saved) toast.error(`Não foi possível ${what}. Tente novamente.`, toastOptions);
      else if (failed) toast.warning(`${saved} de ${total} fotos baixadas. ${failed === 1 ? '1 foto não pôde ser baixada.' : `${failed} fotos não puderam ser baixadas.`}`, toastOptions);
      else toast.success(`${plural(saved, ...DOWNLOADED[kind])} em um arquivo .zip.`, toastOptions);
    };
    try {
      if (kind === 'enhanced' || kind === 'watermark') {
        const stamp = kind === 'watermark' ? watermarkJob({ ...watermark, enabled: true }, WATERMARK_LOGO_URL) : null;
        const original = kind === 'watermark' && output === 'original';
        // Os ajustes e a ordem de agora: podem ter mudado no editor, em outra aba, depois que esta tela abriu. Sem eles
        // o download falha: uma área borrada não pode sair à mostra.
        const [now, saved] = await Promise.all([fetchPropertyDrivePhotos(propertyId), fetchPropertyPhotoEdits(propertyId)]);
        const files = adPhotosOf(photoList(now));
        total = files.length;
        report(await downloadEnhancedPhotosZip({ property, files, edits: photoEditMap(saved), original, watermark: stamp, onProgress: done => setPhotoDownload({ kind, done, total }) }), DOING[kind].failed);
      } else {
        report(await downloadPhotosZip({ photos: driveGallery, zipName: `${photoFilePrefix} - fotos.zip`, onProgress: done => setPhotoDownload({ kind, done, total }) }), DOING.original.failed);
      }
    } catch {
      toast.error(`Não foi possível ${DOING[kind].failed}. Tente novamente.`, toastOptions);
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
  // As tratadas contam a foto em andamento (a 1ª aparece logo); as originais, as já baixadas.
  const photoDownloadLabel = photoDownload
    ? downloadProgressLabel({ ...photoDownload, done: Math.min(photoDownload.done + (photoDownload.kind === 'original' ? 0 : 1), photoDownload.total) })
    : 'Baixar fotos';
  // Editor de fotos com as fotos do Drive deste imóvel, já aberto na foto pedida (a capa do site não é do Drive).
  const photoEditorHref = propertyId && driveGallery.length
    ? (photoId = '') => {
      const params = new URLSearchParams({ imovel: String(propertyId) });
      if (driveGallery.some(photo => photo.id === photoId)) params.set('foto', photoId);
      return `/editor-fotos?${params}`;
    }
    : null;

  return { gallery, driveGallery, isLoadingPhotos, photoFailed, photoDownload, downloadAllPhotos, downloadSinglePhoto, downloadAllHint, downloadOptions, photoDownloadLabel, photoEditorHref, photoHealth };
}
