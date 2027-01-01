import { RotateCcw } from 'lucide-react';
import { clientsText, shortMoney as money } from '../../utils/clientFormat';
import { daysInClientStatus } from '../../utils/clientStatusAge';
import { daysLabel, daysMatter, formatDay, pathState, resumeLabel, stageDays } from '../../utils/clientPath';
import { groupByMonth, missingFields } from '../../utils/clientList';
import { taskToday } from '../../utils/taskDates';
import Button from '../ui/Button';
import ClientLane, { MiniLane } from './ClientLane';
import ClientMenu from './ClientMenu';
import PaymentToggle from './PaymentToggle';
import StageButton from './StageButton';

const isNew = client => client.createdAt && Date.now() - new Date(client.createdAt) < 86400000;

// A linha toda abre a ficha; os botões dela (e os menus, que ficam fora da linha) fazem o que dizem.
const openFromRow = (event, open) => {
  if (!event.currentTarget.contains(event.target) || event.target.closest('button, a, input, [role="dialog"]') || window.getSelection?.()?.toString()) return;
  open();
};

export function NewBadge({ client }) {
  return isNew(client) ? <span className="shrink-0 rounded bg-marca-200 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-marca-800" title="Cadastrado nas últimas 24 horas">Novo</span> : null;
}

// O que falta no cadastro, no lugar onde apareceria: abre a ficha já no campo. No celular, a área do toque é maior que o texto.
const Inform = ({ client, field, actions, children, className = '' }) => <button type="button" aria-label={`${children} de ${client.nome || 'cliente sem nome'}`} onClick={() => actions.inform(client, field)}
  className={`relative shrink-0 rounded text-[13px] font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:before:absolute max-lg:before:-inset-x-2 ${className}`}>{children}</button>;

/** O imóvel e, com `city`, a cidade. Sem `actions` é só texto. */
export function Place({ client, actions, city = false, className = '' }) {
  if (!missingFields(client).includes('imovel')) {
    const place = [client.imovel, city && client.cidade].filter(Boolean).join(', ');
    return <span className="min-w-0 truncate" title={place || undefined}>{place || 'Imóvel do mapa'}</span>;
  }
  if (!actions) return <span className="min-w-0 truncate">Imóvel não informado</span>;
  return <><Inform client={client} field="imovel" actions={actions} className={`max-lg:before:-bottom-5 max-lg:before:-top-1 ${className}`}>Informar imóvel</Inform>{city && client.cidade && <span className="-ml-1 min-w-0 truncate">em {client.cidade}</span>}</>;
}

function Identity({ client, actions }) {
  return <div className="min-w-0 py-2.5">
    <p className="flex min-w-0">
      <button type="button" onClick={() => actions.open(client)} className="min-w-0 truncate rounded text-left text-[15px] font-semibold leading-5 text-slate-900 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{client.nome || 'Cliente sem nome'}</button>
    </p>
    <p className="mt-0.5 flex min-w-0 items-center gap-2 text-[13px] leading-5 text-slate-600"><Place city client={client} actions={actions} /><NewBadge client={client} /></p>
  </div>;
}

const Money = ({ client, showMoney, actions }) => <div className="min-w-0 text-right text-[13px] leading-5">
  {showMoney && (Number(client.valorFinanciado)
    ? <p className="truncate text-sm font-semibold tabular-nums text-slate-900">{money(client.valorFinanciado)}</p>
    : <p><Inform client={client} field="valorFinanciado" actions={actions} className="max-lg:before:-inset-y-3">Informar valor</Inform></p>)}
  <p className={`truncate ${showMoney ? 'text-slate-600' : 'text-sm text-slate-900'}`}>{client.modalidade || (showMoney ? '\u00a0' : 'Sem modalidade')}</p>
</div>;

const Team = ({ client }) => <div className="path-side min-w-0 text-[13px] leading-5">
  <p className="truncate text-slate-900" title={client.responsavel ? `Responsável: ${client.responsavel}` : undefined}>{client.responsavel || <span className="text-slate-500">Sem responsável</span>}</p>
  <p className="truncate text-slate-600" title={client.corretor ? `Corretor: ${client.corretor}` : undefined}>{client.corretor ? `Corretor ${client.corretor}` : '\u00a0'}</p>
</div>;

const Payments = ({ client, isAdmin, actions }) => <div className="path-side -ml-1.5 flex min-w-0 flex-col items-start">
  <PaymentToggle amount client={client} field="remuneracaoPaga" onToggle={actions.pay} /><PaymentToggle amount={isAdmin} client={client} field="comissaoPaga" onToggle={actions.pay} />
</div>;

/** Em espera: o motivo e quando retomar, no lugar dos dias. */
export function WaitNote({ client, className = '' }) {
  const { text, due } = resumeLabel(client, taskToday());
  return <span className={`truncate ${className} ${due ? 'font-semibold text-amber-700' : 'text-slate-600'}`} title={[client.motivoEspera, client.observacaoEspera].filter(Boolean).join('. ') || undefined}>{client.motivoEspera ? `${client.motivoEspera}. ` : 'Em espera. '}{text}</span>;
}

function Row({ client, tab, showMoney, isAdmin, open, allDays, actions }) {
  return <li data-client={client.id} data-open={open || undefined} className="path-row" onClick={event => openFromRow(event, () => actions.open(client))}>
    <div className="path-grid mx-auto max-w-[1600px] px-7 compact:px-4" data-tab={tab}>
      <Identity client={client} actions={actions} />
      <ClientLane client={client} allDays={allDays} onStage={actions.stage} onFinish={actions.finish} note={client.emEspera ? <WaitNote client={client} /> : null} />
      {tab === 'signed' && showMoney ? <Payments client={client} isAdmin={isAdmin} actions={actions} /> : <Team client={client} />}
      <Money client={client} showMoney={showMoney} actions={actions} />
      <ClientMenu client={client} actions={actions} />
    </div>
  </li>;
}

function ArchivedRow({ client, showMoney, isAdmin, open, actions }) {
  const days = daysInClientStatus(client);
  const back = client.dataAssinaturaContrato || client.etapaPosAssinatura ? actions.backToSigned : actions.backToActive;
  return <li data-client={client.id} data-open={open || undefined} className="path-row" onClick={event => openFromRow(event, () => actions.open(client))}>
    <div className="path-grid mx-auto min-h-16 max-w-[1600px] px-7 compact:px-4" data-tab="archived">
      <Identity client={client} actions={actions} />
      <div className="min-w-0 text-[13px] leading-5"><p className="truncate text-slate-900">{client.dataAssinaturaContrato ? `Assinado em ${formatDay(client.dataAssinaturaContrato)}` : 'Sem data de assinatura'}</p><p className="truncate text-slate-600">{client.etapaPosAssinatura && days !== null ? `${client.etapaPosAssinatura}, arquivado ${daysLabel(days)}` : client.etapaPosAssinatura || (days !== null && `Arquivado ${daysLabel(days)}`) || '\u00a0'}</p></div>
      {showMoney ? <Payments client={client} isAdmin={isAdmin} actions={actions} /> : <Team client={client} />}
      <Money client={client} showMoney={showMoney} actions={actions} />
      <div className="flex items-center justify-end"><Button variant="ghost" size="icon" title={back === actions.backToSigned ? 'Voltar para Assinados' : 'Voltar para Ativos'} aria-label={`Restaurar ${client.nome}`} onClick={() => back(client)}><RotateCcw size={17} aria-hidden="true" /></Button><ClientMenu client={client} actions={actions} /></div>
    </div>
  </li>;
}

// Quem cuida do cliente, no canto da linha do celular. Em espera, o aviso ganha uma linha só dele: a data da retomada não pode sair cortada.
const Keeper = ({ client }) => <span className={`ml-auto block min-w-0 flex-1 truncate text-right text-[13px] ${client.responsavel ? 'text-slate-700' : 'text-slate-500'}`}>{client.responsavel ? <><span className="sr-only">Responsável: </span>{client.responsavel}</> : 'Sem responsável'}</span>;

function PhoneRow({ client, tab, showMoney, allDays, actions }) {
  const state = pathState(client);
  const days = stageDays(client);
  return <li data-client={client.id} className="path-row px-4 pb-1 pt-3" onClick={event => openFromRow(event, () => actions.open(client))}>
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2"><button type="button" onClick={() => actions.open(client)} className="relative min-w-0 truncate rounded text-left text-base font-semibold leading-6 text-slate-900 before:absolute before:-inset-y-2.5 before:inset-x-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{client.nome || 'Cliente sem nome'}</button></p>
        <p className="flex min-w-0 items-center gap-2 text-[13px] leading-5 text-slate-600"><Place city client={client} actions={actions} /><NewBadge client={client} /></p>
      </div>
      <Money client={client} showMoney={showMoney} actions={actions} />
    </div>
    {tab === 'archived'
      ? <p className="mb-2 mt-1.5 flex gap-3 text-[13px] text-slate-600"><span className="shrink-0">{client.dataAssinaturaContrato ? `Assinado em ${formatDay(client.dataAssinaturaContrato)}` : 'Sem data de assinatura'}</span><Keeper client={client} /></p>
      : <div className="mt-2.5">
        <MiniLane client={client} />
        <div className="flex min-h-11 min-w-0 items-center gap-2 text-sm"><StageButton client={client} onStage={actions.stage} className="relative min-w-0 max-w-[70%] before:absolute before:-inset-y-3 before:inset-x-0" />
          {!client.emEspera && days !== null && (allDays || daysMatter(client)) && <span className={`shrink-0 ${state === 'alert' ? 'font-semibold text-amber-700' : 'text-slate-600'}`}>{daysLabel(days)}</span>}<Keeper client={client} /></div>
        {client.emEspera && <p className="-mt-1.5 flex pb-3 text-sm"><WaitNote client={client} className="min-w-0" /></p>}
      </div>}
    {tab !== 'active' && showMoney && <div className="-mx-3 flex flex-wrap"><PaymentToggle large client={client} field="remuneracaoPaga" onToggle={actions.pay} /><PaymentToggle large client={client} field="comissaoPaga" onToggle={actions.pay} /></div>}
  </li>;
}

const GroupTitle = ({ label, note }) => <div className="border-t border-slate-200 bg-slate-50 first:border-t-0"><p className="mx-auto flex max-w-[1600px] flex-wrap items-baseline gap-x-3 px-4 pb-2 pt-4 lg:px-7 compact:px-4"><span className="font-wide text-[15px] font-semibold text-slate-900">{label}</span><span className="text-[13px] text-slate-600">{note}</span></p></div>;

/** A lista. Nos assinados, em ordem de assinatura, cada mês tem o seu título; nos ativos, quem está em espera fica embaixo. */
export default function ClientRows({ clients, tab, sort, mobile, showMoney, isAdmin, openId, actions }) {
  const Item = mobile ? PhoneRow : tab === 'archived' ? ArchivedRow : Row;
  const rows = list => <ul>{list.map(client => <Item key={client.id} client={client} tab={tab} showMoney={showMoney} isAdmin={isAdmin} open={client.id === openId} allDays={sort === 'oldest'} actions={actions} />)}</ul>;
  const groups = tab === 'signed' && sort === 'signature'
    ? groupByMonth(clients).map(group => ({ ...group, note: [clientsText(group.clients.length), showMoney && `${money(group.clients.reduce((sum, client) => sum + (Number(client.valorFinanciado) || 0), 0))} financiados`].filter(Boolean).join(', ') }))
    : tab === 'active' && clients.some(client => client.emEspera)
      ? [{ key: 'moving', clients: clients.filter(client => !client.emEspera) }, { key: 'waiting', label: 'Em espera', note: clientsText(clients.filter(client => client.emEspera).length), clients: clients.filter(client => client.emEspera) }]
      : [{ key: 'all', clients }];
  return <div className="bg-white" data-client-list={tab}>
    {groups.filter(group => group.clients.length).map(group => <section key={group.key} aria-label={group.label}>{group.label && <GroupTitle label={group.label} note={group.note} />}{rows(group.clients)}</section>)}
  </div>;
}

