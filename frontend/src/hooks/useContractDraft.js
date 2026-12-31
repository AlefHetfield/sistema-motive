import { useCallback, useEffect, useRef, useState } from 'react';
import { isContractDraft } from '../utils/contractForm';

const keyOf = userId => `motive.contract-draft.v1.${userId}`;

/** O contrato que a pessoa deixou pela metade neste navegador, ou null. */
export function readContractDraft(userId) {
  try {
    const draft = JSON.parse(localStorage.getItem(keyOf(userId)) || 'null');
    return isContractDraft(draft) ? draft : null;
  } catch { return null; }
}

/** Guarda o contrato em andamento. `draft` null: não há nada para guardar. Devolve se o navegador recusou. */
export default function useContractDraft(userId, draft) {
  const [failed, setFailed] = useState(false);
  const latest = useRef(draft);
  const save = useCallback(() => {
    try {
      if (latest.current) localStorage.setItem(keyOf(userId), JSON.stringify({ ...latest.current, version: 1, savedAt: new Date().toISOString() }));
      else localStorage.removeItem(keyOf(userId));
      return true;
    } catch { return false; }
  }, [userId]);
  useEffect(() => {
    latest.current = draft;
    const timer = setTimeout(() => setFailed(!save()), 500);
    return () => clearTimeout(timer);
  }, [draft, save]);
  // Fechar a aba ou sair da página não espera a pausa na digitação.
  useEffect(() => {
    window.addEventListener('pagehide', save);
    return () => { window.removeEventListener('pagehide', save); save(); };
  }, [save]);
  return failed;
}
