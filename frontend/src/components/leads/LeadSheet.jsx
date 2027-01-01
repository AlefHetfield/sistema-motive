import { Link } from 'react-router-dom';
import { ExternalLink, FilePenLine, PhoneCall, RotateCcw, Trash2, UserRoundCheck, X } from 'lucide-react';
import useRemoteList from '../../hooks/useRemoteList';
import { fetchLeadEvents } from '../../services/api';
import { moment, moneyOrBlank } from '../../utils/clientFormat';
import { clientPropertyLabel } from '../../utils/clientProperty';
import { contactSentence, lastContact, leadTab, leadWish, unbroken } from '../../utils/leadList';
import { OPEN_STAGES, STAGE_LABELS } from '../../utils/leadOptions';
import { formatPhone } from '../../utils/phone';
import { taskDayDiff, taskShortDate, taskToday } from '../../utils/taskDates';
import Drawer from '../agenda/Drawer';
import { Fact, ListState, Section } from '../clients/SheetParts';
import FancySelect from '../FancySelect';
import Button from '../ui/Button';
import LeadOffers from './LeadOffers';
import { WhatsAppLink } from './parts';

const iconButton = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-marca-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-lg:h-11 max-lg:w-11';

function eventText({ kind, text, stage }) {
  if (kind === 'CREATED') return 'Cadastrou';
  if (kind === 'OWNER') return `Trocou quem atende: ${text}`;
  if (kind === 'CONTACT') return <>{text || 'Falou com a pessoa'}{stage && <span className="block text-[13px] text-slate-600">Passou para {STAGE_LABELS[stage]}</span>}</>;
  return stage === 'LOST' ? `Desistiu${text ? `: ${text.toLocaleLowerCase('pt-BR')}` : ''}` : stage === 'WON' ? 'Virou cliente' : `Passou para ${STAGE_LABELS[stage]}`;
}

/** A etapa em quatro passos; tocar em um deles muda a etapa. */
function StageSteps({ lead, onStage }) {
  const current = OPEN_STAGES.findIndex(item => item.value === lead.stage);
  return <div role="group" aria-label="Etapa" className="mt-4 grid grid-cols-4 gap-1">{OPEN_STAGES.map((stage, index) => <button key={stage.value} type="button" aria-pressed={index === current} onClick={() => { if (index !== current) onStage(lead, stage.value); }}
    className={`min-h-10 rounded-sm pt-2 text-left text-[13px] leading-5 transition-colors max-sm:text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-lg:min-h-11 ${index === current ? 'font-semibold text-white' : 'text-marca-200 hover:text-white'}`}>
    <span aria-hidden="true" className={`mb-1.5 block h-2 -skew-x-[20deg] ${index <= current ? 'bg-marca-200' : 'bg-white/15'}`} />{stage.label}</button>)}</div>;
}

/** A ficha do interessado. `owners`: quem pode atender, só para administradores. `canConvert`: a pessoa acessa Clientes. `properties`: os imóveis para cruzar. */
export default function LeadSheet({ lead, twin, owners, properties, canConvert, actions, onClose }) {
  const events = useRemoteList(fetchLeadEvents, lead.id, { version: lead.updatedAt });
  const isAdmin = owners.length > 0;
  const open = leadTab(lead) === 'open';
  const today = taskToday();
  const diff = taskDayDiff(lead.nextContactAt, today);
  const wish = leadWish(lead);

  const header = <header className="process-band shrink-0 px-5 pb-4 pt-2 sm:px-6">
    <div className="-mx-2 flex items-center justify-end">
      <button type="button" className={iconButton} onClick={() => actions.edit(lead)} aria-label="Editar" title="Editar"><FilePenLine size={18} aria-hidden="true" /></button>
      {isAdmin && <button type="button" className={iconButton} onClick={() => actions.remove(lead)} aria-label="Excluir" title="Excluir"><Trash2 size={18} aria-hidden="true" /></button>}
      <button type="button" className={iconButton} onClick={onClose} aria-label="Fechar"><X size={20} aria-hidden="true" /></button>
    </div>
    <p className="text-[13px] leading-5 text-marca-200">{lead.name}</p>
    <h2 id="lead-sheet-title" className="font-wide text-xl font-semibold leading-7 text-white [overflow-wrap:anywhere]"><span className="sr-only">{lead.name}: </span>{unbroken(wish) || 'Ainda não disse o que procura'}</h2>
    {open ? <>
      <StageSteps lead={lead} onStage={actions.stage} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <p className="min-w-0 leading-6"><span className={`block text-base font-semibold ${diff === null || diff < 0 ? 'text-amber-300' : 'text-white'}`}>{contactSentence(lead.nextContactAt, today)}</span><span className="text-[13px] text-marca-200">{lastContact(lead, today)}</span></p>
        <div className="flex gap-2 max-sm:w-full">
          <WhatsAppLink lead={lead} label="WhatsApp" className="flex h-10 items-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-lg:h-11 max-sm:grow max-sm:justify-center max-sm:px-3" />
          <Button variant="band" className="whitespace-nowrap max-lg:h-11 max-sm:grow max-sm:px-3" onClick={() => actions.contact(lead)}><PhoneCall size={16} aria-hidden="true" />Registrar contato</Button>
        </div>
      </div>
    </> : <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <p className="text-base font-semibold text-white">{STAGE_LABELS[lead.stage]}{lead.closedAt && ` em ${taskShortDate(taskToday(new Date(lead.closedAt)), today)}`}{lead.lostReason && <span className="block text-sm font-normal text-marca-200">{lead.lostReason}</span>}</p>
      {lead.clientId
        ? canConvert && <Link to={`/clients?client=${lead.clientId}`} className="flex h-10 items-center gap-2 rounded-xl bg-marca-200 px-4 text-sm font-semibold text-marca-800 hover:bg-marca-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-lg:h-11"><ExternalLink size={16} aria-hidden="true" />Abrir em Clientes</Link>
        : <Button variant="band" className="max-lg:h-11" onClick={() => actions.reopen(lead)}><RotateCcw size={16} aria-hidden="true" />Retomar atendimento</Button>}
    </div>}
  </header>;

  const footer = open && <>
    <Button variant="ghost" className="max-lg:h-11" onClick={() => actions.lose(lead)}>Desistiu</Button>
    {canConvert
      ? <Button className="ml-auto max-lg:h-11" variant={lead.stage === 'CLOSING' ? 'primary' : 'secondary'} onClick={() => actions.convert(lead)}><UserRoundCheck size={17} aria-hidden="true" />Cadastrar como cliente</Button>
      : lead.stage === 'CLOSING' && <p className="ml-auto max-w-[22rem] text-[13px] leading-5 text-slate-600">Em Fechando, um administrador já pode cadastrar a pessoa em Clientes.</p>}
  </>;

  return <Drawer id="lead-sheet" title={lead.name} header={header} footer={footer} onClose={onClose} width="max-w-[40rem]">
    {twin && <p className="mx-5 mt-5 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm leading-6 text-amber-900 sm:mx-6">Mesmo WhatsApp de <button type="button" onClick={() => actions.open(twin)} className="rounded-sm font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{twin.name}</button>{isAdmin && `, com ${twin.ownerName}`}.</p>}
    {lead.stage !== 'WON' && <div className="border-b border-slate-200"><LeadOffers lead={lead} properties={properties} onEdit={actions.edit} /></div>}
    <Section title="Contato e condições">
      <dl className="grid gap-x-6 gap-y-3.5 sm:grid-cols-2">
        <Fact label="WhatsApp" copy={lead.phone && formatPhone(lead.phone)}>{formatPhone(lead.phone)}</Fact>
        <Fact label="De onde veio">{lead.source}</Fact>
        <Fact label="Renda familiar">{moneyOrBlank(lead.income)}</Fact>
        <Fact label="Entrada disponível">{moneyOrBlank(lead.downPayment)}</Fact>
        {lead.property && <Fact label="Imóvel que chamou a atenção" wide><Link to={`/properties-map?property=${lead.property.id}`} className="rounded-sm text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{clientPropertyLabel(lead.property)}</Link></Fact>}
        {lead.details && <Fact label="Detalhes" wide><span className="whitespace-pre-line font-normal">{lead.details}</span></Fact>}
      </dl>
      {isAdmin && <div className="mt-4 max-w-sm"><p className="mb-1 text-[13px] leading-5 text-slate-600">Quem atende</p><FancySelect ariaLabel="Quem atende" searchable={owners.length > 8} value={lead.ownerId} onChange={ownerId => { if (ownerId !== lead.ownerId) actions.owner(lead, ownerId); }} options={owners.filter(owner => owner.isActive || owner.id === lead.ownerId).map(owner => ({ value: owner.id, label: owner.isActive ? owner.nome : `${owner.nome} (sem acesso)` }))} /></div>}
    </Section>
    <div className="border-t border-slate-200"><Section title="Histórico">
      <ListState list={events} error="O histórico não carregou." empty="Nada registrado ainda.">
        <ol className="space-y-4">{events.items?.map(item => <li key={item.id} className="text-sm leading-6 text-slate-900"><div className="whitespace-pre-line [overflow-wrap:anywhere]">{eventText(item)}</div><p className="text-[13px] leading-5 text-slate-600">{moment(item.createdAt)}, por {item.userName}</p></li>)}</ol>
      </ListState>
    </Section></div>
  </Drawer>;
}
