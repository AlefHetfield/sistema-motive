import { useState } from 'react';
import { DndContext, DragOverlay, MouseSensor, TouchSensor, closestCenter, pointerWithin, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { allPages, dropTarget } from '../../utils/pdfDesk';
import usePageImage from '../../hooks/usePageImage';
import Paper from './Paper';
import PdfFile from './PdfFile';
import { THUMB_WIDTH } from './Sheet';

const collision = args => { const under = pointerWithin(args); return under.length ? under : closestCenter(args); };
const pointerX = ({ activatorEvent, delta }) => (activatorEvent.touches?.[0] || activatorEvent).clientX + delta.x;

function Lifted({ page, source, count }) {
  const { url } = usePageImage(source, page.number, THUMB_WIDTH);
  return <div className="pdf-lifted"><span className="pdf-space"><Paper page={page} source={source} url={url} /></span>
    {count > 1 && <span className="absolute -right-3 -top-3 grid h-8 min-w-8 place-items-center rounded-lg bg-primary px-2 text-sm font-semibold tabular-nums text-white">{count}</span>}</div>;
}
function NewFile() {
  const { setNodeRef, isOver } = useDroppable({ id: 'new', data: { type: 'new' } });
  return <div ref={setNodeRef} data-over={isOver || undefined} className="pdf-more mt-8 grid h-24 place-items-center text-sm font-semibold text-primary">Solte aqui para começar outro arquivo</div>;
}

/** Os arquivos da mesa, com as folhas que se arrastam. Com folhas marcadas, arrastar uma delas leva todas. */
export default function Desk({ files, names, sources, picked, busy, actions }) {
  const [lifted, setLifted] = useState('');
  const [target, setTarget] = useState(null);
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }));
  const page = lifted && allPages(files).find(item => item.id === lifted);
  const moving = picked.has(lifted) ? [...picked] : [lifted];
  const where = event => dropTarget(files, event.over && { ...event.over.data.current, rect: event.over.rect }, pointerX(event));
  const end = () => { setLifted(''); setTarget(null); };
  // Antes de uma folha ou, no fim do arquivo, depois da última.
  const mark = target?.before ? { [target.before]: 'before' } : target?.fileId ? { [files.find(file => file.id === target.fileId)?.pages.at(-1).id]: 'after' } : null;
  return <DndContext sensors={sensors} collisionDetection={collision} accessibility={{ screenReaderInstructions: { draggable: '' } }} onDragStart={({ active }) => setLifted(active.id)} onDragCancel={end}
    onDragMove={event => { const next = where(event); if (next?.before !== target?.before || next?.fileId !== target?.fileId || Boolean(next) !== Boolean(target)) setTarget(next); }}
    onDragEnd={event => { const next = where(event); end(); if (next) actions.move(moving, next); }}>
    <div data-picking={picked.size > 0 || undefined} data-lifting={lifted ? true : undefined}>
      {files.map((file, index) => <PdfFile key={file.id} file={file} name={names[index]} first={index === 0} alone={files.length === 1} sources={sources} picked={picked} drop={mark} busy={busy} actions={actions} />)}
      {lifted && <NewFile />}
    </div>
    <DragOverlay dropAnimation={null}>{page && <Lifted page={page} source={sources[page.source]} count={moving.length} />}</DragOverlay>
  </DndContext>;
}
