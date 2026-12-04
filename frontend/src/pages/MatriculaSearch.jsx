import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, MapPin, FileSearch, Copy, SlidersHorizontal, ChevronLeft, ChevronRight, ChevronDown, Loader2, RotateCcw } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { fetchMatriculaMetadata, searchMatriculas } from '../services/api';
import MatriculaStreetInput from '../components/MatriculaStreetInput';
import FancySelect from '../components/FancySelect';
import { hasSearchQuery, initialFilters, paramsToSearch, searchToParams } from '../utils/matriculaSearchParams';

const inputClass = 'mt-1.5 w-full rounded-xl border border-gray-200 bg-white px-3.5 py-3 text-sm text-gray-900 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15';
const formatCount = value => Number(value).toLocaleString('pt-BR');
const records = count => `${formatCount(count)} ${count === 1 ? 'registro' : 'registros'}`;
const emptyStreets = [];
const addressLine = item => `${item.endereco || 'Logradouro não informado'}${item.numero ? `, ${item.numero}` : ' · Número não informado'}`;
const placeLine = item => `${item.bairro || 'Bairro não informado'} · ${item.cidade && item.cidade !== '0' ? item.cidade : 'Cidade não informada'}`;
// Copies only what the base has: no "Bairro:" line left blank, no city or fiscal indicator written as 0.
const recordText = item => [
  ['Matrícula', item.matriculaDisponivel ? item.matricula : 'Não informada'],
  ['Endereço', [item.endereco, item.numero].map(value => value?.trim()).filter(Boolean).join(', ')],
  ['Bairro', item.bairro], ['Cidade', item.cidade], ['Lote', item.lote], ['Quadra', item.quadra], ['Indicador fiscal', item.indicadorFiscal],
].map(([label, value]) => [label, value?.trim()]).filter(([label, value]) => value && !(value === '0' && (label === 'Cidade' || label === 'Indicador fiscal')))
  .map(([label, value]) => `${label}: ${value}`).join('\n');
const chipClass = 'rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:border-primary hover:text-primary';
const iconButtonClass = 'rounded-lg p-2 text-gray-500 transition hover:bg-gray-50 hover:text-primary';

function Missing() {
  return <><span aria-hidden="true" className="text-gray-400">—</span><span className="sr-only">Não informado</span></>;
}

function RecordDetails({ item, source, onCopy }) {
  return <>
    <dl className="space-y-2 break-words text-xs text-gray-600">
      <div><dt className="inline font-semibold">Indicador fiscal: </dt><dd className="inline">{item.indicadorFiscal || 'Não informado'}</dd></div>
      <div><dt className="inline font-semibold">Tipo: </dt><dd className="inline">{item.tipoImovel || 'Não informado'}</dd></div>
      <div><dt className="inline font-semibold">Fonte: </dt><dd className="inline">{source || 'Planilha importada'}, linha {item.sourceRow}</dd></div>
    </dl>
    <button type="button" onClick={() => onCopy(recordText(item))} className="mt-3 flex items-center gap-2 rounded-lg py-2 text-sm font-medium text-primary"><Copy size={14} /> Copiar dados do imóvel</button>
  </>;
}

function ResultRow({ item, source, onCopy }) {
  const [open, setOpen] = useState(false);
  const detailsId = `matricula-details-${item.id}`;
  return <>
    <tr className="border-t border-gray-100 align-top">
      <td className="whitespace-nowrap px-4 py-3">
        {item.matriculaDisponivel
          ? <span className="text-base font-bold tabular-nums text-primary">{item.matricula}</span>
          : <span className="text-xs font-semibold text-amber-700">Não informada</span>}
      </td>
      <td className="px-4 py-3">
        <p className="break-words font-medium text-gray-900">{addressLine(item)}</p>
        <p className="mt-0.5 text-xs text-gray-500">{placeLine(item)}</p>
      </td>
      <td className="px-4 py-3 font-semibold text-gray-800">{item.quadra || <Missing />}</td>
      <td className="px-4 py-3 font-semibold text-gray-800">{item.lote || <Missing />}</td>
      <td className="px-4 py-3 text-gray-600">{item.imovel || <Missing />}</td>
      <td className="whitespace-nowrap px-3 py-1.5">
        <div className="flex justify-end gap-1">
          {item.matriculaDisponivel && <button type="button" onClick={() => onCopy(item.matricula)} aria-label={`Copiar matrícula ${item.matricula}`} title="Copiar matrícula" className={iconButtonClass}><Copy size={16} /></button>}
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={open ? detailsId : undefined}
            aria-label={`${open ? 'Ocultar' : 'Ver'} dados do registro da linha ${item.sourceRow}`} title={open ? 'Ocultar dados do registro' : 'Ver dados do registro'} className={iconButtonClass}>
            <ChevronDown size={16} className={`transition ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </td>
    </tr>
    {open && <tr id={detailsId} className="bg-gray-50/50"><td colSpan={6} className="px-4 pb-3 pt-2"><RecordDetails item={item} source={source} onCopy={onCopy} /></td></tr>}
  </>;
}

function ResultCard({ item, source, onCopy }) {
  return <article className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/80 p-5">
      <div><p className="text-xs font-medium uppercase tracking-wider text-gray-500">Matrícula</p>
        <p className={`mt-1 font-bold ${item.matriculaDisponivel ? 'text-2xl text-primary' : 'text-lg text-amber-700'}`}>{item.matriculaDisponivel ? item.matricula : 'Não informada na base'}</p>
      </div>
      {item.matriculaDisponivel && <button type="button" onClick={() => onCopy(item.matricula)} aria-label={`Copiar matrícula ${item.matricula}`} className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:border-primary hover:text-primary"><Copy size={15} /> Copiar</button>}
    </div>
    <div className="p-5">
      <div className="flex items-start gap-2"><MapPin size={18} className="mt-0.5 shrink-0 text-primary" /><div className="min-w-0">
        <h4 className="break-words font-semibold text-gray-900">{addressLine(item)}</h4>
        <p className="mt-1 text-sm text-gray-500">{placeLine(item)}</p>
      </div></div>
      <dl className="mt-5 grid grid-cols-3 gap-3 rounded-xl bg-gray-50 p-3">
        {[['Quadra', item.quadra], ['Lote', item.lote], ['Imóvel', item.imovel]].map(([label, value]) => <div key={label}><dt className="text-xs text-gray-500">{label}</dt><dd className="mt-1 break-words text-sm font-semibold text-gray-800">{value || 'Não informado'}</dd></div>)}
      </dl>
      <details className="mt-4 text-sm text-gray-600"><summary className="cursor-pointer font-medium hover:text-primary">Ver dados do registro</summary>
        <div className="mt-3"><RecordDetails item={item} source={source} onCopy={onCopy} /></div>
      </details>
    </div>
  </article>;
}

const CITY_CHIPS = 4;

// The same search in other cities: the selected city is often just the wrong one (Sumaré is the default).
function CityHelp({ context, cityLabel, total, onSearch }) {
  const shown = context.cities.slice(0, CITY_CHIPS);
  const restInCities = context.cities.slice(CITY_CHIPS).reduce((sum, city) => sum + city.total, 0);
  const rest = [restInCities > 0 && `${records(restInCities)} em outras cidades`, context.withoutCity > 0 && `${records(context.withoutCity)} sem cidade informada`].filter(Boolean);
  const everywhere = context.cities.reduce((sum, city) => sum + city.total, 0) + context.withoutCity + total;
  const chips = <>
    {shown.map(city => <button type="button" key={city.value} onClick={() => onSearch({ city: city.value })} aria-label={`Buscar em ${city.label}: ${records(city.total)}`} className={chipClass}>
      {city.label} · {formatCount(city.total)}
    </button>)}
    {rest.length > 0 && <span className="text-xs text-gray-500">{shown.length ? 'e mais ' : ''}{rest.join(' e ')}</span>}
    <button type="button" onClick={() => onSearch({ city: '' })} className="ml-1 text-sm font-semibold text-primary hover:underline">Buscar em todas as cidades ({formatCount(everywhere)})</button>
  </>;
  if (total === 0) return <section className="mb-4 rounded-2xl border border-gray-200 bg-white p-6 sm:p-8">
    <div className="flex items-start gap-3">
      <MapPin className="mt-0.5 shrink-0 text-gray-400" size={24} />
      <div className="min-w-0">
        <h3 className="font-semibold text-gray-900">Nenhum registro em {cityLabel}</h3>
        <p className="mt-2 text-sm leading-6 text-gray-500">A mesma busca encontra registros em outras cidades:</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">{chips}</div>
      </div>
    </div>
  </section>;
  return <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5">
    <span className="text-sm text-gray-600">Fora de {cityLabel}:</span>
    {chips}
  </div>;
}

// Most of the base has no house number, so a miss on the number offers the records the other filters find.
function NumberHelp({ context, filters, total, onSearch }) {
  const withoutNumber = context.withoutNumber > 0 && <button type="button" onClick={() => onSearch({ number: 's/n' })}
    className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary/90">Ver {records(context.withoutNumber)} sem número</button>;
  if (total > 0) {
    if (!context.withoutNumber) return null;
    return <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3">
      <p className="max-w-3xl text-sm leading-6 text-gray-600">Com os mesmos filtros, {records(context.withoutNumber)} {context.withoutNumber === 1 ? 'está' : 'estão'} sem número na base. O imóvel pode estar registrado apenas por quadra e lote.</p>
      <button type="button" onClick={() => onSearch({ number: 's/n' })} className="text-sm font-semibold text-primary hover:underline">Ver sem número</button>
    </div>;
  }
  const place = filters.street.trim() ? ` em “${filters.street.trim()}”` : filters.neighborhood.trim() ? ` no bairro “${filters.neighborhood.trim()}”` : '';
  return <section className="rounded-2xl border border-gray-200 bg-white p-6 sm:p-8">
    <div className="flex items-start gap-3">
      <FileSearch className="mt-0.5 shrink-0 text-gray-400" size={24} />
      <div className="min-w-0">
        <h3 className="break-words font-semibold text-gray-900">Nenhum registro com o número {filters.number.trim()}{place}</h3>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500">{context.total > 0
          ? <>Sem o número, a busca encontra {records(context.total)}{context.withoutNumber > 0 && <>; {formatCount(context.withoutNumber)} {context.withoutNumber === 1 ? 'está' : 'estão'} sem número na base</>}. Imóveis registrados como lote costumam ter apenas quadra e lote.</>
          : 'Também não há registros com os demais filtros. Tente apenas parte do nome da rua ou selecione todas as cidades.'}</p>
        {context.nearby.length > 0 && <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-500">Números cadastrados mais próximos:</span>
          {context.nearby.map(value => <button type="button" key={value} onClick={() => onSearch({ number: value })} aria-label={`Buscar o número ${value}`} className={chipClass}>{value}</button>)}
        </div>}
        {context.total > 0 && <div className="mt-5 flex flex-wrap gap-3">
          {withoutNumber}
          <button type="button" onClick={() => onSearch({ number: '' })} className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-primary hover:text-primary">Ver todos os {records(context.total)}</button>
        </div>}
      </div>
    </div>
  </section>;
}

function Field({ name, label, placeholder, filters, onChange }) {
  return <label className="block text-sm font-medium text-gray-700" htmlFor={`matricula-${name}`}>
    {label}
    <input id={`matricula-${name}`} className={inputClass} value={filters[name]} maxLength={180}
      placeholder={placeholder} onChange={event => onChange(name, event.target.value)} autoComplete="off" />
  </label>;
}

const STORAGE_KEY = 'matriculas:ultima-busca';
// The last search of this browser tab, restored when the page opens without one (from the menu, say).
const lastSearch = {
  read() { try { return sessionStorage.getItem(STORAGE_KEY) || ''; } catch { return ''; } },
  write(value) { try { sessionStorage.setItem(STORAGE_KEY, value); } catch { /* the address still holds the search */ } },
  clear() { try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* nothing was stored */ } },
};

export default function MatriculaSearch() {
  const [searchParams, setSearchParams] = useSearchParams();
  const address = searchParams.toString();
  // The address holds the submitted search: a shared link, the back button and paging all read it from here.
  const submittedSearch = useMemo(() => paramsToSearch(new URLSearchParams(address)), [address]);
  const [filters, setFilters] = useState(initialFilters);
  const [formFor, setFormFor] = useState(null);
  const [advanced, setAdvanced] = useState(false);
  // Each request is the address plus a retry count; a response and a failure name the request they answer,
  // so the page keeps showing the last results, dimmed, while a newer search loads.
  const [searchRetry, setSearchRetry] = useState(0);
  const requestKey = `${address}#${searchRetry}`;
  const [response, setResponse] = useState(null);
  const [failure, setFailure] = useState(null);
  const [metadata, setMetadata] = useState(null);
  const [metadataError, setMetadataError] = useState('');
  const [retry, setRetry] = useState(0);
  const restoreChecked = useRef(false);
  const resultsTop = useRef(null);
  const error = submittedSearch && failure?.key === requestKey ? failure.message : '';
  const loading = Boolean(submittedSearch) && !error && response?.key !== requestKey;
  const hasQuery = hasSearchQuery(filters);
  const filtersChanged = submittedSearch && Object.keys(filters).some(key => filters[key] !== submittedSearch.filters[key]);
  const result = response?.data;
  const resultFilters = response?.filters;

  // A different search arriving by the address (a link, back or forward) fills the form, and an address
  // without one (back to the start, the menu item) empties it. Paging keeps the same filters, so edits not
  // sent yet stay in the form.
  const searchKey = submittedSearch ? JSON.stringify(submittedSearch.filters) : null;
  if (searchKey !== formFor) {
    setFormFor(searchKey);
    setFilters(submittedSearch ? submittedSearch.filters : initialFilters);
    if (!submittedSearch) setResponse(null);
  }

  useEffect(() => {
    const controller = new AbortController();
    fetchMatriculaMetadata(controller.signal).then(data => {
      setMetadata(data);
      setMetadataError('');
    }).catch(err => { if (err.name !== 'AbortError') setMetadataError(err.message); });
    return () => controller.abort();
  }, [retry]);

  // Opening the page without a search (from the menu, say) brings back the last search of this tab.
  useEffect(() => {
    if (restoreChecked.current) return;
    restoreChecked.current = true;
    const stored = address ? '' : lastSearch.read();
    if (stored) setSearchParams(new URLSearchParams(stored), { replace: true });
  }, [address, setSearchParams]);

  useEffect(() => {
    if (submittedSearch) lastSearch.write(address);
  }, [address, submittedSearch]);

  useEffect(() => {
    if (!submittedSearch) return undefined;
    const controller = new AbortController();
    const key = requestKey;
    searchMatriculas({ ...submittedSearch.filters, page: submittedSearch.page }, controller.signal).then(data => {
      if (!controller.signal.aborted) setResponse({ key, data, filters: submittedSearch.filters });
    }).catch(err => {
      if (!controller.signal.aborted) setFailure({ key, message: err.message });
    });
    return () => controller.abort();
  }, [requestKey, submittedSearch]);

  const go = (search, { keepForm = false } = {}) => {
    if (!keepForm) setFilters(search.filters);
    const params = searchToParams(search.filters, search.page);
    if (params.toString() === address) setSearchRetry(value => value + 1);
    else setSearchParams(params);
  };
  // The address trims and limits the values; the form shows them the same way.
  const normalized = (selected, page = 1) => {
    const search = paramsToSearch(searchToParams(selected));
    return search && { ...search, page };
  };

  const submit = event => {
    event.preventDefault();
    if (hasQuery && !loading) go(normalized(filters));
  };

  const retryFailedRequest = () => {
    if (metadataError) setRetry(value => value + 1);
    if (error) setSearchRetry(value => value + 1);
  };

  const change = (name, value) => {
    setFilters(current => ({ ...current, [name]: value }));
  };
  const reset = () => {
    lastSearch.clear();
    setFilters(initialFilters);
    setResponse(null);
    setFailure(null);
    if (address) setSearchParams(new URLSearchParams());
  };
  const copy = async value => {
    try { await navigator.clipboard.writeText(value); toast.success('Copiado para a área de transferência.'); }
    catch { toast.error('Não foi possível copiar. Selecione o texto e copie manualmente.'); }
  };
  // The current results stay on screen, dimmed, until the next page arrives; the list starts from its top.
  const movePage = next => {
    go({ filters: resultFilters, page: next }, { keepForm: true });
    resultsTop.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // Shortcuts from the results start from the search they answer, and the form shows what is searched.
  const searchWith = patch => {
    const next = normalized({ ...resultFilters, ...patch });
    if (next) go(next);
    else reset();
  };
  const numberHelp = result?.numberContext && !result.numberContext.withoutNumberSearch ? result.numberContext : null;
  const cityHelp = result?.cityContext || null;
  const cityLabel = metadata?.cities.find(city => city.value === resultFilters?.city)?.label || (resultFilters?.city === 'sumare' ? 'Sumaré' : 'a cidade selecionada');
  // Several records for one street are expected; several for one typed number deserve a second look.
  const repeatedNumber = Boolean(result && resultFilters.number && !result.withoutNumberSearch && result.total > 1);
  const fieldProps = { filters, onChange: change };

  return <div className="mx-auto max-w-7xl space-y-4 p-3 sm:p-6">
    <form onSubmit={submit} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm md:p-6" aria-label="Filtros de busca">
      <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
        <MatriculaStreetInput key={filters.city} value={filters.street} city={filters.city} streets={metadata?.streets || emptyStreets}
          onChange={value => change('street', value)} inputClass={inputClass} />
        <Field name="number" label="Número do imóvel" placeholder="Ex.: 120 ou s/n" {...fieldProps} />
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Field name="neighborhood" label="Bairro / loteamento" placeholder="Ex.: Jardim Basilicata" {...fieldProps} />
        <label className="block text-sm font-medium text-gray-700">Cidade
          <FancySelect className="mt-1.5" ariaLabel="Cidade" value={filters.city} onChange={value => change('city', value)} placeholder="Todas as cidades" options={[{ value: '', label: 'Todas as cidades' }, { value: 'sumare', label: 'Sumaré' }, ...(metadata?.cities || []).filter(city => city.value !== 'sumare')]} />
        </label>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setAdvanced(!advanced)} aria-expanded={advanced} aria-controls="matricula-advanced"
          className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-primary hover:bg-primary/5">
          <SlidersHorizontal size={16} /> {advanced ? 'Ocultar filtros adicionais' : 'Lote, quadra e outras informações'}
        </button>
        <button type="button" onClick={reset} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-gray-500 hover:bg-gray-50"><RotateCcw size={15} /> Limpar busca</button>
      </div>
      <div id="matricula-advanced" hidden={!advanced}>
        <div className="mt-4 grid gap-4 border-t border-gray-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <Field name="lot" label="Lote" placeholder="Ex.: 04-A" {...fieldProps} />
          <Field name="block" label="Quadra" placeholder="Ex.: 11" {...fieldProps} />
          <Field name="registration" label="Matrícula" placeholder="Número da matrícula" {...fieldProps} />
          <Field name="fiscal" label="Indicador fiscal" placeholder="Completo ou só o início" {...fieldProps} />
        </div>
        <div className="mt-4"><Field name="q" label="Informações complementares" placeholder="Busque palavras em qualquer campo da base" {...fieldProps} /></div>
        <p className="mt-3 text-xs leading-5 text-gray-500">Lote e quadra buscam o valor completo. O indicador fiscal aceita só o início, a partir de 6 dígitos, com ou sem pontuação.</p>
      </div>
      <div className="mt-5 flex flex-col gap-4 border-t border-gray-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl text-xs leading-5 text-gray-500">Clique em Buscar ou pressione Enter. A busca ignora acentos e entende abreviações como Dr. e Jd. O número também encontra variações como 120-A; use s/n para imóveis sem número.</p>
        <button type="submit" disabled={!hasQuery || loading} className="flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
          {loading ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />}
          {loading ? 'Buscando…' : 'Buscar'}
        </button>
      </div>
    </form>

    {(error || metadataError) && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <span>{error || metadataError}</span><button type="button" onClick={retryFailedRequest} disabled={loading} className="font-semibold underline disabled:opacity-50">Tentar novamente</button>
    </div>}

    <div ref={resultsTop} aria-live="polite" aria-busy={loading} className="scroll-mt-4">
      {filtersChanged && !loading && <p className="mb-4 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">Filtros alterados. Clique em Buscar para aplicar. Os resultados correspondem à última busca enviada.</p>}
      {!submittedSearch ? <section className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center md:p-12">
        <Search className="mx-auto mb-4 text-primary" size={32} />
        <h3 className="text-lg font-semibold text-gray-900">Qual imóvel você está procurando?</h3>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-gray-500">Comece pela rua e refine com número, bairro, lote ou quadra. Para imóveis sem número, combine bairro, lote e quadra.</p>
      </section> : error ? null : !result ? <div className="flex items-center justify-center gap-3 p-10 text-sm text-gray-500"><Loader2 className="animate-spin" size={20} /> Buscando matrículas…</div> : <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-semibold text-gray-900">
              {formatCount(result.total)} {result.total === 1 ? 'registro encontrado' : 'registros encontrados'}
              {loading && <Loader2 size={15} className="animate-spin text-gray-400" aria-hidden="true" />}
            </h3>
            {result.total > 1 && <p className="mt-0.5 text-xs text-gray-500">Ordenados por rua, número, quadra e lote. Imóveis sem número aparecem no fim de cada rua.</p>}
          </div>
          {result.pages > 0 && <span className="text-sm text-gray-500">Página {result.page} de {formatCount(result.pages)}</span>}
        </div>
        {repeatedNumber && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">Há mais de um registro com esse número. Confira lote e quadra antes de escolher a matrícula.</p>}
        {cityHelp && <CityHelp context={cityHelp} cityLabel={cityLabel} total={result.total} onSearch={searchWith} />}
        {numberHelp && <NumberHelp context={numberHelp} filters={resultFilters} total={result.total} onSearch={searchWith} />}
        {result.suggestions.length > 1 && !resultFilters.street && <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-500">Refinar por rua:</span>
          {result.suggestions.map(street => <button type="button" key={street} onClick={() => change('street', street)} className={chipClass}>{street}</button>)}
        </div>}
        {result.total === 0 && !numberHelp && !cityHelp && <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <FileSearch className="mx-auto mb-3 text-gray-400" size={30} />
          <h3 className="font-semibold text-gray-900">Nenhum registro com esses filtros</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-gray-500">Tente apenas parte do nome da rua, retire o número ou selecione todas as cidades. A base também tem endereços antigos e imóveis sem numeração.</p>
        </div>}
        {result.total > 0 && <>
          <div className="hidden overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Matrículas encontradas, ordenadas por rua, número, quadra e lote</caption>
              <thead className="bg-gray-50/80 text-xs uppercase tracking-wider text-gray-500">
                <tr>
                  <th scope="col" className="w-36 px-4 py-3 font-medium">Matrícula</th>
                  <th scope="col" className="px-4 py-3 font-medium">Endereço</th>
                  <th scope="col" className="w-24 px-4 py-3 font-medium">Quadra</th>
                  <th scope="col" className="w-28 px-4 py-3 font-medium">Lote</th>
                  <th scope="col" className="w-40 px-4 py-3 font-medium">Imóvel</th>
                  <th scope="col" className="w-24 px-4 py-3"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {result.results.map(item => <ResultRow key={item.id} item={item} source={metadata?.source} onCopy={copy} />)}
              </tbody>
            </table>
          </div>
          <div className="grid gap-4 md:hidden">
            {result.results.map(item => <ResultCard key={item.id} item={item} source={metadata?.source} onCopy={copy} />)}
          </div>
        </>}
        {result.pages > 1 && <nav aria-label="Paginação dos resultados" className="mt-6 flex items-center justify-center gap-4">
          <button type="button" disabled={result.page <= 1 || loading} onClick={() => movePage(result.page - 1)} className="flex items-center gap-1 rounded-xl border bg-white px-3 py-2 text-sm disabled:opacity-40"><ChevronLeft size={16} /> Anterior</button>
          <span className="text-sm text-gray-600">{result.page} / {formatCount(result.pages)}</span>
          <button type="button" disabled={result.page >= result.pages || loading} onClick={() => movePage(result.page + 1)} className="flex items-center gap-1 rounded-xl border bg-white px-3 py-2 text-sm disabled:opacity-40">Próxima <ChevronRight size={16} /></button>
        </nav>}
      </div>}
    </div>
    <p className="pb-4 text-xs leading-5 text-gray-500">Consulta à planilha fornecida{metadata ? `: ${metadata.source}, com ${formatCount(metadata.total)} registros` : ''}. Os dados refletem essa base, sem atualização automática pelo cartório. Registros com matrícula zero aparecem como não informados.</p>
  </div>;
}
