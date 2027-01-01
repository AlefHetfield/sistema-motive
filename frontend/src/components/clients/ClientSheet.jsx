import { useEffect, useRef } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, FilePenLine, MessageCircle, PenLine, PlayCircle, X } from 'lucide-react';
import useRemoteList from '../../hooks/useRemoteList';
import { fetchClientActivities, fetchClientContracts, fetchClientSimulations } from '../../services/api';
import { clientCreatedLabel } from '../../utils/clientAvatar';
import { clientTab, daysLabel, nextStage, pathState, pathStep, phaseAt, SCALES, stageDays } from '../../utils/clientPath';
import Drawer from '../agenda/Drawer';
import ClientTasks from '../ClientTasks';
import Button from '../ui/Button';
import { MiniLane } from './ClientLane';
import ClientMenu from './ClientMenu';
import SheetDocuments from './SheetDocuments';
import SheetHistory from './SheetHistory';
import SheetRecord from './SheetRecord';
import StageButton from './StageButton';

const iconButton = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-marca-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:pointer-events-none disabled:opacity-40 max-lg:h-11 max-lg:w-11';

// Os nomes das fases embaixo da barra, na largura de cada uma; a atual em destaque.
function PhaseNames({ client }) {
  const tab = clientTab(client);
  const current = phaseAt(tab, pathStep(client));
  return <ol aria-hidden="true" className="mt-1.5 flex text-xs leading-4">{SCALES[tab].phases.map((phase, index) => <li key={phase.label} style={{ flexGrow: phase.to - phase.from }} className={`min-w-0 basis-0 truncate pr-1 ${index === current ? 'font-semibold text-white' : 'text-marca-300'}`}>{phase.short || phase.label}</li>)}</ol>;
}

function Advance({ client, actions }) {
  const next = nextStage(client);
  if (clientTab(client) === 'archived') return null;
  if (client.emEspera) return <Button variant="band" className="max-sm:w-full max-lg:h-11" onClick={() => actions.resume(client)}><PlayCircle size={17} aria-hidden="true" />Retomar atendimento</Button>;
  if (next?.finish) return <Button variant="band" className="max-sm:w-full max-lg:h-11" onClick={() => actions.finish(client)}><PenLine size={17} aria-hidden="true" />Concluir o processo</Button>;
  if (!next) return null;
  return <Button variant="band" className="max-sm:w-full max-lg:h-11" onClick={() => actions.stage(client, next.stage)}><ArrowRight size={17} aria-hidden="true" className="shrink-0" /><span className="truncate">Passar para {next.stage}</span></Button>;
}

/** No celular, passar de um cliente a outro fica no fim da ficha: o alto é do nome. */
function Neighbours({ place }) {
  if (place.total < 2 || place.index < 0) return null;
  return <nav aria-label="Outros clientes da lista" className="flex items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-[13px] text-slate-600">
    <Button variant="ghost" className="h-11" disabled={place.index === 0} onClick={place.previous}><ChevronLeft size={18} aria-hidden="true" />Anterior</Button><span className="tabular-nums">{place.index + 1} de {place.total}</span><Button variant="ghost" className="h-11" disabled={place.index === place.total - 1} onClick={place.next}>Próximo<ChevronRight size={18} aria-hidden="true" /></Button>
  </nav>;
}

/**
 * A ficha. `place`: a posição na lista de onde ela foi aberta, para passar de um cliente a outro sem fechar. `tab`: a parte
 * aberta. No celular, só o nome e as ações ficam presos no alto; a régua e a etapa rolam junto com o resto.
 */
export default function ClientSheet({ client, clients, place, tab, onTab, mobile, showMoney, isAdmin, actions, onClose }) {
  const topRef = useRef(null);
  // Outro cliente começa do alto.
  useEffect(() => { if (mobile) topRef.current?.parentElement?.scrollTo?.({ top: 0 }); }, [mobile, client.id]);
  const contracts = useRemoteList(fetchClientContracts, client.id);
  const simulations = useRemoteList(fetchClientSimulations, client.id);
  // Muda de versão quando o servidor confirma uma alteração (a troca de etapa feita aqui mesmo, por exemplo).
  const activities = useRemoteList(fetchClientActivities, client.id, { version: client.ultimaAtualizacao, active: tab === 'history' });
  const group = clientTab(client);
  const days = stageDays(client);
  const documents = contracts.items && simulations.items ? contracts.items.length + simulations.items.length : 0;
  const tabs = [['record', 'Ficha'], ['documents', 'Documentos', documents], ['tasks', 'Tarefas'], ['history', 'Histórico']];

  const close = <button type="button" className={iconButton} onClick={onClose} aria-label="Fechar" title="Fechar"><X size={20} aria-hidden="true" /></button>;
  const progress = <>
    {group !== 'archived' && <div className={mobile ? '[&_.lane-mini]:h-3' : 'mt-3.5 [&_.lane-mini]:h-3'}><MiniLane client={client} /><PhaseNames client={client} /></div>}
    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 max-lg:mt-2 max-lg:gap-y-1.5">
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">{group === 'archived' ? <span className="text-base font-semibold">Arquivado{client.etapaPosAssinatura && `, em ${client.etapaPosAssinatura}`}</span> : <StageButton client={client} onStage={actions.stage} band className="text-base max-lg:min-h-11" />}
        {days !== null && <span className={`text-sm ${pathState(client) === 'alert' ? 'font-semibold text-amber-300' : 'text-marca-200'}`}>{daysLabel(days)}</span>}</p>
      <Advance client={client} actions={actions} />
    </div>
  </>;

  const header = mobile ? <header className="process-band flex shrink-0 items-start gap-1 py-1.5 pl-5 pr-2">
    <h2 id="client-sheet-title" className="font-wide line-clamp-2 min-w-0 flex-1 self-center text-[17px] font-semibold leading-6 text-white [overflow-wrap:anywhere]">{client.nome || 'Cliente sem nome'}</h2>
    <button type="button" className={iconButton} onClick={() => actions.send(client)} aria-label="Mandar andamento no WhatsApp"><MessageCircle size={20} aria-hidden="true" /></button><ClientMenu client={client} actions={actions} className={iconButton} />{close}
  </header> : <header className="process-band shrink-0 px-5 pb-4 pt-2 sm:px-6">
    <div className="-mx-2 flex items-center justify-between gap-2">
      {place.total > 1 && place.index >= 0 ? <div className="flex items-center text-[13px] text-marca-200"><button type="button" className={iconButton} disabled={place.index === 0} onClick={place.previous} aria-label="Cliente anterior" title="Cliente anterior"><ChevronLeft size={20} aria-hidden="true" /></button><span className="tabular-nums">{place.index + 1} de {place.total}</span><button type="button" className={iconButton} disabled={place.index === place.total - 1} onClick={place.next} aria-label="Próximo cliente" title="Próximo cliente"><ChevronRight size={20} aria-hidden="true" /></button></div> : <span />}
      <div className="flex items-center"><button type="button" className={`${iconButton} !w-auto gap-2 px-3 text-sm font-semibold`} onClick={() => actions.send(client)} title="Mandar andamento no WhatsApp"><MessageCircle size={18} aria-hidden="true" />Mandar andamento</button><button type="button" className={iconButton} onClick={() => actions.edit(client)} aria-label="Editar cadastro" title="Editar cadastro"><FilePenLine size={18} aria-hidden="true" /></button><ClientMenu client={client} actions={actions} showEdit={false} className={iconButton} />{close}</div>
    </div>
    <h2 id="client-sheet-title" className="font-wide mt-1 text-xl font-semibold leading-7 text-white [overflow-wrap:anywhere]">{client.nome || 'Cliente sem nome'}</h2>
    {clientCreatedLabel(client.createdAt) && <p className="text-[13px] leading-5 text-marca-200">{clientCreatedLabel(client.createdAt).replace(' · ', ', em ')}</p>}
    {progress}
  </header>;

  return <Drawer id="client-sheet" title={client.nome} header={header} onClose={onClose} width="max-w-[40rem]">
    {mobile && <div ref={topRef} className="process-band px-5 pb-3.5 pt-1">{progress}</div>}
    <div role="tablist" aria-label="Partes da ficha" className="no-scrollbar sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 sm:px-4">
      {tabs.map(([value, label, count]) => <button key={value} id={`client-tab-${value}`} type="button" role="tab" aria-selected={tab === value} aria-controls="client-panel" onClick={() => onTab(value)} className={`min-h-12 shrink-0 border-b-[3px] px-2 pt-[3px] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${tab === value ? 'border-primary text-primary' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{label}{count > 0 && <span className="ml-1.5 font-normal tabular-nums">{count}</span>}</button>)}
    </div>
    <div id="client-panel" role="tabpanel" aria-labelledby={`client-tab-${tab}`}>
      {tab === 'record' && <SheetRecord key={client.id} client={client} clients={clients} mobile={mobile} showMoney={showMoney} isAdmin={isAdmin} actions={actions} />}
      {tab === 'documents' && <SheetDocuments key={client.id} client={client} contracts={contracts} simulations={simulations} />}
      {tab === 'tasks' && <div className="p-5 sm:px-6"><ClientTasks key={client.id} clientId={client.id} clientName={client.nome} /></div>}
      {tab === 'history' && <SheetHistory activities={activities} />}
    </div>
    {mobile && <Neighbours place={place} />}
  </Drawer>;
}
