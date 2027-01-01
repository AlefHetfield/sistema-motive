import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Archive, ChevronLeft, ChevronRight, Eye, FilePenLine, HardHat, Plus, RefreshCw, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import Button from '../components/ui/Button';
import { EmptyState, LoadingState } from '../components/ui/FeedbackState';
import FancySelect from '../components/FancySelect';
import SearchInput from '../components/SearchInput';
import ConfirmModal from '../components/ConfirmModal';
import PropertyDetailsModal from '../components/properties/PropertyDetailsModal';
import EngineeringModal from '../components/engineering/EngineeringModal';
import EngineeringSituation from '../components/engineering/EngineeringSituation';
import { engineeringMoney } from '../components/engineering/engineeringForm';
import { useAuth } from '../context/AuthContext';
import { engineeringApi } from '../services/engineeringApi';
import useEngineeringToday from '../hooks/useEngineeringToday';
import { EngineeringPropertyThumbnail } from '../components/engineering/EngineeringPropertyPreview';
import { appraisalShortfall, calculateEngineeringFinancing, getEngineeringEntry } from '../utils/engineeringEntry';
import { ENGINEERING_TABS } from '../utils/engineeringTabs';
import { loadView, savedChoice, savedText, saveView } from '../utils/savedView';

const emptyResponse = { items: [], total: 0, page: 1, pageSize: 20, cidades: [] };
const isEmpty = value => value === null || value === undefined || value === '';
const sameCity = (a, b) => a.toLocaleLowerCase('pt-BR') === b.toLocaleLowerCase('pt-BR');
const nameButtonClass = 'rounded text-left font-semibold leading-5 text-slate-900 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30';

// Avaliação, com o alerta que muda a negociação: abaixo do valor final, a entrada do comprador sobe.
function Appraisal({ item }) {
  if (isEmpty(item.valorAvaliado)) return <span className="text-xs text-slate-500">Sem avaliação</span>;
  const shortfall = appraisalShortfall(item);
  return <>
    <span className="whitespace-nowrap font-semibold text-slate-800">{engineeringMoney(item.valorAvaliado)}</span>
    <span className="mt-0.5 block text-xs leading-5 text-slate-500">Financia {engineeringMoney(calculateEngineeringFinancing(item.valorAvaliado))}</span>
    {shortfall && <span className="block text-xs font-semibold leading-5 text-amber-700">{engineeringMoney(shortfall)} abaixo do valor final</span>}
  </>;
}

function Entry({ item }) {
  const value = getEngineeringEntry(item);
  if (value === null) return <span className="text-xs text-slate-500">{isEmpty(item.valorAvaliado) ? 'Após a avaliação' : 'Falta o valor final'}</span>;
  return <>
    <strong className="whitespace-nowrap font-semibold text-primary">{engineeringMoney(value)}</strong>
    {!isEmpty(item.valorEntradaManual) && <span className="mt-0.5 block text-xs leading-5 text-slate-500">Informada à mão</span>}
  </>;
}

const placeOf = item => [item.cidade || 'Cidade não informada', item.matricula ? `matrícula ${item.matricula}` : 'sem matrícula'].join(', ');

function ArchiveAction({ item, onArchive, className }) {
  const Icon = item.archivedAt ? RotateCcw : Archive;
  const label = item.archivedAt ? 'Restaurar engenharia' : 'Arquivar engenharia';
  return <Button variant="ghost" size="icon" className={className} title={label}
    aria-label={`${label} ${item.imovel}`} onClick={() => onArchive(item)}>
    <Icon size={16} aria-hidden="true" />
  </Button>;
}

function RowActions({ item, onEdit, onArchive, onPreview, className = '!h-8 !w-8 !rounded-lg' }) {
  return <div className="flex shrink-0 items-center justify-end">
    {item.propertyId && <Button variant="ghost" size="icon" className={className} title="Ver dados do imóvel vinculado" aria-label={`Ver dados do imóvel ${item.imovel}`} onClick={() => onPreview(item.propertyId)}><Eye size={16} aria-hidden="true" /></Button>}
    <Button variant="ghost" size="icon" className={className} title="Editar engenharia" aria-label={`Editar engenharia ${item.imovel}`} onClick={() => onEdit(item)}><FilePenLine size={16} aria-hidden="true" /></Button>
    <ArchiveAction item={item} onArchive={onArchive} className={className} />
  </div>;
}

function EngineeringTableRow({ item, today, onEdit, onArchive, onPreview }) {
  return <tr className="align-top transition-colors hover:bg-slate-50/70">
    <td className="py-3 pl-4 pr-3">
      <div className="flex min-w-0 items-start gap-3">
        {item.property && <EngineeringPropertyThumbnail property={item.property} compact className="!h-11 !w-11 !rounded-lg" />}
        <div className="min-w-0 flex-1">
          <button type="button" title={item.imovel} onClick={() => onEdit(item)} className={`line-clamp-2 w-full break-words ${nameButtonClass}`}>{item.imovel}</button>
          <p title={placeOf(item)} className="mt-0.5 truncate text-xs leading-5 text-slate-500">{placeOf(item)}</p>
        </div>
      </div>
    </td>
    <td className="px-3 py-3"><EngineeringSituation item={item} today={today} /></td>
    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-700">{isEmpty(item.valorImovel) ? <span className="text-xs text-slate-500">Não informado</span> : engineeringMoney(item.valorImovel)}</td>
    <td className="break-words px-3 py-3 text-right tabular-nums"><Appraisal item={item} /></td>
    <td className="break-words px-3 py-3 text-right tabular-nums"><Entry item={item} /></td>
    <td className="py-2.5 pl-1 pr-2"><RowActions item={item} onEdit={onEdit} onArchive={onArchive} onPreview={onPreview} /></td>
  </tr>;
}

function EngineeringCard({ item, today, onEdit, onArchive, onPreview }) {
  return <article className="flex min-w-0 flex-col rounded-2xl bg-white p-4">
    <div className="flex items-start gap-3">
      {item.property && <EngineeringPropertyThumbnail property={item.property} compact className="!h-11 !w-11 !rounded-lg" />}
      <div className="min-w-0 flex-1">
        <button type="button" onClick={() => onEdit(item)} className={`break-words text-sm ${nameButtonClass}`}>{item.imovel}</button>
        <p className="mt-0.5 break-words text-xs leading-5 text-slate-500">{placeOf(item)}</p>
      </div>
    </div>
    <div className="mt-3"><EngineeringSituation item={item} today={today} /></div>
    <dl className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-sm tabular-nums [&>div]:flex [&>div]:items-baseline [&>div]:justify-between [&>div]:gap-4 [&_dd]:min-w-0 [&_dd]:break-words [&_dd]:text-right">
      <div><dt className="shrink-0 text-xs text-slate-500">Valor final</dt><dd className="text-slate-700">{isEmpty(item.valorImovel) ? <span className="text-xs text-slate-500">Não informado</span> : engineeringMoney(item.valorImovel)}</dd></div>
      <div><dt className="shrink-0 text-xs text-slate-500">Avaliação</dt><dd><Appraisal item={item} /></dd></div>
      <div><dt className="shrink-0 text-xs text-slate-500">Entrada</dt><dd><Entry item={item} /></dd></div>
    </dl>
    {item.descricao && <p className="mt-3 line-clamp-2 break-words text-xs leading-5 text-slate-500">{item.descricao}</p>}
    <footer className="-mb-2 -mr-2 mt-auto pt-1"><RowActions item={item} onEdit={onEdit} onArchive={onArchive} onPreview={onPreview} className="!h-11 !w-11" /></footer>
  </article>;
}

const DEFAULT_ORDER = 'urgentes';
const orderOptions = [{ value: 'urgentes', label: 'Mais urgentes' }, { value: 'recentes', label: 'Pedidos mais novos' }, { value: 'antigos', label: 'Pedidos mais antigos' }];
const VIEW_KEY = 'motive-engineerings-list';
const cleanView = saved => ({
  query: savedText(saved.query), city: savedText(saved.city), tab: savedChoice(saved.tab, ENGINEERING_TABS.map(item => item.key), 'all'),
  order: savedChoice(saved.order, orderOptions.map(item => item.value), DEFAULT_ORDER), page: Number.isInteger(saved.page) && saved.page > 0 ? saved.page : 1,
});
const emptyTexts = {
  all: ['Comece pelos seus imóveis exclusivos', 'Cadastre o imóvel, registre o pedido de engenharia e acompanhe o valor avaliado.'],
  pending: ['Nenhuma avaliação pendente', 'Os pedidos que ainda não têm valor avaliado aparecem aqui.'],
  appraised: ['Nenhuma engenharia avaliada', 'Ao preencher o valor avaliado, a engenharia aparece aqui.'],
  expiring: ['Nada vence nos próximos 30 dias', 'As engenharias valem por 180 dias a partir do pedido.'],
  expired: ['Nenhuma engenharia vencida', 'Os pedidos com mais de 180 dias aparecem aqui.'],
  archived: ['Nenhuma engenharia arquivada', 'As engenharias arquivadas ficam aqui para consulta e podem ser restauradas.'],
};

/** `layers` (useLayers), com as janelas { kind: 'engineering', item, property }, { kind: 'engineering-archive', item } e { kind: 'engineering-property', propertyId }. */
export default function Engineerings({ active = true, layers, onChanged, toolbarTarget }) {
  const { dialog, params: searchParams, openDialog, closeDialog, swapDialog, replace } = layers;
  const { user } = useAuth();
  // A tela volta como a pessoa a deixou.
  const [start] = useState(() => loadView(sessionStorage, VIEW_KEY, user?.id, cleanView));
  const [query, setQuery] = useState(start.query);
  const [search, setSearch] = useState(start.query.trim());
  const [city, setCity] = useState(start.city);
  const [tab, setTab] = useState(start.tab);
  const tabsRef = useRef(null);
  const today = useEngineeringToday();
  const [order, setOrder] = useState(start.order);
  const [page, setPage] = useState(start.page);
  useEffect(() => saveView(sessionStorage, VIEW_KEY, user?.id, { query, city, tab, order, page }), [user?.id, query, city, tab, order, page]);
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState(emptyResponse);
  const [request, setRequest] = useState({ key: null, error: '' });
  const requestedEngineering = searchParams.get('engineering');
  const requestedProperty = searchParams.get('newProperty');
  const requestKey = JSON.stringify([search, city, tab, order, page, revision, today]);
  const loading = request.key !== requestKey;
  const error = loading ? '' : request.error;
  useEffect(() => {
    if (query.trim() === search) return;
    const timer = setTimeout(() => { setSearch(query.trim()); setPage(1); }, 250);
    return () => clearTimeout(timer);
  }, [query, search]);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), pageSize: '20', ...ENGINEERING_TABS.find(item => item.key === tab).filters });
    // Um servidor que ainda não conhece "ordem" usa o pedido mais antigo primeiro, o mais próximo de "urgentes".
    params.set('sort', order === 'recentes' ? 'recentes' : 'antigos');
    if (order === 'urgentes') params.set('ordem', 'urgentes');
    if (search) params.set('q', search);
    if (city) params.set('cidade', city);
    engineeringApi(`?${params}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) {
        const lastPage = Math.max(1, Math.ceil(data.total / (data.pageSize || 20)));
        if (page > lastPage) { setPage(lastPage); return; }
        setResponse(data); setRequest({ key: requestKey, error: '' });
      } })
      .catch(reason => { if (!controller.signal.aborted) setRequest({ key: requestKey, error: reason.message }); });
    return () => controller.abort();
  }, [active, search, city, tab, order, page, revision, requestKey]);
  useEffect(() => {
    // Em telas estreitas as abas rolam: a escolhida precisa ficar à vista.
    tabsRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [tab]);

  useEffect(() => {
    if (!active || (!requestedEngineering && !requestedProperty)) return;
    const controller = new AbortController();
    // O pedido sai do endereço e a engenharia fica no lugar dele: voltar leva a quem pediu.
    const used = { engineering: null, newProperty: null };
    const openRequestedRecord = async () => {
      try {
        const id = requestedEngineering || requestedProperty;
        if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) > 2147483647) {
          throw new Error('Identificador inválido.');
        }
        if (requestedEngineering) {
          const item = await engineeringApi(`/${id}`, { signal: controller.signal });
          if (!controller.signal.aborted) {
            setTab(item.archivedAt ? 'archived' : 'all');
            setPage(1);
            swapDialog({ kind: 'engineering', item }, used);
          }
        } else {
          const properties = await engineeringApi(`/properties?id=${id}`, { signal: controller.signal });
          if (!properties.length) throw new Error('O imóvel vinculado não foi encontrado.');
          if (!controller.signal.aborted) swapDialog({ kind: 'engineering', item: null, property: properties[0] }, used);
        }
      } catch (reason) {
        if (!controller.signal.aborted) { toast.error(reason.message); replace(used); }
      }
    };
    openRequestedRecord();
    return () => controller.abort();
  }, [active, requestedEngineering, requestedProperty, replace, swapDialog]);

  const items = response.items || [];
  const counts = response.tabs;
  const hasFilters = Boolean(search || city);
  const pages = Math.max(1, Math.ceil(response.total / (response.pageSize || 20)));
  const firstLoad = loading && request.key === null;
  const clearFilters = () => { setQuery(''); setSearch(''); setCity(''); setPage(1); };
  const changeFilter = setter => value => { setter(value); setPage(1); };
  const openTab = changeFilter(setTab);
  const cities = [...(response.cidades || [])];
  if (city && !cities.some(name => sameCity(name, city))) cities.push(city);
  const create = () => openDialog({ kind: 'engineering', item: null });
  const edit = item => openDialog({ kind: 'engineering', item });
  const saved = item => {
    const isNew = !dialog?.item;
    if (isNew) {
      toast.success('Engenharia cadastrada.', { description: item.imovel, action: { label: 'Abrir', onClick: () => edit(item) } });
      if (tab === 'archived') openTab('all');
    } else toast.success('Engenharia atualizada.');
    // A lista continua na mesma página e com os mesmos filtros.
    closeDialog(); setRevision(value => value + 1);
    onChanged?.();
    return item;
  };
  const archiveTarget = dialog?.kind === 'engineering-archive' ? dialog.item : null;
  const changeArchive = async () => {
    const archived = !archiveTarget.archivedAt;
    try {
      await engineeringApi(`/${archiveTarget.id}/archive`, { method: 'PATCH', body: { archived } });
      toast.success(archived ? 'Engenharia arquivada.' : 'Engenharia restaurada.');
      setRevision(value => value + 1);
      onChanged?.();
    } catch (reason) { toast.error(reason.message); }
  };
  const rowProps = { today, onEdit: edit, onArchive: item => openDialog({ kind: 'engineering-archive', item }), onPreview: propertyId => openDialog({ kind: 'engineering-property', propertyId }) };
  return <div className="mx-auto w-full max-w-[1600px] space-y-4 px-3 pb-4 pt-2 lg:px-7 lg:pb-7 lg:pt-3 compact:px-4">
    {active && toolbarTarget && createPortal(<div className="hidden lg:flex">
      <Button variant="band" onClick={create}><Plus size={17} aria-hidden="true" />Nova engenharia</Button>
    </div>, toolbarTarget)}

    <div ref={tabsRef} role="tablist" aria-label="Situação das engenharias" className="no-scrollbar -mx-3 flex gap-5 overflow-x-auto border-b border-slate-300 px-3 sm:gap-7 lg:mx-0 lg:px-0">
      {ENGINEERING_TABS.map(item => {
        const count = counts?.[item.key];
        const attention = item.key === 'expiring' && count > 0;
        return <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} onClick={() => openTab(item.key)}
          className={`min-h-11 shrink-0 whitespace-nowrap border-b-2 px-0.5 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${tab === item.key ? 'border-primary text-primary' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
          {item.label}{count > 0 && <span className={`tabular-nums ${attention ? 'font-semibold text-amber-700' : 'font-normal text-slate-600'}`}> {count}</span>}
        </button>;
      })}
    </div>

    <section aria-label="Pesquisar e filtrar engenharias" className="flex flex-col gap-2 md:flex-row md:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <SearchInput className="flex-1" id="engineering-search" label="Pesquisar engenharias" placeholder="Buscar imóvel ou matrícula" value={query} onChange={setQuery} onClear={() => { setQuery(''); setSearch(''); setPage(1); }} onSubmit={() => { setSearch(query.trim()); setPage(1); }} />
        <Button onClick={create} aria-label="Nova engenharia" title="Nova engenharia" className={`!h-11 !w-11 !px-0 ${toolbarTarget ? 'lg:hidden' : ''}`}><Plus size={20} aria-hidden="true" /></Button>
      </div>
      <div className="grid grid-cols-2 gap-2 md:flex">
        <FancySelect className="min-w-0 md:w-44" ariaLabel="Cidade" value={city} onChange={changeFilter(setCity)} options={[{ value: '', label: 'Todas as cidades' }, ...cities.map(name => ({ value: name, label: name }))]} />
        <FancySelect className="min-w-0 md:w-56" ariaLabel="Ordem da lista" value={order} onChange={changeFilter(setOrder)} options={orderOptions} />
      </div>
    </section>
    {hasFilters && <div className="flex items-center justify-between gap-3"><p className="text-xs text-slate-500" role="status">{loading ? 'Buscando…' : `${response.total} ${response.total === 1 ? 'resultado' : 'resultados'} em ${ENGINEERING_TABS.find(item => item.key === tab).label}`}</p><button type="button" onClick={clearFilters} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"><X size={14} aria-hidden="true" />Limpar filtros</button></div>}

    {error ? <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-5 py-7 text-center"><p className="text-sm text-red-700">{error}</p><Button variant="secondary" className="mt-4" onClick={() => setRevision(value => value + 1)}><RefreshCw size={15} aria-hidden="true" />Tentar novamente</Button></div> : firstLoad ? <LoadingState label="Carregando engenharias…" /> : <div aria-busy={loading} className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>{!items.length ? (
      <EmptyState
        icon={tab === 'archived' ? Archive : HardHat}
        title={hasFilters ? 'Nada encontrado nesta aba' : emptyTexts[tab][0]}
        description={hasFilters ? 'Os números nas abas mostram onde há resultados para esta busca.' : emptyTexts[tab][1]}
        action={hasFilters ? <Button variant="secondary" onClick={clearFilters}>Limpar filtros</Button> : tab === 'all' && (
          <Button onClick={create}><Plus size={16} aria-hidden="true" />Cadastrar engenharia</Button>
        )}
      />
    ) : <>
      <div className="hidden overflow-hidden rounded-2xl bg-white min-[1160px]:block">
        <table className="w-full table-fixed text-left text-sm">
          <caption className="sr-only">Engenharias de imóveis exclusivos</caption>
          <thead className="border-b border-slate-200 text-[13px] text-slate-600">
            <tr className="[&>th]:py-3 [&>th]:font-medium">
              <th scope="col" className="w-[27%] pl-4 pr-3">Imóvel</th>
              <th scope="col" className="w-[18%] px-3">Situação</th>
              <th scope="col" className="w-[13.5%] px-3 text-right">Valor final</th>
              <th scope="col" className="w-[16.5%] px-3 text-right">Avaliação</th>
              <th scope="col" className="px-3 text-right">Entrada</th>
              <th scope="col" className="w-[110px] px-2"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">{items.map(item => <EngineeringTableRow key={item.id} item={item} {...rowProps} />)}</tbody>
        </table>
      </div>
      <div className="grid gap-3 md:grid-cols-2 min-[1160px]:hidden">{items.map(item => <EngineeringCard key={item.id} item={item} {...rowProps} />)}</div>
      {pages > 1 && <nav aria-label="Paginação de engenharias" className="flex items-center justify-between gap-3"><p className="text-xs text-slate-500">{response.total} engenharias, página {page} de {pages}</p><div className="flex gap-2"><Button variant="secondary" size="icon" className="!h-11 !w-11" aria-label="Página anterior" disabled={page <= 1} onClick={() => setPage(value => value - 1)}><ChevronLeft size={18} /></Button><Button variant="secondary" size="icon" className="!h-11 !w-11" aria-label="Próxima página" disabled={page >= pages} onClick={() => setPage(value => value + 1)}><ChevronRight size={18} /></Button></div></nav>}
    </>}</div>}
    {active && (requestedEngineering || requestedProperty) && <p role="status" className="text-sm text-slate-500">Abrindo engenharia…</p>}
    {active && dialog?.kind === 'engineering' && <EngineeringModal key={dialog.item?.id || `new:${dialog.property?.id || ''}`} item={dialog.item} initialProperty={dialog.property} onClose={closeDialog} onSaved={saved} onUnsaved={layers.setUnsaved} onOpenExisting={item => swapDialog({ kind: 'engineering', item })} />}
    {active && dialog?.kind === 'engineering-property' && <PropertyDetailsModal propertyId={dialog.propertyId} onClose={closeDialog} />}
    <ConfirmModal isOpen={active && Boolean(archiveTarget)}
      title={archiveTarget?.archivedAt ? 'Restaurar engenharia?' : 'Arquivar engenharia?'}
      message={archiveTarget?.archivedAt
        ? `A engenharia de ${archiveTarget.imovel} voltará para a lista.`
        : `A engenharia de ${archiveTarget?.imovel || 'imóvel'} ficará na aba Arquivadas. O vínculo com o mapa será preservado.`}
      confirmText={archiveTarget?.archivedAt ? 'Restaurar engenharia' : 'Arquivar engenharia'}
      confirmColor={archiveTarget?.archivedAt ? 'green' : 'orange'}
      onClose={closeDialog} onConfirm={changeArchive} />
  </div>;
}
