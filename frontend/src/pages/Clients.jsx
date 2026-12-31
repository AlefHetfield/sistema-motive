import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Columns3, Plus, Route, SearchX, Trash2, UserRoundPlus } from 'lucide-react';
import { toast } from 'sonner';
import copyText from '../components/agenda/copyText';
import ClientBoard from '../components/clients/ClientBoard';
import { FilterChips, FiltersButton, QuickFilters, SortButton } from '../components/clients/ClientFilters';
import ClientForm from '../components/clients/ClientForm';
import ClientNamesModal from '../components/clients/ClientNamesModal';
import ClientRows from '../components/clients/ClientRows';
import ClientSheet from '../components/clients/ClientSheet';
import ClientTotals from '../components/clients/ClientTotals';
import PathHeader from '../components/clients/PathHeader';
import ClientCommissionReport from '../components/ClientCommissionReport';
import ClientTrashModal from '../components/ClientTrashModal';
import CompleteProcessModal from '../components/CompleteProcessModal';
import ConfirmModal from '../components/ConfirmModal';
import PauseClientModal from '../components/PauseClientModal';
import SearchInput from '../components/SearchInput';
import Band, { BandTabs, BandToggle } from '../components/ui/Band';
import Button from '../components/ui/Button';
import { EmptyState } from '../components/ui/FeedbackState';
import { useAuth } from '../context/AuthContext';
import useActivityLog from '../hooks/useActivityLog';
import useClients from '../hooks/useClients';
import useMobileLayout from '../hooks/useMobileLayout';
import useNameFixes from '../hooks/useNameFixes';
import { summarizeClientCommissions } from '../utils/clientCommission';
import { PAYMENTS, plural } from '../utils/clientFormat';
import { readClientsLink, withoutClientsLink } from '../utils/clientLinks';
import { clientTotals, clientView, CLIENT_TABS, EMPTY_FILTERS, FILTER_LABELS, filterValueLabel, NEEDS_COMMISSION, sortsFor, tabCounts } from '../utils/clientList';
import { clientTab, PATHS, progressText, stageFields, stagePatch } from '../utils/clientPath';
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

const Skeleton = () => <div role="status" className="bg-white">
  <span className="sr-only">Carregando os clientes…</span>
  {[62, 48, 40, 74, 30, 55].map((width, index) => <div key={index} aria-hidden="true" className="border-t border-slate-200 first:border-t-0"><div className="mx-auto flex h-16 max-w-[1600px] items-center gap-6 px-4 motion-safe:animate-pulse lg:px-7">
    <div className="w-40 shrink-0 space-y-2 lg:w-64"><div className="h-4 w-3/4 rounded bg-slate-200" /><div className="h-3 w-1/2 rounded bg-slate-100" /></div><div className="h-3 rounded bg-slate-200" style={{ width: `${width}%` }} /></div></div>)}
</div>;

export default function Clients() {
  const { user } = useAuth();
  const mobile = useMobileLayout();
  const [params, setParams] = useSearchParams();
  const { logActivity } = useActivityLog();
  const { clients, error, reload, change, save, rename, settle } = useClients();
  const isAdmin = user?.role === 'ADM';
  // Assistente não vê financiamento, remuneração nem comissão.
  const showMoney = user?.role !== 'ASSISTENTE';

  const [tab, setTab] = useState('active');
  const [view, setView] = useState(savedView);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [quick, setQuick] = useState('');
  const [phase, setPhase] = useState(null);
  const [sorts, setSorts] = useState({ active: 'progress', signed: 'signature', archived: 'signature' });
  const [openId, setOpenId] = useState(null);
  // Cadastro aberto: { client } edita, { client: null } cria.
  const [form, setForm] = useState(null);
  // Janela por cima: { kind: 'finish' | 'pause' | 'confirm' | 'trash' | 'report' | 'names', … }.
  const [dialog, setDialog] = useState(null);

  const list = useMemo(() => clients || [], [clients]);
  const counts = useMemo(() => tabCounts(list), [list]);
  const names = useNameFixes(list, isAdmin);
  const sort = sorts[tab];
  const shown = useMemo(() => clientView(list, { tab, query, filters, quick, phase, sort, money: showMoney }), [list, tab, query, filters, quick, phase, sort, showMoney]);
  const board = tab === 'active' && view === 'board' && !mobile;
  const openClient = openId === null ? null : list.find(client => client.id === openId) || null;

  // Atalhos de outras telas chegam com a aba e os filtros no endereço. Vale uma vez, e o endereço é limpo para não
  // contradizer o que a pessoa escolher depois.
  const loaded = clients !== null;
  const address = params.toString();
  const [seen, setSeen] = useState({ link: '', request: '' });
  if (seen.link !== address) {
    setSeen(current => ({ ...current, link: address }));
    const link = readClientsLink(params);
    if (link) {
      setTab(link.tab);
      setPhase(link.phase);
      setQuick('');
      setQuery('');
      setFilters({ ...EMPTY_FILTERS, venda: link.sale, mes: link.month });
    }
  }
  // "Novo cliente" e a ficha pedida pelo endereço esperam a lista chegar.
  const wantsNew = params.get('new') === '1';
  const wantedId = Number(params.get('client')) || null;
  const missing = loaded && !wantsNew && wantedId !== null && !list.some(client => client.id === wantedId);
  if (loaded && seen.request !== address) {
    setSeen(current => ({ ...current, request: address }));
    if (wantsNew) setForm({ client: null });
    else if (wantedId && !missing) setOpenId(wantedId);
  }
  useEffect(() => {
    const pending = params.has('new') || params.has('client');
    if ((!readClientsLink(params) && !pending) || (pending && !loaded)) return;
    if (missing) toast.info('Este cliente não está mais na lista. Ele pode estar na lixeira.');
    const next = withoutClientsLink(params);
    next.delete('new');
    next.delete('client');
    setParams(next, { replace: true });
  }, [params, setParams, loaded, missing]);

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
  const notes = (client, text) => change(client, { observacoes: text }, { message: 'Observações salvas.', failure: 'As observações não foram salvas' });
  const finish = async (client, day) => {
    await change(client, { status: 'Assinado-Movido', dataAssinaturaContrato: utcDay(day) }, { quiet: true, message: `Contrato assinado. ${named(client)} passou para Assinados.` });
    logActivity(`Processo de ${named(client)} concluído`);
    setDialog(null);
  };
  const pause = async (client, { reason, note, resumeDate }) => {
    await change(client, { emEspera: true, motivoEspera: reason, observacaoEspera: note || null, dataRetomada: resumeDate ? utcDay(resumeDate) : null }, { quiet: true, message: `${named(client)} está em espera.` });
    logActivity(`${named(client)} colocado em espera`);
    setDialog(null);
  };
  const resume = client => change(client, { emEspera: false }, { message: `Atendimento de ${named(client)} retomado.`, failure: 'O atendimento não foi retomado' });
  const moveGroup = (client, status, place) => ({ kind: 'confirm', title: place.title, message: place.message, confirmText: place.action, confirmColor: 'orange', onConfirm: () => change(client, { status }, { message: place.done, failure: 'Não deu certo' }) });
  const actions = {
    open: client => setOpenId(client.id),
    edit: client => setForm({ client }),
    copy: client => copyText(progressText(client)),
    stage: moveTo, pay, notes, resume,
    finish: client => setDialog({ kind: 'finish', client }),
    pause: client => setDialog({ kind: 'pause', client }),
    archive: client => setDialog(moveGroup(client, 'Arquivado', { title: 'Arquivar cliente', message: `${named(client)} sai de Assinados e fica guardado em Arquivados.`, action: 'Arquivar', done: `${named(client)} foi arquivado.` })),
    backToSigned: client => setDialog(moveGroup(client, 'Assinado-Movido', { title: 'Voltar para Assinados', message: `${named(client)} volta para a lista de Assinados.`, action: 'Voltar para Assinados', done: `${named(client)} voltou para Assinados.` })),
    backToActive: client => setDialog(moveGroup(client, 'Aprovado', { title: 'Voltar para Ativos', message: `${named(client)} volta para Ativos na etapa Aprovado.${client.etapaPosAssinatura ? ` A etapa ${client.etapaPosAssinatura} é apagada.` : ''}`, action: 'Voltar para Ativos', done: `${named(client)} voltou para Ativos, em Aprovado.` })),
    remove: client => setDialog({ kind: 'confirm', ...trashConfirmation(client), onConfirm: () => moveClientToTrash(client, () => { setOpenId(null); reload(); }) }),
  };

  const submit = async payload => {
    const saved = await save(payload);
    logActivity(payload.id ? `Cadastro de ${named(saved)} alterado` : `${named(saved)} cadastrado`);
    toast.success(payload.id ? `Cadastro de ${named(saved)} salvo.` : `${named(saved)} foi cadastrado.`, payload.id ? undefined : { action: { label: 'Abrir ficha', onClick: () => setOpenId(saved.id) } });
    setForm(null);
  };

  // Nomes conferidos um a um na janela; "Desfazer" devolve os de antes.
  const applyNames = async ({ items, kept }) => {
    const renamed = items.length ? await rename(items) : [];
    names.keep(kept);
    setDialog(null);
    const left = items.length - renamed.length;
    const undo = () => rename(renamed.map(({ id, from, to }) => ({ id, from: to, to: from }))).catch(problem => toast.error(`Não foi possível desfazer: ${problem.message}`));
    if (items.length) toast.success(`${plural(renamed.length, 'nome padronizado', 'nomes padronizados')}.${left ? ` ${left === 1 ? 'Outro mudou enquanto isso e ficou como está' : `Outros ${left} mudaram enquanto isso e ficaram como estão`}.` : ''}`, renamed.length ? { duration: 10000, action: { label: 'Desfazer', onClick: undo } } : undefined);
  };

  const totals = useMemo(() => (showMoney ? clientTotals(shown.shown) : null), [shown.shown, showMoney]);
  const commission = useMemo(() => (isAdmin ? summarizeClientCommissions(shown.shown, { excludePaid: true }) : null), [shown.shown, isAdmin]);
  const report = () => setDialog({
    kind: 'report', clients: shown.shown.filter(client => client.venda),
    scope: [CLIENT_TABS.find(item => item.value === tab).label, query.trim() && `Busca “${query.trim()}”`, quick && shown.quick.find(item => item.key === quick)?.label, ...chips.map(chip => `${chip.label} · ${chip.value}`)].filter(Boolean).join(' • ').slice(0, 500),
  });

  // Da ficha dá para ir ao cliente anterior ou ao próximo da lista que está na tela.
  const order = shown.shown;
  const index = order.findIndex(client => client.id === openId);
  const place = { index, total: order.length, previous: () => setOpenId(order[index - 1].id), next: () => setOpenId(order[index + 1].id) };
  const layout = { 'data-tab': tab };

  return <div className="flex min-h-full flex-col">
    <Band
      tabs={<BandTabs label="Situação dos clientes" value={tab} onChange={changeTab} tabs={CLIENT_TABS.map(item => ({ ...item, count: loaded ? counts[item.value] : undefined }))} />}
      actions={<>
        {tab === 'active' && !mobile && <BandToggle label="Forma de ver" options={VIEWS} value={view} onChange={changeView} shortLabels />}
        <Button variant="bandGhost" size={mobile ? 'touch' : 'icon'} title="Lixeira" aria-label="Lixeira de clientes" onClick={() => setDialog({ kind: 'trash' })}><Trash2 size={18} aria-hidden="true" /></Button>
        <Button variant="band" size={mobile ? 'touch' : 'md'} aria-label="Novo cliente" onClick={() => setForm({ client: null })}><Plus size={18} aria-hidden="true" /><span className="max-lg:hidden">Novo cliente</span></Button>
      </>} />
    <div className="process-band">
      <div className="mx-auto max-w-[1600px] px-3 lg:px-7 compact:px-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pb-2.5 lg:gap-x-4">
          <SearchInput label="Buscar clientes" placeholder="Nome, CPF, imóvel, cidade ou corretor" value={query} onChange={value => { settle(); setQuery(value); }} onClear={() => setQuery('')} className="max-lg:flex-1 lg:w-80" />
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
    {names.fixes.length > 0 && <div data-name-notice className="border-b border-slate-200 bg-slate-50"><div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5 text-sm text-slate-800 lg:px-7">{plural(names.fixes.length, 'cliente está', 'clientes estão')} com o nome em maiúsculas ou fora do padrão.<Button size="sm" variant="primarySoft" className="max-lg:h-11" onClick={() => setDialog({ kind: 'names' })}>Conferir nomes</Button></div></div>}
    {!loaded && !error && <Skeleton />}
    {loaded && order.length > 0 && (board
      ? <ClientBoard clients={order} phase={phase} showMoney={showMoney} actions={actions} />
      : <ClientRows clients={order} tab={tab} sort={sort} mobile={mobile} showMoney={showMoney} isAdmin={isAdmin} openId={openId} actions={actions} />)}
    {loaded && order.length === 0 && <EmptyState
      icon={filtering ? SearchX : UserRoundPlus} title={filtering ? 'Nenhum cliente com estes filtros' : EMPTY_TAB[tab].title} className="m-4 lg:mx-7 lg:my-6"
      description={filtering ? 'Tire um filtro ou busque por outra palavra.' : EMPTY_TAB[tab].description}
      action={filtering ? <Button variant="secondary" onClick={clear}>Limpar tudo</Button> : tab === 'active' && <Button onClick={() => setForm({ client: null })}>Novo cliente</Button>} />}
    {loaded && order.length > 0 && <><div className="flex-1" /><ClientTotals shown={order.length} total={shown.total} totals={totals} commission={commission} onReport={report} onPending={filters.venda === NEEDS_COMMISSION ? undefined : () => { settle(); setFilters(current => ({ ...current, venda: NEEDS_COMMISSION })); }} /></>}

    {openClient && <ClientSheet client={openClient} place={place} showMoney={showMoney} isAdmin={isAdmin} actions={actions} onClose={() => { settle(); setOpenId(null); }} />}
    {form && <ClientForm key={form.client?.id || 'new'} client={form.client} clients={list} onSave={submit} onClose={() => setForm(null)} onOpenClient={client => { setForm(null); setTab(clientTab(client)); setOpenId(client.id); }} />}
    {dialog?.kind === 'finish' && <CompleteProcessModal client={dialog.client} onClose={() => setDialog(null)} onConfirm={finish} />}
    {dialog?.kind === 'pause' && <PauseClientModal client={dialog.client} onClose={() => setDialog(null)} onConfirm={pause} />}
    {dialog?.kind === 'trash' && <ClientTrashModal canPurge={isAdmin} onClose={() => setDialog(null)} onChange={reload} />}
    {dialog?.kind === 'names' && <ClientNamesModal fixes={names.fixes} onApply={applyNames} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'report' && <ClientCommissionReport clients={dialog.clients} scope={dialog.scope} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'confirm' && <ConfirmModal isOpen onClose={() => setDialog(null)} onConfirm={dialog.onConfirm} title={dialog.title} message={dialog.message} warning={dialog.warning} confirmText={dialog.confirmText} confirmColor={dialog.confirmColor} />}
  </div>;
}
