// Ferramentas de fotos usadas fora do editor (ficha e mapa do imóvel, lista de saúde das fotos):
// - verificar as fotos de um imóvel: analisa pela miniatura do Drive as que ainda não têm análise guardada;
// - baixar as fotos realçadas num .zip, com os ajustes guardados no imóvel (e a marca d'água, se pedida).
// O trabalho pesado roda num worker só, que fecha sozinho depois de um tempo sem uso.
import { propertyDriveImageUrl, propertyDriveThumbUrl, savePropertyPhotoEdits } from '../services/api';
import { createZip, saveBlob } from './photoDownload';
import { EXPORT_PRESETS, enhancedPhotoName, enhancedZipName } from './photoEnhance';
import { driveLongSide, editFor, needsAnalysis, photoEditMap } from './photoEditStore';
import { createPhotoWorker, photoEditorSupported } from './photoEnhanceClient';

// Tamanho das fotos baixadas: o mesmo escolhido por último no editor de fotos.
export const PRESET_KEY = 'motive:editor-fotos:tamanho';
export const preferredPresetId = () => {
  try {
    const saved = window.localStorage.getItem(PRESET_KEY);
    return EXPORT_PRESETS.some(preset => preset.id === saved) ? saved : EXPORT_PRESETS[0].id;
  } catch {
    return EXPORT_PRESETS[0].id;
  }
};
export const preferredPreset = () => EXPORT_PRESETS.find(preset => preset.id === preferredPresetId()) || EXPORT_PRESETS[0];

export const isHeicFile = file => /hei[cf]/i.test(file?.mimeType || '') || /\.hei[cf]$/i.test(file?.name || '');

let shared = null;
let idleTimer = null;
let users = 0;
async function withWorker(task) {
  clearTimeout(idleTimer);
  if (!shared) shared = createPhotoWorker();
  const worker = shared;
  users += 1;
  try {
    return await task(worker);
  } catch (error) {
    if (error?.code === 'crashed' && shared === worker) shared = null;
    throw error;
  } finally {
    users -= 1;
    if (!users) {
      idleTimer = setTimeout(() => {
        if (users || shared !== worker) return;
        worker.terminate();
        shared = null;
      }, 30000);
    }
  }
}

async function fetchBlob(url, signal) {
  const response = await fetch(url, { credentials: 'include', signal });
  if (!response.ok) throw new Error('Não foi possível baixar a foto do imóvel.');
  return response.blob();
}

// Verifica as fotos do imóvel que ainda não têm análise (ou têm a de uma versão anterior) e grava só a análise
// (o ajuste de alguém não muda).
// known: Map de photoEditMap. Devolve o Map atualizado (o mesmo, se não havia o que verificar).
export async function checkPropertyPhotos({ propertyId, files, known, signal, atOnce = 2 }) {
  const missing = files.filter(file => needsAnalysis(known.get(file.id)));
  if (!missing.length || !photoEditorSupported()) return known;
  const entries = [];
  let next = 0;
  await withWorker(worker => Promise.all(Array.from({ length: atOnce }, async () => {
    while (next < missing.length && !signal?.aborted) {
      const file = missing[next];
      next += 1;
      try {
        const blob = await fetchBlob(propertyDriveThumbUrl(file.id), signal);
        const { analysis } = await worker.call('analyze', { blob, thumbnail: false });
        entries.push({ driveId: file.id, analysis: { ...analysis, longSide: driveLongSide(file) } });
      } catch (error) {
        if (error?.name === 'AbortError' || error?.code === 'crashed') return;
      }
    }
  })));
  if (!entries.length) return known;
  try {
    return photoEditMap(await savePropertyPhotoEdits(propertyId, entries));
  } catch {
    // Não gravou (sem conexão?): vale nesta tela, e a próxima abertura verifica de novo.
    const merged = new Map(known);
    photoEditMap(entries).forEach((entry, id) => merged.set(id, known.has(id) ? { ...known.get(id), analysis: entry.analysis } : entry));
    return merged;
  }
}

// Fotos do Drive realçadas num .zip, na ordem recebida (a do anúncio). edits: Map de photoEditMap (foto sem análise guardada é
// analisada na hora). original: sem realce nem corte, só com as áreas borradas (para pôr só a marca d'água). watermark: o pedido de watermarkJob,
// para sair com a marca d'água. onProgress(feitas, total). Devolve { saved, failed, zipName }.
export async function downloadEnhancedPhotosZip({ property, files, edits, preset = preferredPreset(), original = false, watermark = null, onProgress, signal }) {
  const source = file => fetchBlob(isHeicFile(file) ? propertyDriveThumbUrl(file.id, { large: true }) : propertyDriveImageUrl(file.id), signal);
  const entries = [];
  let failed = 0;
  await withWorker(async worker => {
    const render = async (file, blob) => {
      const edit = editFor(edits?.get(file.id));
      const payload = original ? { original: true, settings: edit?.settings || null, maxSide: preset.maxSide, quality: preset.quality, watermark }
        : { analysis: edit?.analysis || null, settings: edit?.settings || null, maxSide: preset.maxSide, quality: preset.quality, watermark };
      try {
        return (await worker.call('export', { ...payload, blob })).blob;
      } catch (error) {
        // Foto que o navegador não abre (HEIC com outro nome): usa a prévia grande em JPG que o Drive gera.
        if (error?.code !== 'unsupported' || isHeicFile(file)) throw error;
        return (await worker.call('export', { ...payload, blob: await fetchBlob(propertyDriveThumbUrl(file.id, { large: true }), signal) })).blob;
      }
    };
    // Enquanto uma foto é tratada, a próxima já vai baixando.
    let upcoming = files.length ? source(files[0]) : null;
    for (const [index, file] of files.entries()) {
      if (signal?.aborted) break;
      onProgress?.(index, files.length);
      const current = upcoming;
      current?.catch(() => {});
      upcoming = index + 1 < files.length ? source(files[index + 1]) : null;
      upcoming?.catch(() => {});
      try {
        const blob = await render(file, await current);
        entries.push({ name: enhancedPhotoName({ index, name: file.name, room: file.room }), data: new Uint8Array(await blob.arrayBuffer()) });
      } catch (error) {
        if (error?.name === 'AbortError' || error?.code === 'crashed') throw error;
        failed += 1;
      }
    }
  });
  onProgress?.(files.length, files.length);
  const zipName = enhancedZipName(property, { watermark: Boolean(watermark), original });
  if (entries.length && !signal?.aborted) saveBlob(createZip(entries), zipName);
  return { saved: signal?.aborted ? 0 : entries.length, failed, zipName };
}
