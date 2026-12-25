import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, CloudAlert, CloudCheck, Download, FolderDown, FolderOpen, Home, ImagePlus, Images, LoaderCircle, Share2, Stamp, WandSparkles, X } from 'lucide-react';
import Button from '../components/ui/Button';
import TaskPropertyPicker from '../components/TaskPropertyPicker';
import BeforeAfterStage, { StageModeSwitch } from '../components/photo-editor/BeforeAfterStage';
import PhotoStrip from '../components/photo-editor/PhotoStrip';
import AdjustPanel from '../components/photo-editor/AdjustPanel';
import WatermarkPanel from '../components/photo-editor/WatermarkPanel';
import StageToolbar from '../components/photo-editor/StageToolbar';
import CropOverlay from '../components/photo-editor/CropOverlay';
import BlurOverlay from '../components/photo-editor/BlurOverlay';
import SharePhotosDialog from '../components/photo-editor/SharePhotosDialog';
import ConfirmModal from '../components/ConfirmModal';
import { surfaceClass } from '../components/ui/styles';
import useMobileLayout from '../hooks/useMobileLayout';
import useStageZoom from '../hooks/useStageZoom';
import { useDelayedFlag } from '../hooks/useDelayedFlag';
import { useToast } from '../hooks/useToast';
import useWatermarkSettings, { WATERMARK_LOGO_URL } from '../hooks/useWatermarkSettings';
import usePhotoOutput from '../hooks/usePhotoOutput';
import { fetchPropertyDetails, fetchPropertyDrivePhotos, fetchPropertyPhotoEdits, propertyDriveImageUrl, propertyDriveThumbUrl, savePropertyPhotoEdits, savePropertyPhotoSelection } from '../services/api';
import { createZip, saveBlob } from '../utils/photoDownload';
import { EXPORT_PRESETS, copySettings, defaultSettings, enhancedPhotoName, enhancedZipName, isDefaultSettings } from '../utils/photoEnhance';
import { announcePhotoEdits, driveLongSide, handPhotoToCover, needsAnalysis, photoEditMap } from '../utils/photoEditStore';
import { createPhotoWorker, photoEditorSupported } from '../utils/photoEnhanceClient';
import { PRESET_KEY, isHeicFile, preferredPresetId } from '../utils/propertyPhotoTools';
import { watermarkJob } from '../utils/watermark';
import { photoSourceNames, photoSourceNotice } from '../utils/photoSource';
import { blurFromView, cropRect, photoTransform, ratioCrop, sanitizeBlurs, sanitizeCrop } from '../utils/photoGeometry';
import { arrangePhotos, hidePhoto, movePhoto, selectionOf, showPhoto } from '../utils/photoSelection';
import { createLatestSaver } from '../utils/latestSaver';
import { EMPTY_HISTORY, recordChange, redoChange, undoChange } from '../utils/settingsHistory';
import { shareBatches, shareLimits } from '../utils/photoShare';

// Editor de fotos de imóveis: abre as fotos do imóvel (pasta do Drive ou álbum do Google Fotos) ou do computador/celular, corrige
// sozinho a luz, as janelas, a cor e a inclinação, e baixa em JPG ou num .zip (com a marca d'água, se a pessoa quiser).
// Quem só quer a marca d'água escolhe "Originais": as fotos saem sem realce nem corte (só as áreas borradas continuam).
// As miniaturas ficam na ordem do anúncio: a ordem e as fotos que ficam de fora são guardadas no imóvel.
// Tudo acontece no navegador, em dois workers (um para a foto aberta, outro para analisar e exportar as demais).
// As fotos originais não mudam: a análise e os ajustes de cada foto do Drive ficam guardados no imóvel, para toda a
// equipe.

const ANALYZE_AT_ONCE = 3;
const SAVE_DELAY = 400;
const KEEP_BLOBS = 4;
const DOWNLOAD_AHEAD = 2; // fotos que já vão baixando enquanto uma é tratada
const PREVIEW_SIDE = 1600; // o tamanho da prévia normal (ver o worker); acima disso, o zoom abre a foto maior
const DETAIL_SIDE = { mobile: 2400, desktop: 3200 };
const WHOLE = Object.freeze({ x: 0, y: 0, w: 1, h: 1, ratio: 'free' });
const NO_DRIVE = { status: '', files: [], message: '', selection: null };

// Foto do Drive já analisada antes (por qualquer pessoa) abre pronta, com o ajuste guardado no imóvel. Com a
// análise de uma versão anterior das contas, é analisada de novo e continua com o ajuste que alguém fez.
const drivePhotoItem = (file, saved, { hidden = false, fresh = false } = {}) => {
  const item = { key: `drive:${file.id}`, source: 'drive', driveId: file.id, hidden, fresh, history: EMPTY_HISTORY, name: file.name, longSide: driveLongSide(file), previewOnly: isHeicFile(file), status: 'pending', analysis: null, settings: null, thumbUrl: '', error: '' };
  if (!saved) return item;
  if (needsAnalysis(saved)) return { ...item, settings: saved.settings };
  const analysis = { ...saved.analysis, longSide: item.longSide ?? saved.analysis.longSide };
  return { ...item, status: 'ready', analysis, settings: saved.settings || defaultSettings(analysis), thumbUrl: propertyDriveThumbUrl(file.id) };
};
const localPhotoItem = (file, index) => ({ key: `local:${Date.now()}:${index}:${file.name}`, source: 'local', file, hidden: false, history: EMPTY_HISTORY, name: file.name, longSide: null, previewOnly: false, status: 'pending', analysis: null, settings: null, thumbUrl: '', error: '' });
const savedSettings = photo => (isDefaultSettings(photo.settings, photo.analysis) ? null : photo.settings);
const jpegFile = (blob, name) => new File([blob], name, { type: 'image/jpeg' });
const canShareFiles = () => typeof navigator !== 'undefined' && typeof navigator.canShare === 'function'
  && navigator.canShare({ files: [jpegFile(new Blob(['']), 'foto.jpg')] });

async function fetchBlob(url) {
  const response = await fetch(url, { credentials: 'include' });
  if (!response.ok) throw new Error('Não foi possível baixar a foto do imóvel.');
  return response.blob();
}

async function loadSavedEdits(propertyId) {
  try {
    return photoEditMap(await fetchPropertyPhotoEdits(propertyId));
  } catch {
    return new Map();
  }
}

async function loadDrivePhotos(details) {
  if (!details.driveFolderUrl) return { ...NO_DRIVE, status: 'missing' };
  try {
    const result = await fetchPropertyDrivePhotos(details.id);
    const files = Array.isArray(result.files) ? result.files : [];
    if (files.length) return { status: 'ok', files, message: '', selection: result.selection || null };
    return { ...NO_DRIVE, status: result.folder === 'unreachable' ? 'unreachable' : 'empty' };
  } catch (error) {
    return { ...NO_DRIVE, status: 'error', message: error.message || '' };
  }
}

// Desenha a foto (ou só o pedaço do corte) no canvas, no tamanho dela.
const drawBitmap = (canvas, bitmap, crop = null) => {
  if (!canvas) return;
  const { x, y, width, height } = cropRect(bitmap.width, bitmap.height, crop);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  canvas.getContext('2d').drawImage(bitmap, x, y, width, height, 0, 0, width, height);
};
const sameLook = (a, b) => a?.key === b.key && a.crop === b.crop && a.rot === b.rot && a.persp === b.persp;

const OUTPUTS = [
  { id: 'enhanced', label: 'Realçadas', detail: 'Clareia e acerta a cor', icon: WandSparkles },
  { id: 'original', label: 'Originais', detail: 'Sem realce nem corte', icon: Images },
];

const savedAt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

// Onde ficam os ajustes da foto aberta: no imóvel (para toda a equipe) ou em lugar nenhum (foto do computador).
function SaveStatus({ photo, saveState, saved, onRetry }) {
  if (!photo?.settings) return null;
  const line = 'flex items-start gap-1.5 text-xs leading-5';
  if (photo.source === 'local') return <p className={`${line} text-gray-500`}>Foto do computador: os ajustes não ficam salvos. Baixe ao terminar.</p>;
  if (saveState === 'error') {
    return <p role="alert" className={`${line} text-amber-800`}><CloudAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Não foi possível salvar os ajustes no imóvel. <button type="button" onClick={onRetry} className="font-bold underline">Tentar de novo</button></span></p>;
  }
  if (saveState === 'saving') return <p className={`${line} text-gray-500`}><LoaderCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 motion-safe:animate-spin" aria-hidden="true" />Salvando no imóvel…</p>;
  const entry = saved.get(photo.driveId);
  return <p className={`${line} text-gray-500`}><CloudCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
    <span>{entry?.settings
      ? <>Ajustes salvos no imóvel{entry.updatedByName ? <> por <strong className="font-semibold text-gray-700">{entry.updatedByName}</strong></> : ''}{entry.updatedAt ? ` em ${savedAt.format(new Date(entry.updatedAt))}` : ''}.</>
      : 'No automático. O que você ajustar fica salvo no imóvel.'}</span></p>;
}

function Section({ title, action, children }) {
  return <section className="space-y-3 border-t border-slate-100 pt-5 first:border-t-0 first:pt-0">
    <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-bold text-gray-900">{title}</h2>{action}</div>
    {children}
  </section>;
}

export default function PhotoEditor() {
  const notify = useToast();
  const mobile = useMobileLayout();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const propertyId = searchParams.get('imovel') || '';
  const wantedPhotoId = searchParams.get('foto') || '';
  const [supported] = useState(photoEditorSupported);
  const [loaded, setLoaded] = useState({ key: '', property: null, drive: NO_DRIVE, error: '' });
  const [photos, setPhotos] = useState([]);
  const [currentKey, setCurrentKey] = useState('');
  const [stage, setStage] = useState({ key: '', status: '', error: '', size: null });
  const [shown, setShown] = useState(null); // como a foto está na tela agora: { key, crop, rot, persp }
  const [toolState, setToolState] = useState({ key: '', id: '' }); // ferramenta aberta (crop | blur), da foto key
  const [cropDraft, setCropDraft] = useState(WHOLE);
  const [blurFocus, setBlurFocus] = useState(0);
  const [detailKey, setDetailKey] = useState(''); // foto aberta também em resolução maior, para o zoom
  const [orderState, setOrderState] = useState(''); // '' | saving | saved | error
  const [share, setShare] = useState(null); // janela de compartilhar (ver SharePhotosDialog)
  const [reopen, setReopen] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [mode, setMode] = useState('compare');
  const [presetId, setPresetId] = useState(preferredPresetId);
  const [savedEdits, setSavedEdits] = useState(() => new Map()); // o que está guardado no imóvel (quem ajustou e quando)
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | error
  const [exportState, setExportState] = useState(null); // { kind: one | all | share, key, done, total, doneKeys }
  const [dropOver, setDropOver] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [watermark, setWatermark] = useWatermarkSettings();
  const [output, setOutput] = usePhotoOutput();
  const original = output === 'original'; // fotos saem sem edição (escolha da pessoa, não da foto)
  const startButtonRef = useRef(null);
  const focusStart = useRef(false);
  const beforeRef = useRef(null);
  const afterRef = useRef(null);
  const beforeSource = useRef(null); // { key, bitmap }: a foto aberta sem edição, para refazer o "antes" com o corte
  const stageBoxRef = useRef(null);
  const pinchRef = useRef(false);
  const shareRun = useRef(0);
  const shortcuts = useRef({});
  const fileInputRef = useRef(null);
  const workersRef = useRef(null);
  const aliveRef = useRef(true);
  const photosRef = useRef(photos);
  const currentKeyRef = useRef(currentKey);
  const analysisRuns = useRef(new Map());
  const blobCache = useRef(new Map());
  const renderLoop = useRef({ busy: false, next: null });

  const propertyLoading = Boolean(propertyId) && loaded.key !== propertyId;
  const property = loaded.key === propertyId ? loaded.property : null;
  const drive = loaded.key === propertyId ? loaded.drive : NO_DRIVE;
  const propertyError = loaded.key === propertyId ? loaded.error : '';
  const current = photos.find(photo => photo.key === currentKey) || null;
  const currentIndex = current ? photos.indexOf(current) : -1;
  const stageReady = Boolean(current) && stage.key === currentKey && stage.status === 'ready';
  const stageFailed = Boolean(current) && ((stage.key === currentKey && stage.status === 'error') || current.status === 'error');
  const preset = EXPORT_PRESETS.find(item => item.id === presetId) || EXPORT_PRESETS[0];
  const busy = Boolean(exportState);
  const slowRender = useDelayedFlag(rendering, 250);
  const listed = photos.filter(photo => !photo.hidden); // as do anúncio, na ordem
  const exportable = listed.filter(photo => photo.status !== 'error');
  const listedIndex = current ? listed.indexOf(current) : -1;
  const canShare = mobile && canShareFiles();
  const stamp = watermarkJob(watermark, WATERMARK_LOGO_URL); // marca d'água das fotos baixadas (null: sem)

  const tool = stageReady && toolState.key === currentKey && !(original && toolState.id === 'crop') ? toolState.id : '';
  const stageSize = stage.key === currentKey ? stage.size : null;
  const look = shown?.key === currentKey ? shown : null;
  const shownSize = stageSize && look ? cropRect(stageSize.width, stageSize.height, look.crop) : stageSize;
  const zoom = useStageZoom({
    boxRef: stageBoxRef, pinchRef, resetKey: `${currentKey}|${tool === 'crop' ? 'crop' : ''}`, ratio: shownSize ? shownSize.width / shownSize.height : 4 / 3, enabled: stageReady && tool !== 'crop',
  });

  useEffect(() => { photosRef.current = photos; }, [photos]);
  // Depois da "Nova edição", o foco vai para "Enviar fotos" (o botão que tinha o foco sumiu).
  useEffect(() => {
    if (!focusStart.current || photos.length) return;
    focusStart.current = false;
    startButtonRef.current?.focus();
  }, [photos.length]);
  useEffect(() => { currentKeyRef.current = currentKey; }, [currentKey]);
  useEffect(() => {
    try { window.localStorage.setItem(PRESET_KEY, presetId); } catch { /* o tamanho só não fica lembrado */ }
  }, [presetId]);

  // Os workers nascem no primeiro uso e morrem ao sair da página, junto com as miniaturas.
  const workers = useCallback(() => {
    if (!workersRef.current) workersRef.current = { view: createPhotoWorker(), batch: createPhotoWorker() };
    return workersRef.current;
  }, []);
  // Análise e ajustes das fotos do Drive vão para o imóvel um pouco depois da última mudança (arrastar um controle
  // não grava a cada passo). As outras abas (a capa de post) ficam sabendo na hora. Foto só analisada vai sem
  // ajuste, para não apagar o ajuste que outra pessoa tenha feito nela.
  const syncRef = useRef({ propertyId: '', sent: new Map(), queue: new Map(), busy: false });
  const flushSaves = useCallback(async ({ keepalive = false } = {}) => {
    const sync = syncRef.current;
    if (sync.busy || !sync.queue.size) return;
    sync.busy = true;
    const batches = [...sync.queue.entries()];
    sync.queue = new Map();
    let failed = false;
    for (const [propertyId, edits] of batches) {
      const list = [...edits.values()];
      try {
        const saved = await savePropertyPhotoEdits(propertyId, list, { keepalive: keepalive && JSON.stringify(list).length < 60000 });
        if (aliveRef.current && propertyId === sync.propertyId) setSavedEdits(photoEditMap(saved));
      } catch {
        failed = true;
        // Volta para a fila, sem passar por cima do que mudou enquanto gravava.
        const pending = sync.queue.get(propertyId) || new Map();
        edits.forEach((entry, driveId) => { if (!pending.has(driveId)) pending.set(driveId, entry); });
        sync.queue.set(propertyId, pending);
      }
    }
    sync.busy = false;
    // Mudou mais coisa enquanto gravava: grava de novo (mesmo depois de sair da página).
    if (!failed && sync.queue.size) {
      flushSaves({ keepalive: !aliveRef.current });
      return;
    }
    if (aliveRef.current) setSaveState(failed ? 'error' : 'saved');
  }, []);

  const persistEdits = useCallback(list => {
    const sync = syncRef.current;
    if (!sync.propertyId) return false;
    const changed = [];
    const announced = [];
    list.forEach(photo => {
      if (photo.source !== 'drive' || !photo.analysis || !photo.settings) return;
      const sent = sync.sent.get(photo.driveId);
      const settings = savedSettings(photo);
      // O ajuste vai quando muda (nulo = voltou ao automático); se só a análise mudou (foto nova, ou analisada de
      // novo), vai só ela, sem passar por cima do ajuste que alguém tenha feito.
      const settingsChanged = sent ? sent.settings !== settings : Boolean(settings);
      if (!settingsChanged && sent?.analysis === photo.analysis) return;
      changed.push(settingsChanged ? { driveId: photo.driveId, analysis: photo.analysis, settings } : { driveId: photo.driveId, analysis: photo.analysis });
      announced.push({ driveId: photo.driveId, analysis: photo.analysis, settings });
      sync.sent.set(photo.driveId, { settings, analysis: photo.analysis });
    });
    if (!changed.length) return false;
    announcePhotoEdits(sync.propertyId, announced);
    const queue = sync.queue.get(sync.propertyId) || new Map();
    changed.forEach(entry => {
      // Ajuste ainda na fila não vira "só análise" por causa de uma mudança depois.
      const previous = queue.get(entry.driveId);
      queue.set(entry.driveId, previous && Object.hasOwn(previous, 'settings') && !Object.hasOwn(entry, 'settings') ? { ...entry, settings: previous.settings } : entry);
    });
    sync.queue.set(sync.propertyId, queue);
    return true;
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (persistEdits(photos)) {
        setSaveState('saving');
        flushSaves();
      }
    }, SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [photos, persistEdits, flushSaves]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      persistEdits(photosRef.current);
      flushSaves({ keepalive: true });
      workersRef.current?.view.terminate();
      workersRef.current?.batch.terminate();
      workersRef.current = null;
      photosRef.current.forEach(photo => photo.thumbUrl && URL.revokeObjectURL(photo.thumbUrl));
    };
  }, [persistEdits, flushSaves]);

  // Fechar a aba logo depois de mexer: o que falta gravar vai junto.
  useEffect(() => {
    const leave = () => {
      if (persistEdits(photosRef.current)) flushSaves({ keepalive: true });
    };
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, [persistEdits, flushSaves]);

  // Ordem e escolha das fotos do anúncio: vão para o imóvel um pouco depois da última mudança.
  const [orderSaver] = useState(() => createLatestSaver((id, selection, options) => savePropertyPhotoSelection(id, selection, options),
    { onState: state => { if (aliveRef.current) setOrderState(state); } }));
  useEffect(() => {
    const leave = () => { orderSaver.flush({ keepalive: true }); };
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); leave(); };
  }, [orderSaver]);
  const folderIds = drive.files.map(file => file.id);
  const rearrange = change => {
    setPhotos(change);
    const id = syncRef.current.propertyId;
    if (id && change(photosRef.current) !== photosRef.current) orderSaver.queue(id, selectionOf(change(photosRef.current), folderIds));
  };
  const resetOrder = () => rearrange(list => {
    const place = new Map(folderIds.map((id, index) => [id, index]));
    const back = list.map(photo => ({ ...photo, hidden: false }));
    return [...back.filter(photo => photo.source === 'drive').sort((a, b) => place.get(a.driveId) - place.get(b.driveId)), ...back.filter(photo => photo.source !== 'drive')];
  });

  const retrySave = () => {
    setSaveState('saving');
    flushSaves();
  };

  const patch = useCallback((key, changes) => setPhotos(list => list.map(photo => (photo.key === key ? { ...photo, ...(typeof changes === 'function' ? changes(photo) : changes) } : photo))), []);

  // Foto inteira (para abrir e exportar). As do Drive ficam guardadas por um tempo, para trocar de foto sem baixar de novo.
  const photoBlob = useCallback(photo => {
    if (photo.source === 'local') return Promise.resolve(photo.file);
    const cache = blobCache.current;
    const cacheKey = `${photo.key}|${photo.previewOnly ? 'large' : 'full'}`;
    const hit = cache.get(cacheKey);
    if (hit) {
      cache.delete(cacheKey);
      cache.set(cacheKey, hit);
      return hit;
    }
    const request = fetchBlob(photo.previewOnly ? propertyDriveThumbUrl(photo.driveId, { large: true }) : propertyDriveImageUrl(photo.driveId));
    request.catch(() => cache.delete(cacheKey));
    cache.set(cacheKey, request);
    while (cache.size > KEEP_BLOBS) cache.delete(cache.keys().next().value);
    return request;
  }, []);

  // Foto do Drive que o navegador não abre (HEIC do iPhone): usa a prévia grande em JPG que o Drive gera.
  const withSource = useCallback(async (photo, task) => {
    const latest = photosRef.current.find(item => item.key === photo.key) || photo;
    try {
      return await task(await photoBlob(latest));
    } catch (error) {
      if (error.code !== 'unsupported' || latest.source !== 'drive' || latest.previewOnly) throw error;
      patch(latest.key, { previewOnly: true });
      return task(await photoBlob({ ...latest, previewOnly: true }));
    }
  }, [patch, photoBlob]);

  // Análise pela miniatura (leve): dá o diagnóstico e a correção automática de cada foto.
  const ensureAnalysis = useCallback(photo => {
    const runs = analysisRuns.current;
    if (runs.has(photo.key)) return runs.get(photo.key);
    const run = (async () => {
      const blob = photo.source === 'drive' ? await fetchBlob(propertyDriveThumbUrl(photo.driveId)) : photo.file;
      const result = await workers().batch.call('analyze', { blob, thumbnail: photo.source === 'local' });
      const thumbUrl = URL.createObjectURL(result.thumb || blob);
      // Lado maior da foto original: o da pasta do Drive, ou o da própria foto enviada.
      const analysis = { ...result.analysis, longSide: photo.source === 'drive' ? photo.longSide : Math.max(result.width, result.height) };
      patch(photo.key, item => ({ status: 'ready', analysis, settings: item.settings || defaultSettings(analysis), thumbUrl, error: '' }));
      return analysis;
    })();
    runs.set(photo.key, run);
    run.catch(error => {
      runs.delete(photo.key);
      if (error.code !== 'closed') patch(photo.key, { status: 'error', error: error.message || 'Não foi possível abrir a foto.' });
    });
    patch(photo.key, { status: 'analyzing' });
    return run;
  }, [patch, workers]);

  // Fila: analisa até 3 fotos por vez, na ordem da pasta.
  useEffect(() => {
    const running = photos.filter(photo => photo.status === 'analyzing').length;
    photos.filter(photo => photo.status === 'pending').slice(0, Math.max(0, ANALYZE_AT_ONCE - running))
      .forEach(photo => ensureAnalysis(photo).catch(() => {}));
  }, [photos, ensureAnalysis]);

  // Imóvel escolhido: as fotos da pasta do Drive entram no lugar das do imóvel anterior; as do computador ficam.
  useEffect(() => {
    if (!propertyId) return undefined;
    const controller = new AbortController();
    let active = true;
    (async () => {
      let details;
      try {
        details = await fetchPropertyDetails(propertyId, { signal: controller.signal });
      } catch (error) {
        if (active && error.name !== 'AbortError') setLoaded({ key: propertyId, property: null, drive: NO_DRIVE, error: error.message || 'Não foi possível carregar o imóvel.' });
        return;
      }
      const [driveResult, saved] = await Promise.all([loadDrivePhotos(details), loadSavedEdits(details.id)]);
      if (!active) return;
      // O que ficou por gravar do imóvel anterior vai antes de trocar.
      persistEdits(photosRef.current);
      flushSaves();
      setLoaded({ key: propertyId, property: details, drive: driveResult, error: '' });
      const { listed: inListing, hidden: outside, fresh } = arrangePhotos(driveResult.files, driveResult.selection);
      const items = [
        ...inListing.map(file => drivePhotoItem(file, saved.get(file.id), { fresh: fresh.has(file.id) })),
        ...outside.map(file => drivePhotoItem(file, saved.get(file.id), { hidden: true })),
      ];
      syncRef.current.propertyId = String(details.id);
      syncRef.current.sent = new Map(items.filter(item => saved.has(item.driveId)).map(item => [item.driveId, { settings: saved.get(item.driveId).settings, analysis: item.analysis }]));
      setSavedEdits(saved);
      setSaveState('idle');
      setOrderState('');
      analysisRuns.current = new Map(items.filter(item => item.analysis).map(item => [item.key, Promise.resolve(item.analysis)]));
      const localPhotos = photosRef.current.filter(photo => photo.source === 'local');
      photosRef.current.forEach(photo => photo.source === 'drive' && photo.thumbUrl && URL.revokeObjectURL(photo.thumbUrl));
      setPhotos(list => [...items.filter(item => !item.hidden), ...list.filter(photo => photo.source === 'local'), ...items.filter(item => item.hidden)]);
      const wanted = items.find(item => item.driveId === wantedPhotoId);
      setCurrentKey((wanted || items[0] || localPhotos[0])?.key || '');
    })();
    return () => { active = false; controller.abort(); };
    // A foto pedida no link (?foto=) só vale ao abrir o imóvel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId]);

  // Foto aberta: a prévia grande vai para o worker da tela e o "antes" é desenhado.
  useEffect(() => {
    const photo = photosRef.current.find(item => item.key === currentKey);
    if (!photo) return undefined;
    let active = true;
    (async () => {
      await ensureAnalysis(photo);
      const { before } = await withSource(photo, blob => workers().view.call('open', { key: photo.key, blob }));
      if (!active) { before.close(); return; }
      beforeSource.current?.bitmap.close();
      beforeSource.current = { key: photo.key, bitmap: before };
      // Até o resultado ficar pronto, o lado do depois mostra a própria foto (e não a anterior), já no corte dela.
      const crop = shortcuts.current.original ? null : photosRef.current.find(item => item.key === photo.key)?.settings?.crop || null;
      drawBitmap(beforeRef.current, before, crop);
      drawBitmap(afterRef.current, before, crop);
      setDetailKey('');
      setShown({ key: photo.key, crop, rot: 0, persp: 0 });
      setStage({ key: photo.key, status: 'ready', error: '', size: { width: before.width, height: before.height } });
    })().catch(error => {
      if (active && error.code !== 'closed') setStage({ key: photo.key, status: 'error', error: error.message || 'Não foi possível abrir a foto.', size: null });
    });
    return () => { active = false; };
  }, [currentKey, reopen, ensureAnalysis, withSource, workers]);

  // Prévia do resultado: enquanto uma é gerada, só o pedido mais recente espera (arrastar um controle não enfileira).
  const requestRender = useCallback(job => {
    const loop = renderLoop.current;
    loop.next = job;
    if (loop.busy) return;
    loop.busy = true;
    (async () => {
      setRendering(true);
      while (loop.next) {
        const next = loop.next;
        loop.next = null;
        try {
          const { after } = await workers().view.call('render', next);
          if (currentKeyRef.current === next.key) {
            // O antes e o depois mudam juntos, com o mesmo corte.
            const nextLook = { key: next.key, crop: next.original ? null : next.settings.crop, rot: next.original ? 0 : next.settings.adjust.rot, persp: next.original ? 0 : next.settings.adjust.persp };
            if (beforeSource.current?.key === next.key) drawBitmap(beforeRef.current, beforeSource.current.bitmap, nextLook.crop);
            drawBitmap(afterRef.current, after);
            setShown(now => (sameLook(now, nextLook) ? now : nextLook));
          }
          after.close();
        } catch (error) {
          if (!next.detailed && error.code === 'closed' && currentKeyRef.current === next.key && aliveRef.current) setReopen(value => value + 1);
        }
      }
      loop.busy = false;
      if (aliveRef.current) setRendering(false);
    })();
  }, [workers]);

  const analysis = current?.analysis;
  const settings = current?.settings;
  const cropping = tool === 'crop'; // cortando, a foto aparece inteira
  const renderJob = useMemo(() => (analysis && settings
    ? { key: currentKey, analysis, settings: cropping && settings.crop ? { ...settings, crop: null } : settings, original } : null), [currentKey, analysis, settings, cropping, original]);
  useEffect(() => {
    if (renderJob && stage.key === renderJob.key && stage.status === 'ready') requestRender(renderJob);
  }, [stage, renderJob, requestRender]);

  // De perto (zoom, ou um corte pequeno), a prévia normal fica sem nitidez: a foto abre também em resolução maior, e o
  // resultado é refeito nela quando a pessoa para de mexer.
  const smallCrop = !original && settings?.crop && Math.max(settings.crop.w, settings.crop.h) < 0.7;
  const wantsDetail = stageReady && !cropping && (zoom.view.zoom > 1.2 || Boolean(smallCrop)) && (analysis?.longSide || Infinity) > PREVIEW_SIDE;
  useEffect(() => {
    const photo = wantsDetail && detailKey !== currentKey ? photosRef.current.find(item => item.key === currentKey) : null;
    if (!photo) return undefined;
    let active = true;
    (async () => {
      const { before } = await withSource(photo, blob => workers().view.call('open', { key: photo.key, blob, detailSide: mobile ? DETAIL_SIDE.mobile : DETAIL_SIDE.desktop }));
      if (!active) { before.close(); return; }
      beforeSource.current?.bitmap.close();
      beforeSource.current = { key: photo.key, bitmap: before };
      setDetailKey(photo.key);
    })().catch(() => {}); // sem a versão maior, fica a prévia normal
    return () => { active = false; };
  }, [wantsDetail, detailKey, currentKey, mobile, withSource, workers]);
  const detailed = wantsDetail && detailKey === currentKey;
  useEffect(() => {
    if (!detailed || !renderJob) return undefined;
    const timer = setTimeout(() => requestRender({ ...renderJob, detailed: true }), 300);
    return () => clearTimeout(timer);
  }, [detailed, renderJob, requestRender]);

  const selectProperty = item => {
    const next = new URLSearchParams(searchParams);
    next.delete('foto');
    if (item) next.set('imovel', String(item.id));
    else {
      next.delete('imovel');
      persistEdits(photosRef.current);
      flushSaves();
      syncRef.current.propertyId = '';
      const remaining = photosRef.current.filter(photo => photo.source === 'local');
      photosRef.current.forEach(photo => photo.source === 'drive' && photo.thumbUrl && URL.revokeObjectURL(photo.thumbUrl));
      setPhotos(remaining);
      if (!remaining.some(photo => photo.key === currentKey)) setCurrentKey(remaining[0]?.key || '');
    }
    setSearchParams(next, { replace: true });
  };

  const addFiles = fileList => {
    const files = [...(fileList || [])].filter(file => file.type.startsWith('image/') || /\.hei[cf]$/i.test(file.name));
    if (!files.length) {
      notify.error('Escolha fotos em JPG, PNG ou WebP.');
      return;
    }
    const items = files.map(localPhotoItem);
    setPhotos(list => [...list.filter(photo => !photo.hidden), ...items, ...list.filter(photo => photo.hidden)]);
    setCurrentKey(items[0].key);
  };

  const removePhoto = key => {
    const list = photosRef.current;
    const index = list.findIndex(photo => photo.key === key);
    if (index < 0) return;
    if (list[index].thumbUrl) URL.revokeObjectURL(list[index].thumbUrl);
    const next = list.filter(photo => photo.key !== key);
    setPhotos(next);
    if (key === currentKey) setCurrentKey(next[Math.min(index, next.length - 1)]?.key || '');
    workersRef.current?.view.call('close', { key }).catch(() => {});
  };

  // "Nova edição": tira todas as fotos (do Drive e do computador), desvincula o imóvel e volta ao começo. O que falta
  // gravar no imóvel vai antes. Fotos do computador não ficam salvas em lugar nenhum: com elas, pede confirmação.
  const clearAll = () => {
    persistEdits(photosRef.current);
    flushSaves();
    syncRef.current.propertyId = '';
    photosRef.current.forEach(photo => {
      if (photo.thumbUrl) URL.revokeObjectURL(photo.thumbUrl);
      workersRef.current?.view.call('close', { key: photo.key }).catch(() => {});
    });
    analysisRuns.current = new Map();
    blobCache.current = new Map();
    setPhotos([]);
    setCurrentKey('');
    setConfirmClear(false);
    focusStart.current = true;
    const next = new URLSearchParams(searchParams);
    next.delete('imovel');
    next.delete('foto');
    setSearchParams(next, { replace: true });
  };
  const localCount = photos.filter(photo => photo.source === 'local').length;
  const startOver = () => (localCount ? setConfirmClear(true) : clearAll());

  const retryPhoto = photo => {
    analysisRuns.current.delete(photo.key);
    patch(photo.key, { status: 'pending', error: '' });
    setCurrentKey(photo.key);
    if (photo.key === currentKey) setReopen(value => value + 1);
  };

  // tag: mudanças seguidas no mesmo controle contam como um passo só do desfazer.
  const updateSettings = (next, tag = '') => {
    if (!current) return;
    const at = Date.now();
    patch(current.key, photo => ({ settings: next, history: recordChange(photo.history, photo.settings, { tag, at }) }));
  };
  const stepHistory = step => { if (current?.settings) patch(current.key, photo => step(photo.history, photo.settings) || {}); };
  const undo = current?.settings && current.history.past.length ? () => stepHistory(undoChange) : null;
  const redo = current?.settings && current.history.future.length ? () => stepHistory(redoChange) : null;

  // Ferramentas da foto aberta: cortar e borrar.
  const openTool = id => {
    if (id === 'crop') setCropDraft(settings?.crop || WHOLE);
    setToolState({ key: currentKey, id });
  };
  const closeTool = () => setToolState({ key: '', id: '' });
  const applyCrop = () => {
    const crop = sanitizeCrop(cropDraft);
    if (JSON.stringify(crop) !== JSON.stringify(settings.crop || null)) updateSettings({ ...settings, crop });
    closeTool();
  };
  const aspect = stageSize ? stageSize.width / stageSize.height : 4 / 3;
  const chooseRatio = ratio => setCropDraft(draft => (ratio === 'free' ? { ...draft, ratio }
    : ratioCrop(ratio, aspect, { x: draft.x + draft.w / 2, y: draft.y + draft.h / 2 })));
  // Mover uma área em sequência é um passo só do desfazer; criar ou tirar é sempre um passo próprio.
  const changeBlurs = blurs => updateSettings({ ...settings, blurs }, blurs.length === settings.blurs.length ? 'blurs' : '');
  const transform = stageSize && look ? photoTransform({ ...stageSize, ...look }) : null;
  const addBlur = () => {
    changeBlurs(sanitizeBlurs([...settings.blurs, blurFromView(transform, { x: 0.4, y: 0.42, w: 0.2, h: 0.16 })]));
    setBlurFocus(value => value + 1);
  };
  // Trocar de foto com o corte aberto aplica o corte: quem ajustou e seguiu adiante não perde o que fez.
  const selectPhoto = key => {
    if (key === currentKey) return;
    if (cropping) applyCrop();
    setCurrentKey(key);
  };

  // Capa de post com a foto aberta como principal. Fotos do Drive levam os ajustes guardados no imóvel (a capa já
  // recebe pelo aviso entre abas o que ainda está sendo gravado); a do computador vai junto, na mesma aba.
  const openCover = () => {
    if (!current?.analysis) return;
    if (persistEdits(photosRef.current)) flushSaves();
    handPhotoToCover({
      propertyId: property ? property.id : '',
      // O estado atual das fotos do Drive vai junto: a capa não espera a gravação terminar.
      edits: photosRef.current.filter(photo => photo.source === 'drive' && photo.analysis && photo.settings)
        .map(photo => ({ driveId: photo.driveId, analysis: photo.analysis, settings: savedSettings(photo) })),
      enhance: !original, // com "Originais", a capa também começa sem realce
      lead: current.source === 'drive' ? { kind: 'drive', driveId: current.driveId }
        : { kind: 'local', blob: current.file, name: current.name, edit: { analysis: current.analysis, settings: current.settings } },
    });
    navigate(property ? `/capa-post?imovel=${property.id}` : '/capa-post');
  };

  // O ajuste da foto aberta vai para as outras já analisadas (como diferença do automático de cada uma). Desfazer
  // devolve o ajuste anterior das fotos que ninguém mexeu depois.
  const applyToOthers = () => {
    if (!current?.analysis || !current.settings) return;
    const source = current;
    const targets = listed.filter(photo => photo.key !== source.key && photo.analysis);
    if (!targets.length) return;
    const at = Date.now();
    const previous = new Map(targets.map(photo => [photo.key, { settings: photo.settings, history: photo.history }]));
    const copied = new Map(targets.map(photo => [photo.key,
      copySettings(source.settings, source.analysis, photo.settings || defaultSettings(photo.analysis), photo.analysis)]));
    setPhotos(list => list.map(photo => (copied.has(photo.key) ? { ...photo, settings: copied.get(photo.key), history: recordChange(photo.history, photo.settings, { at }) } : photo)));
    const undoAll = () => setPhotos(list => list.map(photo => (copied.has(photo.key) && photo.settings === copied.get(photo.key) ? { ...photo, ...previous.get(photo.key) } : photo)));
    const waiting = listed.filter(photo => photo.key !== source.key && !photo.analysis && photo.status !== 'error').length;
    notify.success(`Ajuste usado em ${targets.length} ${targets.length === 1 ? 'foto' : 'fotos'}.`, {
      description: `Cada foto mantém a própria inclinação, o corte, o borrado e o céu.${waiting ? ` ${waiting} ainda carregando ficam no automático.` : ''}`,
      duration: 8000,
      action: { label: 'Desfazer', onClick: undoAll },
    });
  };
  const othersReady = listed.filter(photo => photo.key !== currentKey && photo.analysis).length;

  // O que os atalhos do teclado usam, sempre com o estado mais recente.
  useEffect(() => {
    shortcuts.current = {
      original, undo, redo, tool, selectPhoto, closeTool,
      move: step => {
        const target = listedIndex < 0 || busy ? null : listed[listedIndex + step];
        if (target) rearrange(list => movePhoto(list, currentKey, target.key));
        return Boolean(target);
      },
    };
  });

  // ← e → passam para a foto anterior e a próxima, e com Shift mudam a foto aberta de lugar; Ctrl+Z desfaz. Fora de
  // campos, controles deslizantes (menos o desfazer) e janelas abertas.
  const goTo = useCallback(step => {
    const list = photosRef.current;
    const next = list[list.findIndex(photo => photo.key === currentKeyRef.current) + step];
    if (!next) return false;
    shortcuts.current.selectPhoto(next.key);
    return true;
  }, []);
  useEffect(() => {
    const handleKey = event => {
      const target = event.target instanceof Element ? event.target : null;
      if (event.defaultPrevented || event.altKey) return;
      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        const change = key === 'y' || (key === 'z' && event.shiftKey) ? shortcuts.current.redo : key === 'z' ? shortcuts.current.undo : null;
        if (!change || shortcuts.current.tool === 'crop' || target?.closest('input:not([type="range"]), textarea, select, [contenteditable="true"], [role="dialog"]')) return;
        event.preventDefault();
        change();
        return;
      }
      if (event.key === 'Escape' && shortcuts.current.tool && !target?.closest('[role="dialog"]')) { shortcuts.current.closeTool(); return; }
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!step) return;
      if (target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="slider"], [role="radiogroup"], [role="listbox"], [role="menu"], [role="dialog"]')) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (event.shiftKey ? shortcuts.current.move(step) : goTo(step)) event.preventDefault();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [goTo]);

  // JPG final de uma foto, no tamanho escolhido, com os ajustes dela (ou sem realce, só com as áreas borradas) e a marca
  // d'água, se ligada.
  const exportBlob = async photo => {
    if (original) {
      const now = photosRef.current.find(item => item.key === photo.key) || photo;
      const { blob } = await withSource(photo, source => workers().batch.call('export', { blob: source, original: true, settings: now.settings, maxSide: preset.maxSide, quality: preset.quality, watermark: stamp }));
      return blob;
    }
    const photoAnalysis = await ensureAnalysis(photo);
    const latest = photosRef.current.find(item => item.key === photo.key) || photo;
    const { blob } = await withSource(latest, source => workers().batch.call('export', {
      blob: source, analysis: photoAnalysis, settings: latest.settings || defaultSettings(photoAnalysis), maxSide: preset.maxSide, quality: preset.quality, watermark: stamp,
    }));
    return blob;
  };
  // Número na ordem do anúncio; foto que está fora dele sai sem número.
  const fileNameFor = (photo, withCode) => {
    const index = photosRef.current.filter(item => !item.hidden).findIndex(item => item.key === photo.key);
    return enhancedPhotoName({ index: index < 0 ? null : index, name: photo.name, code: withCode ? property?.code : '' });
  };
  // Trata as fotos uma a uma, com as próximas já baixando. Devolve { done: [{ photo, blob }], failed }, ou null se parou.
  const renderPhotos = async (list, onStep, stopped = () => false) => {
    const done = [];
    let failed = 0;
    for (const [position, photo] of list.entries()) {
      if (!aliveRef.current || stopped()) return null;
      onStep(position, photo, done);
      list.slice(position + 1, position + 1 + DOWNLOAD_AHEAD).forEach(next => {
        photoBlob(photosRef.current.find(item => item.key === next.key) || next).catch(() => {});
      });
      try {
        done.push({ photo, blob: await exportBlob(photo) });
      } catch {
        failed += 1;
      }
    }
    return aliveRef.current && !stopped() ? { done, failed } : null;
  };
  const zipFiles = async (files, failed, total) => {
    const zipName = enhancedZipName(property, { watermark: Boolean(stamp), original });
    saveBlob(createZip(await Promise.all(files.map(async ({ name, blob }) => ({ name, data: new Uint8Array(await blob.arrayBuffer()) })))), zipName);
    if (failed) notify.warning(`${files.length} de ${total} fotos no .zip.`, { description: `${failed === 1 ? '1 foto não pôde ser gerada' : `${failed} fotos não puderam ser geradas`}.` });
    else notify.success(`${files.length} ${files.length === 1 ? 'foto baixada' : 'fotos baixadas'} em ${zipName}.`);
  };

  const exportCurrent = async share => {
    if (!current || busy) return;
    const photo = current;
    setExportState({ kind: 'one', key: photo.key, done: 0, total: 1, doneKeys: new Set() });
    try {
      const blob = await exportBlob(photo);
      const name = fileNameFor(photo, true);
      let shared = false;
      if (share) {
        try {
          await navigator.share({ files: [jpegFile(blob, name)] });
          shared = true;
        } catch (error) {
          // A foto demorou e o navegador não deixa mais abrir o compartilhamento: baixa no lugar.
          if (error?.name !== 'NotAllowedError') throw error;
        }
      }
      if (!shared) {
        saveBlob(blob, name);
        notify.success(`Foto baixada: ${name}`);
      }
    } catch (error) {
      if (error?.name !== 'AbortError' && aliveRef.current) notify.error(error?.message || 'Não foi possível gerar a foto.');
    } finally {
      if (aliveRef.current) setExportState(null);
    }
  };

  const exportAll = async () => {
    const list = photosRef.current.filter(photo => !photo.hidden && photo.status !== 'error');
    if (!list.length || busy) return;
    const result = await renderPhotos(list, (position, photo, done) => setExportState({
      kind: 'all', key: photo.key, done: position, total: list.length, doneKeys: new Set(done.map(item => item.photo.key)),
    }));
    if (!result) return;
    setExportState(null);
    if (!result.done.length) {
      notify.error('Não foi possível gerar as fotos. Tente novamente.');
      return;
    }
    await zipFiles(result.done.map(({ photo, blob }) => ({ name: fileNameFor(photo, false), blob })), result.failed, list.length);
  };

  // Compartilhar todas pelo celular: prepara as fotos e espera um novo toque para abrir o compartilhamento.
  const closeShare = () => {
    shareRun.current += 1;
    setShare(null);
    setExportState(state => (state?.kind === 'share' ? null : state));
  };
  const prepareShare = async () => {
    const list = photosRef.current.filter(photo => !photo.hidden && photo.status !== 'error');
    if (!list.length || busy) return;
    shareRun.current += 1;
    const run = shareRun.current;
    setExportState({ kind: 'share', key: '', done: 0, total: list.length, doneKeys: new Set() });
    const result = await renderPhotos(list, position => setShare({ step: 'preparing', done: position, total: list.length }), () => shareRun.current !== run);
    if (!result) return;
    setExportState(null);
    if (!result.done.length) {
      setShare(null);
      notify.error('Não foi possível preparar as fotos. Tente novamente.');
      return;
    }
    const files = result.done.map(({ photo, blob }) => jpegFile(blob, fileNameFor(photo, true)));
    setShare({ step: 'ready', batches: shareBatches(files, shareLimits()), shared: new Set(), failed: result.failed, total: list.length });
  };
  const shareBatch = async index => {
    try {
      await navigator.share({ files: share.batches[index] });
      setShare(state => (state?.step === 'ready' ? { ...state, shared: new Set(state.shared).add(index) } : state));
    } catch (error) {
      if (error?.name !== 'AbortError') notify.error('O celular não conseguiu compartilhar estas fotos. Baixe em .zip.');
    }
  };
  const zipShared = async () => {
    const files = share.batches.flat();
    closeShare();
    await zipFiles(files.map(file => ({ name: file.name, blob: file })), share.failed, share.total);
  };

  const handleDrop = event => {
    event.preventDefault();
    setDropOver(false);
    if (event.dataTransfer?.files?.length) addFiles(event.dataTransfer.files);
  };

  if (!supported) {
    return <div className={`${surfaceClass} mx-auto max-w-xl p-6 text-sm text-gray-600`} role="alert">
      Este navegador não consegue tratar fotos aqui. Abra o sistema no Chrome, Edge, Firefox ou Safari atualizados.
    </div>;
  }

  const allLabel = exportState?.kind === 'all' ? `Gerando ${exportState.done + 1} de ${exportState.total}…` : `Baixar todas (.zip)${exportable.length ? ` · ${exportable.length}` : ''}`;
  const presetPicker = <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tamanho das fotos">
    {EXPORT_PRESETS.map(option => <button key={option.id} type="button" role="radio" aria-checked={presetId === option.id} disabled={busy} onClick={() => setPresetId(option.id)}
      className={`min-h-14 rounded-xl border-2 px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 disabled:opacity-60 ${presetId === option.id ? 'border-[#C08C35] bg-amber-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
      <span className="block text-sm font-bold text-gray-900">{option.label}</span>
      <span className="block text-xs text-gray-500">{option.detail}</span>
    </button>)}
  </div>;
  const exportButtons = <div className={mobile ? 'flex items-center gap-2' : 'space-y-2'} role="group" aria-label="Baixar as fotos">
    <Button size={mobile ? 'md' : 'lg'} className={mobile ? 'min-w-0 flex-1' : 'w-full'} disabled={!current || busy || current.status === 'error'} loading={exportState?.kind === 'one'} loadingLabel="Gerando…" onClick={() => exportCurrent(false)}>
      <Download className="h-4 w-4" aria-hidden="true" />{mobile ? 'Baixar esta' : 'Baixar esta foto'}
    </Button>
    {canShare && <Button variant="secondary" size="icon" disabled={!current || busy} onClick={() => (exportable.length > 1 ? setShare({ step: 'choose' }) : exportCurrent(true))} aria-label="Compartilhar fotos" title="Compartilhar"><Share2 className="h-4 w-4" aria-hidden="true" /></Button>}
    <Button variant="secondary" size={mobile ? 'md' : 'lg'} className={mobile ? '' : 'w-full'} disabled={exportable.length < 2 || busy} loading={exportState?.kind === 'all'} loadingLabel={allLabel} onClick={exportAll}
      aria-label={allLabel}>
      <FolderDown className="h-4 w-4" aria-hidden="true" />{mobile ? 'Todas (.zip)' : allLabel}
    </Button>
  </div>;

  const emptyStage = propertyLoading
    ? <p className="flex items-center gap-2 text-sm text-slate-300"><LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />Buscando as fotos do imóvel…</p>
    : <div className="max-w-md px-6 text-center">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-[#E2B867]"><WandSparkles className="h-7 w-7" aria-hidden="true" /></span>
      <p className="text-xl font-bold text-white [text-wrap:balance]">Fotos do anúncio prontas em segundos</p>
      <p className="mt-2 text-sm leading-6 text-slate-300">Escolha um imóvel para abrir as fotos dele (da pasta do Drive ou do álbum do Google Fotos), ou envie fotos do celular ou do computador. O editor clareia, recupera as janelas, corrige a cor e endireita. As fotos originais não mudam.</p>
      <Button ref={startButtonRef} className="mt-5" onClick={() => fileInputRef.current?.click()}><ImagePlus className="h-4 w-4" aria-hidden="true" />Enviar fotos</Button>
      {!mobile && <p className="mt-3 text-xs text-slate-400">ou arraste as fotos para cá</p>}
    </div>;

  return <div className={`mx-auto grid w-full max-w-7xl gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start ${mobile ? 'pb-24' : ''}`}>
    <section className={`${surfaceClass} relative overflow-hidden lg:sticky lg:top-4`} aria-label="Foto em edição"
      onDragOver={event => { event.preventDefault(); setDropOver(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDropOver(false); }} onDrop={handleDrop}>
      {current && <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 sm:px-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-gray-900" title={current.name}>{current.name}</p>
          <p className="text-xs text-gray-500">{current.hidden ? 'Fora do anúncio' : `Foto ${listedIndex + 1} de ${listed.length}`}{current.previewOnly ? ' · HEIC: editada pela prévia do Drive (2048 px)' : ''}</p>
        </div>
        <div className="flex items-center gap-2">
          {photos.length > 1 && <div role="group" aria-label="Trocar de foto" className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            {[{ step: -1, key: 'ArrowLeft', label: 'Foto anterior', arrow: '←', icon: <ChevronLeft className="h-4 w-4" aria-hidden="true" />, off: currentIndex <= 0 },
              { step: 1, key: 'ArrowRight', label: 'Próxima foto', arrow: '→', icon: <ChevronRight className="h-4 w-4" aria-hidden="true" />, off: currentIndex >= photos.length - 1 }].map(({ step, key, label, arrow, icon, off }) =>
              <button key={key} type="button" disabled={off} onClick={() => goTo(step)} aria-label={label} aria-keyshortcuts={key} title={`${label} (${arrow})`}
                className="grid min-h-9 w-9 place-items-center rounded-[10px] text-gray-500 transition hover:bg-white hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent">
                {icon}
              </button>)}
          </div>}
          {!original && !tool && <StageModeSwitch mode={mode} onModeChange={setMode} />}
        </div>
      </header>}
      <div className={`relative grid place-items-center bg-[#1f2328] ${mobile ? 'h-[52dvh] min-h-[280px]' : 'h-[min(64dvh,720px)] min-h-[360px]'}`}>
        {current ? <>
          <BeforeAfterStage size={shownSize} ready={stageReady} busy={stageReady && slowRender} mode={original ? 'original' : mode}
            beforeRef={beforeRef} afterRef={afterRef} photoName={current.name} watermark={stamp} zoom={zoom} boxRef={stageBoxRef} pinchRef={pinchRef}>
            {cropping && !look?.crop ? <CropOverlay crop={cropDraft} aspect={aspect} onChange={setCropDraft} onApply={applyCrop} onCancel={closeTool} />
              : tool === 'blur' && transform && settings ? <BlurOverlay blurs={settings.blurs} transform={transform} pinchRef={pinchRef} focusLast={blurFocus} onChange={changeBlurs}
                onFull={() => notify.error('Esta foto já tem o máximo de áreas borradas.')} /> : null}
          </BeforeAfterStage>
          {!stageReady && !stageFailed && <p className="absolute flex items-center gap-2 text-sm text-slate-300"><LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />Abrindo a foto…</p>}
          {stageFailed && <div role="alert" className="absolute max-w-sm px-6 text-center text-sm text-slate-200">
            <p>{current.error || stage.error}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => retryPhoto(current)}>Tentar de novo</Button>
          </div>}
        </> : emptyStage}
        {dropOver && <div className="pointer-events-none absolute inset-3 grid place-items-center rounded-xl border-[3px] border-dashed border-[#C08C35] bg-slate-950/60 text-lg font-bold text-white">Solte as fotos aqui</div>}
      </div>
      {current && <StageToolbar tool={tool} onTool={openTool} disabled={!stageReady || !settings || busy} original={original} zoom={zoom} history={{ undo, redo }}
        cropped={Boolean(settings?.crop)} blurCount={settings?.blurs.length || 0}
        crop={{ value: cropDraft, onRatio: chooseRatio, onApply: applyCrop, onCancel: closeTool, onClear: () => setCropDraft(WHOLE) }}
        blur={{ count: settings?.blurs.length || 0, onAdd: addBlur, onDone: closeTool }} />}
      {photos.length > 0 && <PhotoStrip photos={photos} currentKey={currentKey} onSelect={selectPhoto} onRetry={retryPhoto}
        onRemove={photo => (photo.source === 'drive' ? rearrange(list => hidePhoto(list, photo.key)) : removePhoto(photo.key))} onShow={photo => rearrange(list => showPhoto(list, photo.key))}
        onAdd={() => fileInputRef.current?.click()} onClear={startOver} locked={busy} exportState={exportState?.kind === 'all' ? exportState : null}
        order={{ state: property ? orderState : '', custom: Boolean(property && drive.files.length && selectionOf(photos, folderIds)), onMove: (key, target) => rearrange(list => movePhoto(list, key, target)), onReset: resetOrder, onRetry: () => orderSaver.flush() }} />}
      <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={event => { addFiles(event.target.files); event.target.value = ''; }} />
    </section>

    <div className={`${surfaceClass} space-y-5 p-4 sm:p-5`}>
      <Section title="Imóvel" action={property && <Link to={`/properties-map?property=${property.id}`} className="text-xs font-bold text-primary hover:underline">Ver no mapa</Link>}>
        <TaskPropertyPicker property={property} onSelect={selectProperty} showSelectedProperty={false} />
        {propertyId && <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <Home className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1 text-sm" aria-live="polite">
            {propertyLoading ? <p className="flex items-center gap-2 text-gray-500"><LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />Carregando imóvel e fotos…</p>
              : property ? <>
                <p className="break-words font-bold text-gray-900">{property.title}</p>
                <p className="text-xs text-gray-500">{[property.code, property.neighborhood, property.city].filter(Boolean).join(' · ')}</p>
                {drive.status === 'ok' && <p className="mt-1 text-xs text-gray-500">{drive.files.length} {drive.files.length === 1 ? 'foto' : 'fotos'} {photoSourceNames(property.driveFolderUrl).inPlace}</p>}
              </> : <p className="text-red-600">{propertyError || 'Imóvel não encontrado.'}</p>}
          </div>
          <button type="button" onClick={() => selectProperty(null)} aria-label="Desvincular imóvel" title="Desvincular imóvel" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-slate-200 hover:text-gray-700"><X className="h-4 w-4" /></button>
        </div>}
        {property && photoSourceNotice(drive.status, property.driveFolderUrl) && <div role="status" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          <FolderOpen className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            {photoSourceNotice(drive.status, property.driveFolderUrl, 'envie as fotos do computador')}{drive.status === 'error' && drive.message ? ` ${drive.message}` : ''}
            {(drive.status === 'missing' || drive.status === 'unreachable') && <> <Link to={`/properties-map?property=${property.id}`} className="font-bold underline">Abrir o imóvel</Link></>}
          </p>
        </div>}
        {!photos.length && <Button variant="secondary" size="sm" className="w-full" onClick={() => fileInputRef.current?.click()}><ImagePlus className="h-4 w-4" aria-hidden="true" />Enviar fotos do computador ou celular</Button>}
      </Section>

      <Section title="Como as fotos saem">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Como as fotos saem">
          {OUTPUTS.map(({ id, label, detail, icon }) => { const Icon = icon; return <button key={id} type="button" role="radio" aria-checked={output === id} disabled={busy} onClick={() => setOutput(id)}
            className={`min-h-14 rounded-xl border-2 px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 disabled:opacity-60 ${output === id ? 'border-[#C08C35] bg-amber-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
            <span className="flex items-center gap-1.5 text-sm font-bold text-gray-900"><Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{label}</span>
            <span className="block text-xs text-gray-500">{detail}</span>
          </button>; })}
        </div>
        {original
          ? <p className="text-xs leading-5 text-gray-500">As fotos saem do jeito que foram tiradas: sem clarear, sem acertar a cor, sem endireitar e sem cortar. As áreas borradas continuam borradas.{property ? ' Os ajustes salvos no imóvel continuam guardados para quando voltar às realçadas.' : ''}</p>
          : <div className="pt-2">
            <AdjustPanel photo={current?.status === 'error' ? null : current} onChange={updateSettings} othersCount={othersReady} onApplyToOthers={applyToOthers} busy={busy}
              status={<SaveStatus photo={current} saveState={saveState} saved={savedEdits} onRetry={retrySave} />} />
          </div>}
      </Section>

      <WatermarkPanel settings={watermark} onChange={setWatermark} disabled={busy} />

      <Section title="Baixar">
        {presetPicker}
        {(stamp || original) && <p className="flex items-center gap-1.5 text-xs font-semibold text-[#315B78]">
          {stamp ? <Stamp className="h-3.5 w-3.5" aria-hidden="true" /> : <Images className="h-3.5 w-3.5" aria-hidden="true" />}
          {original ? (stamp ? "Originais, com marca d'água" : 'Originais, sem realce') : "Com marca d'água"}
        </p>}
        {!mobile && exportButtons}
        {property?.code && <p className="text-xs leading-5 text-gray-500">Os arquivos saem com o código {property.code}, na ordem das miniaturas.</p>}
      </Section>

      <Section title="Capa de post">
        <Button variant="secondary" className="w-full" disabled={!current?.analysis || busy} onClick={openCover}>
          <ImagePlus className="h-4 w-4" aria-hidden="true" />Criar capa com esta foto
        </Button>
      </Section>
    </div>
    <ConfirmModal isOpen={confirmClear} onClose={() => setConfirmClear(false)} onConfirm={clearAll} confirmColor="red"
      title="Começar uma nova edição?" confirmText="Limpar tudo" cancelText="Continuar editando"
      message={`${localCount === 1 ? 'A foto enviada do computador vai sair da edição, e os ajustes dela se perdem' : `As ${localCount} fotos enviadas do computador vão sair da edição, e os ajustes delas se perdem`}. Baixe antes o que quiser guardar.${property ? ' As fotos do imóvel continuam com os ajustes salvos nele.' : ''}`} />
    {share && <SharePhotosDialog state={share} count={exportable.length} onClose={closeShare} onAll={prepareShare} onShare={shareBatch} onZip={zipShared}
      onOne={() => { closeShare(); exportCurrent(true); }} />}
    {mobile && <div className="mobile-safe-bottom fixed inset-x-0 bottom-0 z-[60] border-t border-slate-200 bg-white/95 px-4 pt-3 shadow-[0_-8px_24px_rgba(15,23,42,.08)] backdrop-blur">{exportButtons}</div>}
  </div>;
}
