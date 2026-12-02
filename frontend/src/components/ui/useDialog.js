import { useEffect, useLayoutEffect, useRef } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

// Diálogos abertos, do mais antigo ao mais recente: só o do topo reage ao teclado.
const openDialogs = [];
const scrollLocks = new Map();

function lockScroll(element) {
  const lock = scrollLocks.get(element);
  if (lock) {
    lock.count += 1;
    return;
  }
  scrollLocks.set(element, { count: 1, overflow: element.style.overflow });
  element.style.overflow = 'hidden';
}

function unlockScroll(element) {
  const lock = scrollLocks.get(element);
  if (!lock || --lock.count > 0) return;
  element.style.overflow = lock.overflow;
  scrollLocks.delete(element);
}

// O app rola dentro de containers (ex.: .workspace-canvas), não só no body.
// Travamos o body e todo ancestral rolável abaixo da camada fixa do diálogo.
function scrollContainersBehind(node) {
  let overlay = node;
  while (overlay && overlay !== document.body && window.getComputedStyle(overlay).position !== 'fixed') overlay = overlay.parentElement;
  const start = overlay && overlay !== document.body ? overlay.parentElement : node.parentElement;
  const containers = [document.body];
  for (let element = start; element && element !== document.body; element = element.parentElement) {
    if (/(auto|scroll)/.test(window.getComputedStyle(element).overflowY)) containers.push(element);
  }
  return containers;
}

function focusableElements(node) {
  const hasLayout = node.getClientRects().length > 0;
  return [...node.querySelectorAll(FOCUSABLE)]
    .filter(element => !element.closest('[inert], [hidden]') && (!hasLayout || element.getClientRects().length > 0));
}

/**
 * Comportamento padrão de diálogo modal: Esc, foco preso, foco devolvido e rolagem do fundo travada.
 *
 * @param ref    ref do painel do diálogo (o elemento com role="dialog").
 * @param escape 'always' fecha com Esc; 'pristine' só fecha se nada foi digitado
 *               (formulários longos não perdem dados); false nunca fecha com Esc.
 * @param busy   enquanto true, Esc não fecha (ex.: salvando).
 */
export default function useDialog(ref, { open = true, onClose, escape = 'always', busy = false, initialFocusRef } = {}) {
  const latest = useRef({ onClose, escape, busy, initialFocusRef });
  useLayoutEffect(() => {
    latest.current = { onClose, escape, busy, initialFocusRef };
  });

  useEffect(() => {
    const node = ref.current;
    if (!open || !node) return undefined;

    const entry = { node, dirty: false };
    openDialogs.push(entry);
    const previousFocus = document.activeElement;
    const lockedContainers = scrollContainersBehind(node);
    lockedContainers.forEach(lockScroll);

    if (!node.hasAttribute('tabindex')) {
      node.tabIndex = -1;
      node.style.outline = 'none';
    }
    // Espera um frame para respeitar autoFocus e foco definido pelo próprio diálogo.
    const focusInitial = () => {
      if (node.contains(document.activeElement)) return;
      (latest.current.initialFocusRef?.current || node).focus({ preventScroll: true });
    };
    const focusFrame = window.requestAnimationFrame ? window.requestAnimationFrame(focusInitial) : window.setTimeout(focusInitial, 0);

    const markDirty = event => {
      if (event.target?.matches?.('input, textarea, select, [contenteditable="true"]')) entry.dirty = true;
    };
    const isTopmost = () => openDialogs[openDialogs.length - 1] === entry;
    const focusIsElsewhere = () => {
      const active = document.activeElement;
      return active && active !== document.body && !node.contains(active);
    };

    // Escutamos no window (fim da propagação): selects, autocompletes e diálogos internos
    // tratam o Esc antes e podem chamar preventDefault para não fechar este diálogo.
    const handleKeyDown = event => {
      if (!isTopmost() || event.defaultPrevented || focusIsElsewhere()) return;
      if (event.key === 'Escape') {
        const { onClose: close, escape: mode, busy: isBusy } = latest.current;
        if (!close || !mode || isBusy || (mode === 'pristine' && entry.dirty)) return;
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusableElements(node);
      if (!items.length) {
        event.preventDefault();
        node.focus({ preventScroll: true });
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!node.contains(active) || (event.shiftKey ? active === first || active === node : active === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };

    node.addEventListener('input', markDirty, true);
    node.addEventListener('change', markDirty, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      if (window.cancelAnimationFrame) window.cancelAnimationFrame(focusFrame);
      else window.clearTimeout(focusFrame);
      node.removeEventListener('input', markDirty, true);
      node.removeEventListener('change', markDirty, true);
      window.removeEventListener('keydown', handleKeyDown);
      openDialogs.splice(openDialogs.indexOf(entry), 1);
      lockedContainers.forEach(unlockScroll);
      const active = document.activeElement;
      if (previousFocus?.isConnected && (!active || active === document.body || node.contains(active))) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [open, ref]);
}
