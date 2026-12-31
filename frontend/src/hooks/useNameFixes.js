import { useMemo, useState } from 'react';
import { nameFixes } from '../utils/clientName';

const KEY = 'motive-client-names-kept';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

/** Os nomes fora do padrão, menos os que a pessoa já conferiu e quis deixar como estão (lembrados neste navegador). */
export default function useNameFixes(clients, enabled) {
  const [kept, setKept] = useState(read);
  const fixes = useMemo(() => (enabled ? nameFixes(clients).filter(fix => kept[fix.id] !== fix.from) : []), [clients, enabled, kept]);
  const keep = list => {
    if (!list.length) return;
    const next = { ...kept, ...Object.fromEntries(list.map(fix => [fix.id, fix.from])) };
    setKept(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* o aviso volta na próxima visita */ }
  };
  return { fixes, keep };
}
