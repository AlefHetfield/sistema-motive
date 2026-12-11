import { useEffect, useRef } from 'react';
import { AlertTriangle, Camera, Check, ListRestart, LoaderCircle, Plus, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { PHOTO_ISSUES, REDO_REASONS, isDefaultSettings, photoHealth, photoIssues } from '../../utils/photoEnhance';

export function IssueDots({ issues, className = '' }) {
  if (!issues.length) return null;
  return <span aria-hidden="true" className={`flex gap-1 ${className}`}>
    {issues.map(issue => <span key={issue.id} className={`h-2 w-2 rounded-full ring-2 ring-white/90 ${PHOTO_ISSUES[issue.id].color}`} />)}
  </span>;
}

// Tira de miniaturas embaixo da foto: a aberta tem a borda dourada; os pontinhos mostram o que a análise achou.
// Durante o .zip, cada foto pronta ganha um visto e a que está sendo gerada, um indicador de progresso.
// O ícone de controles no canto marca as fotos com ajustes feitos à mão (diferentes do automático); a câmera, as
// que é melhor refazer (o realce não resolve).
// onClear: "Nova edição" (tira todas as fotos); clearDisabled enquanto gera o .zip.
export default function PhotoStrip({ photos, currentKey, onSelect, onRemove, onRetry, onAdd, onClear = null, clearDisabled = false, exportState }) {
  const grades = photos.map(photo => photoHealth(photo.analysis)?.grade);
  const toRedo = grades.filter(grade => grade === 'redo').length;
  const toFix = grades.filter(grade => grade === 'fix').length;
  const analyzing = photos.filter(photo => photo.status === 'pending' || photo.status === 'analyzing').length;
  const exportedKeys = exportState?.doneKeys;
  const listRef = useRef(null);

  // A foto aberta (trocada pelas setas, por exemplo) fica à vista na tira, sem rolar a página; se o foco já estava
  // na tira, vai junto para ela.
  useEffect(() => {
    const list = listRef.current;
    const selected = list?.querySelector('[aria-current="true"]');
    if (!selected) return;
    if (list.contains(document.activeElement) && document.activeElement !== selected) selected.focus({ preventScroll: true });
    const box = list.getBoundingClientRect();
    const item = selected.getBoundingClientRect();
    const offset = item.left < box.left ? item.left - box.left - 16 : item.right > box.right ? item.right - box.right + 16 : 0;
    const smooth = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (offset) list.scrollBy({ left: offset, behavior: smooth ? 'smooth' : 'auto' });
  }, [currentKey]);

  return <div className="border-t border-slate-200 bg-white">
    <ul ref={listRef} className="thin-scrollbar flex snap-x scroll-px-3 gap-2 overflow-x-auto px-3 pb-2 pt-3 sm:scroll-px-4 sm:px-4" aria-label="Fotos para editar">
      {photos.map((photo, index) => {
        const issues = photoIssues(photo.analysis);
        const redo = photoHealth(photo.analysis)?.redo || [];
        const selected = photo.key === currentKey;
        const loading = photo.status === 'pending' || photo.status === 'analyzing';
        const failed = photo.status === 'error';
        const exporting = exportState?.key === photo.key;
        const exported = exportedKeys?.has(photo.key);
        const edited = Boolean(photo.analysis && photo.settings) && !isDefaultSettings(photo.settings, photo.analysis);
        const description = failed ? `não abriu: ${photo.error}` : loading ? 'analisando' : issues.length ? issues.map(issue => issue.label).join(', ') : 'sem problemas aparentes';
        return <li key={photo.key} className="relative shrink-0 snap-start">
          <button type="button" onClick={() => (failed ? onRetry(photo) : onSelect(photo.key))} aria-current={selected ? 'true' : undefined}
            aria-label={`Foto ${index + 1}: ${photo.name}, ${description}${redo.length ? `, melhor refazer (${redo.map(id => REDO_REASONS[id].label).join(', ')})` : ''}${edited ? ', com ajustes seus' : ''}${failed ? '. Tentar de novo' : ''}`} title={`${photo.name}${failed ? ` · ${photo.error}` : ''}`}
            className={`relative block h-16 w-24 overflow-hidden rounded-lg bg-slate-200 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30 sm:h-[4.5rem] sm:w-28 ${selected ? 'ring-[3px] ring-[#C08C35]' : 'ring-1 ring-slate-200 hover:ring-2 hover:ring-slate-300'}`}>
            {photo.thumbUrl && <img src={photo.thumbUrl} alt="" draggable="false" className={`h-full w-full object-cover ${failed ? 'opacity-40' : ''}`} />}
            {loading && <span className="absolute inset-0 grid place-items-center bg-slate-100/70"><LoaderCircle className="h-5 w-5 text-primary motion-safe:animate-spin" aria-hidden="true" /></span>}
            {failed && <span className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-slate-100/80 text-[10px] font-bold text-amber-800"><AlertTriangle className="h-4 w-4" aria-hidden="true" /><span className="inline-flex items-center gap-1"><RotateCcw className="h-3 w-3" aria-hidden="true" />Tentar de novo</span></span>}
            {exporting && <span className="absolute inset-0 grid place-items-center bg-slate-950/45"><LoaderCircle className="h-5 w-5 text-white motion-safe:animate-spin" aria-hidden="true" /></span>}
            {exported && !exporting && <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-emerald-600 text-white shadow"><Check className="h-3 w-3" aria-hidden="true" /></span>}
            <IssueDots issues={issues} className="absolute bottom-1.5 left-1.5" />
            {redo.length > 0 && !loading && !failed && <span title={`Melhor refazer: ${redo.map(id => REDO_REASONS[id].label).join(', ')}`} className="absolute left-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-red-600 text-[#fff] shadow"><Camera className="h-3 w-3" aria-hidden="true" /></span>}
            {edited && <span title="Com ajustes seus" className="absolute bottom-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-white/95 text-primary shadow"><SlidersHorizontal className="h-3 w-3" aria-hidden="true" /></span>}
          </button>
          <button type="button" onClick={() => onRemove(photo.key)} aria-label={`Tirar ${photo.name} da edição`} title="Tirar da edição (a foto original não é apagada)"
            className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </li>;
      })}
      <li className="shrink-0 snap-start">
        <button type="button" onClick={onAdd} className="flex h-16 w-24 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-xs font-bold text-gray-500 transition hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30 sm:h-[4.5rem] sm:w-28">
          <Plus className="h-4 w-4" aria-hidden="true" />Adicionar
        </button>
      </li>
    </ul>
    <div className="flex items-center justify-between gap-3 px-3 pb-2 sm:px-4">
      <p className="min-w-0 text-xs text-gray-500" aria-live="polite">
        {photos.length} {photos.length === 1 ? 'foto' : 'fotos'}
        {analyzing ? ` · analisando ${analyzing}…` : toRedo || toFix ? [toRedo ? ` · ${toRedo} para refazer` : '', toFix ? ` · o realce corrige ${toFix}` : ''].join('') : ' · nenhuma com problema aparente'}
      </p>
      {onClear && <button type="button" onClick={onClear} disabled={clearDisabled} title="Tirar todas as fotos e começar do zero (as originais não são apagadas)"
        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-gray-500 transition hover:bg-slate-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-50">
        <ListRestart className="h-4 w-4" aria-hidden="true" />Nova edição
      </button>}
    </div>
  </div>;
}
