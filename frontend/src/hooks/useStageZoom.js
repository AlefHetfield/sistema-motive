import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FIT_VIEW, clampView, zoomAt } from '../utils/stageZoom';

const CENTER = { x: 0, y: 0 };
const spread = ([a, b]) => ({ distance: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * Zoom da foto grande: botões, Ctrl + roda do mouse (ou pinça no touchpad), pinça com dois dedos e duplo clique.
 * Com a foto aproximada, a roda e o arrasto andam por ela. resetKey: trocou de foto (ou de ferramenta), volta ao normal.
 * boxRef: a área onde a foto aparece. pinchRef: fica true enquanto há dois dedos na foto (quem desenha ou arrasta com
 * um dedo deve parar). Devolve { view, touch, zoomBy, toggleAt, panBy, reset }.
 */
export default function useStageZoom({ boxRef, pinchRef, resetKey, ratio, enabled = true }) {
  const fingers = useRef(new Map());
  const [state, setState] = useState({ key: resetKey, view: FIT_VIEW });
  const view = enabled && state.key === resetKey ? state.view : FIT_VIEW;
  const latest = useRef({ view, resetKey, ratio, enabled });
  useEffect(() => { latest.current = { view, resetKey, ratio, enabled }; });

  // change(view, box, ratio) → a nova vista. Devolve true se algo mudou.
  const update = useCallback(change => {
    const { view: now, resetKey: key, ratio: shape, enabled: on } = latest.current;
    const box = boxRef.current?.getBoundingClientRect();
    if (!on || !box) return false;
    const next = change(now, box, shape);
    if (next.zoom === now.zoom && Math.abs(next.x - now.x) < 0.5 && Math.abs(next.y - now.y) < 0.5) return false;
    latest.current = { ...latest.current, view: next };
    setState({ key, view: next });
    return true;
  }, [boxRef]);
  const fromCenter = (point, box) => ({ x: point.x - box.left - box.width / 2, y: point.y - box.top - box.height / 2 });

  const zoomBy = useCallback((factor, point = null) => update((now, box, shape) => zoomAt(now, now.zoom * factor, point ? fromCenter(point, box) : CENTER, box, shape)), [update]);
  const panBy = useCallback((dx, dy) => update((now, box, shape) => clampView({ ...now, x: now.x + dx, y: now.y + dy }, box, shape)), [update]);
  const toggleAt = useCallback(point => update((now, box, shape) => (now.zoom > 1 ? FIT_VIEW : zoomAt(now, 2.5, fromCenter(point, box), box, shape))), [update]);
  const reset = useCallback(() => update(() => FIT_VIEW), [update]);

  // A roda precisa de um ouvinte que possa segurar a rolagem da página. Sem zoom, a página rola normalmente.
  useEffect(() => {
    const element = boxRef.current;
    if (!element) return undefined;
    const handleWheel = event => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        zoomBy(Math.exp(-Math.max(-60, Math.min(60, event.deltaY)) * 0.008), { x: event.clientX, y: event.clientY });
        return;
      }
      if (latest.current.view.zoom === 1) return;
      const [dx, dy] = event.shiftKey ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
      if (panBy(-dx, -dy)) event.preventDefault();
    };
    element.addEventListener('wheel', handleWheel, { passive: false });
    return () => element.removeEventListener('wheel', handleWheel);
  }, [boxRef, zoomBy, panBy]);

  // Pinça: acompanha os dedos antes de quem está embaixo (fase de captura).
  const touch = useMemo(() => {
    const lift = event => {
      fingers.current.delete(event.pointerId);
      if (!fingers.current.size) pinchRef.current = false;
    };
    return {
      onPointerDownCapture: event => {
        if (event.pointerType !== 'touch') return;
        if (event.isPrimary) fingers.current.clear(); // sobra de um toque que não terminou direito
        fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        pinchRef.current = fingers.current.size > 1;
      },
      onPointerMoveCapture: event => {
        if (!fingers.current.has(event.pointerId)) return;
        const before = fingers.current.size > 1 ? spread([...fingers.current.values()]) : null;
        fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (!before) return;
        const now = spread([...fingers.current.values()]);
        zoomBy(now.distance / Math.max(1, before.distance), now);
        panBy(now.x - before.x, now.y - before.y);
      },
      onPointerUpCapture: lift,
      onPointerCancelCapture: lift,
    };
  }, [pinchRef, zoomBy, panBy]);

  return { view, touch, zoomBy, toggleAt, panBy, reset };
}
