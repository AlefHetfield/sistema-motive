import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

// Painel que abre num botão: fecha com Esc (devolvendo o foco), clique fora ou troca de página.
export default function useDisclosure() {
  const { key } = useLocation();
  const [openAt, setOpenAt] = useState(null);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const open = openAt === key;
  const close = useCallback(() => setOpenAt(null), []);
  const toggle = () => setOpenAt(open ? null : key);

  useEffect(() => {
    if (!open) return undefined;
    const outside = event => { if (!rootRef.current?.contains(event.target)) close(); };
    const escape = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close();
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open, close]);

  return { open, close, toggle, rootRef, triggerRef };
}
