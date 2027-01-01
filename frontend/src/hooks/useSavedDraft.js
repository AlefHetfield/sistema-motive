import { useCallback, useEffect, useRef, useState } from 'react';

/** O que ficou guardado neste navegador com essa chave, ou null. */
export function readSavedDraft(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}

/** Guarda o que está em andamento. `draft` null: não há nada para guardar. Devolve se o navegador recusou. */
export default function useSavedDraft(key, draft) {
  const [failed, setFailed] = useState(false);
  const latest = useRef(draft);
  const save = useCallback(() => {
    try {
      if (latest.current) localStorage.setItem(key, JSON.stringify({ ...latest.current, version: 1, savedAt: new Date().toISOString() }));
      else localStorage.removeItem(key);
      return true;
    } catch { return false; }
  }, [key]);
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
