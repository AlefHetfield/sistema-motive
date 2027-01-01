import { useRef, useState } from 'react';
import { LoaderCircle, X } from 'lucide-react';
import { blurFromView, moveBox } from '../../utils/photoGeometry';

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const MIN_SIZE = 0.008;
const limit = value => Math.min(1, Math.max(0, value));
const resized = (box, dw, dh) => ({ ...box, w: Math.min(1 - box.x, Math.max(MIN_SIZE, box.w + dw)), h: Math.min(1 - box.y, Math.max(MIN_SIZE, box.h + dh)) });
const line = points => points.map(point => point.join(',')).join(' ');
const middle = points => [(points[0][0] + points[2][0]) / 2, (points[0][1] + points[2][1]) / 2];

/**
 * As áreas de um retoque por cima da foto: arrastar num lugar vazio marca uma área; dentro dela, move; pelo canto, muda o
 * tamanho. No teclado: setas movem, Shift + setas mudam o tamanho, Delete tira. As áreas são guardadas na foto original;
 * transform (photoTransform) leva da original para a foto como ela aparece agora.
 * tool: { id, label, oval }. onDraw(área), onMove(índice, área), onRemove(índice). Na área com { sx, sy } (apagar), o
 * pedaço copiado aparece tracejado e pode ser arrastado: onSource(índice, { sx, sy }). `waiting`: área ainda sendo feita.
 */
export default function AreaOverlay({ tool, areas, selected, waiting = null, transform, pinchRef, onSelect, onDraw, onMove, onSource, onRemove }) {
  const surfaceRef = useRef(null);
  const drag = useRef(null);
  const [draft, setDraft] = useState(null); // { x, y, w, h } na tela, enquanto desenha
  const [moving, setMoving] = useState(null); // { index, area } enquanto move ou muda o tamanho

  const viewPoint = event => {
    const frame = surfaceRef.current.getBoundingClientRect();
    return [limit((event.clientX - frame.left) / frame.width), limit((event.clientY - frame.top) / frame.height)];
  };
  const remove = index => {
    onRemove(index);
    surfaceRef.current?.focus({ preventScroll: true });
  };
  const begin = (kind, index = -1) => event => {
    if (event.button > 0 || pinchRef.current || waiting) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { kind, index, from: viewPoint(event), next: null };
    onSelect(index);
  };
  const cancel = () => { drag.current = null; setDraft(null); setMoving(null); };
  const track = event => {
    const now = drag.current;
    if (!now) return;
    if (pinchRef.current) { cancel(); return; } // segundo dedo: é zoom, não desenho
    const [x, y] = viewPoint(event), [fx, fy] = now.from;
    if (now.kind === 'draw') {
      now.next = { x: Math.min(x, fx), y: Math.min(y, fy), w: Math.abs(x - fx), h: Math.abs(y - fy) };
      setDraft(now.next);
      return;
    }
    const [sx, sy] = transform.toSource(x, y), [ox, oy] = transform.toSource(fx, fy);
    const area = areas[now.index];
    if (!area) return;
    now.next = now.kind === 'move' ? moveBox(area, sx - ox, sy - oy) : now.kind === 'resize' ? resized(area, sx - ox, sy - oy)
      : { ...area, sx: Math.min(1 - area.w, Math.max(0, area.sx + sx - ox)), sy: Math.min(1 - area.h, Math.max(0, area.sy + sy - oy)) };
    setMoving({ index: now.index, area: now.next });
  };
  const finish = () => {
    if (!drag.current) return;
    const { kind, index, next } = drag.current;
    cancel();
    if (!next) return; // um toque sem arrastar não marca nem muda nada
    if (kind === 'draw') {
      const frame = surfaceRef.current.getBoundingClientRect();
      if (next.w * frame.width > 6 && next.h * frame.height > 6) onDraw(blurFromView(transform, next));
    } else if (kind === 'source') onSource(index, { sx: next.sx, sy: next.sy });
    else onMove(index, next);
  };
  const pointer = (kind, index) => ({ onPointerDown: begin(kind, index), onPointerMove: track, onPointerUp: finish, onPointerCancel: cancel });

  const handleKey = index => event => {
    if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); remove(index); return; }
    const arrow = ARROWS[event.key];
    if (!arrow || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const [dx, dy] = arrow.map(step => step * 0.01);
    onMove(index, event.shiftKey ? resized(areas[index], dx, dy) : moveBox(areas[index], dx, dy));
  };

  const corners = ({ x, y, w, h }) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([px, py]) => transform.toView(px, py));
  // A elipse vista na tela: pontos da original levados um a um, para acompanhar o giro e a perspectiva.
  const oval = ({ x, y, w, h }) => Array.from({ length: 48 }, (_, step) => {
    const angle = (step * Math.PI) / 24;
    return transform.toView(x + w / 2 + (Math.cos(angle) * w) / 2, y + h / 2 + (Math.sin(angle) * h) / 2);
  });
  const shown = areas.map((saved, index) => {
    const area = moving?.index === index ? moving.area : saved;
    const box = corners(area);
    const source = Number.isFinite(area.sx) ? corners({ ...area, x: area.sx, y: area.sy }) : null;
    return { index, box, points: tool.oval ? oval(area) : box, source, top: Math.min(...box.map(point => point[1])), right: Math.max(...box.map(point => point[0])) };
  });
  const active = shown[selected];
  const pending = waiting ? corners(waiting) : null;

  return <div ref={surfaceRef} tabIndex={-1} data-area-surface={tool.id} className="absolute inset-0 cursor-crosshair touch-none overflow-hidden outline-none" {...pointer('draw')}>
    <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="photo-areas absolute inset-0 h-full w-full">
      {active?.source && <g>
        <line x1={middle(active.source)[0]} y1={middle(active.source)[1]} x2={middle(active.box)[0]} y2={middle(active.box)[1]} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" className="pointer-events-none" />
        <polygon points={line(active.source)} {...pointer('source', active.index)} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" className="cursor-move" data-source=""><title>De onde vem o pedaço. Arraste para escolher outro lugar.</title></polygon>
      </g>}
      {shown.map(({ index, points }) => <polygon key={index} tabIndex={0} role="button" points={line(points)} data-active={index === selected || undefined}
        aria-label={`${tool.label} ${index + 1} de ${areas.length}. Setas movem, Shift e setas mudam o tamanho, Delete tira.`}
        {...pointer('move', index)} onFocus={() => onSelect(index)} onKeyDown={handleKey(index)} vectorEffect="non-scaling-stroke" className="cursor-move outline-none" />)}
      {pending && <polygon points={line(pending)} vectorEffect="non-scaling-stroke" strokeDasharray="6 4" className="pointer-events-none" />}
      {draft && (tool.oval ? <ellipse cx={draft.x + draft.w / 2} cy={draft.y + draft.h / 2} rx={draft.w / 2} ry={draft.h / 2} vectorEffect="non-scaling-stroke" strokeDasharray="6 4" className="pointer-events-none" />
        : <rect x={draft.x} y={draft.y} width={draft.w} height={draft.h} vectorEffect="non-scaling-stroke" strokeDasharray="6 4" className="pointer-events-none" />)}
    </svg>
    {pending && <span className="photo-word -translate-x-1/2 -translate-y-1/2" style={{ left: `${middle(pending)[0] * 100}%`, top: `${middle(pending)[1] * 100}%` }}><LoaderCircle size={14} aria-hidden="true" className="motion-safe:animate-spin" />Apagando…</span>}
    {!draft && !waiting && active && <>
      <span aria-hidden="true" data-resize="" {...pointer('resize', active.index)} style={{ left: `${active.box[2][0] * 100}%`, top: `${active.box[2][1] * 100}%` }}
        className="absolute grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize touch-none place-items-center">
        <span className="h-3.5 w-3.5 rounded-sm border-2 border-[#061831] bg-[#fff]" />
      </span>
      <button type="button" onPointerDown={event => event.stopPropagation()} onClick={() => remove(active.index)} aria-label={`Tirar: ${tool.label.toLowerCase()} ${active.index + 1}`} title="Tirar esta área (Delete)"
        style={{ left: `clamp(16px, ${active.right * 100}%, calc(100% - 16px))`, top: `clamp(16px, ${active.top * 100}%, calc(100% - 16px))` }}
        className="absolute grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#fff] text-[#061831] shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-200">
        <X size={17} aria-hidden="true" />
      </button>
    </>}
  </div>;
}
