import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const EDGE = 8;
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href]';

/**
 * Painel pequeno preso a um botão (`anchorRef`), por cima de tudo: não é cortado por colunas que rolam. Fecha com Esc
 * (devolvendo o foco), clique fora ou rolagem da página.
 */
export default function Popover({ anchorRef, label, onClose, align = 'left', className = 'w-72', children }) {
  const panelRef = useRef(null);
  const closeRef = useRef(onClose);
  const [place, setPlace] = useState({ left: 0, top: 0, ready: false });
  useEffect(() => { closeRef.current = onClose; });

  useLayoutEffect(() => {
    const anchor = anchorRef.current?.getBoundingClientRect();
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    // O tamanho final: a animação de abertura das janelas começa um pouco menor.
    const { offsetWidth: width, offsetHeight: height } = panel;
    const left = Math.max(EDGE, Math.min(align === 'right' ? anchor.right - width : anchor.left, window.innerWidth - width - EDGE));
    const below = anchor.bottom + 6;
    const above = anchor.top - 6 - height;
    const top = below + height <= window.innerHeight - EDGE ? below : above >= EDGE ? above : Math.max(EDGE, window.innerHeight - height - EDGE);
    setPlace({ left, top, ready: true });
  }, [anchorRef, align]);

  useEffect(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    (panel.querySelector('[data-autofocus]') || panel.querySelector(FOCUSABLE))?.focus({ preventScroll: true });
    const close = () => closeRef.current();
    const outside = event => { if (!panel.contains(event.target) && !anchor?.contains(event.target)) close(); };
    const scrolled = event => { if (!panel.contains(event.target)) close(); };
    const keydown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
        anchor?.focus({ preventScroll: true });
      }
      if (event.key !== 'Tab') return;
      const items = [...panel.querySelectorAll(FOCUSABLE)];
      const edge = event.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement !== edge) return;
      event.preventDefault();
      (event.shiftKey ? items.at(-1) : items[0]).focus();
    };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('scroll', scrolled, true);
    window.addEventListener('resize', close);
    panel.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', close);
      panel.removeEventListener('keydown', keydown);
    };
  }, [anchorRef]);

  return createPortal(<div ref={panelRef} role="dialog" aria-label={label} data-popover className={`app-floating fixed z-[95] max-h-[calc(100dvh-1rem)] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl ${className}`} style={{ left: place.left, top: place.top, visibility: place.ready ? 'visible' : 'hidden' }}>
    {children}
  </div>, document.body);
}
