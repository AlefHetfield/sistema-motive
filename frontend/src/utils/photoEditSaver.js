// Grava no imóvel a análise e os ajustes das fotos do Drive, em lotes, um pedido por vez. Foto só analisada vai sem ajuste,
// para não apagar o que outra pessoa tenha feito nela.
import { isDefaultSettings } from './photoEnhance.js';

/** O que se grava de uma foto: nulo quando ela está no automático. */
export const savedSettings = photo => (isDefaultSettings(photo.settings, photo.analysis) ? null : photo.settings);

const KEEPALIVE_LIMIT = 60000; // o navegador recusa pedidos maiores que isso ao fechar a aba

/**
 * save(lista, { keepalive }) → resposta da API. `sent`: Map driveId → { settings, analysis } do que já está no imóvel.
 * onState('saving' | 'saved' | 'error'), onSaved(resposta) e onQueued(lista): o que acabou de mudar, na hora.
 */
export function createEditSaver({ save, sent = new Map(), onState = () => {}, onSaved = () => {}, onQueued = () => {} }) {
  let queue = new Map();
  let busy = false;

  const flush = async ({ keepalive = false } = {}) => {
    if (busy || !queue.size) return;
    busy = true;
    const batch = queue;
    queue = new Map();
    const list = [...batch.values()];
    onState('saving');
    let failed = false;
    try {
      onSaved(await save(list, { keepalive: keepalive && JSON.stringify(list).length < KEEPALIVE_LIMIT }));
    } catch {
      failed = true;
      // Volta para a fila, sem passar por cima do que mudou enquanto gravava.
      batch.forEach((entry, driveId) => { if (!queue.has(driveId)) queue.set(driveId, entry); });
    }
    busy = false;
    if (!failed && queue.size) { await flush({ keepalive }); return; }
    onState(failed ? 'error' : 'saved');
  };

  return {
    flush,
    /** Compara as fotos com o que já foi gravado e põe na fila só o que mudou. Devolve se havia algo. */
    track(photos) {
      const announced = [];
      photos.forEach(photo => {
        if (photo.source !== 'drive' || !photo.analysis || !photo.settings) return;
        const before = sent.get(photo.driveId);
        const settings = savedSettings(photo);
        const settingsChanged = before ? before.settings !== settings : Boolean(settings);
        if (!settingsChanged && before?.analysis === photo.analysis) return;
        const entry = { driveId: photo.driveId, analysis: photo.analysis };
        const waiting = queue.get(photo.driveId);
        // Ajuste ainda na fila não vira "só análise" por causa de uma mudança depois.
        if (settingsChanged) entry.settings = settings;
        else if (waiting && Object.hasOwn(waiting, 'settings')) entry.settings = waiting.settings;
        queue.set(photo.driveId, entry);
        announced.push({ driveId: photo.driveId, analysis: photo.analysis, settings });
        sent.set(photo.driveId, { settings, analysis: photo.analysis });
      });
      if (announced.length) onQueued(announced);
      return announced.length > 0;
    },
  };
}
