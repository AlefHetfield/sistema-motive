// Desfazer e refazer os ajustes de uma foto. Cada passo guarda os ajustes inteiros (são poucos números).
// Mudanças seguidas com a mesma etiqueta (arrastar um controle) contam como um passo só.
const LIMIT = 50;
const JOIN_WITHIN = 800; // ms

export const EMPTY_HISTORY = Object.freeze({ past: Object.freeze([]), future: Object.freeze([]), tag: '', at: 0 });

// before: os ajustes de antes da mudança.
export function recordChange(history, before, { tag = '', at = Date.now() } = {}) {
  if (tag && tag === history.tag && at - history.at < JOIN_WITHIN) return { ...history, future: [], at };
  return { past: [...history.past, before].slice(-LIMIT), future: [], tag, at };
}

// current: os ajustes de agora. Devolvem { settings, history } ou null, se não há passo.
export const undoChange = ({ past, future }, current) => (past.length
  ? { settings: past.at(-1), history: { past: past.slice(0, -1), future: [current, ...future], tag: '', at: 0 } } : null);
export const redoChange = ({ past, future }, current) => (future.length
  ? { settings: future[0], history: { past: [...past, current], future: future.slice(1), tag: '', at: 0 } } : null);
