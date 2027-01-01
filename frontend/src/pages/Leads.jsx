import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, SearchX, UserRoundPlus } from 'lucide-react';
import { toast } from 'sonner';
import { QuickFilters } from '../components/clients/ClientFilters';
import ConfirmModal from '../components/ConfirmModal';
import FancySelect from '../components/FancySelect';
import { ContactDialog, LostDialog } from '../components/leads/LeadDialogs';
import LeadForm from '../components/leads/LeadForm';
import LeadRows from '../components/leads/LeadRows';
import LeadSheet from '../components/leads/LeadSheet';
import SearchInput from '../components/SearchInput';
import Band, { BandTabs } from '../components/ui/Band';
import Button from '../components/ui/Button';
import DiscardPrompt from '../components/ui/DiscardPrompt';
import { EmptyState } from '../components/ui/FeedbackState';
import { useAuth } from '../context/AuthContext';
import useLayers from '../hooks/useLayers';
import useLeads from '../hooks/useLeads';
import useMobileLayout from '../hooks/useMobileLayout';
import { clientDraft, contactDay, leadTab, leadView, LEAD_TABS, samePhone } from '../utils/leadList';
import { isLooking, offersFor } from '../utils/leadMatch';
import { OPEN_STAGES, STAGE_LABELS } from '../utils/leadOptions';
import { loadView, savedChoice, savedText, saveView } from '../utils/savedView';
import { taskToday } from '../utils/taskDates';

const VIEW_KEY = 'motive-leads-list';
const cleanView = saved => {
  const tab = savedChoice(saved.tab, LEAD_TABS.map(item => item.value), 'open');
  return { tab, stage: tab === 'open' ? savedChoice(saved.stage, OPEN_STAGES.map(item => item.value), '') : '', owner: savedText(saved.owner), query: savedText(saved.query) };
};
const EMPTY_TAB = {
  open: { title: 'Ninguém em atendimento', description: 'Cadastre quem chamou para saber de um imóvel. A lista mostra com quem falar a cada dia.' },
  won: { title: 'Ninguém virou cliente ainda', description: 'Quem passa para Clientes fica guardado aqui.' },
  lost: { title: 'Ninguém desistiu', description: 'Quem desiste fica guardado aqui, com o motivo, e dá para retomar.' },
};

const Skeleton = () => <div role="status" className="mt-6 border-y border-slate-200 bg-white"><span className="sr-only">Carregando os interessados…</span>
  {[70, 52, 61, 44].map(width => <div key={width} aria-hidden="true" className="border-t border-slate-200 first:border-t-0"><div className="mx-auto flex h-20 max-w-[1600px] items-center gap-7 px-4 motion-safe:animate-pulse lg:px-7"><div className="h-4 w-36 shrink-0 rounded bg-slate-200" /><div className="h-5 rounded bg-slate-200" style={{ width: `${width}%` }} /></div></div>)}
</div>;

/** Interessados: com quem falar hoje e o que cada um procura. Cada pessoa vê só os que atende; administradores veem todos. */
export default function Leads() {
  const { user, canAccessClients } = useAuth();
  const mobile = useMobileLayout();
  const navigate = useNavigate();
  const { leads, owners, properties, error, reload, save, contact, remove } = useLeads();
  // A tela volta como a pessoa a deixou.
  const [start] = useState(() => loadView(sessionStorage, VIEW_KEY, user?.id, cleanView));
  const [tab, setTab] = useState(start.tab);
  const [stage, setStage] = useState(start.stage);
  const [owner, setOwner] = useState(start.owner);
  const [query, setQuery] = useState(start.query);
  useEffect(() => saveView(sessionStorage, VIEW_KEY, user?.id, { tab, stage, owner, query }), [user?.id, tab, stage, owner, query]);
  // No endereço: `lead` (a ficha), `new=1` e `edit` (o cadastro). Janela por cima: { kind: 'contact' | 'lost' | 'remove', lead }.
  const layers = useLayers();
  const { dialog, params, openDialog, closeDialog, back: goBack } = layers;
  const [openId, editId] = ['lead', 'edit'].map(name => Number(params.get(name)) || null);

  const loaded = leads !== null;
  const list = useMemo(() => leads || [], [leads]);
  const today = taskToday();
  const isAdmin = user?.role === 'ADM';
  const view = useMemo(() => leadView(list, { tab, stage, owner, query, today }), [list, tab, stage, owner, query, today]);
  const twins = useMemo(() => samePhone(list), [list]);
  const offers = useMemo(() => Object.fromEntries(properties.items ? list.filter(isLooking).map(lead => [lead.id, offersFor(lead, properties.items)]) : []), [list, properties.items]);
  const [openLead, editing] = [openId, editId].map(id => list.find(lead => lead.id === id) || null);
  const adding = params.get('new') === '1';
  // A ficha ou o cadastro de quem não está mais na lista: fecha.
  const missing = loaded && Boolean(editId ? !editing : openId && !openLead);
  useEffect(() => { if (missing) goBack({ lead: null, edit: null }); }, [missing, goBack, layers.key]);
  const filtering = Boolean(query.trim() || stage || owner);
  const clear = () => { setQuery(''); setStage(''); setOwner(''); };

  // Gravações feitas direto na ficha: o erro vira aviso, e dá para desfazer.
  const quick = async (lead, fields, message, undo) => {
    try {
      await save(lead.id, fields);
      toast.success(message, undo && { id: `lead-${lead.id}`, duration: 8000, action: { label: 'Desfazer', onClick: () => quick(lead, undo, `${lead.name} voltou para ${STAGE_LABELS[undo.stage]}.`) } });
    } catch (problem) { toast.error(problem.message); }
  };
  const before = lead => ({ stage: lead.stage, nextContactAt: lead.nextContactAt });
  const create = () => layers.push({ new: '1' });
  const closeForm = () => goBack({ new: null, edit: null });
  const actions = {
    // De dentro de uma ficha ou do cadastro, a outra ficha toma o lugar.
    open: lead => { setTab(leadTab(lead)); if (openId || adding || editId) layers.replace({ new: null, edit: null, lead: lead.id }); else layers.push({ lead: lead.id }); },
    edit: lead => layers.push({ edit: lead.id }),
    contact: lead => openDialog({ kind: 'contact', lead }),
    lose: lead => openDialog({ kind: 'lost', lead }),
    remove: lead => openDialog({ kind: 'remove', lead }),
    stage: (lead, next) => quick(lead, { stage: next }, `${lead.name} passou para ${STAGE_LABELS[next]}.`, { stage: lead.stage }),
    reopen: async lead => { await quick(lead, { stage: 'TALKING' }, `${lead.name} voltou para Em atendimento.`); setTab('open'); },
    owner: (lead, ownerId) => quick(lead, { ownerId }, `${lead.name} agora é com ${owners.find(item => item.id === ownerId)?.nome}.`),
    convert: lead => navigate('/clients?new=1', { state: { lead: clientDraft(lead) } }),
  };
  const submit = async (lead, fields) => {
    const saved = await save(lead?.id, fields);
    toast.success(lead ? `Cadastro de ${saved.name} salvo.` : `${saved.name} entrou em Interessados.`);
    closeForm();
    if (!lead) { clear(); setTab('open'); }
  };
  const talked = async (lead, fields) => {
    const saved = await contact(lead.id, fields);
    toast.success(saved.nextContactAt ? `Contato salvo. Próximo: ${contactDay(saved.nextContactAt, today).toLocaleLowerCase('pt-BR')}.` : 'Contato salvo.');
    closeDialog();
  };
  const lost = async (lead, fields) => {
    await save(lead.id, fields);
    toast.success(`${lead.name} foi para Desistiram.`, { id: `lead-${lead.id}`, duration: 8000, action: { label: 'Desfazer', onClick: () => quick(lead, before(lead), `${lead.name} voltou para Em atendimento.`) } });
    layers.closeAll({ lead: null });
  };
  const erase = async lead => {
    try { await remove(lead.id); layers.closeAll({ lead: null }); toast.success(`${lead.name}: cadastro excluído.`); } catch (problem) { toast.error(problem.message); }
  };

  const ownerOptions = [{ value: '', label: 'Todos que atendem', muted: true }, ...owners.map(item => ({ value: String(item.id), label: item.isActive ? item.nome : `${item.nome} (sem acesso)` }))];
  return <div className="flex min-h-full flex-col">
    <Band tabs={<BandTabs label="Situação dos interessados" value={tab} onChange={value => { setTab(value); setStage(''); }} tabs={LEAD_TABS.map(item => ({ ...item, count: loaded ? view.counts[item.value] : undefined }))} />}
      actions={<Button variant="band" size={mobile ? 'touch' : 'md'} aria-label="Novo interessado" onClick={create}><Plus size={18} aria-hidden="true" /><span className="max-lg:hidden">Novo interessado</span></Button>} />
    <div className="process-band">
      <div className="mx-auto max-w-[1600px] px-3 pb-2.5 lg:px-7 compact:px-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 lg:gap-x-4">
          <SearchInput label="Buscar interessados" placeholder="Nome, WhatsApp, cidade ou imóvel" value={query} onChange={setQuery} onClear={() => setQuery('')} className="max-lg:w-full lg:w-80" />
          {tab === 'open' && !mobile && <QuickFilters known={loaded} items={view.stages} value={stage} onChange={setStage} />}
          {isAdmin && <FancySelect floating typeahead size="compact" className="max-lg:w-full lg:ml-auto lg:w-60 max-lg:[&_.ui-select-trigger]:h-11" ariaLabel="Quem atende" value={owner} onChange={setOwner} options={ownerOptions} />}
        </div>
        {tab === 'open' && mobile && <div className="pt-1"><QuickFilters known={loaded} items={view.stages} value={stage} onChange={setStage} /></div>}
      </div>
    </div>
    {error && (loaded
      ? <div role="alert" className="flex flex-wrap items-center justify-between gap-2 bg-red-50 px-4 py-2 text-sm text-red-700 lg:px-7">A lista pode estar desatualizada: {error}<Button size="sm" variant="secondary" onClick={reload}>Atualizar</Button></div>
      : <EmptyState icon={SearchX} title="Não foi possível abrir os interessados" description={error} action={<Button onClick={reload}>Tentar de novo</Button>} className="m-4 lg:mx-7 lg:my-6" />)}
    {!loaded && !error && <Skeleton />}
    {loaded && view.total > 0 && <LeadRows groups={view.groups} today={today} showOwner={isAdmin} twins={twins} offers={offers} actions={actions} />}
    {loaded && view.total === 0 && <EmptyState icon={filtering ? SearchX : UserRoundPlus} className="m-4 lg:mx-7 lg:my-6"
      title={filtering ? 'Ninguém com estes filtros' : EMPTY_TAB[tab].title} description={filtering ? 'Tire um filtro ou busque por outra palavra.' : EMPTY_TAB[tab].description}
      action={filtering ? <Button variant="secondary" onClick={clear}>Limpar tudo</Button> : tab === 'open' && <Button onClick={create}>Novo interessado</Button>} />}

    {openLead && <LeadSheet key={`sheet-${openLead.id}`} lead={openLead} twin={twins[openLead.id]} owners={owners} properties={properties} canConvert={canAccessClients()} actions={actions} onClose={() => goBack({ lead: null })} />}
    {loaded && (adding || editing) && <LeadForm key={`form-${editing?.id || 'new'}`} lead={editing} leads={list} owners={owners} userId={user.id} onSave={submit} onClose={closeForm} onUnsaved={layers.setUnsaved} onOpen={actions.open} />}
    {dialog?.kind === 'contact' && <ContactDialog lead={dialog.lead} onSave={fields => talked(dialog.lead, fields)} onUnsaved={layers.setUnsaved} onClose={closeDialog} />}
    {dialog?.kind === 'lost' && <LostDialog lead={dialog.lead} onSave={fields => lost(dialog.lead, fields)} onClose={closeDialog} />}
    {dialog?.kind === 'remove' && <ConfirmModal isOpen onClose={closeDialog} onConfirm={() => erase(dialog.lead)} title={`Excluir ${dialog.lead.name}?`} message="O cadastro e o histórico são apagados de vez. Para só encerrar o atendimento, use Desistiu." confirmText="Excluir de vez" confirmColor="red" />}
    <DiscardPrompt asking={layers.asking} message={dialog ? 'O contato ainda não foi salvo.' : undefined} />
  </div>;
}
