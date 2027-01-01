import { useEffect, useState } from 'react';

/** Conta à tela (`onUnsaved`) se o que está em `value` já é diferente de quando o formulário abriu. */
export default function useUnsaved(onUnsaved, value) {
  const now = JSON.stringify(value);
  const [start] = useState(now);
  const unsaved = now !== start;
  useEffect(() => { onUnsaved?.(unsaved); return () => onUnsaved?.(false); }, [unsaved, onUnsaved]);
}
