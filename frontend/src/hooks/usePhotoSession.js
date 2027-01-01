import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { propertyDriveImageUrl, propertyDriveThumbUrl, savePropertyPhotoEdits, savePropertyPhotoSelection } from '../services/api';
import { guessRoom } from '../utils/photoDesk';
import { announcePhotoEdits, driveAspect, driveLongSide, needsAnalysis, photoEditMap } from '../utils/photoEditStore';
import { createEditSaver } from '../utils/photoEditSaver';
import { defaultSettings } from '../utils/photoEnhance';
import { createPhotoWorker } from '../utils/photoEnhanceClient';
import { createLatestSaver } from '../utils/latestSaver';
import { arrangePhotos, selectionOf } from '../utils/photoSelection';
import { isHeicFile } from '../utils/propertyPhotoTools';
import { EMPTY_HISTORY, recordChange, redoChange, undoChange } from '../utils/settingsHistory';

const ANALYZE_AT_ONCE = 3;
const SAVE_DELAY = 400;
const ORDER_WAIT = 1500;
const KEEP_BLOBS = 4;

const blank = { hidden: false, fresh: false, room: '', history: EMPTY_HISTORY, longSide: null, previewOnly: false, status: 'pending', analysis: null, settings: null, error: '' };

// Foto do Drive já analisada antes (por qualquer pessoa) abre pronta, com o ajuste guardado no imóvel. Com a análise de uma
// versão anterior das contas, é analisada de novo e continua com o ajuste que alguém fez.
const drivePhoto = (file, saved, more) => {
  const photo = { ...blank, key: `drive:${file.id}`, source: 'drive', driveId: file.id, name: file.name, room: file.room || '', guess: guessRoom(file.name), longSide: driveLongSide(file), aspect: driveAspect(file), previewOnly: isHeicFile(file), thumbUrl: propertyDriveThumbUrl(file.id), ...more };
  if (!saved) return photo;
  if (needsAnalysis(saved)) return { ...photo, settings: saved.settings };
  const analysis = { ...saved.analysis, longSide: photo.longSide ?? saved.analysis.longSide };
  return { ...photo, status: 'ready', analysis, settings: saved.settings || defaultSettings(analysis) };
};
let localCount = 0;
const localPhoto = file => { localCount += 1; return { ...blank, key: `local-${localCount}`, source: 'local', file, name: file.name, guess: guessRoom(file.name), thumbUrl: '' }; };
export const isPhotoFile = file => file.type.startsWith('image/') || /\.hei[cf]$/i.test(file.name);

const firstPhotos = ({ source, saved, locals }) => {
  const { listed, hidden, fresh } = arrangePhotos(source.files, source.selection);
  return [
    ...listed.map(file => drivePhoto(file, saved.get(file.id), { fresh: fresh.has(file.id) })),
    ...locals.map(localPhoto),
    ...hidden.map(file => drivePhoto(file, saved.get(file.id), { hidden: true })),
  ];
};

async function fetchBlob(url) {
  const response = await fetch(url, { credentials: 'include' });
  if (!response.ok) throw new Error('Não foi possível baixar a foto do imóvel.');
  return response.blob();
}

/**
 * As fotos abertas na mesa (do imóvel e do computador) e tudo o que as muda. Os ajustes, a ordem e os cômodos das fotos do
 * imóvel são gravados nele sozinhos; as do computador não ficam em lugar nenhum. O tratamento roda em dois workers: `view`,
 * da foto aberta, e `batch`, para analisar, fazer as miniaturas e exportar. Trocar de imóvel monta tudo de novo.
 */
export default function usePhotoSession(start) {
  const propertyId = start.property?.id || null;
  const [photos, setPhotos] = useState(() => firstPhotos(start));
  const [savedEdits, setSavedEdits] = useState(start.saved);
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | error
  const [orderState, setOrderState] = useState(''); // '' | saving | saved | error
  const photosRef = useRef(photos);
  const aliveRef = useRef(true);
  const workersRef = useRef(null);
  const analysisRuns = useRef(new Map());
  const blobCache = useRef(new Map());
  useEffect(() => { photosRef.current = photos; }, [photos]);

  const workers = useCallback(() => {
    if (!workersRef.current) workersRef.current = { view: createPhotoWorker(), batch: createPhotoWorker() };
    return workersRef.current;
  }, []);

  // ===== Gravar no imóvel =====
  const [editSaver] = useState(() => createEditSaver({
    save: (list, options) => savePropertyPhotoEdits(propertyId, list, options),
    sent: new Map(photos.filter(photo => start.saved.has(photo.driveId)).map(photo => [photo.driveId, { settings: start.saved.get(photo.driveId).settings, analysis: photo.analysis }])),
    onState: setSaveState,
    onSaved: saved => setSavedEdits(photoEditMap(saved)),
    onQueued: list => announcePhotoEdits(propertyId, list), // a capa aberta em outra aba acompanha na hora
  }));
  const [orderSaver] = useState(() => createLatestSaver((id, selection, options) => savePropertyPhotoSelection(id, selection, options), { onState: setOrderState }));
  useEffect(() => {
    if (!propertyId) return undefined;
    const timer = setTimeout(() => { if (editSaver.track(photos)) editSaver.flush(); }, SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [photos, propertyId, editSaver]);
  useEffect(() => {
    aliveRef.current = true;
    // Sair da página ou fechar a aba logo depois de mexer: o que falta gravar vai junto.
    const leave = () => {
      if (!propertyId) return;
      editSaver.track(photosRef.current);
      editSaver.flush({ keepalive: true });
      orderSaver.flush({ keepalive: true });
    };
    window.addEventListener('pagehide', leave);
    return () => {
      aliveRef.current = false;
      window.removeEventListener('pagehide', leave);
      leave();
      workersRef.current?.view.terminate();
      workersRef.current?.batch.terminate();
      workersRef.current = null;
      photosRef.current.forEach(photo => { if (photo.source === 'local' && photo.thumbUrl) URL.revokeObjectURL(photo.thumbUrl); });
    };
  }, [propertyId, editSaver, orderSaver]);

  // ===== Mudar as fotos =====
  const patch = useCallback((key, changes) => setPhotos(list => list.map(photo => (photo.key === key ? { ...photo, ...(typeof changes === 'function' ? changes(photo) : changes) } : photo))), []);
  // `tag`: mudanças seguidas no mesmo controle contam como um passo só do desfazer.
  const change = useCallback((key, next, tag = '') => {
    const at = Date.now();
    patch(key, photo => {
      if (!photo.settings) return {};
      const settings = typeof next === 'function' ? next(photo.settings, photo.analysis) : next;
      return settings === photo.settings ? {} : { settings, history: recordChange(photo.history, photo.settings, { tag, at }) };
    });
  }, [patch]);
  const undo = useCallback(key => patch(key, photo => undoChange(photo.history, photo.settings) || {}), [patch]);
  const redo = useCallback(key => patch(key, photo => redoChange(photo.history, photo.settings) || {}), [patch]);
  // Muda várias fotos já analisadas. Devolve quantas mudaram e como desfazer (as que ninguém mexeu depois).
  const changeMany = useCallback((keys, next) => {
    const at = Date.now();
    const wanted = new Set(keys);
    const before = new Map(), after = new Map();
    photosRef.current.forEach(photo => {
      if (!wanted.has(photo.key) || !photo.analysis || !photo.settings) return;
      before.set(photo.key, { settings: photo.settings, history: photo.history });
      after.set(photo.key, next(photo.settings, photo.analysis));
    });
    setPhotos(list => list.map(photo => (after.has(photo.key) ? { ...photo, settings: after.get(photo.key), history: recordChange(photo.history, photo.settings, { at }) } : photo)));
    return { count: after.size, undo: () => setPhotos(list => list.map(photo => (after.has(photo.key) && photo.settings === after.get(photo.key) ? { ...photo, ...before.get(photo.key) } : photo))) };
  }, []);

  // Ordem, fora do anúncio e cômodos. Devolve como desfazer, ou null se nada mudou.
  const folderIds = useMemo(() => start.source.files.map(file => file.id), [start.source.files]);
  const arrange = useCallback(change => {
    const apply = next => {
      photosRef.current = next;
      setPhotos(next);
      if (propertyId && next.some(photo => photo.source === 'drive')) orderSaver.queue(propertyId, selectionOf(next, folderIds));
    };
    const before = photosRef.current;
    const next = change(before);
    if (next === before) return null;
    apply(next);
    const places = new Map(before.map((photo, index) => [photo.key, { index, hidden: photo.hidden, room: photo.room }]));
    return () => apply([...photosRef.current].sort((a, b) => (places.get(a.key)?.index ?? 1e6) - (places.get(b.key)?.index ?? 1e6))
      .map(photo => { const was = places.get(photo.key); return was ? { ...photo, hidden: was.hidden, room: was.room } : photo; }));
  }, [propertyId, folderIds, orderSaver]);
  const resetOrder = () => arrange(list => {
    const place = new Map(folderIds.map((id, index) => [id, index]));
    const back = list.map(photo => ({ ...photo, hidden: false }));
    return [...back.filter(photo => photo.source === 'drive').sort((a, b) => place.get(a.driveId) - place.get(b.driveId)), ...back.filter(photo => photo.source !== 'drive')];
  });
  const ids = photos.filter(photo => photo.source === 'drive' && !photo.hidden).map(photo => photo.driveId);
  const customOrder = Boolean(propertyId) && (ids.length !== folderIds.length || ids.some((id, index) => id !== folderIds[index]));

  const addFiles = fileList => {
    const items = [...(fileList || [])].filter(isPhotoFile).map(localPhoto);
    setPhotos(list => [...list.filter(photo => !photo.hidden), ...items, ...list.filter(photo => photo.hidden)]);
    return items;
  };

  // ===== Abrir e analisar =====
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
  const thumbBlob = useCallback(photo => (photo.source === 'drive' ? fetchBlob(propertyDriveThumbUrl(photo.driveId)) : Promise.resolve(photo.thumbBlob || photo.file)), []);

  // Análise pela miniatura (leve): dá o diagnóstico e a correção automática de cada foto.
  const ensureAnalysis = useCallback(photo => {
    if (photo.analysis) return Promise.resolve(photo.analysis);
    const runs = analysisRuns.current;
    if (runs.has(photo.key)) return runs.get(photo.key);
    const run = (async () => {
      const local = photo.source === 'local';
      const result = await workers().batch.call('analyze', { blob: await thumbBlob(photo), thumbnail: local });
      // Lado maior da foto original: o da pasta do Drive, ou o da própria foto enviada.
      const analysis = { ...result.analysis, longSide: local ? Math.max(result.width, result.height) : photo.longSide };
      const thumb = local ? { thumbBlob: result.thumb, thumbUrl: URL.createObjectURL(result.thumb) } : {};
      patch(photo.key, item => ({ ...thumb, status: 'ready', analysis, settings: item.settings || defaultSettings(analysis), error: '' }));
      return analysis;
    })();
    runs.set(photo.key, run);
    run.catch(error => {
      runs.delete(photo.key);
      // Worker fechado com a página ainda aberta (o React monta duas vezes no desenvolvimento): volta para a fila.
      if (error.code === 'closed') { if (aliveRef.current) patch(photo.key, { status: 'pending' }); return; }
      patch(photo.key, { status: 'error', error: error.message || 'Não foi possível abrir a foto.' });
    });
    patch(photo.key, { status: 'analyzing' });
    return run;
  }, [patch, thumbBlob, workers]);
  useEffect(() => {
    const running = photos.filter(photo => photo.status === 'analyzing').length;
    photos.filter(photo => photo.status === 'pending').slice(0, Math.max(0, ANALYZE_AT_ONCE - running)).forEach(photo => ensureAnalysis(photo).catch(() => {}));
  }, [photos, ensureAnalysis]);
  const retryPhoto = useCallback(key => { analysisRuns.current.delete(key); patch(key, { status: 'pending', error: '' }); }, [patch]);

  return {
    property: start.property, source: start.source, photos, photosRef, aliveRef, workers, patch, change, undo, redo, changeMany, arrange, resetOrder, customOrder, addFiles,
    photoBlob, withSource, thumbBlob, ensureAnalysis, retryPhoto,
    saveState, savedEdits, retrySave: () => editSaver.flush(), orderState, retryOrder: () => orderSaver.flush(),
    /** Grava já o que mudou e espera, um pouco, a ordem e os cômodos chegarem ao imóvel: a capa começa por eles. */
    saveNow: () => {
      if (propertyId && editSaver.track(photosRef.current)) editSaver.flush();
      return Promise.race([orderSaver.flush(), new Promise(resolve => setTimeout(resolve, ORDER_WAIT))]);
    },
  };
}
