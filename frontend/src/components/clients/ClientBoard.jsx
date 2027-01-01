import { useState } from 'react';
import { DndContext, DragOverlay, MouseSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { PenLine } from 'lucide-react';
import { shortMoney as money } from '../../utils/clientFormat';
import { CLIENT_STATUS_PHASES } from '../../utils/clientStatus';
import { daysLabel, pathState, stageDays } from '../../utils/clientPath';
import ClientMenu from './ClientMenu';
import { NewBadge, Place, WaitNote } from './ClientRows';

const SIGN = '__assinar';

function CardFace({ client, showMoney, actions, dragged = false }) {
  const state = pathState(client);
  const days = stageDays(client);
  return <div data-state={state} className={`board-card relative rounded-lg bg-white py-2.5 pl-3 pr-1.5 ${dragged ? 'rotate-1 shadow-lg' : ''}`}>
    <div className="flex items-start gap-1">
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2">{actions
          ? <button type="button" onClick={() => actions.open(client)} className="min-w-0 truncate rounded text-left text-sm font-semibold leading-5 text-slate-900 after:absolute after:inset-0 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{client.nome || 'Cliente sem nome'}</button>
          : <span className="truncate text-sm font-semibold leading-5 text-slate-900">{client.nome}</span>}</p>
        <p className="flex min-w-0 items-center gap-2 text-[13px] leading-5 text-slate-600"><Place client={client} actions={actions} className="z-10" /><NewBadge client={client} /></p>
      </div>
      {actions && <div className="relative z-10 -my-1.5"><ClientMenu client={client} actions={actions} /></div>}
    </div>
    <p className="mt-1 flex min-w-0 items-baseline justify-between gap-2 pr-2 text-[13px] leading-5">
      {client.emEspera ? <WaitNote client={client} /> : <>
        <span className={state === 'alert' ? 'font-semibold text-amber-700' : 'text-slate-600'}>{daysLabel(days) || 'Sem data'}</span>
        <span className="min-w-0 truncate tabular-nums text-slate-700">{showMoney && Number(client.valorFinanciado) ? money(client.valorFinanciado) : client.responsavel}</span>
      </>}
    </p>
  </div>;
}

function Card({ client, showMoney, actions }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: client.id, data: { client }, disabled: client.emEspera });
  return <li ref={setNodeRef} {...listeners} data-client={client.id} className={`${client.emEspera ? '' : 'cursor-grab'} ${isDragging ? 'opacity-30' : ''}`}><CardFace client={client} showMoney={showMoney} actions={actions} /></li>;
}

function Stage({ id, label, clients, dragging, children }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  if (!clients.length && !dragging) return null;
  return <section ref={setNodeRef} aria-label={label} data-stage={id} data-over={isOver || undefined} className="board-stage">
    <h3 className="flex items-baseline justify-between gap-2 px-1 pb-1.5 pt-1 text-[13px] leading-5 text-slate-700"><span className="flex min-w-0 items-center gap-1.5 truncate">{id === SIGN && <PenLine size={14} aria-hidden="true" />}{label}</span>{clients.length > 0 && <span className="tabular-nums text-slate-600">{clients.length}</span>}</h3>
    {clients.length > 0 ? <ul className="space-y-2">{children}</ul> : <div className="h-9 rounded-lg border border-dashed border-slate-400" />}
  </section>;
}

/**
 * O mesmo caminho em cinco colunas, uma por fase. Dentro de cada uma, os clientes por etapa; ao arrastar, todas as etapas
 * aparecem para receber o cartão. "Assinar" só aparece para quem está na última.
 */
export default function ClientBoard({ clients, phase, showMoney, actions }) {
  const [dragged, setDragged] = useState(null);
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }));
  const drop = ({ active, over }) => {
    const { client } = active.data.current;
    setDragged(null);
    if (!over) return;
    if (over.id === SIGN) actions.finish(client); else if (over.id !== client.status) actions.stage(client, over.id);
  };
  return <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={({ active }) => setDragged(active.data.current.client)} onDragEnd={drop} onDragCancel={() => setDragged(null)}>
    <div className="client-board mx-auto max-w-[1600px] px-7 py-5 compact:px-4 compact:py-4">
      {CLIENT_STATUS_PHASES.map((item, index) => {
        const list = clients.filter(client => item.statuses.includes(client.status));
        return <div key={item.label} data-phase={item.label} className={`min-w-0 space-y-4 ${phase !== null && phase !== index ? 'opacity-40' : ''}`}>
          {item.statuses.map(status => <Stage key={status} id={status} label={status} dragging={Boolean(dragged)} clients={list.filter(client => client.status === status)}>
            {list.filter(client => client.status === status).map(client => <Card key={client.id} client={client} showMoney={showMoney} actions={actions} />)}
          </Stage>)}
          {index === CLIENT_STATUS_PHASES.length - 1 && dragged?.status === 'Assinando Contrato' && <Stage id={SIGN} label="Contrato assinado" clients={[]} dragging />}
          {!list.length && !dragged && <p className="px-1 pt-1 text-[13px] text-slate-600">Ninguém nesta fase</p>}
        </div>;
      })}
    </div>
    <DragOverlay dropAnimation={null}>{dragged && <CardFace client={dragged} showMoney={showMoney} dragged />}</DragOverlay>
  </DndContext>;
}
