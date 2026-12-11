// Conversa com o worker do editor de fotos por promessas: cada pedido recebe a sua resposta.
export const photoEditorSupported = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function';

export function createPhotoWorker() {
  const worker = new Worker(new URL('../workers/photoEnhance.worker.js', import.meta.url), { type: 'module' });
  const pending = new Map();
  let sequence = 0;
  let closed = false;
  const rejectAll = error => {
    pending.forEach(({ reject }) => reject(error));
    pending.clear();
  };
  worker.onmessage = ({ data }) => {
    const request = pending.get(data.id);
    if (!request) return;
    pending.delete(data.id);
    if (data.ok) request.resolve(data.result);
    else request.reject(Object.assign(new Error(data.error), { code: data.code }));
  };
  worker.onerror = event => {
    event.preventDefault?.();
    rejectAll(Object.assign(new Error('O editor de fotos parou de responder. Recarregue a página.'), { code: 'crashed' }));
  };
  return {
    call(type, payload, transfer = []) {
      if (closed) return Promise.reject(Object.assign(new Error('Editor fechado.'), { code: 'closed' }));
      return new Promise((resolve, reject) => {
        sequence += 1;
        pending.set(sequence, { resolve, reject });
        worker.postMessage({ id: sequence, type, payload }, transfer);
      });
    },
    terminate() {
      closed = true;
      worker.terminate();
      rejectAll(Object.assign(new Error('Editor fechado.'), { code: 'closed' }));
    },
  };
}
