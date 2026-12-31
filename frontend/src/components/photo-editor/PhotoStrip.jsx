import { useEffect, useRef } from 'react';
import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, horizontalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AlertTriangle, Camera, Check, CloudAlert, CloudCheck, Eye, EyeOff, ListRestart, LoaderCircle, Plus, RotateCcw, SlidersHorizontal, Star, X } from 'lucide-react';
import { PHOTO_ISSUES, REDO_REASONS, isDefaultSettings, photoHealth, photoIssues } from '../../utils/photoEnhance';

const footerButton = 'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-gray-500 transition hover:bg-slate-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-50';

export function IssueDots({ issues, className = '' }) {
  if (!issues.length) return null;
  return <span aria-hidden="true" className={`flex gap-1 ${className}`}>
    {issues.map(issue => <span key={issue.id} className={`h-2 w-2 rounded-full ring-2 ring-white/90 ${PHOTO_ISSUES[issue.id].color}`} />)}
  </span>;
}

// Uma foto da tira. position: lugar no anúncio (0 = capa); sem ele, a foto está fora do anúncio.
function Thumb({ photo, position, cover, selected, exporting, exported, locked, onSelect, onRemove, onShow, onRetry }) {
  const listed = !photo.hidden;
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id: photo.key, disabled: locked || !listed });
  const issues = photoIssues(photo.analysis);
  const redo = photoHealth(photo.analysis)?.redo || [];
  const loading = photo.status === 'pending' || photo.status === 'analyzing';
  const failed = photo.status === 'error';
  const edited = Boolean(photo.analysis && photo.settings) && !isDefaultSettings(photo.settings, photo.analysis);
  const description = failed ? `não abriu: ${photo.error}` : loading ? 'analisando' : issues.length ? issues.map(issue => issue.label).join(', ') : 'sem problemas aparentes';
  const drive = photo.source === 'drive';
  const corner = 'absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-40';
  return <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={`relative shrink-0 ${isDragging ? 'z-10 opacity-80' : ''}`}>
    <button type="button" {...listeners} onClick={() => (failed ? onRetry(photo) : onSelect(photo.key))} aria-current={selected ? 'true' : undefined}
      aria-label={`${listed ? `Foto ${position + 1}${cover ? ' (capa)' : ''}` : 'Fora do anúncio'}: ${photo.name}, ${description}${redo.length ? `, melhor refazer (${redo.map(id => REDO_REASONS[id].label).join(', ')})` : ''}${photo.fresh ? ', nova na pasta' : ''}${edited ? ', com ajustes seus' : ''}${failed ? '. Tentar de novo' : ''}`} title={`${photo.name}${failed ? ` · ${photo.error}` : ''}`}
      className={`relative block h-16 w-24 overflow-hidden rounded-lg bg-slate-200 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 sm:h-[4.5rem] sm:w-28 ${listed && !locked ? 'cursor-grab active:cursor-grabbing' : ''} ${selected ? 'ring-[3px] ring-primary' : 'ring-1 ring-slate-200 hover:ring-2 hover:ring-slate-300'}`}>
      {photo.thumbUrl && <img src={photo.thumbUrl} alt="" draggable="false" className={`h-full w-full object-cover ${failed ? 'opacity-40' : listed ? '' : 'opacity-40 grayscale'}`} />}
      {loading && <span className="absolute inset-0 grid place-items-center bg-slate-100/70"><LoaderCircle className="h-5 w-5 text-primary motion-safe:animate-spin" aria-hidden="true" /></span>}
      {failed && <span className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-slate-100/80 text-[10px] font-semibold text-amber-800"><AlertTriangle className="h-4 w-4" aria-hidden="true" /><span className="inline-flex items-center gap-1"><RotateCcw className="h-3 w-3" aria-hidden="true" />Tentar de novo</span></span>}
      {exporting && <span className="absolute inset-0 grid place-items-center bg-gray-950/50"><LoaderCircle className="h-5 w-5 text-white motion-safe:animate-spin" aria-hidden="true" /></span>}
      {exported && !exporting && <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-emerald-600 text-white shadow"><Check className="h-3 w-3" aria-hidden="true" /></span>}
      <IssueDots issues={issues} className="absolute bottom-1.5 left-1.5" />
      <span aria-hidden="true" className="absolute left-1 top-1 flex items-center gap-1">
        {redo.length > 0 && !loading && !failed && <span title={`Melhor refazer: ${redo.map(id => REDO_REASONS[id].label).join(', ')}`} className="grid h-5 w-5 place-items-center rounded-full bg-amber-600 text-[#fff]"><Camera className="h-3 w-3" /></span>}
        {cover && <span className="rounded bg-marca-700 px-1.5 py-0.5 text-[10px] font-semibold text-[#fff]">Capa</span>}
        {photo.fresh && listed && <span className="rounded bg-marca-200 px-1.5 py-0.5 text-[10px] font-semibold text-marca-800">Nova</span>}
      </span>
      {edited && <span title="Com ajustes seus" className="absolute bottom-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-white text-primary shadow"><SlidersHorizontal className="h-3 w-3" aria-hidden="true" /></span>}
    </button>
    {listed
      ? <button type="button" disabled={locked} onClick={() => onRemove(photo)} aria-label={drive ? `Deixar ${photo.name} fora do anúncio` : `Tirar ${photo.name} da edição`}
        title={drive ? 'Deixar fora do anúncio (a foto continua na pasta)' : 'Tirar da edição (a foto original não é apagada)'} className={`${corner} hover:text-red-600`}>
        {drive ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <X className="h-3.5 w-3.5" aria-hidden="true" />}
      </button>
      : <button type="button" disabled={locked} onClick={() => onShow(photo)} aria-label={`Voltar ${photo.name} ao anúncio`} title="Voltar ao anúncio" className={`${corner} hover:text-emerald-700`}>
        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
      </button>}
  </li>;
}

// Onde está a ordem das fotos do imóvel.
function OrderStatus({ state, onRetry }) {
  if (state === 'error') return <span role="alert" className="inline-flex items-center gap-1 text-amber-800"><CloudAlert className="h-3.5 w-3.5" aria-hidden="true" />A ordem não foi salva. <button type="button" onClick={onRetry} className="font-semibold underline">Tentar de novo</button></span>;
  if (state === 'saving') return <span className="inline-flex items-center gap-1"><LoaderCircle className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />Salvando a ordem…</span>;
  if (state === 'saved') return <span className="inline-flex items-center gap-1"><CloudCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />Ordem salva no imóvel</span>;
  return null;
}

// Tira de miniaturas embaixo da foto, na ordem do anúncio: arrastar muda a ordem (no toque, segurar e arrastar), a
// primeira é a capa e as que ficam fora do anúncio vão apagadas para o fim. A aberta tem a borda azul; os
// pontinhos mostram o que a análise achou.
// Durante o .zip, cada foto pronta ganha um visto e a que está sendo gerada, um indicador de progresso.
// O ícone de controles no canto marca as fotos com ajustes feitos à mão; a câmera, as que é melhor refazer.
// onClear: "Nova edição" (tira todas as fotos). order: { state, custom, onMove(key, targetKey), onReset, onRetry }.
export default function PhotoStrip({ photos, currentKey, onSelect, onRemove, onShow, onRetry, onAdd, onClear = null, locked = false, exportState, order }) {
  const listed = photos.filter(photo => !photo.hidden);
  const hidden = photos.filter(photo => photo.hidden);
  const grades = listed.map(photo => photoHealth(photo.analysis)?.grade);
  const toRedo = grades.filter(grade => grade === 'redo').length;
  const toFix = grades.filter(grade => grade === 'fix').length;
  const analyzing = photos.filter(photo => photo.status === 'pending' || photo.status === 'analyzing').length;
  const current = photos.find(photo => photo.key === currentKey);
  const listRef = useRef(null);
  // Um clique (ou deslizar o dedo pela tira) não vira arrasto. As setas do teclado ficam com a página.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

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

  const thumb = (photo, position) => <Thumb key={photo.key} photo={photo} position={position} cover={position === 0 && listed.length > 1} selected={photo.key === currentKey}
    exporting={exportState?.key === photo.key} exported={Boolean(exportState?.doneKeys?.has(photo.key))} locked={locked} onSelect={onSelect} onRemove={onRemove} onShow={onShow} onRetry={onRetry} />;

  return <div className="border-t border-slate-200 bg-white">
    <DndContext sensors={sensors} collisionDetection={closestCenter} accessibility={{ screenReaderInstructions: { draggable: '' } }}
      onDragEnd={({ active, over }) => { if (over && active.id !== over.id) order.onMove(active.id, over.id); }}>
      <SortableContext items={listed.map(photo => photo.key)} strategy={horizontalListSortingStrategy}>
        {/* Sem scroll-snap: o navegador seguiria a miniatura arrastada e a tira correria sozinha até o fim. */}
        <ul ref={listRef} className="thin-scrollbar flex gap-2 overflow-x-auto px-3 pb-2 pt-3 sm:px-4" aria-label="Fotos para editar">
          {listed.map(thumb)}
          <li className="shrink-0">
            <button type="button" onClick={onAdd} className="flex h-16 w-24 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-xs font-semibold text-gray-500 transition hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 sm:h-[4.5rem] sm:w-28">
              <Plus className="h-4 w-4" aria-hidden="true" />Adicionar
            </button>
          </li>
          {hidden.length > 0 && <li aria-hidden="true" className="flex shrink-0 items-center border-l border-slate-300 pl-3 pr-1 text-[11px] font-semibold leading-4 text-gray-500">Fora do<br />anúncio</li>}
          {hidden.map(photo => thumb(photo))}
        </ul>
      </SortableContext>
    </DndContext>
    <div className="flex flex-wrap items-center justify-between gap-x-3 px-3 pb-2 sm:px-4">
      <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-gray-500" aria-live="polite">
        <span>{listed.length} {listed.length === 1 ? 'foto' : 'fotos'}{hidden.length ? ` no anúncio, ${hidden.length} fora` : ''}
          {analyzing ? ` · analisando ${analyzing}…` : toRedo || toFix ? [toRedo ? ` · ${toRedo} para refazer` : '', toFix ? ` · o realce corrige ${toFix}` : ''].join('') : ' · nenhuma com problema aparente'}</span>
        <OrderStatus state={order.state} onRetry={order.onRetry} />
      </p>
      <div className="flex flex-wrap items-center">
        {current && !current.hidden && listed.length > 1 && listed[0] !== current && <button type="button" disabled={locked} onClick={() => order.onMove(current.key, listed[0].key)} className={footerButton} title="Põe a foto aberta em primeiro lugar. Para mudar a ordem: arraste as miniaturas ou use Shift + setas">
          <Star className="h-4 w-4" aria-hidden="true" />Usar como capa
        </button>}
        {order.custom && <button type="button" disabled={locked} onClick={order.onReset} className={footerButton} title="Volta à ordem da pasta, com todas as fotos no anúncio">
          <RotateCcw className="h-4 w-4" aria-hidden="true" />Ordem da pasta
        </button>}
        {onClear && <button type="button" onClick={onClear} disabled={locked} title="Tirar todas as fotos e começar do zero (as originais não são apagadas)" className={footerButton}>
          <ListRestart className="h-4 w-4" aria-hidden="true" />Nova edição
        </button>}
      </div>
    </div>
  </div>;
}
