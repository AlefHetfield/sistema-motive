import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { Archive, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Eye, FilePenLine, Filter, HardHat, MapPin, Plus, RefreshCw, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import Button from '../components/ui/Button';
import { EmptyState, LoadingState } from '../components/ui/FeedbackState';
import { formLabelClass } from '../components/ui/styles';
import FancySelect from '../components/FancySelect';
import SearchInput from '../components/SearchInput';
import ConfirmModal from '../components/ConfirmModal';
import PropertyDetailsModal from '../components/properties/PropertyDetailsModal';
import EngineeringModal from '../components/engineering/EngineeringModal';
import { engineeringDate, engineeringMoney } from '../components/engineering/engineeringForm';
import { engineeringApi } from '../services/engineeringApi';
import EngineeringValidity from '../components/engineering/EngineeringValidity';
import useEngineeringToday from '../hooks/useEngineeringToday';
import { EngineeringPropertyThumbnail } from '../components/engineering/EngineeringPropertyPreview';
import { calculateEngineeringFinancing, getEngineeringEntry } from '../utils/engineeringEntry';

const emptyResponse = { items: [], total: 0, page: 1, pageSize: 20, cidades: [], summary: { total: 0, pendentes: 0, avaliadas: 0 } };
const isAppraised = item => item.valorAvaliado !== null && item.valorAvaliado !== undefined && item.valorAvaliado !== '';

function Appraisal({ item }) {
  return isAppraised(item) ? <span className="font-semibold text-emerald-700">{engineeringMoney(item.valorAvaliado)}</span> : <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800"><Clock3 size={12} aria-hidden="true" />Aguardando avaliação</span>;
}

function EntryValue({ item, className = '' }) {
  const value = getEngineeringEntry(item);
  const financed = calculateEngineeringFinancing(item.valorAvaliado);
  const manual = item.valorEntradaManual !== null && item.valorEntradaManual !== undefined;
  return <div className={`rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 ${className}`}>
    <p className="text-[10px] font-bold uppercase tracking-wide text-primary">Valor de entrada</p>
    <strong className={`mt-1 block break-words leading-6 ${value == null ? 'text-xs font-medium text-slate-500' : 'text-lg font-bold text-primary'}`}>{value == null ? 'Aguardando valores' : engineeringMoney(value)}</strong>
    {financed !== null && <p className="mt-1 break-words text-[11px] leading-4 text-slate-600">Financiamento (80%): {engineeringMoney(financed)}</p>}
    <span className="mt-0.5 block text-[10px] text-slate-500">{manual ? 'Informado manualmente' : 'Cálculo automático'}</span>
  </div>;
}

function ArchiveAction({ item, onArchive, className }) {
  const Icon = item.archivedAt ? RotateCcw : Archive;
  const label = item.archivedAt ? 'Restaurar engenharia' : 'Arquivar engenharia';
  return <Button variant="ghost" size="icon" className={className} title={label}
    aria-label={`${label} ${item.imovel}`} onClick={() => onArchive(item)}>
    <Icon size={16} aria-hidden="true" />
  </Button>;
}

function RowActions({ item, onEdit, onArchive, onPreview }) {
  const sizeClass = '!h-8 !w-8 !rounded-lg';
  return <div className="flex shrink-0 items-center justify-end">
    {item.propertyId && <Button variant="ghost" size="icon" className={sizeClass} title="Ver dados do imóvel vinculado" aria-label={`Ver dados do imóvel ${item.imovel}`} onClick={() => onPreview(item.propertyId)}><Eye size={16} aria-hidden="true" /></Button>}
    <Button variant="ghost" size="icon" className={sizeClass} title="Editar engenharia" aria-label={`Editar engenharia ${item.imovel}`} onClick={() => onEdit(item)}><FilePenLine size={16} aria-hidden="true" /></Button>
    <ArchiveAction item={item} onArchive={onArchive} className={sizeClass} />
  </div>;
}

function EngineeringTableRow({ item, today, onEdit, onArchive, onPreview }) {
  const entry = getEngineeringEntry(item);
  const financed = calculateEngineeringFinancing(item.valorAvaliado);
  const manual = item.valorEntradaManual !== null && item.valorEntradaManual !== undefined;
  const details = [item.cidade || 'Cidade não informada', item.matricula ? `Mat. ${item.matricula}` : 'Sem matrícula', item.property?.code || (item.propertyId ? 'Vinculado ao mapa' : '')].filter(Boolean).join(' · ');

  return <tr className="align-middle transition hover:bg-slate-50/70">
    <td className="px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        {item.property && <EngineeringPropertyThumbnail property={item.property} compact className="!h-12 !w-12 !rounded-lg" />}
        <div className="min-w-0 flex-1">
          <button type="button" title={item.imovel} onClick={() => onEdit(item)} className="block w-full truncate rounded text-left font-semibold leading-5 text-slate-800 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">{item.imovel}</button>
          <p title={details} className="mt-1 truncate text-xs leading-5 text-slate-500">{details}</p>
        </div>
      </div>
    </td>
    <td className="whitespace-nowrap px-3 py-3 text-xs tabular-nums text-slate-600">{engineeringDate(item.dataPedido)}</td>
    <td className="px-3 py-3"><EngineeringValidity date={item.dataPedido} today={today} /></td>
    <td className="break-words px-3 py-3 text-[13px] font-medium tabular-nums text-slate-700">{engineeringMoney(item.valorImovel)}</td>
    <td className="px-3 py-3 text-[13px] tabular-nums">
      <Appraisal item={item} />
      {financed !== null && <p className="mt-1 break-words text-[11px] leading-4 text-slate-500">Financia {engineeringMoney(financed)}</p>}
    </td>
    <td className="px-3 py-3 tabular-nums">
      <strong title={entry === null ? undefined : engineeringMoney(entry)} className={`block break-words leading-6 ${entry === null ? 'text-xs font-medium text-slate-500' : 'text-base font-bold text-primary 2xl:text-lg'}`}>{entry === null ? 'Aguardando valores' : engineeringMoney(entry)}</strong>
      {manual && <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">Manual</span>}
    </td>
    <td className="px-2 py-3"><RowActions item={item} onEdit={onEdit} onArchive={onArchive} onPreview={onPreview} /></td>
  </tr>;
}

const appraisalOptions = [{ value: '', label: 'Todas as avaliações' }, { value: 'pendente', label: 'Aguardando avaliação' }, { value: 'avaliada', label: 'Avaliadas' }];
const validityOptions = [{ value: '', label: 'Todas as validades' }, { value: 'validas', label: 'Válidas' }, { value: 'proximas', label: 'Próximas do vencimento' }, { value: 'vencidas', label: 'Vencidas' }];
const sortOptions = [{ value: 'recentes', label: 'Mais recentes' }, { value: 'antigos', label: 'Mais antigas' }];

export default function Engineerings({ active = true, onChanged, toolbarTarget }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [appraisal, setAppraisal] = useState('');
  const [validity, setValidity] = useState('');
  const today = useEngineeringToday();
  const [sort, setSort] = useState('recentes');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [archivedView, setArchivedView] = useState(false);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState(emptyResponse);
  const [request, setRequest] = useState({ key: null, error: '' });
  const [editor, setEditor] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [preview, setPreview] = useState(null);
  const requestedEngineering = searchParams.get('engineering');
  const requestedProperty = searchParams.get('newProperty');
  const requestKey = JSON.stringify([search, city, appraisal, validity, sort, archivedView, page, revision, today]);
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
    const params = new URLSearchParams({ page: String(page), pageSize: '20', sort });
    if (search) params.set('q', search);
    if (city) params.set('cidade', city);
    if (appraisal) params.set('avaliacao', appraisal);
    if (validity) params.set('validade', validity);
    if (archivedView) params.set('situacao', 'arquivadas');
    engineeringApi(`?${params}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) {
        const lastPage = Math.max(1, Math.ceil(data.total / (data.pageSize || 20)));
        if (page > lastPage) setPage(lastPage);
        setResponse(data); setRequest({ key: requestKey, error: '' });
      } })
      .catch(reason => { if (!controller.signal.aborted) setRequest({ key: requestKey, error: reason.message }); });
    return () => controller.abort();
  }, [active, search, city, appraisal, validity, sort, archivedView, page, revision, requestKey]);

  useEffect(() => {
    if (!active || (!requestedEngineering && !requestedProperty)) return;
    const controller = new AbortController();
    const openRequestedRecord = async () => {
      try {
        const id = requestedEngineering || requestedProperty;
        if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) > 2147483647) {
          throw new Error('Identificador inválido.');
        }
        if (requestedEngineering) {
          const item = await engineeringApi(`/${id}`, { signal: controller.signal });
          if (!controller.signal.aborted) {
            setArchivedView(Boolean(item.archivedAt));
            setPage(1);
            setEditor({ item });
          }
        } else {
          const properties = await engineeringApi(`/properties?id=${id}`, { signal: controller.signal });
          if (!properties.length) throw new Error('O imóvel vinculado não foi encontrado.');
          if (!controller.signal.aborted) setEditor({ item: null, property: properties[0] });
        }
      } catch (reason) {
        if (!controller.signal.aborted) toast.error(reason.message);
      } finally {
        if (!controller.signal.aborted) setSearchParams(current => {
          const params = new URLSearchParams(current);
          if (params.get('engineering') === requestedEngineering) params.delete('engineering');
          if (params.get('newProperty') === requestedProperty) params.delete('newProperty');
          return params;
        }, { replace: true });
      }
    };
    openRequestedRecord();
    return () => controller.abort();
  }, [active, requestedEngineering, requestedProperty, setSearchParams]);

  const items = response.items || [];
  const summary = response.summary || emptyResponse.summary;
  const hasFilters = Boolean(search || city || appraisal || validity || sort !== 'recentes');
  const filterCount = Number(Boolean(city)) + Number(Boolean(appraisal)) + Number(Boolean(validity)) + Number(sort !== 'recentes');
  const pages = Math.max(1, Math.ceil(response.total / (response.pageSize || 20)));
  const clearFilters = () => { setQuery(''); setSearch(''); setCity(''); setAppraisal(''); setValidity(''); setSort('recentes'); setPage(1); };
  const changeFilter = setter => value => { setter(value); setPage(1); };
  const edit = item => setEditor({ item });
  const saved = item => {
    toast.success(editor?.item ? 'Engenharia atualizada.' : 'Engenharia cadastrada.');
    if (!editor?.item) setArchivedView(false);
    setEditor(null); setPage(1); setRevision(value => value + 1);
    onChanged?.();
    // The list stays governed by the current filters after a save.
    return item;
  };
  const changeArchive = async () => {
    const archived = !archiveTarget.archivedAt;
    try {
      await engineeringApi(`/${archiveTarget.id}/archive`, { method: 'PATCH', body: { archived } });
      toast.success(archived ? 'Engenharia arquivada.' : 'Engenharia restaurada.');
      setRevision(value => value + 1);
      onChanged?.();
    } catch (reason) { toast.error(reason.message); }
  };
  return <div className="mx-auto w-full max-w-[1600px] space-y-5 p-4 lg:p-7">
    {active && toolbarTarget && createPortal(<div className="hidden lg:flex">
      <Button onClick={() => setEditor({ item: null })}><Plus size={17} aria-hidden="true" />Nova engenharia</Button>
    </div>, toolbarTarget)}
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
      <div><h2 className="text-xl font-bold text-slate-900">Imóveis exclusivos</h2><p className="mt-1 text-sm text-slate-500">Acompanhe os pedidos de engenharia e os valores de avaliação.</p></div>
      <Button onClick={() => setEditor({ item: null })} className={`w-full sm:w-auto ${toolbarTarget ? 'lg:hidden' : ''}`}><Plus size={17} aria-hidden="true" />Nova engenharia</Button>
    </div>

    <section aria-label="Resumo das engenharias" className="grid grid-cols-3 gap-2 sm:gap-4">
      {[{ label: archivedView ? 'Arquivadas' : 'Ativas', value: summary.total, icon: archivedView ? Archive : HardHat, color: 'bg-primary/10 text-primary' }, { label: 'Aguardando avaliação', value: summary.pendentes, icon: Clock3, color: 'bg-amber-50 text-amber-700' }, { label: 'Avaliadas', value: summary.avaliadas, icon: CheckCircle2, color: 'bg-emerald-50 text-emerald-700' }].map(metric => {
        const Icon = metric.icon;
        return <div key={metric.label} className="rounded-2xl border border-slate-200 bg-white p-3 sm:flex sm:items-center sm:gap-3 sm:p-4"><span className={`mb-2 flex h-8 w-8 items-center justify-center rounded-lg sm:mb-0 sm:h-10 sm:w-10 ${metric.color}`}><Icon size={18} aria-hidden="true" /></span><div><p className="text-xl font-bold leading-none text-slate-900 sm:text-2xl">{loading && !summary.total ? '—' : metric.value}</p><p className="mt-1.5 text-[11px] leading-4 text-slate-500 sm:text-xs">{metric.label}</p></div></div>;
      })}
    </section>

    <section aria-label="Pesquisar e filtrar engenharias" className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
      <div role="group" aria-label="Situação das engenharias" className="mb-3 inline-flex gap-1 rounded-xl bg-slate-100 p-1">
        <Button size="sm" variant={archivedView ? 'ghost' : 'secondary'} aria-pressed={!archivedView}
          onClick={() => { setArchivedView(false); setPage(1); }}>Ativas</Button>
        <Button size="sm" variant={archivedView ? 'secondary' : 'ghost'} aria-pressed={archivedView}
          onClick={() => { setArchivedView(true); setPage(1); }}><Archive size={15} aria-hidden="true" />Arquivadas</Button>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(180px,1fr)_180px_180px_220px_140px]">
        <div className="flex items-end gap-2 md:contents"><div className="min-w-0 flex-1"><label htmlFor="engineering-search" className={formLabelClass}>Pesquisar</label><SearchInput id="engineering-search" label="Pesquisar engenharias" placeholder="Buscar imóvel…" value={query} onChange={setQuery} onClear={() => { setQuery(''); setSearch(''); setPage(1); }} onSubmit={() => { setSearch(query.trim()); setPage(1); }} /></div><Button variant="secondary" className="h-11 px-3 md:hidden" aria-expanded={filtersOpen} aria-controls="engineering-filters" onClick={() => setFiltersOpen(value => !value)}><Filter size={16} aria-hidden="true" />Filtros{filterCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary/10 px-1 text-[10px] text-primary">{filterCount}</span>}</Button></div>
        <div id="engineering-filters" className={`${filtersOpen ? 'grid' : 'hidden'} gap-3 border-t border-slate-100 pt-3 md:contents`}>
        <div><label htmlFor="engineering-city" className={formLabelClass}>Cidade</label><FancySelect id="engineering-city" ariaLabel="Cidade" value={city} onChange={changeFilter(setCity)} options={[{ value: '', label: 'Todas as cidades' }, ...[...new Set([...(response.cidades || []), ...(city ? [city] : [])])].map(name => ({ value: name, label: name }))]} /></div>
        <div><label htmlFor="engineering-appraisal" className={formLabelClass}>Avaliação</label><FancySelect id="engineering-appraisal" ariaLabel="Avaliação" value={appraisal} onChange={changeFilter(setAppraisal)} options={appraisalOptions} /></div>
        <div><label htmlFor="engineering-validity" className={formLabelClass}>Validade</label><FancySelect id="engineering-validity" ariaLabel="Validade" value={validity} onChange={changeFilter(setValidity)} options={validityOptions} /></div>
        <div><label htmlFor="engineering-sort" className={formLabelClass}>Data do pedido</label><FancySelect id="engineering-sort" ariaLabel="Data do pedido" value={sort} onChange={changeFilter(setSort)} options={sortOptions} /></div>
        </div>
      </div>
      {hasFilters && <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3"><p className="text-xs text-slate-500" role="status">{loading ? 'Buscando…' : `${response.total} resultado(s)`}</p><button type="button" onClick={clearFilters} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"><X size={14} aria-hidden="true" />Limpar filtros</button></div>}
    </section>

    {error ? <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-5 py-7 text-center"><p className="text-sm text-red-700">{error}</p><Button variant="secondary" className="mt-4" onClick={() => setRevision(value => value + 1)}><RefreshCw size={15} aria-hidden="true" />Tentar novamente</Button></div> : loading ? <LoadingState label="Carregando engenharias…" /> : !items.length ? (
      <EmptyState
        icon={archivedView ? Archive : HardHat}
        title={archivedView ? 'Nenhuma engenharia arquivada nesta seleção' : hasFilters ? 'Nenhuma engenharia encontrada' : 'Comece pelos seus imóveis exclusivos'}
        description={hasFilters ? 'Ajuste a busca ou limpe os filtros para ver outros registros.' : archivedView ? 'As engenharias arquivadas ficam disponíveis aqui para consulta e restauração.' : 'Cadastre o imóvel, registre o pedido de engenharia e acompanhe o valor avaliado.'}
        action={hasFilters ? <Button variant="secondary" onClick={clearFilters}>Limpar filtros</Button> : !archivedView && (
          <Button onClick={() => setEditor({ item: null })}><Plus size={16} aria-hidden="true" />Cadastrar engenharia</Button>
        )}
      />
    ) : <>
      <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white xl:block">
        <table className="w-full min-w-[1040px] table-fixed text-left text-sm">
          <caption className="sr-only">Engenharias de imóveis exclusivos</caption>
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="w-[28%] px-4 py-3">Imóvel</th>
              <th scope="col" className="w-[9%] px-3 py-3">Pedido</th>
              <th scope="col" className="w-[13%] px-3 py-3">Vencimento</th>
              <th scope="col" className="w-[13%] px-3 py-3">Valor final</th>
              <th scope="col" className="w-[14%] px-3 py-3">Avaliação</th>
              <th scope="col" className="w-[12%] px-3 py-3">Entrada</th>
              <th scope="col" className="w-[11%] px-2 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">{items.map(item => <EngineeringTableRow key={item.id} item={item} today={today} onEdit={edit} onArchive={setArchiveTarget} onPreview={setPreview} />)}</tbody>
        </table>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:hidden">{items.map(item => (
        <article key={item.id} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-start gap-2">
            {item.property && <EngineeringPropertyThumbnail property={item.property} compact />}
            <div className="min-w-0 flex-1">
              <button type="button" onClick={() => edit(item)} className="break-words text-left text-sm font-semibold leading-5 text-slate-800 hover:text-primary focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">{item.imovel}</button>
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500"><MapPin size={13} className="shrink-0" aria-hidden="true" /><span className="break-words">{item.cidade || 'Cidade não informada'}</span></p>
            </div>
            <Button variant="ghost" size="icon" aria-label={`Editar engenharia ${item.imovel}`} onClick={() => edit(item)}><FilePenLine size={17} aria-hidden="true" /></Button>
          </div>
          <EntryValue item={item} className="mt-4" />
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
            <div><dt className="text-slate-500">Matrícula</dt><dd className="mt-1 break-words font-medium text-slate-700">{item.matricula || 'Não informada'}</dd></div>
            <div><dt className="text-slate-500">Pedido de engenharia</dt><dd className="mt-1 font-medium text-slate-700">{engineeringDate(item.dataPedido)}</dd></div>
            <div><dt className="text-slate-500">Valor final do imóvel</dt><dd className="mt-1 break-words font-semibold text-slate-700">{engineeringMoney(item.valorImovel)}</dd></div>
            <div><dt className="text-slate-500">Valor avaliado</dt><dd className="mt-1 break-words"><Appraisal item={item} /></dd></div>
            <div className="col-span-2"><dt className="mb-1.5 text-slate-500">Vencimento da engenharia</dt><dd><EngineeringValidity date={item.dataPedido} today={today} /></dd></div>
          </dl>
          {item.descricao && <p className="mt-4 line-clamp-2 break-words text-xs leading-5 text-slate-500">{item.descricao}</p>}
          <footer className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
            {item.propertyId ? (
              <button type="button" onClick={() => setPreview(item.propertyId)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg text-xs font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"><Eye size={15} aria-hidden="true" />Ver imóvel vinculado</button>
            ) : <span className="text-[11px] text-slate-400">Sem vínculo com o mapa</span>}
            <ArchiveAction item={item} onArchive={setArchiveTarget} />
          </footer>
        </article>
      ))}</div>
      <nav aria-label="Paginação de engenharias" className="flex items-center justify-between gap-3"><p className="text-xs text-slate-500">{response.total} registro(s) · Página {page} de {pages}</p><div className="flex gap-2"><Button variant="secondary" size="icon" aria-label="Página anterior" disabled={page <= 1} onClick={() => setPage(value => value - 1)}><ChevronLeft size={18} /></Button><Button variant="secondary" size="icon" aria-label="Próxima página" disabled={page >= pages} onClick={() => setPage(value => value + 1)}><ChevronRight size={18} /></Button></div></nav>
    </>}
    {active && (requestedEngineering || requestedProperty) && <p role="status" className="text-sm text-slate-500">Abrindo engenharia…</p>}
    {active && editor && <EngineeringModal key={editor.item?.id || `new:${editor.property?.id || ''}`} item={editor.item} initialProperty={editor.property} onClose={() => setEditor(null)} onSaved={saved} />}
    {active && preview && <PropertyDetailsModal propertyId={preview} onClose={() => setPreview(null)} />}
    <ConfirmModal isOpen={active && Boolean(archiveTarget)}
      title={archiveTarget?.archivedAt ? 'Restaurar engenharia?' : 'Arquivar engenharia?'}
      message={archiveTarget?.archivedAt
        ? `A engenharia de ${archiveTarget.imovel} voltará para Ativas.`
        : `A engenharia de ${archiveTarget?.imovel || 'imóvel'} ficará na lista Arquivadas. O vínculo com o mapa será preservado.`}
      confirmText={archiveTarget?.archivedAt ? 'Restaurar engenharia' : 'Arquivar engenharia'}
      confirmColor={archiveTarget?.archivedAt ? 'green' : 'orange'}
      onClose={() => setArchiveTarget(null)} onConfirm={changeArchive} />
  </div>;
}
