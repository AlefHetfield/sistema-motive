import { useRef, useState } from 'react';
import { plumbTurn } from '../../utils/photoDesk';

/** Prumo: a pessoa risca por cima de uma parede, de um batente ou do piso. onTurn(graus a girar), ou null se o risco foi curto. */
export default function PlumbOverlay({ onTurn }) {
  const [line, setLine] = useState(null);
  const from = useRef(null);
  const point = event => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const begin = event => {
    if (event.button > 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    from.current = point(event);
    setLine({ a: from.current, b: from.current });
  };
  const move = event => { if (from.current) setLine({ a: from.current, b: point(event) }); };
  const end = event => {
    if (!from.current) return;
    const turn = plumbTurn(from.current, point(event));
    from.current = null;
    setLine(null);
    onTurn(turn);
  };
  return <div data-plumb="" className="absolute inset-0 cursor-crosshair touch-none" onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={() => { from.current = null; setLine(null); }}>
    <span className="photo-word left-1/2 top-3 -translate-x-1/2 whitespace-nowrap">Risque por cima de uma parede ou do piso</span>
    {line && <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
      <line x1={line.a.x} y1={line.a.y} x2={line.b.x} y2={line.b.y} stroke="#061831" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" />
      <line x1={line.a.x} y1={line.a.y} x2={line.b.x} y2={line.b.y} stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>}
  </div>;
}
