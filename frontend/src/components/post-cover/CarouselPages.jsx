import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { MAX_CAROUSEL_PHOTOS } from '../../utils/postCoverCarousel';
import { layoutOf } from '../../utils/postCoverDesign';
import CoverCanvas from './CoverCanvas';

const iconButton = 'inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:h-9 lg:w-9';

/** As páginas do carrossel, na ordem do post. page: 'capa', a chave de uma foto ou 'fim'. */
export default function CarouselPages({ pages, closing, page, onPage, drawFor, onMove, onRemove, onClosing }) {
  const items = [{ id: 'capa', name: 'Capa' }, ...pages.map((item, index) => ({ id: item.key, name: item.label || `Foto ${index + 1}` })), ...(closing ? [{ id: 'fim', name: 'Fechamento' }] : [])];
  const index = pages.findIndex(item => item.key === page);
  return <section aria-label="Páginas do carrossel" className="min-w-0">
    <div className="mb-1 flex min-h-11 flex-wrap items-center justify-between gap-x-4 lg:min-h-9">
      <p className="text-[13px] text-slate-600"><b className="font-semibold tabular-nums text-slate-900">{items.length} páginas</b>{pages.length >= MAX_CAROUSEL_PHOTOS ? ', o máximo' : ''}</p>
      <div className="flex items-center gap-1">
        {index >= 0 && <>
          <button type="button" aria-label="Mover a página para antes" title="Mover para antes" disabled={index === 0} onClick={() => onMove(page, -1)} className={iconButton}><ChevronLeft size={18} aria-hidden="true" /></button>
          <button type="button" aria-label="Mover a página para depois" title="Mover para depois" disabled={index === pages.length - 1} onClick={() => onMove(page, 1)} className={iconButton}><ChevronRight size={18} aria-hidden="true" /></button>
          <button type="button" aria-label="Tirar esta página" title="Tirar esta página" onClick={() => onRemove(page)} className={iconButton}><X size={18} aria-hidden="true" /></button>
        </>}
        <label className="ml-2 flex min-h-9 cursor-pointer items-center gap-2 text-[13px] text-slate-700"><input type="checkbox" checked={closing} onChange={event => onClosing(event.target.checked)} className="h-4 w-4 rounded border-gray-300 accent-primary" />Fechamento com contato</label>
      </div>
    </div>
    <div className="strip thin-scrollbar">
      {items.map((item, position) => <button key={item.id} type="button" aria-pressed={item.id === page} aria-label={`Página ${position + 1}: ${item.name}`} onClick={() => onPage(item.id)} className="page-pick">
        <CoverCanvas layout={layoutOf('ca')} scale={.16} draw={drawFor(item.id)} aria-hidden="true" />
        <span>{position + 1}</span>
      </button>)}
    </div>
  </section>;
}
