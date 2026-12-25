// Gravação de algo que muda em sequência (arrastar fotos, por exemplo): espera a pessoa parar, manda só o último
// valor de cada chave e, se falhar, guarda para tentar de novo.
// save(key, value, options) → promessa. onState: 'saving' | 'saved' | 'error', só quando muda.
export function createLatestSaver(save, { delay = 400, onState } = {}) {
  const pending = new Map();
  let timer = null;
  let running = null;
  let state = '';
  const report = next => {
    if (next === state) return;
    state = next;
    onState?.(next);
  };

  // Resolve quando não há mais nada para gravar (ou quando falhou). Nunca rejeita: o resultado sai em onState.
  const flush = options => {
    clearTimeout(timer);
    timer = null;
    if (running) return running;
    if (!pending.size) return Promise.resolve();
    report('saving');
    running = (async () => {
      let failed = false;
      while (pending.size && !failed) {
        const [key, value] = pending.entries().next().value;
        pending.delete(key);
        try {
          await save(key, value, options);
        } catch {
          failed = true;
          if (!pending.has(key)) pending.set(key, value); // sem passar por cima do que mudou enquanto gravava
        }
      }
      running = null;
      report(failed ? 'error' : 'saved');
    })();
    return running;
  };

  return {
    queue(key, value) {
      pending.set(key, value);
      report('saving');
      clearTimeout(timer);
      timer = setTimeout(flush, delay);
    },
    flush,
  };
}
