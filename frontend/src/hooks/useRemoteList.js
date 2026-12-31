import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Uma lista buscada no servidor para o que está aberto (`key`). `items` é null enquanto carrega; ao trocar de `version` a
 * lista anterior continua à vista até a nova chegar. `active: false` não busca.
 */
export default function useRemoteList(fetchList, key, { version = '', active = true } = {}) {
  const [state, setState] = useState({ key: null, items: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  const fetchRef = useRef(fetchList);
  useEffect(() => { fetchRef.current = fetchList; });
  useEffect(() => {
    if (!active) return undefined;
    let current = true;
    fetchRef.current(key)
      .then(items => { if (current) setState({ key, items: Array.isArray(items) ? items : [], failed: false }); })
      .catch(() => { if (current) setState(known => ({ key, items: known.key === key ? known.items : null, failed: true })); });
    return () => { current = false; };
  }, [key, version, active, attempt]);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  const remove = useCallback(id => setState(known => ({ ...known, items: known.items && known.items.filter(item => item.id !== id) })), []);
  const own = state.key === key;
  return { items: own ? state.items : null, failed: own && state.failed && !state.items, retry, remove };
}
