import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { MAX_BLURS, blurFromView, moveBox, sanitizeBlurs } from '../../utils/photoGeometry';

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const MIN_SIZE = 0.008;
const limit = value => Math.min(1, Math.max(0, value));
const resized = (box, dw, dh) => ({ ...box, w: Math.min(1 - box.x, Math.max(MIN_SIZE, box.w + dw)), h: Math.min(1 - box.y, Math.max(MIN_SIZE, box.h + dh)) });

// Áreas borradas por cima da foto: arrastar num lugar vazio marca uma área; dentro dela, move; pelo canto, muda o
// tamanho. No teclado: setas movem, Shift + setas mudam o tamanho, Delete tira. As áreas são guardadas na foto
// original; transform (photoTransform) leva da original para a foto como ela aparece agora.
// focusLast: a última área acabou de ser criada pelo botão e recebe o foco.
export default function BlurOverlay({ blurs, transform, pinchRef, focusLast = 0, onChange, onFull }) {
  const surfaceRef = useRef(null);
  const areasRef = useRef([]);
  const drag = useRef(null);
  const [draft, setDraft] = useState(null); // { x, y, w, h } na tela, enquanto desenha
  const [moving, setMoving] = useState(null); // { index, box } enquanto move ou muda o tamanho

  useEffect(() => { if (focusLast) areasRef.current[blurs.length - 1]?.focus({ preventScroll: true }); // só quando o botão cria
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusLast]);

  const viewPoint = event => {
    const frame = surfaceRef.current.getBoundingClientRect();
    return [limit((event.clientX - frame.left) / frame.width), limit((event.clientY - frame.top) / frame.height)];
  };
  const replace = (index, box) => onChange(sanitizeBlurs(blurs.map((item, position) => (position === index ? box : item))));
  const remove = index => {
    onChange(blurs.filter((_, position) => position !== index));
    surfaceRef.current?.focus({ preventScroll: true });
  };

  const begin = (kind, index = -1) => event => {
    if (event.button > 0 || pinchRef.current) return;
    event.stopPropagation();
    if (kind === 'draw' && blurs.length >= MAX_BLURS) { onFull(); return; }
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { kind, index, from: viewPoint(event) };
  };
  const track = event => {
    const now = drag.current;
    if (!now) return;
    if (pinchRef.current) { cancel(); return; } // segundo dedo: é zoom, não desenho
    const [x, y] = viewPoint(event), [fx, fy] = now.from;
    if (now.kind === 'draw') {
      setDraft({ x: Math.min(x, fx), y: Math.min(y, fy), w: Math.abs(x - fx), h: Math.abs(y - fy) });
      return;
    }
    const [sx, sy] = transform.toSource(x, y), [ox, oy] = transform.toSource(fx, fy);
    const box = blurs[now.index];
    setMoving({ index: now.index, box: now.kind === 'move' ? moveBox(box, sx - ox, sy - oy) : resized(box, sx - ox, sy - oy) });
  };
  const cancel = () => { drag.current = null; setDraft(null); setMoving(null); };
  const finish = () => {
    if (!drag.current) return;
    const { kind } = drag.current;
    if (kind === 'draw') {
      const frame = surfaceRef.current.getBoundingClientRect();
      // Um toque sem arrastar não marca nada.
      if (draft && draft.w * frame.width > 6 && draft.h * frame.height > 6) onChange(sanitizeBlurs([...blurs, blurFromView(transform, draft)]));
    } else if (moving) replace(moving.index, moving.box);
    cancel();
  };
  const pointer = (kind, index) => ({ onPointerDown: begin(kind, index), onPointerMove: track, onPointerUp: finish, onPointerCancel: cancel });

  const handleKey = index => event => {
    if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); remove(index); return; }
    const arrow = ARROWS[event.key];
    if (!arrow || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const [dx, dy] = arrow.map(step => step * 0.01);
    replace(index, event.shiftKey ? resized(blurs[index], dx, dy) : moveBox(blurs[index], dx, dy));
  };

  const areas = blurs.map((saved, index) => {
    const { x, y, w, h } = moving?.index === index ? moving.box : saved;
    const points = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([px, py]) => transform.toView(px, py));
    return { index, points, top: Math.min(...points.map(point => point[1])), right: Math.max(...points.map(point => point[0])), corner: points[2] };
  });

  return <div ref={surfaceRef} tabIndex={-1} data-blur-surface="" className="absolute inset-0 cursor-crosshair touch-none overflow-hidden outline-none" {...pointer('draw')}>
    <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
      {areas.map(({ index, points }) => <polygon key={index} ref={element => { areasRef.current[index] = element; }} tabIndex={0} role="button" points={points.map(point => point.join(',')).join(' ')}
        aria-label={`Área borrada ${index + 1} de ${blurs.length}. Setas movem, Shift e setas mudam o tamanho, Delete tira.`}
        {...pointer('move', index)} onKeyDown={handleKey(index)} vectorEffect="non-scaling-stroke" strokeWidth="2"
        className="cursor-move fill-white/5 stroke-white outline-none focus-visible:stroke-[#E2B867] focus-visible:[stroke-width:4]" />)}
      {draft && <rect x={draft.x} y={draft.y} width={draft.w} height={draft.h} vectorEffect="non-scaling-stroke" strokeWidth="2" strokeDasharray="6 4" className="pointer-events-none fill-white/25 stroke-white" />}
    </svg>
    {!draft && areas.map(({ index, top, right, corner }) => <span key={index}>
      <span aria-hidden="true" {...pointer('resize', index)} style={{ left: `${corner[0] * 100}%`, top: `${corner[1] * 100}%` }}
        className="absolute grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize touch-none place-items-center">
        <span className="h-3 w-3 rounded-sm border-2 border-slate-700 bg-white" />
      </span>
      <button type="button" onPointerDown={event => event.stopPropagation()} onClick={() => remove(index)} aria-label={`Tirar a área borrada ${index + 1}`} title="Tirar esta área"
        style={{ left: `clamp(14px, ${right * 100}%, calc(100% - 14px))`, top: `clamp(14px, ${top * 100}%, calc(100% - 14px))` }}
        className="absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-slate-700 shadow-lg transition hover:text-red-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E2B867]">
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </span>)}
  </div>;
}
