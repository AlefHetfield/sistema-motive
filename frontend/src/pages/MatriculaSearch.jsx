import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardList, LayoutGrid, List } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import copyText from '../components/agenda/copyText';
import Drawer from '../components/agenda/Drawer';
import BlockPlan from '../components/matriculas/BlockPlan';
import NothingFound, { OtherCities } from '../components/matriculas/NothingFound';
import Places from '../components/matriculas/Places';
import { RecordDetails, RecordHeader } from '../components/matriculas/RecordCard';
import RecordList from '../components/matriculas/RecordList';
import SearchBox from '../components/matriculas/SearchBox';
import StartView from '../components/matriculas/StartView';
import Band, { BandTitle } from '../components/ui/Band';
import Button from '../components/ui/Button';
import { quietButton } from '../components/ui/styles';
import { useAuth } from '../context/AuthContext';
import { useMatriculaCatalog, useMatriculaPlan } from '../hooks/useMatriculaPlan';
import useMobileLayout from '../hooks/useMobileLayout';
import { lotsOf, sidesOf } from '../utils/matriculaPlan';
import { exactName } from '../utils/matriculaQuery';
import { addRecent, clearRecent, readRecent } from '../utils/matriculaRecent';
import { hasSearchQuery, initialFilters, paramsToSearch, searchToParams } from '../utils/matriculaSearchParams';
import { normalizeText } from '../utils/matriculaStreets';
import { count, entries, recordsTable, title } from '../utils/matriculaText';
import '../components/matriculas/plan.css';

const STORAGE_KEY = 'matriculas:ultima-busca';
// A última busca desta aba volta ao abrir a página pelo menu.
const lastSearch = {
  read() { try { return sessionStorage.getItem(STORAGE_KEY) || ''; } catch { return ''; } },
  write(value) { try { sessionStorage.setItem(STORAGE_KEY, value); } catch { /* o endereço ainda guarda a busca */ } },
  clear() { try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* nada guardado */ } },
};
const VIEWS = [['plan', 'Planta', LayoutGrid], ['list', 'Lista', List]];

const cityKey = record => { const city = normalizeText(record.cidade); return city === '0' ? '' : city; };
/** A busca que leva de volta a um registro: pela matrícula ou, sem ela, pelo bairro, quadra e lote. */
const searchFor = record => (record.matriculaDisponivel
  ? { ...initialFilters, registration: record.matricula }
  : { ...initialFilters, city: cityKey(record), neighborhood: record.bairro && exactName(record.bairro.trim()), block: record.quadra, lot: record.lote, street: record.bairro ? '' : record.endereco });

/** O lote de um registro dentro dos blocos desenhados. */
function locate(blocks, record) {
  for (const block of blocks) {
    const lot = lotsOf(block.records).find(item => item.records.some(other => other.id === record.id));
    if (lot) return { block, lot, record };
  }
  return { record };
}
const openLot = (block, lot) => ({ block, lot, record: lot.records.find(record => record.match) || lot.records[0] });

// Um achado só já abre a ficha.
function onlyChoice(data, records) {
  if (!data || !records.length) return null;
  const first = locate(data.blocks || [], records[0]);
  return records.every(record => record === records[0] || first.lot?.records.some(other => other.id === record.id)) && records.length === data.total ? first : null;
}

const byPlace = blocks => [...blocks.reduce((places, block) => { const key = `${block.name}|${block.city}`; return places.set(key, [...(places.get(key) || []), block]); }, new Map())];

// Onde estão os achados, em uma frase.
function whereFound({ blocks, places, otherPlaces }) {
  const total = places.length + otherPlaces;
  const quarters = blocks?.length ? count(blocks.length, 'quadra', 'quadras') : '';
  const where = total > 1 ? count(total, 'bairro', 'bairros') : [places[0].name, places[0].cityLabel].filter(Boolean).map(title).join(', ');
  return [quarters, where].filter(Boolean).join(' de ');
}

// Ao lado da planta, antes de escolher um lote.
const Legend = ({ plan }) => <div className="border border-slate-300 bg-white px-5 py-4">
  <h2 className="font-wide text-base font-semibold text-slate-900">{plan ? 'Toque em um lote' : 'Escolha um registro'}</h2>
  <p className="mt-1 text-sm leading-6 text-slate-700">A matrícula dele aparece aqui.</p>
  {plan && <ul className="mt-4 space-y-2.5 text-sm leading-5 text-slate-700">{[[{ 'data-match': true }, 'Achado na busca'], [{}, 'Outro lote da quadra'], [{ 'data-blank': true }, 'Sem matrícula na base'], [{ twice: true }, 'Mais de uma matrícula']].map(([{ twice, ...look }, text]) => <li key={text} className="flex items-center gap-3"><span aria-hidden="true" className="lot !m-0 !h-9 !min-w-8 shrink-0" {...look}>{twice && <i>2</i>}</span>{text}</li>)}</ul>}
</div>;

const Waiting = () => <div role="status"><span className="sr-only">Buscando…</span><div aria-hidden="true" className="space-y-8 motion-safe:animate-pulse">{[14, 9].map(size => <div key={size}><div className="mb-3 h-6 w-32 bg-slate-200" /><div className="lots">{Array.from({ length: size }, (_, index) => <span key={index} className="lot" />)}</div><div className="road" /></div>)}</div></div>;

/** Buscador de Matrículas: um campo que entende endereço, quadra e lote ou matrícula, e a planta das quadras achadas. */
export default function MatriculaSearch() {
  const { user } = useAuth();
  const mobile = useMobileLayout();
  const [searchParams, setSearchParams] = useSearchParams();
  const address = searchParams.toString();
  // A busca mora no endereço: o botão voltar, um link enviado e a atualização da página leem dali.
  const search = useMemo(() => paramsToSearch(new URLSearchParams(address)), [address]);
  const [city, setCity] = useState(initialFilters.city);
  const { catalog, failed: catalogFailed, retry: retryCatalog } = useMatriculaCatalog();
  const { answer, loading, error, retry } = useMatriculaPlan(search);
  const [view, setView] = useState('plan');
  const [picked, setPicked] = useState(null); // { key, choice }, com choice nulo para a ficha fechada
  const [forgotten, setForgotten] = useState(0);
  const restored = useRef(false);
  const top = useRef(null);
  const filters = useMemo(() => search?.filters || { ...initialFilters, city }, [search, city]);

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const stored = address ? '' : lastSearch.read();
    if (stored) setSearchParams(new URLSearchParams(stored), { replace: true });
  }, [address, setSearchParams]);
  useEffect(() => { if (search) lastSearch.write(address); }, [address, search]);

  const go = useCallback(next => {
    setCity(next.city);
    if (!hasSearchQuery(next)) return;
    const params = searchToParams(next);
    if (params.toString() === address) retry(); else setSearchParams(params);
  }, [address, retry, setSearchParams]);
  const clear = () => { lastSearch.clear(); setCity(filters.city); setSearchParams(new URLSearchParams()); };

  const data = answer?.data;
  const asked = answer?.filters;
  const refine = patch => { const next = { ...(asked || filters), ...patch }; if (hasSearchQuery(next)) go(next); else clear(); };
  const records = useMemo(() => (data ? [...(data.blocks || []).flatMap(block => block.records.filter(record => record.match)), ...data.loose] : []), [data]);
  const only = useMemo(() => onlyChoice(data, records), [data, records]);
  const choice = picked && picked.key === answer?.key ? picked.choice : only;
  const choose = next => setPicked({ key: answer.key, choice: next });
  const select = (block, lot) => choose(openLot(block, lot));

  // Uma busca nova começa do alto, mesmo que a anterior tenha sido refeita lá embaixo.
  useEffect(() => { if (answer && top.current?.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: 'start' }); }, [answer]);
  useEffect(() => { if (choice) addRecent(user?.id, choice.record); }, [choice, user?.id]);
  // `forgotten` muda quando a pessoa limpa a lista.
  const recent = useMemo(() => (search ? [] : readRecent(user?.id, forgotten)), [search, user?.id, forgotten]);

  const cityLabel = catalog.cities.find(item => item.value === asked?.city)?.label || (asked?.city === 'sumare' ? 'Sumaré' : title(asked?.city || ''));
  const drawn = Boolean(data?.blocks);
  const listable = drawn && records.length === data.total;
  const showList = listable && view === 'list';
  // O mesmo nome com muito mais registros em outra cidade: o aviso vem antes dos achados.
  const elsewhere = Boolean(data?.total && data.cityContext?.cities.some(item => item.total > data.total * 3));
  const where = data?.total ? whereFound(data) : '';
  const otherNames = useMemo(() => Boolean(asked?.street && data?.blocks?.some(block => sidesOf(lotsOf(block.records)).some(side => !side.areas && side.lots.some(lot => lot.match) && side.lots.some(lot => !lot.match)))), [asked, data]);
  const showLoose = data?.loose.length > 0 && !showList && (drawn || data.places.length === 1 || data.looseTotal === data.total);
  // A ficha fica ao lado da planta; com a tela ocupada pela escolha da quadra, e no celular, abre por cima.
  const aside = !mobile && Boolean(data) && (drawn || data.guess.length > 0 || (data.total > 0 && data.looseTotal === data.total));
  const link = choice && `${window.location.origin}/matriculas?${searchToParams(searchFor(choice.record))}`;
  const card = choice && { header: <RecordHeader choice={choice} onStep={select} onClose={aside ? undefined : () => choose(null)} />, body: <RecordDetails choice={choice} link={link} onRecord={record => choose({ ...choice, record })} /> };

  return <div className="flex min-h-full flex-col">
    <Band tabs={<BandTitle title="Buscador de Matrículas" description="Pelo endereço, pela quadra e lote ou pelo número" />}>
      <SearchBox filters={filters} catalog={catalog} onSearch={go} onClear={clear} />
    </Band>
    <div ref={top} aria-busy={loading} className="mx-auto w-full max-w-[1600px] flex-1 scroll-mt-16 px-4 pb-10 pt-5 lg:px-7 lg:pt-6 compact:px-4">
      {catalogFailed && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 px-4 py-2.5 text-sm leading-6 text-amber-900">As ruas e os bairros não carregaram. Dá para buscar, mas sem sugestões.<button type="button" onClick={retryCatalog} className="min-h-9 font-semibold underline underline-offset-2">Carregar de novo</button></div>}
      {!search ? <StartView recent={recent} neighborhoods={catalog.neighborhoods.filter(place => !city || place.city === city)} cityLabel={catalog.cities.find(item => item.value === city)?.label} onRecent={record => go(searchFor(record))} onForget={() => { clearRecent(user?.id); setForgotten(value => value + 1); }} onRefine={patch => go({ ...initialFilters, ...patch })} />
        : error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{error}<Button size="sm" variant="secondary" onClick={retry}>Tentar de novo</Button></div>
          : !data ? <Waiting />
            : <div className={`transition-opacity ${loading ? 'opacity-60' : ''} ${aside ? 'grid gap-x-9 gap-y-6 grid-cols-[minmax(0,1fr)_22.5rem]' : ''}`}>
              <div className="min-w-0 space-y-7">
                {data.total === 0 ? <NothingFound data={data} filters={asked} cityLabel={cityLabel} selected={choice} onSelect={select} onRefine={refine} /> : <>
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                    <div className="min-w-0">
                      <h2 role="status" className="font-wide text-xl font-semibold leading-7 text-slate-900">{entries(data.total)}</h2>
                      {where && <p className="text-sm leading-6 text-slate-700">Em {where}</p>}
                    </div>
                    {listable && data.total > 1 && <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className={`${quietButton} max-sm:-ml-2.5`} onClick={() => copyText(recordsTable(records), `${entries(data.total)} em colunas, para colar em uma planilha.`)}><ClipboardList size={16} aria-hidden="true" />Copiar tudo</button>
                      <div role="group" aria-label="Ver como" className="flex border border-slate-300 bg-white">{VIEWS.map(([value, label, icon]) => { const Icon = icon; return <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)} className={`flex min-h-10 items-center gap-2 px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:min-h-11 ${view === value ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-100'}`}><Icon size={16} aria-hidden="true" />{label}</button>; })}</div>
                    </div>}
                  </div>
                  {elsewhere && <OtherCities context={data.cityContext} cityLabel={cityLabel} onRefine={refine} />}
                  {asked.number && data.total > 1 && !data.withoutNumberSearch && <p className="!mt-3 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm leading-6 text-amber-900">Há mais de um registro com esse número. Confira a quadra e o lote antes de escolher.</p>}
                  {showList ? <RecordList records={records} selected={choice?.record.id} onSelect={record => choose(locate(data.blocks, record))} />
                    : drawn ? <>
                      {otherNames && <p className="!mt-3 max-w-[72ch] text-sm leading-6 text-slate-700">Os lotes sem destaque estão registrados com outro nome de rua, em geral o antigo.</p>}
                      {byPlace(data.blocks).map(([key, blocks]) => <div key={key}>
                        {data.places.length + data.otherPlaces > 1 && <p className="mb-3 border-b border-slate-300 pb-1.5 text-sm font-semibold text-slate-700">{title(blocks[0].name)}{blocks[0].cityLabel && `, ${title(blocks[0].cityLabel)}`}</p>}
                        <div className="blocks" data-many={blocks.length > 1 || undefined}>{blocks.map(block => <BlockPlan key={`${answer.key}${block.block}`} block={block} byStreet={Boolean(asked.street)} selected={choice?.block === block ? choice.lot.key : null} onSelect={select} />)}</div>
                      </div>)}
                    </> : data.places.some(place => place.blockCount > 0) && <Places places={data.places} other={data.otherPlaces} onRefine={refine} />}
                  {showLoose && <section aria-label="Sem quadra na base">
                    {data.looseTotal < data.total && <h3 className="font-wide mb-2 text-lg font-semibold text-slate-900">Sem quadra na base</h3>}
                    <RecordList records={data.loose} selected={choice?.record.id} onSelect={record => choose({ record })} />
                    {data.looseTotal > data.loose.length && <p className="mt-2 text-sm leading-6 text-slate-600">Aqui estão {data.loose.length} de {data.looseTotal.toLocaleString('pt-BR')}. Escreva a rua, o bairro ou o lote para chegar aos outros.</p>}
                  </section>}
                  {asked.number && data.numberContext?.withoutNumber > 0 && !data.withoutNumberSearch && <p className="text-sm leading-6 text-slate-700">Com os mesmos filtros, há {entries(data.numberContext.withoutNumber)} sem número de casa. <button type="button" onClick={() => refine({ number: 's/n' })} className="min-h-9 font-semibold text-primary underline underline-offset-2">Ver sem número</button></p>}
                  {data.cityContext && !elsewhere && <OtherCities context={data.cityContext} cityLabel={cityLabel} onRefine={refine} />}
                </>}
              </div>
              {aside && <aside aria-label="Matrícula escolhida" className="sticky top-6 self-start">{card ? <div className="border border-slate-300 bg-white">{card.header}{card.body}</div> : <Legend plan={!showList && (data.blocks || data.guess).length > 0} />}</aside>}
            </div>}
      <p className="mt-10 max-w-[90ch] text-xs leading-5 text-slate-600">{catalog.total > 0 && `${catalog.total.toLocaleString('pt-BR')} registros da planilha ${catalog.source}. `}A base não é atualizada pelo cartório: antes de usar em um contrato, confirme na certidão.</p>
    </div>
    {!aside && card && <Drawer id="matricula" title="Matrícula" header={card.header} onClose={() => choose(null)}>{card.body}</Drawer>}
  </div>;
}
