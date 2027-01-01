import { useRef, useState } from 'react';
import { useToast } from './useToast';
import { createZip, saveBlob } from '../utils/photoDownload';
import { defaultSettings, enhancedPhotoName, enhancedZipName } from '../utils/photoEnhance';
import { shareBatches, shareLimits } from '../utils/photoShare';

const DOWNLOAD_AHEAD = 2; // fotos que já vão baixando enquanto uma é tratada
const jpegFile = (blob, name) => new File([blob], name, { type: 'image/jpeg' });
export const canShareFiles = () => typeof navigator !== 'undefined' && typeof navigator.canShare === 'function'
  && navigator.canShare({ files: [jpegFile(new Blob(['']), 'foto.jpg')] });

/**
 * Baixar e compartilhar. `progress`: { kind: one | all | share, key, done, total, doneKeys } enquanto trabalha, ou null.
 * `share`: o passo da janela de compartilhar (ver SharePhotosDialog), ou null. stamp: a marca d'água, ou null.
 */
export default function usePhotoExport({ session, original, preset, stamp }) {
  const { property, photosRef, aliveRef, workers, withSource, photoBlob, ensureAnalysis } = session;
  const notify = useToast();
  const [progress, setProgress] = useState(null);
  const [share, setShare] = useState(null);
  const shareRun = useRef(0);
  const busy = Boolean(progress);
  const latest = photo => photosRef.current.find(item => item.key === photo.key) || photo;

  // JPG final de uma foto, com os ajustes dela (ou sem edição, só com as áreas borradas) e a marca d'água, se ligada.
  const render = async photo => {
    const output = { maxSide: preset.maxSide, quality: preset.quality, watermark: stamp };
    if (original) return (await withSource(photo, blob => workers().batch.call('export', { blob, original: true, settings: latest(photo).settings, ...output }))).blob;
    const analysis = await ensureAnalysis(latest(photo));
    return (await withSource(photo, blob => workers().batch.call('export', { blob, analysis, settings: latest(photo).settings || defaultSettings(analysis), ...output }))).blob;
  };
  // Número na ordem do anúncio (foto fora dele sai sem número) e o cômodo, se marcado.
  const nameOf = (photo, withCode = true) => {
    const index = photosRef.current.filter(item => !item.hidden).findIndex(item => item.key === photo.key);
    return enhancedPhotoName({ index: index < 0 ? null : index, name: photo.name, room: latest(photo).room, code: withCode ? property?.code : '' });
  };
  // Trata as fotos uma a uma, com as próximas já baixando. Devolve { done: [{ photo, blob }], failed }, ou null se parou.
  const renderAll = async (list, onStep, stopped = () => false) => {
    const done = [];
    let failed = 0;
    for (const [position, photo] of list.entries()) {
      if (!aliveRef.current || stopped()) return null;
      onStep(position, photo, done);
      list.slice(position + 1, position + 1 + DOWNLOAD_AHEAD).forEach(next => { photoBlob(latest(next)).catch(() => {}); });
      try {
        done.push({ photo, blob: await render(photo) });
      } catch {
        failed += 1;
      }
    }
    return aliveRef.current && !stopped() ? { done, failed } : null;
  };
  const zip = async (files, failed, total) => {
    const name = enhancedZipName(property, { watermark: Boolean(stamp), original });
    saveBlob(createZip(await Promise.all(files.map(async file => ({ name: file.name, data: new Uint8Array(await file.blob.arrayBuffer()) })))), name);
    if (failed) notify.warning(`${files.length} de ${total} fotos no .zip.`, { description: `${failed === 1 ? '1 foto não pôde ser gerada' : `${failed} fotos não puderam ser geradas`}.` });
    else notify.success(`${files.length} ${files.length === 1 ? 'foto baixada' : 'fotos baixadas'} em ${name}.`);
  };
  const usable = list => list.filter(photo => photo.status !== 'error');

  const one = async (photo, sharing = false) => {
    if (busy) return;
    setProgress({ kind: 'one', key: photo.key, done: 0, total: 1, doneKeys: new Set() });
    try {
      const blob = await render(photo);
      const name = nameOf(photo);
      let shared = false;
      if (sharing) {
        try {
          await navigator.share({ files: [jpegFile(blob, name)] });
          shared = true;
        } catch (error) {
          // A foto demorou e o navegador não deixa mais abrir o compartilhamento: baixa no lugar.
          if (error?.name !== 'NotAllowedError') throw error;
        }
      }
      if (!shared) { saveBlob(blob, name); notify.success(`Foto baixada: ${name}`); }
    } catch (error) {
      if (error?.name !== 'AbortError' && aliveRef.current) notify.error(error?.message || 'Não foi possível gerar a foto.');
    } finally {
      if (aliveRef.current) setProgress(null);
    }
  };
  const many = async photos => {
    const list = usable(photos);
    if (!list.length || busy) return;
    if (list.length === 1) { await one(list[0]); return; }
    const result = await renderAll(list, (position, photo, done) => setProgress({ kind: 'all', key: photo.key, done: position, total: list.length, doneKeys: new Set(done.map(item => item.photo.key)) }));
    if (!result) return;
    setProgress(null);
    if (!result.done.length) { notify.error('Não foi possível gerar as fotos. Tente novamente.'); return; }
    await zip(result.done.map(({ photo, blob }) => ({ name: nameOf(photo, false), blob })), result.failed, list.length);
  };

  // Compartilhar várias pelo celular: prepara as fotos e espera um novo toque para abrir o compartilhamento.
  const closeShare = () => {
    shareRun.current += 1;
    setShare(null);
    setProgress(current => (current?.kind === 'share' ? null : current));
  };
  const prepareShare = async photos => {
    const list = usable(photos);
    if (!list.length || busy) return;
    shareRun.current += 1;
    const run = shareRun.current;
    setProgress({ kind: 'share', key: '', done: 0, total: list.length, doneKeys: new Set() });
    const result = await renderAll(list, position => setShare({ step: 'preparing', done: position, total: list.length }), () => shareRun.current !== run);
    if (!result) return;
    setProgress(null);
    if (!result.done.length) { setShare(null); notify.error('Não foi possível preparar as fotos. Tente novamente.'); return; }
    setShare({ step: 'ready', batches: shareBatches(result.done.map(({ photo, blob }) => jpegFile(blob, nameOf(photo))), shareLimits()), shared: new Set(), failed: result.failed, total: list.length });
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
    const { batches, failed, total } = share;
    closeShare();
    await zip(batches.flat().map(file => ({ name: file.name, blob: file })), failed, total);
  };
  return { progress, busy, nameOf, one, many, share, chooseShare: () => setShare({ step: 'choose' }), closeShare, prepareShare, shareBatch, zipShared };
}
