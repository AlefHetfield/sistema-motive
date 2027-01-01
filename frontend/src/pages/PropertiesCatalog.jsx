import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Building2, Columns2, Images, Loader2, Map as MapIcon, MapPin, Plus, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import useMobileLayout from '../hooks/useMobileLayout';
import usePropertyCatalog from '../hooks/usePropertyCatalog';
import { BandToggle } from '../components/ui/Band';
import Button from '../components/ui/Button';
import { EmptyState } from '../components/ui/FeedbackState';
import CityLegend from '../components/properties/CityLegend';
import ClientPicks from '../components/properties/ClientPicks';
import DeletePropertyDialog from '../components/properties/DeletePropertyDialog';
import PriceRuler from '../components/properties/PriceRuler';
import PropertyAddressSearch from '../components/properties/PropertyAddressSearch';
import PropertyFilters, { MobileFilters } from '../components/properties/PropertyFilters';
import PropertyFormModal from '../components/properties/PropertyFormModal';
import PropertyMap from '../components/properties/PropertyMap';
import PropertyPeek from '../components/properties/PropertyPeek';
import PropertyPhotoCard from '../components/properties/PropertyPhotoCard';
import PropertySheet from '../components/properties/PropertySheet';
import RefreshListingsModal from '../components/properties/RefreshListingsModal';
import ResultsBar from '../components/properties/ResultsBar';
import { PROPERTY_CITY_PRIORITY, propertyCityColor } from '../components/properties/propertyConstants';
import { hasCoordinates, initialFilters, loadCatalogView, needsConfirmation, PRICE_BANDS, priceBandOf, priceBandsLabel, priceFilterNumber, PROPERTIES_LINK_USED, propertiesInArea, propertyFilter, propertyGaps, readPropertiesLink, saveCatalogView, setFilter, sortProperties, togglePriceBand } from '../utils/propertyMapView';
import { leadsFor, worthTelling } from '../utils/leadMatch';
import { fetchLeads, geocodePropertyPlace } from '../services/api';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const plural = (count, singular, pluralForm) => `${count} ${Number(count) === 1 ? singular : pluralForm}`;
const VIEW_OPTIONS = [
  { value: 'photos', label: 'Fotos', icon: Images },
  { value: 'split', label: 'Fotos e mapa', icon: Columns2 },
  { value: 'map', label: 'Mapa', icon: MapIcon },
];
const MORE_FILTERS = ['status', 'suite', 'floorGroup', 'landConfiguration'];
// Parte da largura que fica com as fotos, ao lado do mapa.
const SPLIT = { start: 57, min: 38, max: 72 };

const distanceInMeters = (first, second) => {
  const toRadians = value => value * Math.PI / 180;
  const latitudeDelta = toRadians(Number(second.latitude) - Number(first.latitude));
  const longitudeDelta = toRadians(Number(second.longitude) - Number(first.longitude));
  const value = Math.sin(latitudeDelta / 2) ** 2 + Math.cos(toRadians(Number(first.latitude))) * Math.cos(toRadians(Number(second.latitude))) * Math.sin(longitudeDelta / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};
const uniqueSorted = values => [...new Set(values.filter(Boolean))].sort((first, second) => first.localeCompare(second, 'pt-BR'));
const cityPriority = new Map(PROPERTY_CITY_PRIORITY.map((city, index) => [city, index]));
const compareCities = (first, second) => (cityPriority.get(first) ?? PROPERTY_CITY_PRIORITY.length) - (cityPriority.get(second) ?? PROPERTY_CITY_PRIORITY.length) || first.localeCompare(second, 'pt-BR');

const FLOOR_LABELS = { ground: 'Andar: térreo', upper: 'Andar: 1º ou superior', unknown: 'Andar: não informado' };
const filterChips = filters => {
  const [min, max] = [priceFilterNumber(filters.minPrice), priceFilterNumber(filters.maxPrice)];
  const typedPrice = min !== null && max !== null ? `${currency.format(min)} a ${currency.format(max)}` : min !== null ? `A partir de ${currency.format(min)}` : max !== null ? `Até ${currency.format(max)}` : '';
  return [
    ['search', filters.search.trim() && `Busca: ${filters.search.trim()}`],
    ['price', priceBandsLabel(filters) || typedPrice],
    ['city', filters.city],
    ['propertyType', filters.propertyType],
    ['bedrooms', filters.bedrooms && `${filters.bedrooms}+ dormitórios`],
    ['favorites', filters.favorites && 'Favoritos'],
    ['status', filters.status],
    ['suite', filters.suite && (filters.suite === 'yes' ? 'Com suíte' : 'Sem suíte')],
    ['floorGroup', FLOOR_LABELS[filters.floorGroup]],
    ['landConfiguration', filters.landConfiguration && (filters.landConfiguration === 'unknown' ? 'Terreno: não informado' : `Terreno: ${filters.landConfiguration}`)],
    ['pending', filters.pending && (filters.pending === 'availability' ? 'Confirmar disponibilidade' : 'Cadastro incompleto')],
  ].filter(([, label]) => label).map(([field, label]) => ({ field, label }));
};

/**
 * Imóveis: régua de preços, parede de fotos e, ao lado, o mapa. `toolbarTarget` é o lugar das ações na faixa azul.
 * `layers` (useLayers): a ficha fica no endereço, em `property`. Janelas: { kind: 'peek' (o resumo sobre o mapa), propertyId },
 * { kind: 'form', property, location }, { kind: 'delete', property }, 'photos', 'filters', 'refresh' e 'picks'. O mapa em tela
 * cheia é uma camada à parte, `full`, porque o resumo abre por cima dele.
 */
export default function PropertiesCatalog({ active = true, layers, onOpenEngineering, onCreateEngineering, engineeringRevision = 0, toolbarTarget }) {
  const { user } = useAuth();
  const canManageEngineerings = ['ADM', 'ASSISTENTE', 'CORRETOR'].includes(user?.role); // corretores também (2026-12-11)
  const mobile = useMobileLayout();
  const { dialog, params, push, pushOver, replace, back: goBack, openDialog, closeDialog, swapDialog, close: closeLayer } = layers;
  const { properties, isLoading, loadError, loadProperties, isSaving, saveProperty, isDeleting, removeProperty, favoritePending, toggleFavorite, listingRefresh } = usePropertyCatalog();

  const [savedView] = useState(() => loadCatalogView(sessionStorage, user?.id));
  const [filters, setFilters] = useState(savedView.filters);
  const [sort, setSort] = useState(savedView.sort);
  const [followMap, setFollowMap] = useState(savedView.followMap);
  const [chosenView, setChosenView] = useState(savedView.view);
  const [pickedIds, setPickedIds] = useState(savedView.picked);
  // No celular não cabem os dois: ou as fotos ou o mapa.
  const view = mobile && chosenView === 'split' ? 'photos' : chosenView;
  const showsMap = view !== 'photos';
  // O Google Maps só carrega quando alguém abre o mapa; depois disso continua montado, para guardar a posição.
  const [mapOpened, setMapOpened] = useState(showsMap);
  if (showsMap && !mapOpened) setMapOpened(true);

  // Área visível no mapa; null enquanto ele ainda não mostrou nada.
  const [mapArea, setMapArea] = useState(null);
  const [focusPoint, setFocusPoint] = useState(null);
  const [fitRequest, setFitRequest] = useState(0);
  const mapExpanded = Boolean(layers.window('full'));
  const [photosShare, setPhotosShare] = useState(SPLIT.start);
  const panesRef = useRef(null);
  const photosRef = useRef(null);

  const sheetId = active ? Number(params.get('property')) || null : null;
  const peekId = active && dialog?.kind === 'peek' ? dialog.propertyId : null;
  const selectedId = sheetId ?? peekId;
  const opened = sheetId ? 'sheet' : peekId ? 'peek' : '';
  const [hoveredId, setHoveredId] = useState(null);
  const [locatedAddress, setLocatedAddress] = useState(null);
  const [isLocatingAddress, setIsLocatingAddress] = useState(false);
  const selectedProperty = useMemo(() => properties.find(property => property.id === selectedId) || null, [properties, selectedId]);

  useEffect(() => { saveCatalogView(sessionStorage, user?.id, { filters, sort, followMap, view: chosenView, picked: pickedIds }); }, [chosenView, filters, followMap, pickedIds, sort, user?.id]);
  // Filtro ou ordem novos: a parede de fotos recomeça do primeiro.
  useEffect(() => { photosRef.current?.scrollTo?.({ top: 0 }); }, [filters, sort]);

  // Tela cheia: o mapa cobre o sistema (a ficha, avisos e janelas continuam por cima) e, quando o navegador
  // permite, também entra em tela cheia de verdade. Sair da tela cheia do navegador volta ao normal.
  const toggleMapExpanded = () => {
    if (mapExpanded) { closeLayer('full'); return; }
    document.documentElement.requestFullscreen?.().catch(() => {});
    layers.open('full', { kind: 'full' });
  };
  useEffect(() => {
    if (!mapExpanded) return undefined;
    const leaveWithBrowser = () => { if (!document.fullscreenElement) closeLayer('full'); };
    document.addEventListener('fullscreenchange', leaveWithBrowser);
    return () => {
      document.removeEventListener('fullscreenchange', leaveWithBrowser);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [closeLayer, mapExpanded]);
  // Esc fecha o resumo do mapa e, sem ele, sai da tela cheia. As janelas cuidam do próprio Esc.
  useEffect(() => {
    if (!active || (opened !== 'peek' && !mapExpanded)) return undefined;
    const handleEscape = event => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      if (opened === 'peek') closeDialog(); else closeLayer('full');
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [active, closeDialog, closeLayer, mapExpanded, opened]);

  // Ficha pedida por um link de outra tela (tarefas, Dashboard, agenda): um filtro guardado não pode esconder o imóvel.
  const linkedId = layers.layer === 0 ? sheetId : null;
  useEffect(() => {
    const property = linkedId && properties.find(item => item.id === linkedId);
    if (property) setFilters(current => (propertyFilter(current)(property) ? current : initialFilters));
  }, [linkedId, properties]);
  // O imóvel da ficha, ou do resumo, não existe mais: ela fecha.
  const missing = Boolean(selectedId) && !isLoading && !loadError && !selectedProperty;
  useEffect(() => { if (missing) goBack({ property: null }); }, [goBack, layers.key, missing]);

  const address = params.toString();
  // Link do Dashboard com filtro (imóveis para confirmar): ele vale no lugar do que estava guardado, e o mapa não limita a lista.
  useEffect(() => {
    if (!active) return;
    const requested = readPropertiesLink(new URLSearchParams(address));
    if (!requested) return;
    setFilters(requested);
    setFollowMap(false);
    replace(PROPERTIES_LINK_USED);
  }, [active, address, replace]);

  // Ponto escolhido no mapa: a foto dele aparece na parede ao lado.
  useEffect(() => {
    if (opened !== 'peek' || !selectedId) return undefined;
    const frame = requestAnimationFrame(() => photosRef.current?.querySelector(`[data-property-id="${selectedId}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [opened, selectedId]);

  const cities = useMemo(() => uniqueSorted(properties.map(item => item.city)), [properties]);
  const types = useMemo(() => uniqueSorted(properties.map(item => item.propertyType)), [properties]);
  const unconfirmedIds = useMemo(() => new Set(properties.filter(needsConfirmation).map(item => item.id)), [properties]);
  const filtered = useMemo(() => properties.filter(propertyFilter(filters)), [filters, properties]);
  // Régua, cidades e pendências contam com os demais filtros, para dar para trocar uma escolha pela outra direto.
  const priceBands = useMemo(() => {
    const counts = {};
    properties.filter(propertyFilter({ ...filters, minPrice: '', maxPrice: '', priceBands: '' })).forEach(property => { const key = priceBandOf(property); counts[key] = (counts[key] || 0) + 1; });
    return PRICE_BANDS.map(band => ({ ...band, count: counts[band.key] || 0 }));
  }, [filters, properties]);
  const cityCounts = useMemo(() => {
    const counts = new Map();
    properties.filter(propertyFilter({ ...filters, city: '' })).forEach(property => {
      const city = String(property.city || '').trim();
      if (city) counts.set(city, (counts.get(city) || 0) + 1);
    });
    if (filters.city && !counts.has(filters.city)) counts.set(filters.city, 0);
    return [...counts].sort(([first], [second]) => compareCities(first, second)).map(([city, count]) => ({ city, count, color: propertyCityColor(city) }));
  }, [filters, properties]);
  const pendingCounts = useMemo(() => {
    const others = filters.pending ? properties.filter(propertyFilter({ ...filters, pending: '' })) : filtered;
    return { availability: others.filter(property => unconfirmedIds.has(property.id)).length, incomplete: others.filter(property => propertyGaps(property).length).length };
  }, [filtered, filters, properties, unconfirmedIds]);
  const listed = useMemo(() => sortProperties(followMap ? propertiesInArea(filtered, mapArea) : filtered, sort), [filtered, followMap, mapArea, sort]);
  const chips = useMemo(() => filterChips(filters), [filters]);
  const pickedSet = useMemo(() => new Set(pickedIds), [pickedIds]);
  // Na ordem em que foram separados; um imóvel excluído some daqui.
  const pickedProperties = useMemo(() => pickedIds.map(id => properties.find(property => property.id === id)).filter(Boolean), [pickedIds, properties]);
  const nearbyProperties = useMemo(() => locatedAddress ? properties.filter(property => hasCoordinates(property) && distanceInMeters(locatedAddress, property) <= 80).slice(0, 5) : [], [locatedAddress, properties]);
  const { search: searchText, city: cityFilter, ...attributeFilters } = filters;

  const updateFilter = useCallback((field, value) => setFilters(current => {
    const next = setFilter(current, field, value);
    if (field !== 'propertyType') return next;
    // Andar só existe em apartamento, e configuração do terreno em casa e sobrado.
    return { ...next, ...(value === 'Apartamento' ? {} : { floorGroup: '' }), ...(['Casa', 'Sobrado'].includes(value) ? {} : { landConfiguration: '' }) };
  }), []);
  const clearFilters = () => setFilters(initialFilters);
  const removeChip = field => setFilters(current => field === 'price' ? { ...current, minPrice: '', maxPrice: '', priceBands: '' } : { ...current, [field]: '' });

  const showMap = () => { if (!showsMap) setChosenView(mobile ? 'map' : 'split'); };
  const openSheet = useCallback(property => pushOver({ property: property.id }), [pushOver]);
  // Aberta pelo resumo do mapa, a ficha volta para ele; aberta pela foto, só fecha.
  const openSheetFromPeek = property => push({ property: property.id }, { fromPeek: true });
  const closeSheet = () => goBack({ property: null });
  // Outra janela toma o lugar da que só levou até ela; por cima do resto, abre uma camada nova.
  const show = (next, over = ['filters']) => { if (over.includes(dialog?.kind)) swapDialog(next); else openDialog(next); };
  const selectOnMap = property => {
    if (property) show({ kind: 'peek', propertyId: property.id }, ['peek']);
    else if (peekId) closeDialog();
  };
  const closePeek = () => selectOnMap(null);
  const togglePick = useCallback(id => setPickedIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]), []);
  const clearPicks = () => {
    setPickedIds([]);
    toast('Separados limpos.', { action: { label: 'Desfazer', onClick: () => setPickedIds(current => [...new Set([...pickedIds, ...current])]) } });
  };
  const goTo = property => { if (hasCoordinates(property)) setFocusPoint({ latitude: property.latitude, longitude: property.longitude }); };
  const showOnMap = property => {
    showMap();
    if (layers.state.fromPeek) closeSheet(); else swapDialog({ kind: 'peek', propertyId: property.id }, { property: null });
    goTo(property);
  };

  const openSearchResult = property => { setLocatedAddress(null); if (showsMap) goTo(property); openSheet(property); };
  const openAddressResult = async suggestion => {
    showMap();
    setIsLocatingAddress(true);
    try {
      const result = await geocodePropertyPlace(suggestion.placeId);
      selectOnMap(null);
      // O texto era um endereço: como filtro, ele esconderia todos os imóveis.
      setFilters(current => ({ ...current, search: '' }));
      setLocatedAddress(result);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setIsLocatingAddress(false);
    }
  };

  // O imóvel já está salvo: se os interessados não carregarem, só não há aviso. `inSheet`: a ficha dele está aberta, com os nomes.
  const tellWhoWants = async (property, inSheet) => {
    const { leads } = await fetchLeads().catch(() => ({ leads: [] }));
    const count = leadsFor(property, leads).filter(item => !item.reason).length;
    if (!count) return;
    const message = `${count === 1 ? '1 interessado procura' : `${count} interessados procuram`} um imóvel assim.`;
    if (inSheet) toast(`${message} Veja na ficha.`, { duration: 8000 });
    else toast(message, { duration: 8000, action: { label: 'Ver quem', onClick: () => { if (layers.has('property')) replace({ property: property.id }); else openSheet(property); } } });
  };

  const openForm = (location = null) => show({ kind: 'form', property: null, location }, ['filters', 'peek']);
  const createAtLocation = location => { setLocatedAddress(null); openForm(location); };
  const submitForm = async form => {
    const editing = dialog.property;
    const saved = await saveProperty(editing, form);
    if (!saved) return;
    // O mapa vai até o imóvel novo (ou que mudou de lugar) e fica nele.
    if (!editing || Number(editing.latitude) !== Number(saved.latitude) || Number(editing.longitude) !== Number(saved.longitude)) goTo(saved);
    const hiddenByFilters = !editing && !propertyFilter(filters)(saved);
    if (hiddenByFilters) clearFilters();
    setLocatedAddress(null);
    layers.setUnsaved(false);
    // O cadastro novo dá lugar ao imóvel: voltar não reabre o formulário.
    if (editing) closeDialog(); else if (showsMap) swapDialog({ kind: 'peek', propertyId: saved.id }); else openSheet(saved);
    toast.success(editing ? 'Imóvel atualizado.' : hiddenByFilters ? 'Imóvel cadastrado. Os filtros foram limpos para mostrá-lo.' : 'Imóvel cadastrado.');
    if (worthTelling(editing, saved)) void tellWhoWants(saved, Boolean(editing) || !showsMap);
  };
  const confirmDelete = async () => {
    const { property } = dialog;
    if (!await removeProperty(property)) return;
    setPickedIds(current => current.filter(id => id !== property.id));
    // Saem a pergunta, a ficha e, se ela veio do mapa, o resumo.
    layers.closeLast(layers.state.fromPeek ? 3 : 2, { property: null });
    toast.success('Imóvel excluído.');
  };

  const { job } = listingRefresh;
  const listingRefreshLabel = listingRefresh.error && job ? 'Retomar atualização'
    : ['running', 'waiting'].includes(job?.status) ? 'Acompanhar atualização'
      : ['paused', 'cancelled'].includes(job?.status) && job.pendingCount > 0 ? 'Retomar atualização' : 'Atualizar Imóveis';
  const listingRefreshTotal = useMemo(() => properties.filter(property => /https?:\/\/(?:www\.)?motiveimoveis\.com/i.test(property.sourceUrl || '')).length, [properties]);
  const openListingRefresh = () => { show({ kind: 'refresh' }); void listingRefresh.refresh(); };
  const refreshDisabled = !listingRefreshTotal && !job;

  // Largura das fotos ao lado do mapa: arrastando a divisa ou com as setas do teclado.
  const resizeTo = share => setPhotosShare(Math.min(SPLIT.max, Math.max(SPLIT.min, share)));
  const dragDivider = event => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = panesRef.current.getBoundingClientRect();
    resizeTo((event.clientX - box.left) / box.width * 100);
  };

  const search = <PropertyAddressSearch compact value={filters.search} onChange={value => updateFilter('search', value)} onClear={() => updateFilter('search', '')} properties={properties} onSelectProperty={openSearchResult} onSelectAddress={openAddressResult} placeholder="Imóvel ou endereço" label="Buscar imóvel por nome, código, bairro ou proprietário, ou um endereço" />;
  const activeFilterCount = chips.filter(chip => chip.field !== 'search').length;
  const moreCount = MORE_FILTERS.filter(field => filters[field]).length + Number(Boolean(filters.minPrice || filters.maxPrice));
  const resultsBar = className => <ResultsBar inline={view === 'map'} className={className} listed={listed.length} total={filtered.length} withoutLocation={filtered.filter(property => !hasCoordinates(property)).length}
    area={mapOpened ? { on: followMap, limited: listed.length !== filtered.length, onToggle: () => setFollowMap(current => !current) } : null}
    sort={sort} onSort={view === 'map' ? undefined : setSort} pending={filters.pending} pendingCounts={pendingCounts} onPending={value => updateFilter('pending', value)}
    chips={chips} onRemoveChip={removeChip} onClear={clearFilters} />;
  const ready = !isLoading && !loadError;
  const split = view === 'split';

  return <div className="relative flex h-full min-h-[400px] flex-col overflow-hidden bg-white">
    {active && toolbarTarget && createPortal(<div className="flex items-center gap-2">
      <BandToggle label="Como ver os imóveis" options={VIEW_OPTIONS} value={view} onChange={setChosenView} shortLabels />
      <Button variant="bandSoft" onClick={openListingRefresh} disabled={refreshDisabled}><RefreshCw className="h-4 w-4" aria-hidden="true" />{listingRefreshLabel}</Button>
      <Button variant="band" onClick={() => openForm()}><Plus className="h-4 w-4" aria-hidden="true" />Cadastrar imóvel</Button>
    </div>, toolbarTarget)}

    <div className="relative min-h-0 flex-1">
      {/* Só com fotos a página rola inteira; com o mapa, a régua e os filtros ficam e rola só a parede de fotos. */}
      <div className={`flex h-full flex-col ${view === 'photos' ? 'overflow-y-auto overscroll-contain' : 'overflow-hidden'}`}>
        {!(mobile && view === 'map') && <div className="process-band shrink-0 px-3 pb-3 lg:px-7 lg:pb-4 lg:pt-0.5 compact:px-4 compact:pb-3">
          <p className="pb-1.5 text-xs text-marca-300 lg:hidden">Preço, em mil reais</p>
          <PriceRuler bands={priceBands} selected={filters.priceBands ? filters.priceBands.split(',') : []} onToggle={key => setFilters(current => togglePriceBand(current, key))} />
        </div>}
        <section aria-label="Busca e filtros" className="sticky top-0 z-40 flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 py-2 lg:px-7 lg:py-2.5 compact:px-4 compact:py-2">
          {!mapExpanded && <div className="min-w-0 flex-[1_1_10rem]">{search}</div>}
          {mobile ? <button type="button" aria-expanded={dialog?.kind === 'filters'} onClick={() => openDialog({ kind: 'filters' })} aria-label={activeFilterCount ? `Filtros (${activeFilterCount} em uso)` : 'Filtros'} className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${activeFilterCount ? 'border-primary bg-primary/10 text-primary' : 'border-gray-300 bg-white text-slate-700'}`}>
            <SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
            {activeFilterCount > 0 && <span className="absolute -right-1.5 -top-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white">{activeFilterCount}</span>}
          </button> : <PropertyFilters filters={filters} cities={cities} types={types} onChange={updateFilter} moreCount={moreCount} />}
        </section>
        {view === 'map' && ready && !mobile && resultsBar('shrink-0 border-b border-slate-200 px-7 py-1.5 compact:px-4')}

        <div ref={panesRef} className={`relative flex ${view === 'photos' ? '' : 'min-h-0 flex-1'}`}>
          <section ref={photosRef} aria-label="Fotos dos imóveis" style={split ? { flex: `0 0 ${photosShare}%` } : undefined} className={`${view === 'map' ? 'hidden' : 'block'} min-w-0 flex-1 px-3 pb-24 pt-2 lg:px-7 lg:pb-7 lg:pt-3 compact:px-4 ${split ? 'thin-scrollbar overflow-y-auto overscroll-contain' : ''}`}>
            {ready && properties.length > 0 && resultsBar('pb-3')}
            {isLoading ? <div role="status" className="grid gap-x-4 gap-y-6 pt-2 [grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr))]"><span className="sr-only">Carregando imóveis…</span>{Array.from({ length: 9 }, (_, index) => <span key={index} aria-hidden="true" className="block motion-safe:animate-pulse"><span className="block aspect-[4/3] rounded-lg bg-slate-100" /><span className="mt-3 block h-4 w-1/2 rounded bg-slate-100" /><span className="mt-2 block h-3 w-4/5 rounded bg-slate-100" /></span>)}</div>
              : loadError ? <EmptyState icon={Building2} title="Os imóveis não carregaram" description={loadError} action={<Button variant="secondary" onClick={loadProperties}><RefreshCw className="h-4 w-4" aria-hidden="true" />Tentar de novo</Button>} />
                : listed.length ? <div className={`grid gap-x-4 gap-y-6 ${split ? '[grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr))]' : '[grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr))]'}`}>
                  {listed.map(property => <PropertyPhotoCard key={property.id} property={property} highlighted={hoveredId === property.id || selectedId === property.id} picked={pickedSet.has(property.id)} picking={pickedIds.length > 0} pending={filters.pending} isFavoriteUpdating={favoritePending.has(property.id)} onOpen={openSheet} onHover={setHoveredId} onToggleFavorite={toggleFavorite} onTogglePick={togglePick} />)}
                </div>
                  : filtered.length ? <EmptyState icon={MapPin} title="Nenhum imóvel nesta área" description={showsMap ? 'Mova o mapa ou afaste o zoom para ver mais imóveis.' : 'As fotos seguem a área em que o mapa parou.'} action={showsMap ? <Button variant="secondary" onClick={() => setFitRequest(current => current + 1)}>Ver todos no mapa</Button>
                    : <div className="flex flex-wrap justify-center gap-2"><Button variant="secondary" onClick={() => setChosenView('map')}>Voltar ao mapa</Button><Button onClick={() => setFollowMap(false)}>Ver todos os imóveis</Button></div>} />
                    : properties.length ? <EmptyState icon={Building2} title="Nenhum imóvel com esses filtros" description="Tire um filtro ou escolha outra faixa de preço." action={<Button variant="secondary" onClick={clearFilters}>Limpar filtros</Button>} />
                      : <EmptyState icon={Building2} title="Nenhum imóvel cadastrado" description="Cadastre o primeiro para ele aparecer aqui e no mapa." action={<Button onClick={() => openForm()}><Plus className="h-4 w-4" aria-hidden="true" />Cadastrar imóvel</Button>} />}
          </section>
          {split && !mapExpanded && <div role="separator" tabIndex={0} aria-label="Largura das fotos" aria-orientation="vertical" aria-valuemin={SPLIT.min} aria-valuemax={SPLIT.max} aria-valuenow={Math.round(photosShare)} title="Arraste para mudar a largura"
            onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)} onPointerMove={dragDivider}
            onKeyDown={event => { const step = { ArrowLeft: -4, ArrowRight: 4 }[event.key]; if (step) { event.preventDefault(); resizeTo(photosShare + step); } }}
            className="relative z-10 w-1.5 shrink-0 cursor-col-resize touch-none bg-slate-200 transition-colors hover:bg-primary focus-visible:bg-primary focus-visible:outline-none" />}
          {mapOpened && <section aria-label="Mapa dos imóveis" className={`${showsMap || mapExpanded ? '' : 'hidden'} ${mapExpanded ? 'fixed inset-0 z-[82]' : 'relative min-w-0 flex-1'} overflow-hidden bg-slate-100`}>
            <PropertyMap properties={filtered} selectedPropertyId={selectedId} hoveredPropertyId={hoveredId} locatedAddress={locatedAddress} placeFilter={`${searchText.trim()}|${cityFilter}`} attributeFilter={JSON.stringify(attributeFilters)} focusPoint={focusPoint} fitRequest={fitRequest} onAreaChange={setMapArea} onSelect={selectOnMap} onHover={setHoveredId} onCreateAtLocation={createAtLocation} expanded={mapExpanded} onToggleExpanded={toggleMapExpanded} />
            <div className="absolute left-3 right-3 top-3 z-20 lg:right-auto lg:w-[min(440px,calc(100%-24px))]">
              {mapExpanded && search}
              {mobile && <CityLegend cities={cityCounts} activeCity={filters.city} onToggle={city => updateFilter('city', filters.city === city ? '' : city)} className={`no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1 ${mapExpanded ? 'mt-2' : ''}`} />}
              {isLocatingAddress && <p role="status" className="mt-2 flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-medium text-slate-700 shadow-lg"><Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />Localizando endereço no mapa…</p>}
              {locatedAddress && !isLocatingAddress && <div className="mt-2 rounded-xl bg-white p-4 shadow-xl">
                <p className="text-[13px] text-slate-600">Endereço localizado</p>
                <p className="mt-0.5 text-sm font-semibold leading-5 text-slate-900">{locatedAddress.formattedAddress || locatedAddress.address}</p>
                {nearbyProperties.length > 0 && <div className="mt-3 border-t border-slate-100 pt-2.5"><p className="text-[13px] font-medium text-amber-700">Já há {plural(nearbyProperties.length, 'imóvel cadastrado', 'imóveis cadastrados')} neste ponto</p>{nearbyProperties.slice(0, 3).map(property => <button key={property.id} type="button" onClick={() => openSearchResult(property)} className="block min-h-9 w-full truncate rounded-lg text-left text-sm font-medium text-slate-800 hover:text-primary hover:underline">{[property.code, property.title].filter(Boolean).join(', ')}</button>)}</div>}
                <div className="mt-3 flex justify-end gap-2"><Button variant="ghost" size="sm" onClick={() => setLocatedAddress(null)}>Limpar</Button><Button size="sm" onClick={() => openForm(locatedAddress)}><Plus className="h-4 w-4" aria-hidden="true" />Cadastrar neste endereço</Button></div>
              </div>}
            </div>
            {/* Acima do logo do Google (que não pode ficar coberto) e longe dos botões do mapa, à direita. */}
            {!mobile && opened !== 'peek' && <CityLegend cities={cityCounts} activeCity={filters.city} onToggle={city => updateFilter('city', filters.city === city ? '' : city)} className="absolute bottom-8 left-3 z-10 flex max-w-[calc(100%-80px)] flex-wrap gap-1.5" />}
            {opened === 'peek' && selectedProperty && <PropertyPeek property={selectedProperty} picked={pickedSet.has(selectedProperty.id)} onOpen={openSheetFromPeek} onTogglePick={togglePick} onClose={closePeek} />}
          </section>}
        </div>
      </div>
      {/* Sem fotos na lista ele cobriria o botão do aviso, que já diz como sair dali. */}
      {mobile && !mapExpanded && ready && !(view === 'map' ? opened === 'peek' : !listed.length) && <button type="button" onClick={() => setChosenView(view === 'map' ? 'photos' : 'map')} className="absolute bottom-5 left-1/2 z-30 inline-flex h-11 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-5 text-sm font-semibold text-white shadow-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30">
        {view === 'map' ? <><Images className="h-4 w-4" aria-hidden="true" />Ver fotos<span className="tabular-nums">{listed.length}</span></> : <><MapIcon className="h-4 w-4" aria-hidden="true" />Ver mapa</>}
      </button>}
    </div>

    <ClientPicks properties={pickedProperties} open={active && dialog?.kind === 'picks'} onOpen={() => openDialog({ kind: 'picks' })} onClose={closeDialog} onRemove={togglePick} onClear={clearPicks} onOpenProperty={openSheet} />

    {active && mobile && dialog?.kind === 'filters' && <MobileFilters filters={filters} cities={cities} types={types} onChange={updateFilter} onClear={clearFilters} hasFilters={chips.length > 0} resultLabel={`Ver ${plural(filtered.length, 'imóvel', 'imóveis')}`} onClose={closeDialog}
      actions={<><Button variant="secondary" size="lg" onClick={openListingRefresh} disabled={refreshDisabled} className="w-full"><RefreshCw className="h-4 w-4" aria-hidden="true" />{listingRefreshLabel}</Button><Button variant="secondary" size="lg" onClick={() => openForm()} className="w-full"><Plus className="h-4 w-4" aria-hidden="true" />Cadastrar imóvel</Button></>} />}
    {selectedProperty && opened === 'sheet' && <PropertySheet key={selectedProperty.id} property={selectedProperty} active={active && !['form', 'delete'].includes(dialog?.kind)} picked={pickedSet.has(selectedProperty.id)} isFavoriteUpdating={favoritePending.has(selectedProperty.id)} canManageEngineerings={canManageEngineerings} engineeringRevision={engineeringRevision}
      viewingPhotos={dialog?.kind === 'photos'} onViewPhotos={() => openDialog({ kind: 'photos' })} onClosePhotos={closeDialog}
      onClose={closeSheet} onEdit={() => openDialog({ kind: 'form', property: selectedProperty })} onDelete={() => openDialog({ kind: 'delete', property: selectedProperty })} onToggleFavorite={toggleFavorite} onTogglePick={togglePick} onShowOnMap={showOnMap} onOpenEngineering={onOpenEngineering} onCreateEngineering={onCreateEngineering} />}
    {active && dialog?.kind === 'form' && <PropertyFormModal key={`form-${dialog.property?.id || 'new'}`} property={dialog.property} initialLocation={dialog.location || null} properties={properties} onClose={closeDialog} onSave={submitForm} onUnsaved={layers.setUnsaved} isSaving={isSaving} />}
    {active && dialog?.kind === 'refresh' && <RefreshListingsModal total={listingRefreshTotal} {...listingRefresh} onClose={closeDialog} onStart={listingRefresh.start} onResume={listingRefresh.resume} onCancel={listingRefresh.cancel} onRetry={listingRefresh.refresh} />}
    {active && dialog?.kind === 'delete' && <DeletePropertyDialog property={dialog.property} onClose={closeDialog} onConfirm={confirmDelete} isDeleting={isDeleting} />}
  </div>;
}
