import { useEffect, useState } from 'react';
import { DndContext, DragOverlay, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, useSortable } from '@dnd-kit/sortable';
import { Check, LoaderCircle, RotateCcw } from 'lucide-react';
import { REDO_REASONS, photoHealth } from '../../utils/photoEnhance';

const still = () => null; // as fotos têm larguras diferentes: em vez de abrir espaço, um traço mostra onde a foto entra
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const ratioOf = (photo, original) => {
  const crop = original ? null : photo.settings?.crop;
  return clamp((photo.analysis?.aspect || photo.aspect || 4 / 3) * (crop ? crop.w / crop.h : 1), .5, 2.4);
};
const share = value => `${value * 100}%`;
// A foto como veio, mostrando só o pedaço do corte.
const croppedStyle = crop => (crop ? { left: share(-crop.x / crop.w), top: share(-crop.y / crop.h), width: share(1 / crop.w), height: share(1 / crop.h) } : { inset: 0, width: '100%', height: '100%' });

function Note({ photo, number, twin }) {
  const redo = photoHealth(photo.analysis)?.redo || [];
  const alert = redo.length ? `Refazer: ${REDO_REASONS[redo[0]].label}` : twin ? `Parecida com a ${twin}` : photo.fresh ? 'Nova na pasta' : '';
  return <>
    <span className="slide-note text-slate-600">{number ? <b className="font-semibold tabular-nums text-slate-900">{number}</b> : null}<span>{photo.room || ''}</span></span>
    {alert && <span title={alert} className={`block truncate text-xs leading-4 ${redo.length ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>{alert}</span>}
  </>;
}

function Slide({ photo, number, twin, thumb, original, picked, picking, locked, sortable, working, onOpen, onPick, onRetry }) {
  const { setNodeRef, listeners, isDragging, isOver, activeIndex, index } = useSortable({ id: photo.key, disabled: locked || !sortable });
  const redo = photoHealth(photo.analysis)?.redo || [];
  const failed = photo.status === 'error';
  const title = `${number ? `Foto ${number}` : 'Fora do anúncio'}${photo.room ? `, ${photo.room}` : ''}`;
  const details = [photo.name, number === 1 ? 'capa do anúncio' : '', failed ? `não abriu: ${photo.error}` : '', redo.length ? `melhor refazer (${redo.map(id => REDO_REASONS[id].label).join(', ')})` : '', twin ? `parecida com a foto ${twin}` : '', photo.fresh ? 'nova na pasta' : ''].filter(Boolean).join(', ');
  const press = event => {
    if (failed) onRetry(photo.key);
    else if (picking || event.shiftKey || event.ctrlKey || event.metaKey) onPick(photo.key, event.shiftKey);
    else onOpen(photo.key);
  };
  return <li ref={setNodeRef} className="slide" style={{ '--ratio': ratioOf(photo, original) }} data-key={photo.key} data-picked={picked || undefined} data-dragging={isDragging || undefined} data-drop={isOver && !isDragging && activeIndex >= 0 ? (activeIndex < index ? 'after' : 'before') : undefined}>
    <button type="button" {...listeners} onClick={press} aria-label={failed ? `${title}: ${details}. Tentar de novo` : `${picking ? 'Marcar' : 'Abrir'} ${title}: ${details}`} title={photo.name} className="slide-photo">
      {(thumb?.url || photo.thumbUrl) && <img src={thumb?.url || photo.thumbUrl} alt="" draggable="false" style={thumb?.url ? croppedStyle(null) : croppedStyle(original ? null : photo.settings?.crop)} />}
      {number === 1 && !failed && <span className="slide-tag">Capa</span>}
      {failed ? <span className="slide-state"><span><RotateCcw size={18} aria-hidden="true" className="mx-auto mb-1" />Não abriu. Tentar de novo</span></span>
        : (working || !photo.analysis) && <span className="slide-state"><LoaderCircle size={22} aria-hidden="true" className="motion-safe:animate-spin" /></span>}
    </button>
    {!locked && <button type="button" aria-pressed={picked} aria-label={`Marcar ${title}`} title="Marcar (Shift marca o intervalo)" onClick={event => onPick(photo.key, event.shiftKey)} className="slide-check"><span>{picked && <Check size={15} strokeWidth={3} aria-hidden="true" />}</span></button>}
    <Note photo={photo} number={number} twin={twin} />
  </li>;
}

/** As fotos sem tratamento, no mesmo lugar das de baixo: a cortina recorta esta camada. */
function Before({ photos, numberOf, twinOf, original }) {
  return <ul className="slides slides-before" aria-hidden="true">
    {photos.map(photo => <li key={photo.key} className="slide" style={{ '--ratio': ratioOf(photo, original) }}>
      <span className="slide-photo">{photo.thumbUrl && <img src={photo.thumbUrl} alt="" draggable="false" style={croppedStyle(photo.settings?.crop)} />}</span>
      <span className="invisible block"><Note photo={photo} number={numberOf(photo.key)} twin={twinOf(photo.key)} /></span>
    </li>)}
  </ul>;
}

/**
 * A mesa de luz: as fotos já tratadas, na ordem do anúncio. A cortina passa do antes para o depois em todas de uma vez; na
 * primeira vez em que tudo fica pronto (`revealed` falso), ela abre sozinha. `sortable`: dá para arrastar para mudar a ordem.
 */
export default function LightTable({ photos, thumbs, numberOf, twinOf, picked, original, locked, sortable, curtain = true, revealed = true, onRevealed, workingKey, onOpen, onPick, onMove, onRetry, label }) {
  const [sweep, setSweep] = useState(revealed ? 0 : 1);
  const [gliding, setGliding] = useState(false);
  const [lifted, setLifted] = useState('');
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }));
  const done = photos.filter(photo => photo.status === 'error' || thumbs[photo.key]).length;
  const ready = done === photos.length;
  const reveal = curtain && !revealed && ready && photos.length > 0;
  useEffect(() => {
    if (!reveal) return undefined;
    // Um instante para a pessoa ver as fotos como vieram, e a luz passa pela mesa.
    const open = setTimeout(() => { setGliding(true); setSweep(0); }, 350);
    const end = setTimeout(() => { setGliding(false); onRevealed(); }, 1550);
    return () => { clearTimeout(open); clearTimeout(end); };
  }, [reveal, onRevealed]);

  const picking = picked.size > 0;
  const showing = curtain && !original;
  const line = sweep <= 0 ? '-8px' : sweep >= 1 ? 'calc(100% + 8px)' : undefined;
  const flying = lifted && photos.find(photo => photo.key === lifted);
  return <div className="light-table" data-picking={picking || undefined} data-gliding={gliding || undefined} style={{ '--sweep': sweep, ...(line ? { '--line': line } : {}) }}>
    {showing && <div className="curtain mb-3">
      <span className="curtain-rail" aria-hidden="true" />
      <input type="range" min="0" max="1" step="0.005" value={sweep} aria-label="Comparar o antes e o depois de todas as fotos" aria-valuetext={`${Math.round(sweep * 100)}% da mesa como veio`} onChange={event => { setGliding(false); setSweep(Number(event.target.value)); }} />
      <span className="curtain-words" aria-hidden="true">
        <span className={sweep < .16 ? 'opacity-0' : ''}>Antes</span>
        <span>{!ready && !revealed ? '' : sweep > .8 ? '' : 'Depois'}</span>
      </span>
      {!ready && !revealed && <span role="status" className="pointer-events-none absolute inset-x-16 flex items-center justify-center gap-2 text-[13px] font-medium text-slate-600"><LoaderCircle size={15} aria-hidden="true" className="motion-safe:animate-spin" />Tratando as fotos: {done} de {photos.length}</span>}
      {ready && sweep === 0 && !gliding && <span aria-hidden="true" className="pointer-events-none absolute left-16 text-[13px] text-slate-500 max-sm:hidden">Arraste para ver como as fotos vieram</span>}
    </div>}
    <div className="relative">
      {/* As setas do teclado ficam com a página, e não com o arrasto. */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} accessibility={{ screenReaderInstructions: { draggable: '' } }} onDragStart={({ active }) => setLifted(active.id)} onDragCancel={() => setLifted('')}
        onDragEnd={({ active, over }) => { setLifted(''); if (over && active.id !== over.id) onMove(active.id, over.id); }}>
        <SortableContext items={photos.map(photo => photo.key)} strategy={still}>
          <ul className="slides" aria-label={label}>
            {photos.map(photo => <Slide key={photo.key} photo={photo} number={numberOf(photo.key)} twin={twinOf(photo.key)} thumb={thumbs[photo.key]} original={original} picked={picked.has(photo.key)} picking={picking} locked={locked} sortable={sortable} working={workingKey === photo.key} onOpen={onOpen} onPick={onPick} onRetry={onRetry} />)}
          </ul>
        </SortableContext>
        <DragOverlay dropAnimation={null}>{flying && <span className="slide-photo slide-lifted"><img src={thumbs[lifted]?.url || flying.thumbUrl} alt="" style={croppedStyle(null)} /></span>}</DragOverlay>
      </DndContext>
      {showing && <Before photos={photos} numberOf={numberOf} twinOf={twinOf} original={original} />}
      {showing && sweep > 0 && sweep < 1 && !gliding && <span className="curtain-line" aria-hidden="true" />}
      {showing && gliding && <span className="curtain-line" aria-hidden="true" />}
    </div>
  </div>;
}
