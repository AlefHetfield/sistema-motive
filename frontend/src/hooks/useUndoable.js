import { useCallback, useState } from 'react';
import { EMPTY_HISTORY, recordChange, redoChange, undoChange } from '../utils/settingsHistory';

/**
 * Um estado com desfazer e refazer. `change(fn, tag)`: mudanças seguidas com a mesma etiqueta contam como um passo só.
 * `adjust(fn)` muda sem criar passo nem contar em `edits`. `keep(volta, atual)`: o que não volta ao desfazer.
 */
export default function useUndoable(initial, keep = value => value) {
  const [state, setState] = useState(() => ({ value: typeof initial === 'function' ? initial() : initial, history: EMPTY_HISTORY, edits: 0 }));
  const change = useCallback((fn, tag = '') => setState(current => {
    const value = fn(current.value);
    return value === current.value ? current : { value, history: recordChange(current.history, current.value, { tag }), edits: current.edits + 1 };
  }), []);
  const adjust = useCallback(fn => setState(current => ({ ...current, value: fn(current.value) })), []);
  const step = useCallback(move => setState(current => {
    const next = move(current.history, current.value);
    return next ? { value: keep(next.settings, current.value), history: next.history, edits: current.edits + 1 } : current;
  }), [keep]);
  return {
    value: state.value, edits: state.edits, change, adjust,
    undo: useCallback(() => step(undoChange), [step]), redo: useCallback(() => step(redoChange), [step]),
    canUndo: state.history.past.length > 0, canRedo: state.history.future.length > 0,
  };
}
