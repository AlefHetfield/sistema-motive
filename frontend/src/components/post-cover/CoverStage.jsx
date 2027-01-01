import { useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { COVER_TEXTS, instagramGuides } from '../../utils/postCoverDesign';
import CoverCanvas from './CoverCanvas';
import { normalizeCoverPrice } from '../../utils/postCover';
import { ArtEditor } from './fields';

const NUDGE = 8;

/**
 * A arte grande: arrastar e dar zoom na foto, soltar um arquivo nela e escrever nos textos.
 * spots: [{ rect, image, frame, loading, label }], os espaços de foto em unidades do formato.
 * onFrame(índice, mudança, etiqueta) recebe uma função do enquadramento atual; draw(ctx, { scale, onBox }).
 */
export default function CoverStage({ format, layout, draw, spots, active, onActive, onFrame, onPick, onDropFile, texts, onText, guides, label }) {
  const areaRef = useRef(null);
  const dragRef = useRef(null);
  const latest = useRef({});
  const [dragging, setDragging] = useState(false);
  const [dropOver, setDropOver] = useState(false);
  const [boxes, setBoxes] = useState([]);
  const [writing, setWriting] = useState(null); // { field, box, before }: o texto aberto; a caixa fica mesmo se ele for apagado
  useEffect(() => { latest.current = { layout, spots, onActive, onFrame }; });

  // O desenho conta onde cada texto ficou.
  const paint = useCallback((ctx, scale) => {
    const found = [];
    draw(ctx, { scale, onBox: (field, box) => found.push({ field, ...box }) });
    setBoxes(current => (JSON.stringify(current) === JSON.stringify(found) ? current : found));
  }, [draw]);

  const pointOf = event => {
    const rect = areaRef.current.getBoundingClientRect();
    const scale = layout.U / rect.width;
    return { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale, scale };
  };
  const spotAt = (list, point) => list.findIndex(({ rect }) => point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h);

  const pointerDown = event => {
    if (event.button !== 0) return;
    const point = pointOf(event);
    const index = spotAt(spots, point);
    if (index < 0) return;
    onActive(index);
    const spot = spots[index];
    if (!spot.image) { if (!spot.loading) onPick(index); return; }
    dragRef.current = { index, x: event.clientX, y: event.clientY, frame: spot.frame, scale: point.scale, tag: `drag-${event.timeStamp}` };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDragging(true);
  };
  const pointerMove = event => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (event.clientX - drag.x) * drag.scale, dy = (event.clientY - drag.y) * drag.scale;
    onFrame(drag.index, () => ({ ...drag.frame, x: drag.frame.x + dx, y: drag.frame.y + dy }), drag.tag);
  };
  const endDrag = () => { dragRef.current = null; setDragging(false); };

  // Zoom pela roda do mouse (o listener precisa ser ativo para impedir a rolagem da página).
  useEffect(() => {
    const area = areaRef.current;
    const onWheel = event => {
      const now = latest.current;
      const rect = area.getBoundingClientRect();
      const scale = now.layout.U / rect.width;
      const index = spotAt(now.spots, { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale });
      if (index < 0 || !now.spots[index].image) return;
      event.preventDefault();
      now.onActive(index);
      now.onFrame(index, frame => ({ ...frame, z: frame.z - event.deltaY * .001 }), `zoom-${index}`);
    };
    area.addEventListener('wheel', onWheel, { passive: false });
    return () => area.removeEventListener('wheel', onWheel);
  }, []);

  const keyDown = event => {
    const spot = spots[active];
    if (!spot) return;
    if (!spot.image) {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPick(active); }
      return;
    }
    const step = event.shiftKey ? NUDGE * 5 : NUDGE;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    const zoom = { '+': .1, '=': .1, '-': -.1 }[event.key];
    if (!move && !zoom) return;
    event.preventDefault();
    onFrame(active, frame => (move ? { ...frame, x: frame.x + move[0], y: frame.y + move[1] } : { ...frame, z: frame.z + zoom }), `keys-${active}`);
  };

  const drop = event => {
    event.preventDefault();
    setDropOver(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    const index = spotAt(spots, pointOf(event));
    onDropFile(file, index < 0 ? active : index);
  };

  const finishWriting = ({ cancel = false, refocus = false } = {}) => {
    if (!writing) return;
    const { field, before } = writing;
    const value = texts?.[field] || '';
    setWriting(null);
    if (cancel) { if (value !== before) onText(field, before); } else if (field === 'preco' && normalizeCoverPrice(value) !== value) onText(field, normalizeCoverPrice(value));
    if (refocus) requestAnimationFrame(() => areaRef.current?.querySelector(`[data-text="${field}"]`)?.focus());
  };

  const percent = rect => ({ left: `${rect.x / layout.U * 100}%`, top: `${rect.y / layout.H * 100}%`, width: `${rect.w / layout.U * 100}%`, height: `${rect.h / layout.H * 100}%` });
  return <div ref={areaRef} className="stage-art" data-over={dropOver || undefined} style={{ '--ratio': layout.outW / layout.outH }}
    onDragOver={event => { event.preventDefault(); if (spots.length) setDropOver(true); }} onDragLeave={() => setDropOver(false)} onDrop={drop}>
    <CoverCanvas layout={layout} draw={paint} tabIndex={spots.length ? 0 : undefined} role="img" aria-label={label} onKeyDown={keyDown}
      onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
      className={`stage-canvas ${dragging ? 'cursor-grabbing' : spots.length ? 'cursor-grab' : ''}`} />
    {spots.length > 1 && spots.map((spot, index) => index === active && <span key={index} aria-hidden="true" className="stage-active" style={percent(spot.rect)} />)}
    {spots.map((spot, index) => spot.loading && <span key={index} className="stage-loading" style={percent(spot.rect)}><LoaderCircle size={26} aria-label="Carregando a foto" className="animate-spin" /></span>)}
    {texts && !dragging && boxes.map(({ field, ...box }) => field !== writing?.field && <button key={field} type="button" data-text={field} aria-label={box.empty ? `Escrever ${COVER_TEXTS[field].toLowerCase()}` : `Mudar ${COVER_TEXTS[field].toLowerCase()}: ${texts[field]}`} title="Clique para escrever" data-empty={box.empty || undefined}
      onClick={() => setWriting({ field, box, before: texts[field] || '' })} className="art-text" style={percent(box)}>{box.empty && COVER_TEXTS[field]}</button>)}
    {texts && writing && <ArtEditor field={writing.field} box={writing.box} unit={layout.U} style={percent(boxes.find(box => box.field === writing.field) || writing.box)}
      value={texts[writing.field] || ''} onChange={value => onText(writing.field, value)} onFinish={finishWriting} />}
    {guides && instagramGuides(format).map((guide, index) => <span key={index} className="stage-guide" style={{ left: `${guide.left}%`, top: `${guide.top}%`, width: `${guide.width}%`, height: `${guide.height}%` }}>{guide.label && <span>{guide.label}</span>}</span>)}
  </div>;
}
