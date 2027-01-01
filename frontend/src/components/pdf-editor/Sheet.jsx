import { useEffect, useRef, useState } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { Check, RotateCw, Scissors, X } from 'lucide-react';
import usePageImage from '../../hooks/usePageImage';
import { sheetSize } from '../../utils/pdfDesk';
import Paper from './Paper';

export const THUMB_WIDTH = 340;
const tool = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:h-11 max-lg:w-11';

// As folhas longe da tela não são desenhadas: um extrato pode ter centenas.
function useSeen(ref) {
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen) return undefined;
    const watcher = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) setSeen(true); }, { rootMargin: '400px' });
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, [ref, seen]);
  return seen;
}

/** Uma folha da mesa: clicar abre, arrastar muda de lugar e o picote à esquerda corta o arquivo ali. */
export default function Sheet({ page, number, source, fileName, picked, picking, drop, actions }) {
  const ref = useRef(null);
  const seen = useSeen(ref);
  const { url, failed } = usePageImage(source, page.number, THUMB_WIDTH, seen);
  const { setNodeRef: setDrag, listeners, isDragging } = useDraggable({ id: page.id });
  const { setNodeRef: setDrop } = useDroppable({ id: page.id, data: { type: 'page', pageId: page.id } });
  const origin = source.sizes.length > 1 ? `${source.name}, página ${page.number}` : source.name;
  const { width, height } = sheetSize(page, source);
  const press = event => {
    if (picking || event.shiftKey || event.ctrlKey || event.metaKey) actions.pick(page.id, event.shiftKey);
    else actions.open(page.id);
  };
  // Sem mouse nem toque, Shift com as setas muda a folha de lugar.
  const shift = event => { const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key]; if (side && event.shiftKey) { event.preventDefault(); actions.shift(page.id, side); } };
  return <li ref={ref} className="pdf-sheet" data-page={page.id} data-picked={picked || undefined} data-dragging={isDragging || undefined} data-drop={drop}>
    {number > 1 && <button type="button" className="pdf-cut" aria-label={`Separar a partir da página ${number}`} title="Separar aqui" onClick={() => actions.cut(page.id)}><span><Scissors size={15} aria-hidden="true" /></span></button>}
    <button ref={element => { setDrag(element); setDrop(element); }} type="button" {...listeners} onKeyDown={shift} aria-keyshortcuts="Shift+ArrowLeft Shift+ArrowRight" onClick={press} title={origin} aria-label={`${picking ? 'Marcar' : 'Abrir'} página ${number} de ${fileName}`} className="pdf-space pdf-open"><Paper page={page} source={source} url={url} failed={failed} /></button>
    <button type="button" className="pdf-check" style={{ '--shown': width / height }} aria-pressed={picked} aria-label={`Marcar página ${number} de ${fileName}`} title="Marcar (Shift marca o intervalo)" onClick={event => actions.pick(page.id, event.shiftKey)}><span>{picked && <Check size={15} strokeWidth={3} aria-hidden="true" />}</span></button>
    <div className="mt-1.5 flex items-center gap-1.5">
      <span className="text-sm font-semibold tabular-nums text-slate-900">{number}</span>
      <span className="min-w-0 flex-1 truncate text-[13px] text-slate-600 max-sm:invisible" title={origin}>{source.name}</span>
      <button type="button" className={tool} aria-label={`Girar página ${number} de ${fileName}`} title="Girar" onClick={() => actions.turn([page.id], 1)}><RotateCw size={16} aria-hidden="true" /></button>
      <button type="button" className={tool} aria-label={`Tirar página ${number} de ${fileName}`} title="Tirar" onClick={() => actions.remove([page.id])}><X size={17} aria-hidden="true" /></button>
    </div>
  </li>;
}
