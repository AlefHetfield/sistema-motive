import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Minus, Plus, RotateCcw, RotateCw, Scissors, Trash2, X } from 'lucide-react';
import usePageImage from '../../hooks/usePageImage';
import useDialog from '../ui/useDialog';
import Paper from './Paper';
import { THUMB_WIDTH } from './Sheet';

const icon = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-30 max-lg:h-11 max-lg:w-11';
const MAX_ZOOM = 3;

function Arrow({ label, side, icon, onClick }) {
  const Icon = icon;
  return <button type="button" aria-label={label} title={label} onClick={onClick} className={`absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${side}`}><Icon size={22} aria-hidden="true" /></button>;
}

/** A folha em tamanho grande, para conferir, girar, cortar ou tirar. As setas passam para a próxima. */
export default function PageView({ page, number, total, fileName, source, onStep, actions, onClose }) {
  const dialogRef = useRef(null);
  const [zoom, setZoom] = useState({ page: page.id, value: 1 });
  const scale = zoom.page === page.id ? zoom.value : 1;
  const viewRef = useRef(null);
  const focus = useRef({ x: 0.5, y: 0.5 }); // o ponto da folha, de 0 a 1, que fica no centro ao mudar o zoom
  const zoomTo = (value, point) => {
    const view = viewRef.current, box = view.getBoundingClientRect();
    focus.current = {
      x: (view.scrollLeft + (point ? point.clientX - box.left : view.clientWidth / 2)) / view.scrollWidth,
      y: (view.scrollTop + (point ? point.clientY - box.top : view.clientHeight / 2)) / view.scrollHeight,
    };
    setZoom({ page: page.id, value: Math.min(MAX_ZOOM, Math.max(1, value)) });
  };
  useLayoutEffect(() => {
    const view = viewRef.current;
    view.scrollLeft = focus.current.x * view.scrollWidth - view.clientWidth / 2;
    view.scrollTop = focus.current.y * view.scrollHeight - view.clientHeight / 2;
  }, [scale]);
  const thumb = usePageImage(source, page.number, THUMB_WIDTH);
  const { url, failed } = usePageImage(source, page.number, scale > 1 ? 2200 : 1300);
  useDialog(dialogRef, { onClose });
  useEffect(() => {
    const press = event => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'ArrowLeft' && onStep.back) onStep.back();
      else if (event.key === 'ArrowRight' && onStep.next) onStep.next();
      else if (event.key === 'Delete') actions.remove([page.id]);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [onStep, actions, page.id]);

  const tools = <>
    <button type="button" aria-label="Girar para a esquerda" title="Girar para a esquerda" onClick={() => actions.turn([page.id], -1)} className={icon}><RotateCcw size={18} aria-hidden="true" /></button>
    <button type="button" aria-label="Girar para a direita" title="Girar para a direita" onClick={() => actions.turn([page.id], 1)} className={icon}><RotateCw size={18} aria-hidden="true" /></button>
    <button type="button" aria-label="Separar a partir desta página" title="Separar a partir desta página" disabled={number === 1} onClick={() => { actions.cut(page.id); onClose(); }} className={icon}><Scissors size={18} aria-hidden="true" /></button>
    <button type="button" aria-label="Tirar a página" title="Tirar a página (Delete)" onClick={() => actions.remove([page.id])} className={icon}><Trash2 size={18} aria-hidden="true" /></button>
  </>;
  return createPortal(<div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="pdf-page-title" className="fixed inset-0 z-[80] flex flex-col bg-slate-200">
    <header className="flex shrink-0 items-center gap-1 border-b border-slate-200 bg-white py-1.5 pl-4 pr-2 lg:pl-7 lg:pr-5">
      <div className="mr-auto min-w-0">
        <h2 id="pdf-page-title" className="font-wide text-base font-semibold leading-6 text-slate-900">Página {number} de {total}</h2>
        <p className="truncate text-[13px] leading-5 text-slate-600">{fileName}.pdf</p>
      </div>
      <div className="hidden items-center gap-1 lg:flex">{tools}<span className="mx-2 h-6 border-l border-slate-200" /></div>
      <button type="button" aria-label="Diminuir" disabled={scale <= 1} onClick={() => zoomTo(scale - 0.5)} className={icon}><Minus size={18} aria-hidden="true" /></button>
      <button type="button" aria-label="Aumentar" disabled={scale >= MAX_ZOOM} onClick={() => zoomTo(scale + 0.5)} className={icon}><Plus size={18} aria-hidden="true" /></button>
      <button type="button" aria-label="Fechar" onClick={onClose} className={icon}><X size={20} aria-hidden="true" /></button>
    </header>
    <div className="relative min-h-0 flex-1">
      <div ref={viewRef} className="pdf-view h-full overflow-auto p-4 lg:px-20 lg:py-7" onDoubleClick={event => zoomTo(scale > 1 ? 1 : 2, event)}>
        <div key={page.id} role="img" aria-label={`Página ${number} de ${fileName}`} className="pdf-zoom" style={{ '--zoom': scale }}><Paper page={page} source={source} url={url} under={thumb.url} failed={failed && !thumb.url} /></div>
      </div>
      {onStep.back && <Arrow label="Página anterior" side="left-2 lg:left-5" icon={ChevronLeft} onClick={onStep.back} />}
      {onStep.next && <Arrow label="Próxima página" side="right-2 lg:right-5" icon={ChevronRight} onClick={onStep.next} />}
    </div>
    <footer className="mobile-safe-bottom flex shrink-0 justify-around border-t border-slate-200 bg-white pt-2 lg:hidden">{tools}</footer>
  </div>, document.body);
}
