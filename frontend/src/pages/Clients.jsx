import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Columns3, Plus, Route, SearchX, Trash2, UserRoundPlus } from 'lucide-react';
import { toast } from 'sonner';
import copyText from '../components/agenda/copyText';
import ClientBoard from '../components/clients/ClientBoard';
import { FilterChips, FiltersButton, QuickFilters, SortButton } from '../components/clients/ClientFilters';
import ClientForm from '../components/clients/ClientForm';
import ClientRows from '../components/clients/ClientRows';
import ClientSheet from '../components/clients/ClientSheet';
import ClientTotals from '../components/clients/ClientTotals';
import PathHeader from '../components/clients/PathHeader';
import ProgressDialog from '../components/clients/ProgressDialog';
import ClientCommissionReport from '../components/ClientCommissionReport';
import ClientTrashModal from '../components/ClientTrashModal';
import CompleteProcessModal from '../components/CompleteProcessModal';
import ConfirmModal from '../components/ConfirmModal';
import PauseClientModal from '../components/PauseClientModal';
import PropertyDetailsModal from '../components/properties/PropertyDetailsModal';
import SearchInput from '../components/SearchInput';
import DiscardPrompt from '../components/ui/DiscardPrompt';
import Band, { BandTabs, BandToggle } from '../components/ui/Band';
import Button from '../components/ui/Button';
import { EmptyState } from '../components/ui/FeedbackState';
import { useAuth } from '../context/AuthContext';
import useActivityLog from '../hooks/useActivityLog';
import useClientLayers from '../hooks/useClientLayers';
import useClients from '../hooks/useClients';
import useMobileLayout from '../hooks/useMobileLayout';
import { summarizeClientCommissions } from '../utils/clientCommission';
import { PAYMENTS } from '../utils/clientFormat';
import { readClientsLink, withoutClientsLink } from '../utils/clientLinks';
import { clientTotals, clientView, CLIENT_TABS, EMPTY_FILTERS, FILTER_LABELS, filterValueLabel, NEEDS_COMMISSION, sortsFor, tabCounts } from '../utils/clientList';
import { loadListView, saveListView } from '../utils/clientListView';
import { PATHS, progressText, stageFields, stagePatch } from '../utils/clientPath';
import { moveClientToTrash, trashConfirmation } from '../utils/clientTrash';
import { NO_SIGNED_STAGE_LABEL } from '../utils/signedStage';
import '../components/clients/path.css';

const VIEW_KEY = 'motive-clients-view';
const savedView = () => { try { return localStorage.getItem(VIEW_KEY) === 'board' ? 'board' : 'path'; } catch { return 'path'; } };
const VIEWS = [{ value: 'path', label: 'Caminho', icon: Route }, { value: 'board', label: 'Quadro', icon: Columns3 }];
const EMPTY_TAB = {
  active: { title: 'Nenhum processo em andamento', description: 'Cadastre o cliente quando a documentação chegar.' },
  signed: { title: 'Nenhum contrato assinado', description: 'Quando um processo é concluído, o cliente passa para cá.' },
  archived: { title: 'Nenhum cliente arquivado', description: 'Os assinados podem ser arquivados quando não há mais nada a fazer.' },
};
const utcDay = day => new Date(`${day}T00:00:00.000Z`).toISOString();
const named = client => client.nome || 'Cliente sem nome';
const toggled = (ids, id) => (ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]);

const Skeleton = () => <div role="status" className="bg-white">
  <span className="sr-only">Carregando os clientes…</span>
  {[62, 48, 40, 74, 30, 55].map((width, index) => <div key={index} aria-hidden="true" className="border-t border-slate-200 first:border-t-0"><div className="mx-auto flex h-16 max-w-[1600px] items-center gap-6 px-4 motion-safe:animate-pulse lg:px-7">
    <div className="w-40 shrink-0 space-y-2 lg:w-64"><div className="h-4 w-3/4 rounded bg-slate-200" /><div className="h-3 w-1/2 rounded bg-slate-100" /></div><div className="h-3 rounded bg-slate-200" style={{ width: `${width}%` }} /></div></div>)}
</div>;

export default function Clients() {
  const { user } = useAuth();
  const mobile = useMobileLayout();
  const [params, setParams] = useSearchParams();
  const layers = useClientLayers();
  const { logActivity } = useActivityLog();
  const { clients, error, reload, change, save, settle } = useClients();
  const isAdmin = user?.role === 'ADM';
  // Assistente não vê financiamento, remuneração nem comissão.
  const showMoney = user?.role !== 'ASSISTENTE';

  // A tela volta como a pessoa a deixou: aba, busca, filtros e ordem.
  const [start] = useState(() => loadListView(sessionStorage, user?.id, showMoney));
  const [tab, setTab] = useState(start.tab);
  const [view, setView] = useState(savedView);
  const [query, setQuery] = useState(start.query);
  const [filters, setFilters] = useState(start.filters);
  const [quick, setQuick] = useState(start.quick);
  const [phase, setPhase] = useState(start.phase);
  const [sorts, setSorts] = useState(start.sorts);
  useEffect(() => saveListView(sessionStorage, user?.id, { tab, query, filters, quick, phase, sorts }), [user?.id, tab, query, filters, quick, phase, sorts]);
  // Quem acabou de ir para a lixeira não tem mais ficha, mesmo antes de a lista chegar de novo.
  const [trashed, setTrashed] = useState([]);
  // Janela por cima: { kind: 'finish' | 'pause' | 'send' | 'property' | 'confirm' | 'trash' | 'report', … }.
  const { dialog, clientId, editId } = layers;

  const list = useMemo(() => clients || [], [clients]);
  const counts = useMemo(() => tabCounts(list), [list]);
  const sort = sorts[tab];
  const shown = useMemo(() => clientView(list, { tab, query, filters, quick, phase, sort, money: showMoney }), [list, tab, query, filters, quick, phase, sort, showMoney]);
  const board = tab === 'active' && view === 'board' && !mobile;
  const find = id => (id === null || trashed.includes(id) ? null : list.find(client => client.id === id) || null);
  const openClient = find(clientId);
  const editing = find(editId);

  // Atalhos de outras telas chegam com a aba e os filtros no endereço. Vale uma vez, e o endereço é limpo para não
  // contradizer o que a pessoa escolher depois.
  const loaded = clients !== null;
  const address = params.toString();
  const [seen, setSeen] = useState('');
  if (seen !== address) {
    setSeen(address);
    const link = readClientsLink(params);
    if (link) {
      setTab(link.tab);
      setPhase(link.phase);
      setQuick('');
      setQuery('');
      setFilters({ ...EMPTY_FILTERS, venda: link.sale, mes: link.month });
    }
  }
  useEffect(() => { if (readClientsLink(params)) setParams(withoutClientsLink(params), { replace: true }); }, [params, setParams]);
  // A ficha ou o cadastro de quem não está mais na lista: fecha, e avisa se a pessoa chegou aqui por um link.
  const wantedId = editId ?? clientId;
  const missing = loaded && wantedId !== null && !(editId === null ? openClient : editing);
  const known = useRef(null);
  const drop = useRef(layers.drop);
  useEffect(() => { drop.current = layers.drop; });
  useEffect(() => {
    if (!loaded || wantedId === null) return;
    if (missing) {
      if (known.current !== wantedId) toast.info('Este cliente não está mais na lista. Ele pode estar na lixeira.');
      drop.current();
    }
    known.current = wantedId;
  }, [loaded, missing, wantedId, layers.key]);
  // Fechar a ficha, por qualquer caminho, põe no lugar quem mudou de etapa.
  useEffect(() => { if (clientId === null) settle(); }, [clientId, settle]);

  // Trocar o que se vê também põe no lugar quem mudou de etapa.
  const choose = setter => value => { settle(); setter(value); };
  const changeTab = value => { settle(); setTab(value); setQuick(''); setPhase(null); setFilters(current => ({ ...current, status: '', mes: '' })); };
  const changeView = value => { settle(); setView(value); try { localStorage.setItem(VIEW_KEY, value); } catch { /* só não fica guardado */ } };
  const clear = () => { settle(); setQuery(''); setQuick(''); setPhase(null); setFilters(EMPTY_FILTERS); };

  const phases = PATHS[tab]?.phases;
  const chips = [
    phase !== null && phases && { key: 'phase', label: 'Fase', value: phases[phase].label },
    ...Object.entries(filters).filter(([, value]) => value).map(([key, value]) => ({ key, label: FILTER_LABELS[key], value: filterValueLabel(key, value) })),
  ].filter(Boolean);
  const removeChip = key => { settle(); if (key === 'phase') setPhase(null); else setFilters(current => ({ ...current, [key]: '' })); };
  const filtering = chips.length > 0 || Boolean(query.trim()) || Boolean(quick);

  // Mudanças de etapa ------------------------------------------------------------
  const moveTo = (client, stage) => {
    const patch = stagePatch(client, stage);
    if (!patch) return;
    const [field] = Object.keys(patch);
    const before = { [field]: client[field] ?? null };
    const label = stage || NO_SIGNED_STAGE_LABEL;
    change(client, patch, {
      fields: stageFields(patch), message: `${named(client)} passou para ${label}.`, failure: 'A etapa não mudou',
      // Desfazer devolve também o tempo que o cliente já tinha na etapa.
      undo: { patch: before, fields: { ...before, statusSince: client.statusSince, etapaPosAssinaturaEm: client.etapaPosAssinaturaEm } },
    }).then(saved => { if (saved) logActivity(`${named(client)} passou para ${label}`); });
  };
  const pay = (client, field, paid) => change(client, { [field]: paid }, {
    message: `${PAYMENTS[field]} de ${named(client)} ${paid ? 'marcada como paga' : 'voltou para a receber'}.`, failure: 'O pagamento não foi salvo', undo: { patch: { [field]: !paid }, fields: { [field]: !paid } },
  });
  // Um campo preenchido na ficha: o erro volta para o campo, que continua aberto.
  const fill = (client, patch) => change(client, patch, { quiet: true });
  const savePhone = (client, telefone) => change(client, { telefone }, { message: `WhatsApp de ${named(client)} salvo.`, failure: 'O WhatsApp não foi salvo' });
  const notes = (client, text) => change(client, { observacoes: text }, { message: 'Observações salvas.', failure: 'As observações não foram salvas' });
  const finish = async (client, day) => {
    await change(client, { status: 'Assinado-Movido', dataAssinaturaContrato: utcDay(day) }, { quiet: true, message: `Contrato assinado. ${named(client)} passou para Assinados.` });
    logActivity(`Processo de ${named(client)} concluído`);
    layers.closeDialog();
  };
  const pause = async (client, { reason, note, resumeDate }) => {
    await change(client, { emEspera: true, motivoEspera: reason, observacaoEspera: note || null, dataRetomada: resumeDate ? utcDay(resumeDate) : null }, { quiet: true, message: `${named(client)} está em espera.` });
    logActivity(`${named(client)} colocado em espera`);
    layers.closeDialog();
  };
  const resume = client => change(client, { emEspera: false }, { message: `Atendimento de ${named(client)} retomado.`, failure: 'O atendimento não foi retomado' });
  const moveGroup = (client, status, place) => ({ kind: 'confirm', title: place.title, message: place.message, confirmText: place.action, confirmColor: 'orange', onConfirm: () => change(client, { status }, { message: place.done, failure: 'Não deu certo' }) });
  const actions = {
    open: client => layers.open(client.id),
    edit: client => layers.edit(client.id),
    copy: client => copyText(progressText(client)),
    send: client => layers.openDialog({ kind: 'send', client }),
    property: id => layers.openDialog({ kind: 'property', propertyId: id }),
    stage: moveTo, pay, notes, fill, resume,
    finish: client => layers.openDialog({ kind: 'finish', client }),
    pause: client => layers.openDialog({ kind: 'pause', client }),
    archive: client => layers.openDialog(moveGroup(client, 'Arquivado', { title: 'Arquivar cliente', message: `${named(client)} sai de Assinados e fica guardado em Arquivados.`, action: 'Arquivar', done: `${named(client)} foi arquivado.` })),
    backToSigned: client => layers.openDialog(moveGroup(client, 'Assinado-Movido', { title: 'Voltar para Assinados', message: `${named(client)} volta para a lista de Assinados.`, action: 'Voltar para Assinados', done: `${named(client)} voltou para Assinados.` })),
    backToActive: client => layers.openDialog(moveGroup(client, 'Aprovado', { title: 'Voltar para Ativos', message: `${named(client)} volta para Ativos na etapa Aprovado.${client.etapaPosAssinatura ? ` A etapa ${client.etapaPosAssinatura} é apagada.` : ''}`, action: 'Voltar para Ativos', done: `${named(client)} voltou para Ativos, em Aprovado.` })),
    // O mesmo aviso vale para excluir e, depois, para desfazer.
    remove: client => layers.openDialog({ kind: 'confirm', ...trashConfirmation(client), onConfirm: () => moveClientToTrash(client, () => { setTrashed(ids => toggled(ids, client.id)); reload(); }) }),
  };

  const submit = async payload => {
    const saved = await save(payload);
    logActivity(payload.id ? `Cadastro de ${named(saved)} alterado` : `${named(saved)} cadastrado`);
    toast.success(payload.id ? `Cadastro de ${named(saved)} salvo.` : `${named(saved)} foi cadastrado.`, payload.id ? undefined : { action: { label: 'Abrir ficha', onClick: () => layers.open(saved.id) } });
    layers.closeForm();
  };

  const totals = useMemo(() => (showMoney ? clientTotals(shown.shown) : null), [shown.shown, showMoney]);
  const commission = useMemo(() => (isAdmin ? summarizeClientCommissions(shown.shown, { excludePaid: true }) : null), [shown.shown, isAdmin]);
  const report = () => layers.openDialog({
    kind: 'report', clients: shown.shown.filter(client => client.venda),
    scope: [CLIENT_TABS.find(item => item.value === tab).label, query.trim() && `Busca “${query.trim()}”`, quick && shown.quick.find(item => item.key === quick)?.label, ...chips.map(chip => `${chip.label} · ${chip.value}`)].filter(Boolean).join(' • ').slice(0, 500),
  });

  // Da ficha dá para ir ao cliente anterior ou ao próximo da lista que está na tela.
  const order = shown.shown;
  const index = order.findIndex(client => client.id === clientId);
  const place = { index, total: order.length, previous: () => layers.show(order[index - 1].id), next: () => layers.show(order[index + 1].id) };
  const layout = { 'data-tab': tab };

  return <div className="flex min-h-full flex-col">
    <Band
      tabs={<BandTabs label="Situação dos clientes" value={tab} onChange={changeTab} tabs={CLIENT_TABS.map(item => ({ ...item, count: loaded ? counts[item.value] : undefined }))} />}
      actions={<>
        {tab === 'active' && !mobile && <BandToggle label="Forma de ver" options={VIEWS} value={view} onChange={changeView} shortLabels />}
        <Button variant="bandGhost" size={mobile ? 'touch' : 'icon'} title="Lixeira" aria-label="Lixeira de clientes" onClick={() => layers.openDialog({ kind: 'trash' })}><Trash2 size={18} aria-hidden="true" /></Button>
        <Button variant="band" size={mobile ? 'touch' : 'md'} aria-label="Novo cliente" onClick={layers.create}><Plus size={18} aria-hidden="true" /><span className="max-lg:hidden">Novo cliente</span></Button>
      </>} />
    <div className="process-band">
      <div className="mx-auto max-w-[1600px] px-3 lg:px-7 compact:px-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pb-2.5 lg:gap-x-4">
          <SearchInput label="Buscar clientes" placeholder="Nome, CPF, WhatsApp, imóvel ou corretor" value={query} onChange={value => { settle(); setQuery(value); }} onClear={() => setQuery('')} className="max-lg:flex-1 lg:w-80" />
          {!mobile && <QuickFilters known={loaded} items={shown.quick} value={quick} onChange={choose(setQuick)} />}
          <div className="flex min-w-0 items-center gap-1 lg:ml-auto">
            {!board && <SortButton options={sortsFor(tab, showMoney)} value={sort} onChange={value => { settle(); setSorts(current => ({ ...current, [tab]: value })); }} />}
            <FiltersButton clients={list} tab={tab} filters={filters} isAdmin={isAdmin} onChange={choose(setFilters)} />
          </div>
        </div>
        {mobile && <QuickFilters known={loaded} items={shown.quick} value={quick} onChange={choose(setQuick)} />}
        <FilterChips chips={chips} onRemove={removeChip} onClear={clear} />
      </div>
    </div>
    {phases && <div className="process-band z-20 border-t border-white/20 lg:sticky lg:top-0">
      <div className={`mx-auto max-w-[1600px] lg:px-7 compact:px-4 ${board ? '' : 'lg:grid path-grid'}`} {...layout}>
        {!board && <p className="text-[13px] text-marca-200 max-lg:hidden">Cliente e imóvel</p>}
        <PathHeader known={loaded} tab={tab} phases={shown.phases} selected={phase} onSelect={choose(setPhase)} board={board} />
        {!board && <><p className="path-side truncate text-[13px] text-marca-200 max-lg:hidden">{tab === 'signed' && showMoney ? 'Pagamentos' : 'Equipe'}</p><p className="truncate text-right text-[13px] text-marca-200 max-lg:hidden">{showMoney ? 'Financiamento' : 'Modalidade'}</p></>}
      </div>
    </div>}
    {error && (loaded
      ? <div role="alert" className="flex flex-wrap items-center justify-between gap-2 bg-red-50 px-4 py-2 text-sm text-red-700 lg:px-7">A lista pode estar desatualizada: {error}<Button size="sm" variant="secondary" onClick={reload}>Atualizar</Button></div>
      : <EmptyState icon={SearchX} title="Não foi possível abrir os clientes" description={error} action={<Button onClick={reload}>Tentar de novo</Button>} className="m-4 lg:mx-7 lg:my-6" />)}
    {!loaded && !error && <Skeleton />}
    {loaded && order.length > 0 && (board
      ? <ClientBoard clients={order} phase={phase} showMoney={showMoney} actions={actions} />
      : <ClientRows clients={order} tab={tab} sort={sort} mobile={mobile} showMoney={showMoney} isAdmin={isAdmin} openId={clientId} actions={actions} />)}
    {loaded && order.length === 0 && <EmptyState
      icon={filtering ? SearchX : UserRoundPlus} title={filtering ? 'Nenhum cliente com estes filtros' : EMPTY_TAB[tab].title} className="m-4 lg:mx-7 lg:my-6"
      description={filtering ? 'Tire um filtro ou busque por outra palavra.' : EMPTY_TAB[tab].description}
      action={filtering ? <Button variant="secondary" onClick={clear}>Limpar tudo</Button> : tab === 'active' && <Button onClick={layers.create}>Novo cliente</Button>} />}
    {loaded && order.length > 0 && <><div className="flex-1" /><ClientTotals shown={order.length} total={shown.total} totals={totals} commission={commission} onReport={report} onPending={filters.venda === NEEDS_COMMISSION ? undefined : () => { settle(); setFilters(current => ({ ...current, venda: NEEDS_COMMISSION })); }} /></>}

    {openClient && <ClientSheet client={openClient} clients={list} place={place} tab={layers.part} onTab={layers.showPart} mobile={mobile} showMoney={showMoney} isAdmin={isAdmin} actions={actions} onClose={layers.closeClient} />}
    {loaded && (layers.isNew || editing) && <ClientForm key={editing?.id || 'new'} client={editing} draft={editing ? null : layers.lead} clients={list} onSave={submit} onClose={layers.closeForm} onUnsaved={layers.setUnsaved} onOpenClient={client => layers.formToClient(client.id)} />}
    {dialog?.kind === 'finish' && <CompleteProcessModal client={dialog.client} onClose={layers.closeDialog} onConfirm={finish} />}
    {dialog?.kind === 'pause' && <PauseClientModal client={dialog.client} onClose={layers.closeDialog} onConfirm={pause} />}
    {dialog?.kind === 'send' && <ProgressDialog client={find(dialog.client.id) || dialog.client} onPhone={phone => savePhone(dialog.client, phone)} onClose={layers.closeDialog} />}
    {dialog?.kind === 'property' && <PropertyDetailsModal propertyId={dialog.propertyId} onClose={layers.closeDialog} />}
    {dialog?.kind === 'trash' && <ClientTrashModal canPurge={isAdmin} onClose={layers.closeDialog} onChange={reload} />}
    {dialog?.kind === 'report' && <ClientCommissionReport clients={dialog.clients} scope={dialog.scope} onClose={layers.closeDialog} />}
    <DiscardPrompt asking={layers.asking} />
    {dialog?.kind === 'confirm' && <ConfirmModal isOpen onClose={layers.closeDialog} onConfirm={dialog.onConfirm} title={dialog.title} message={dialog.message} warning={dialog.warning} confirmText={dialog.confirmText} confirmColor={dialog.confirmColor} />}
  </div>;
}
