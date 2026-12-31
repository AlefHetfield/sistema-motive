import { useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Copy, FilePenLine, PenLine, PlayCircle, X } from 'lucide-react';
import useRemoteList from '../../hooks/useRemoteList';
import { fetchClientActivities, fetchClientContracts, fetchClientSimulations } from '../../services/api';
import { clientCreatedLabel } from '../../utils/clientAvatar';
import { clientTab, daysLabel, nextStage, pathState, pathStep, phaseAt, SCALES, stageDays } from '../../utils/clientPath';
import { formatCPF } from '../../utils/cpf';
import copyText from '../agenda/copyText';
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

/** A ficha. `place`: a posição na lista de onde ela foi aberta, para passar de um cliente a outro sem fechar. */
export default function ClientSheet({ client, place, showMoney, isAdmin, actions, onClose }) {
  const [tab, setTab] = useState('record');
  const contracts = useRemoteList(fetchClientContracts, client.id);
  const simulations = useRemoteList(fetchClientSimulations, client.id);
  // Muda de versão quando o servidor confirma uma alteração (a troca de etapa feita aqui mesmo, por exemplo).
  const activities = useRemoteList(fetchClientActivities, client.id, { version: client.ultimaAtualizacao, active: tab === 'history' });
  const group = clientTab(client);
  const days = stageDays(client);
  const cpf = formatCPF(client.cpf);
  const documents = contracts.items && simulations.items ? contracts.items.length + simulations.items.length : 0;
  const tabs = [['record', 'Ficha'], ['documents', 'Documentos', documents], ['tasks', 'Tarefas'], ['history', 'Histórico']];

  const header = <header className="process-band shrink-0 px-5 pb-4 pt-2 sm:px-6">
    <div className="-mx-2 flex items-center justify-between gap-2">
      {place.total > 1 && place.index >= 0 ? <div className="flex items-center text-[13px] text-marca-200"><button type="button" className={iconButton} disabled={place.index === 0} onClick={place.previous} aria-label="Cliente anterior" title="Cliente anterior"><ChevronLeft size={20} aria-hidden="true" /></button><span className="tabular-nums">{place.index + 1} de {place.total}</span><button type="button" className={iconButton} disabled={place.index === place.total - 1} onClick={place.next} aria-label="Próximo cliente" title="Próximo cliente"><ChevronRight size={20} aria-hidden="true" /></button></div> : <span />}
      <div className="flex items-center"><button type="button" className={iconButton} onClick={() => actions.copy(client)} aria-label="Copiar andamento" title="Copiar andamento para mandar ao corretor"><Copy size={18} aria-hidden="true" /></button><button type="button" className={iconButton} onClick={() => actions.edit(client)} aria-label="Editar cadastro" title="Editar cadastro"><FilePenLine size={18} aria-hidden="true" /></button><ClientMenu client={client} actions={actions} showEdit={false} className={iconButton} /><button type="button" className={iconButton} onClick={onClose} aria-label="Fechar" title="Fechar"><X size={20} aria-hidden="true" /></button></div>
    </div>
    <h2 id="client-sheet-title" className="font-wide mt-1 text-xl font-semibold leading-7 text-white [overflow-wrap:anywhere]">{client.nome || 'Cliente sem nome'}</h2>
    <p className="flex flex-wrap items-center gap-x-4 text-[13px] leading-5 text-marca-200">{cpf ? <button type="button" onClick={() => copyText(cpf, 'CPF copiado.')} title="Copiar CPF" aria-label={`Copiar CPF ${cpf}`} className="flex min-h-7 items-center gap-1.5 rounded tabular-nums hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-lg:min-h-11">CPF {cpf}<Copy size={13} aria-hidden="true" /></button> : <span className="min-h-7 leading-7">Sem CPF</span>}{clientCreatedLabel(client.createdAt) && <span>{clientCreatedLabel(client.createdAt).replace(' · ', ', em ')}</span>}</p>
    {group !== 'archived' && <div className="mt-3.5 [&_.lane-mini]:h-3"><MiniLane client={client} /><PhaseNames client={client} /></div>}
    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">{group === 'archived' ? <span className="text-base font-semibold">Arquivado{client.etapaPosAssinatura && `, em ${client.etapaPosAssinatura}`}</span> : <StageButton client={client} onStage={actions.stage} band className="text-base max-lg:min-h-11" />}
        {days !== null && <span className={`text-sm ${pathState(client) === 'alert' ? 'font-semibold text-amber-300' : 'text-marca-200'}`}>{daysLabel(days)}</span>}</p>
      <Advance client={client} actions={actions} />
    </div>
  </header>;

  return <Drawer id="client-sheet" title={client.nome} header={header} onClose={onClose} width="max-w-[40rem]">
    <div role="tablist" aria-label="Partes da ficha" className="no-scrollbar sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 sm:px-4">
      {tabs.map(([value, label, count]) => <button key={value} id={`client-tab-${value}`} type="button" role="tab" aria-selected={tab === value} aria-controls="client-panel" onClick={() => setTab(value)} className={`min-h-12 shrink-0 border-b-[3px] px-2 pt-[3px] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${tab === value ? 'border-primary text-primary' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{label}{count > 0 && <span className="ml-1.5 font-normal tabular-nums">{count}</span>}</button>)}
    </div>
    <div id="client-panel" role="tabpanel" aria-labelledby={`client-tab-${tab}`}>
      {tab === 'record' && <SheetRecord client={client} showMoney={showMoney} isAdmin={isAdmin} actions={actions} />}
      {tab === 'documents' && <SheetDocuments key={client.id} client={client} contracts={contracts} simulations={simulations} onClose={onClose} />}
      {tab === 'tasks' && <div className="p-5 sm:px-6"><ClientTasks key={client.id} clientId={client.id} clientName={client.nome} /></div>}
      {tab === 'history' && <SheetHistory activities={activities} />}
    </div>
  </Drawer>;
}
