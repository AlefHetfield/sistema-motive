import { useRef, useState } from 'react';
import { CROP_RATIOS, moveBox, resizeCrop } from '../../utils/photoGeometry';

const CORNERS = [
  { id: 'nw', className: 'left-0 top-0 cursor-nwse-resize', mark: 'left-0 top-0 border-l-4 border-t-4' },
  { id: 'ne', className: 'right-0 top-0 cursor-nesw-resize', mark: 'right-0 top-0 border-r-4 border-t-4' },
  { id: 'sw', className: 'bottom-0 left-0 cursor-nesw-resize', mark: 'bottom-0 left-0 border-b-4 border-l-4' },
  { id: 'se', className: 'bottom-0 right-0 cursor-nwse-resize', mark: 'bottom-0 right-0 border-b-4 border-r-4' },
];
const EDGES = [
  { id: 'n', className: 'inset-x-9 top-0 h-6 cursor-ns-resize', mark: 'left-1/2 top-0 h-1 w-8 -translate-x-1/2' },
  { id: 's', className: 'inset-x-9 bottom-0 h-6 cursor-ns-resize', mark: 'bottom-0 left-1/2 h-1 w-8 -translate-x-1/2' },
  { id: 'w', className: 'inset-y-9 left-0 w-6 cursor-ew-resize', mark: 'left-0 top-1/2 h-8 w-1 -translate-y-1/2' },
  { id: 'e', className: 'inset-y-9 right-0 w-6 cursor-ew-resize', mark: 'right-0 top-1/2 h-8 w-1 -translate-y-1/2' },
];
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const share = value => `${value * 100}%`;
const percent = value => `${Math.round(value * 100)}%`;

/**
 * O corte por cima da foto inteira: arrastar por dentro move, pelas bordas muda o tamanho. No teclado, as setas movem e
 * Shift + setas mudam o tamanho. `onChange` só é chamado ao soltar. aspect: largura ÷ altura da foto.
 * `grid`: linhas finas para conferir o que está reto, enquanto se gira a foto.
 */
export default function CropOverlay({ crop: saved, aspect, grid = false, onChange }) {
  const boxRef = useRef(null);
  const drag = useRef(null);
  const [draft, setDraft] = useState(null);
  const crop = draft || saved;

  const begin = handle => event => {
    if (event.button > 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const frame = boxRef.current.parentElement.getBoundingClientRect();
    drag.current = { handle, crop, next: null, x: event.clientX, y: event.clientY, width: frame.width, height: frame.height };
  };
  const move = event => {
    const from = drag.current;
    if (!from) return;
    event.stopPropagation();
    const dx = (event.clientX - from.x) / from.width, dy = (event.clientY - from.y) / from.height;
    from.next = from.handle === 'move' ? moveBox(from.crop, dx, dy) : resizeCrop(from.crop, from.handle, dx, dy, aspect);
    setDraft(from.next);
  };
  const end = () => {
    const next = drag.current?.next;
    drag.current = null;
    setDraft(null);
    if (next) onChange(next);
  };
  const cancel = () => { drag.current = null; setDraft(null); };
  const pointer = handle => ({ onPointerDown: begin(handle), onPointerMove: move, onPointerUp: end, onPointerCancel: cancel });

  const handleKey = event => {
    const arrow = ARROWS[event.key];
    if (!arrow || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const [dx, dy] = arrow.map(step => step * 0.01);
    onChange(event.shiftKey ? resizeCrop(crop, 'se', dx, dy, aspect) : moveBox(crop, dx, dy), 'crop');
  };
  const free = !CROP_RATIOS.find(item => item.id === crop.ratio)?.value;

  return <div className="absolute inset-0 overflow-hidden">
    <div ref={boxRef} tabIndex={0} role="group" onKeyDown={handleKey} {...pointer('move')}
      aria-label={`Corte: ${percent(crop.w)} da largura e ${percent(crop.h)} da altura da foto. Setas movem, Shift e setas mudam o tamanho.`}
      style={{ left: share(crop.x), top: share(crop.y), width: share(crop.w), height: share(crop.h) }}
      className="absolute cursor-move touch-none shadow-[0_0_0_9999px_rgba(0,0,0,.6)] outline outline-1 outline-white/90 focus-visible:outline-2 focus-visible:outline-marca-200">
      {[1, 2].map(line => <span key={line} aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-white/40" style={{ left: share(line / 3) }} />)}
      {[1, 2].map(line => <span key={line} aria-hidden="true" className="pointer-events-none absolute inset-x-0 h-px bg-white/40" style={{ top: share(line / 3) }} />)}
      {free && EDGES.map(edge => <span key={edge.id} aria-hidden="true" data-crop-handle={edge.id} {...pointer(edge.id)} className={`absolute touch-none ${edge.className}`}>
        <span className={`absolute bg-white ${edge.mark}`} />
      </span>)}
      {CORNERS.map(corner => <span key={corner.id} aria-hidden="true" data-crop-handle={corner.id} {...pointer(corner.id)} className={`absolute h-9 w-9 touch-none ${corner.className}`}>
        <span className={`absolute h-5 w-5 border-white ${corner.mark}`} />
      </span>)}
    </div>
    {grid && <span aria-hidden="true" className="photo-grid" />}
  </div>;
}
