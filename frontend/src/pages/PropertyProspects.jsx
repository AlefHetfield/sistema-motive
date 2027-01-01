import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, ChevronLeft, ChevronRight, FilePenLine, MapPin, Phone, Plus, Search, Star, Trash2, UserRound, X } from 'lucide-react';
import { toast } from 'sonner';
import FancySelect from '../components/FancySelect';
import Button from '../components/ui/Button';
import { controlClass } from '../components/ui/styles';
import ProspectModal from '../components/prospects/ProspectModal';
import DeleteProspectDialog from '../components/prospects/DeleteProspectDialog';
import { useAuth } from '../context/AuthContext';
import { formatProspectPostalCode, prospectAddress, prospectPhone, prospectStages } from '../components/prospects/prospectFields';
import useProspectDialog from '../components/prospects/useProspectDialog';
import { prospectApi, prospectPhotoUrl } from '../services/prospectApi';
import { loadView, savedChoice, savedText, saveView } from '../utils/savedView';

const initial = { items: [], total: 0, page: 1, pageSize: 24, cities: [], summary: {} };
const shortDate = value => new Date(value).toLocaleDateString('pt-BR');
const filterLabels = { SEARCHING: 'A localizar', CONTACT_FOUND: 'Localizados', IN_CONTACT: 'Em contato', CAPTURED: 'Arquivadas', DISCARDED: 'Descartadas' };

const VIEW_KEY = 'motive-prospects-list';
const cleanView = saved => ({
  query: savedText(saved.query), stage: savedChoice(saved.stage, ['active', 'all', ...prospectStages.map(item => item.value)], 'active'), city: savedText(saved.city),
  page: Number.isInteger(saved.page) && saved.page > 0 ? saved.page : 1, favoritesOnly: saved.favoritesOnly === true,
});

function PhotoPreview({ item, onClose }) {
  const id = useId(), ref = useRef(null);
  useProspectDialog(ref, onClose, false, id);
  return createPortal(<div className="mobile-safe-overlay fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-3 sm:p-6">
    <section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"><header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 p-4"><div className="min-w-0"><h2 tabIndex={-1} id={id} className="font-wide text-base font-semibold text-slate-900">Foto da captação</h2><p className="mt-1 break-words text-xs leading-5 text-slate-500">{prospectAddress(item)}</p></div><Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar foto"><X size={20} /></Button></header><div className="min-h-0 overflow-auto bg-slate-50 p-3"><img src={prospectPhotoUrl(item)} alt={`Fachada de ${item.street}, ${item.number}`} className="mx-auto max-h-[70dvh] max-w-full rounded-xl object-contain" /></div></section>
  </div>, document.body);
}

function ProspectCard({ item, onEdit, onPreview, onDelete, canDelete, onFavorite, favoritePending }) {
  const stage = prospectStages.find(option => option.value === item.stage) || prospectStages[0];
  return <article className="flex min-w-0 flex-col rounded-2xl bg-white p-4">
    <div className="flex gap-3">
      {item.hasPhoto ? <button type="button" onClick={() => onPreview(item)} aria-label={`Ampliar foto de ${item.street}, ${item.number}`} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Camera className="absolute inset-0 m-auto text-slate-400" size={24} aria-hidden="true" /><img src={prospectPhotoUrl(item)} alt="" loading="lazy" className="relative h-full w-full object-cover" /></button> : <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-lg bg-slate-100 text-slate-500"><Camera size={22} aria-hidden="true" /><span className="text-xs">Sem foto</span></div>}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-1">
          <span className={`inline-flex max-w-full items-center rounded px-2 py-0.5 text-xs font-semibold ${stage.color}`}>{stage.label}</span>
          <Button size="icon" variant="ghost"
            className={`-mr-1 -mt-1 !h-9 !w-9 ${item.isFavorite ? '!text-primary' : ''}`}
            aria-label={`Favorito: ${item.street}, ${item.number}`} aria-pressed={Boolean(item.isFavorite)}
            title={item.isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
            disabled={favoritePending} onClick={() => onFavorite(item)}>
            <Star size={17} fill={item.isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
          </Button>
        </div>
        <button type="button" onClick={() => onEdit(item)} className="block w-full break-words text-left text-[15px] font-semibold leading-5 text-slate-900 hover:text-primary hover:underline">{item.street}, {item.number}</button>
        <p className="mt-1 break-words text-xs leading-5 text-slate-600">{[item.complement, item.neighborhood, `${item.city} / ${item.state}`, item.postalCode && `CEP ${formatProspectPostalCode(item.postalCode)}`].filter(Boolean).join(' · ')}</p>
        <p className={`mt-1 text-xs ${item.registration ? 'font-semibold text-slate-800' : 'text-slate-500'}`}>{item.registration ? `Matrícula ${item.registration}` : 'Matrícula a pesquisar'}</p>
      </div>
    </div>
    <div className="mt-4 flex min-h-11 items-center justify-between gap-2 border-t border-slate-100 pt-3">
      <div className="min-w-0"><p className="flex items-center gap-1.5 truncate text-xs font-semibold text-slate-700"><UserRound size={13} className="shrink-0" aria-hidden="true" />{item.ownerName || 'Proprietário a localizar'}</p>{item.ownerPhone && <a href={`tel:${item.ownerPhone}`} className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-primary"><Phone size={12} aria-hidden="true" />{prospectPhone(item.ownerPhone)}</a>}</div>
      {!item.ownerPhone && <Button size="sm" variant="primarySoft" onClick={() => onEdit(item, true)} >Registrar contato</Button>}
    </div>
    {item.notes && <p title={item.notes} className="mt-2 line-clamp-2 break-words text-xs leading-5 text-slate-600">{item.notes}</p>}
    <footer className="mt-auto flex items-center justify-between gap-2 pt-3"><span className="min-w-0 truncate text-xs text-slate-500" title={`${item.createdByName} · ${shortDate(item.createdAt)}`}>{shortDate(item.createdAt)} · {item.createdByName}</span><div className="flex shrink-0 items-center gap-1"><Button size="sm" variant="ghost" onClick={() => onEdit(item)} aria-label={`Editar captação ${item.street}, ${item.number}`}><FilePenLine size={14} />Editar</Button>{canDelete && <Button size="icon" variant="ghost" className="!h-9 !w-9 hover:!bg-red-50 hover:!text-red-700" onClick={() => onDelete(item)} title="Excluir captação" aria-label={`Excluir captação ${item.street}, ${item.number}`}><Trash2 size={16} aria-hidden="true" /></Button>}</div></footer>
  </article>;
}

/** `layers` (useLayers), com as janelas { kind: 'prospect', item, focusContact }, { kind: 'prospect-photo', item } e { kind: 'prospect-delete', item }. */
export default function PropertyProspects({ active = true, layers, toolbarTarget }) {
  const { dialog, openDialog, closeDialog } = layers;
  const { user } = useAuth();
  // A tela volta como a pessoa a deixou.
  const [start] = useState(() => loadView(sessionStorage, VIEW_KEY, user?.id, cleanView));
  const [query, setQuery] = useState(start.query), [search, setSearch] = useState(start.query.trim());
  const [stage, setStage] = useState(start.stage), [city, setCity] = useState(start.city), [page, setPage] = useState(start.page);
  const [response, setResponse] = useState(initial), [request, setRequest] = useState({ key: null, error: '' });
  const [revision, setRevision] = useState(0);
  const [favoritesOnly, setFavoritesOnly] = useState(start.favoritesOnly);
  useEffect(() => saveView(sessionStorage, VIEW_KEY, user?.id, { query, stage, city, page, favoritesOnly }), [user?.id, query, stage, city, page, favoritesOnly]);
  const [favoritePending, setFavoritePending] = useState(() => new Set());
  const [favoriteRevision, setFavoriteRevision] = useState(0);
  const requestKey = JSON.stringify([search, stage, city, page, revision, favoritesOnly]);
  const loading = request.key !== requestKey;
  const error = loading ? '' : request.error;
  useEffect(() => {
    if (query.trim() === search) return undefined;
    const timer = setTimeout(() => { setSearch(query.trim()); setPage(1); }, 250);
    return () => clearTimeout(timer);
  }, [query, search]);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ q: search, stage, city, page: String(page) });
    if (favoritesOnly) params.set('favorites', '1');
    prospectApi(`?${params}`, { signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return;
      if (page > 1 && !data.items.length) { setPage(Math.max(1, Math.ceil(data.total / data.pageSize))); return; }
      setResponse(data);
      setRequest({ key: requestKey, error: '' });
    }).catch(reason => { if (!controller.signal.aborted) setRequest({ key: requestKey, error: reason.message }); });
    return () => controller.abort();
  }, [active, search, stage, city, page, favoritesOnly, favoriteRevision, requestKey]);
  const edit = (item, focusContact = false) => openDialog({ kind: 'prospect', item, focusContact });
  const add = () => edit(null);
  const save = item => {
    const justArchived = item.stage === 'CAPTURED' && dialog?.item?.stage !== 'CAPTURED';
    closeDialog();
    setRevision(value => value + 1);
    toast.success(justArchived ? 'Captação arquivada. Consulte em Arquivadas.' : 'Captação salva.');
  };
  const toggleFavorite = async item => {
    if (favoritePending.has(item.id)) return;
    setFavoritePending(current => new Set(current).add(item.id));
    try {
      const { isFavorite } = await prospectApi(`/${item.id}/favorite`, {
        method: 'PATCH', body: { isFavorite: !item.isFavorite },
      });
      setResponse(current => ({
        ...current,
        items: current.items.map(entry => entry.id === item.id ? { ...entry, isFavorite } : entry),
      }));
      setFavoriteRevision(value => value + 1);
    } catch (reason) {
      toast.error(reason.message || 'Não foi possível salvar o favorito.');
    } finally {
      setFavoritePending(current => {
        const next = new Set(current);
        next.delete(item.id);
        return next;
      });
    }
  };
  const openStage = value => { setStage(value); setPage(1); };
  const pages = Math.max(1, Math.ceil(response.total / response.pageSize));
  return <div className="mx-auto w-full max-w-[1600px] space-y-4 px-3 pb-6 pt-3 lg:px-7 lg:pb-7 lg:pt-4 compact:px-4">
    {active && toolbarTarget && createPortal(<Button variant="band" onClick={add}><Plus size={17} aria-hidden="true" />Nova captação</Button>, toolbarTarget)}
    <div aria-label="Panorama das captações" role="group" className="flex flex-wrap items-center gap-x-1 gap-y-1 lg:-ml-3 lg:gap-x-2">
      {[['SEARCHING', 'Buscando proprietário'], ['CONTACT_FOUND', 'Contatos localizados'], ['CAPTURED', 'Arquivadas']].map(([value, label]) => <button key={value} type="button" onClick={() => openStage(stage === value ? 'active' : value)} aria-label={`${response.summary[value] || 0} ${label}`} aria-pressed={stage === value}
        className={`flex min-h-11 items-baseline gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 lg:px-3 ${stage === value ? 'bg-primary/10 text-primary' : 'text-slate-700 hover:bg-primary/5'}`}>
        <strong className="font-display text-xl font-semibold leading-7 tabular-nums">{response.summary[value] || 0}</strong><span className="sm:hidden">{filterLabels[value]}</span><span className="hidden sm:inline">{label}</span>
      </button>)}
    </div>
    <section aria-label="Filtros de captação" className="flex flex-col gap-2 md:flex-row md:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <label className="relative min-w-0 flex-1"><span className="sr-only">Pesquisar captações</span><Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input className={`${controlClass} !pl-10`} value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar endereço, CEP, matrícula ou proprietário…" maxLength={200} /></label>
        <Button size="touch" className={toolbarTarget ? 'lg:hidden' : ''} onClick={add} aria-label="Nova captação" title="Nova captação"><Plus size={20} aria-hidden="true" /></Button>
      </div>
      <div className="grid grid-cols-2 gap-2 md:flex">
        <FancySelect className="min-w-0 md:w-44" ariaLabel="Etapa das captações" value={stage} onChange={openStage} options={[{ value: 'active', label: 'Ativas' }, ...prospectStages.map(option => ({ value: option.value, label: filterLabels[option.value] })), { value: 'all', label: 'Todas as etapas' }]} />
        <FancySelect className="min-w-0 md:w-44" ariaLabel="Cidade das captações" value={city} onChange={value => { setCity(value); setPage(1); }} options={[{ value: '', label: 'Todas as cidades' }, ...response.cities.map(value => ({ value, label: value }))]} />
        <button type="button" aria-pressed={favoritesOnly} onClick={() => { setFavoritesOnly(value => !value); setPage(1); }}
          className={`col-span-2 flex h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${favoritesOnly ? 'border-primary bg-primary/10 text-primary' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}>
          <Star size={16} fill={favoritesOnly ? 'currentColor' : 'none'} aria-hidden="true" />Favoritas
        </button>
      </div>
    </section>
    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><p>{error}</p><Button size="sm" variant="secondary" onClick={() => setRevision(value => value + 1)}>Tentar novamente</Button></div>}
    <section aria-label="Lista de captações" aria-busy={loading}>
      {loading ? <p role="status" className="py-12 text-center text-sm text-slate-500">Carregando captações…</p> : !error && response.items.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {response.items.map(item => <ProspectCard key={item.id} item={item} onEdit={edit} onPreview={shown => openDialog({ kind: 'prospect-photo', item: shown })}
            onDelete={target => openDialog({ kind: 'prospect-delete', item: target })} canDelete={user?.role === 'ADM' || (user?.id != null && item.createdById === user.id)}
            onFavorite={toggleFavorite} favoritePending={favoritePending.has(item.id)} />)}
        </div>
      ) : !error && (
        <div className="rounded-2xl bg-white px-5 py-12 text-center">
          {favoritesOnly ? <Star size={30} className="mx-auto text-primary" /> : <MapPin size={30} className="mx-auto text-primary" />}
          <h3 className="mt-3 text-base font-semibold text-slate-900">{favoritesOnly ? 'Nenhuma favorita nesta seleção' : stage === 'CAPTURED' && !search && !city ? 'Nenhuma captação arquivada' : search || city || stage !== 'active' ? 'Nenhuma captação com esses filtros' : 'Uma fachada pode ser sua próxima captação'}</h3>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-600">
            {favoritesOnly ? 'Use a estrela nos cartões para guardar as captações mais interessantes.' : stage === 'CAPTURED' && !search && !city ? 'As fichas marcadas como Captado aparecem aqui.' : search || city || stage !== 'active' ? 'Ajuste a busca ou a etapa para encontrar o registro.' : 'Cadastre o endereço e uma foto. Depois, complete a matrícula e o contato do proprietário.'}
          </p>
          {!favoritesOnly && !search && !city && stage === 'active' && <Button variant="primarySoft" className="mt-5" onClick={add}><Plus size={16} />Registrar primeira captação</Button>}
        </div>
      )}
    </section>
    {!loading && !error && response.total > 0 && <footer className="flex items-center justify-between gap-3 text-xs text-slate-500"><span>{response.total} registro(s) · Página {page} de {pages}</span><div className="flex gap-2"><Button size="icon" variant="secondary" aria-label="Captações anteriores" disabled={page <= 1} onClick={() => setPage(value => value - 1)}><ChevronLeft size={17} /></Button><Button size="icon" variant="secondary" aria-label="Próximas captações" disabled={page >= pages} onClick={() => setPage(value => value + 1)}><ChevronRight size={17} /></Button></div></footer>}
    {active && dialog?.kind === 'prospect' && <ProspectModal key={dialog.item?.id || 'new'} item={dialog.item} focusContact={dialog.focusContact} onClose={closeDialog} onSaved={save} onUnsaved={layers.setUnsaved} />}
    {active && dialog?.kind === 'prospect-photo' && <PhotoPreview item={dialog.item} onClose={closeDialog} />}
    {active && dialog?.kind === 'prospect-delete' && <DeleteProspectDialog item={dialog.item} onClose={closeDialog} onDeleted={() => { closeDialog(); setRevision(value => value + 1); toast.success('Captação excluída.'); }} />}
  </div>;
}
