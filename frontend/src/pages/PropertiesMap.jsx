import useMobileLayout from '../hooks/useMobileLayout';
import usePropertyListingRefresh from '../hooks/usePropertyListingRefresh';
import FancySelect from '../components/FancySelect';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import PropertyEngineeringSummary from '../components/engineering/PropertyEngineeringSummary';
import {
  AlertTriangle,
  Bath,
  BedDouble,
  Building2,
  CalendarCheck,
  CalendarPlus,
  Car,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FilterX,
  Globe2,
  Home,
  Image as ImageIcon,
  Images,
  LandPlot,
  Loader2,
  MapPin,
  Maximize2,
  Megaphone,
  MessageCircle,
  Minimize2,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  RefreshCw,
  Ruler,
  Search,
  Share2,
  ShowerHead,
  SlidersHorizontal,
  Star,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import Button from '../components/ui/Button';
import useDialog from '../components/ui/useDialog';
import { compactControlClass } from '../components/ui/styles';
import { EmptyState, LoadingState } from '../components/ui/FeedbackState';
import StatusBadge from '../components/ui/StatusBadge';
import { toast } from 'sonner';
import PropertyMap from '../components/properties/PropertyMap';
import PropertyFormModal from '../components/properties/PropertyFormModal';
import PropertyAddressSearch from '../components/properties/PropertyAddressSearch';
import PropertyPhotoViewer from '../components/properties/PropertyPhotoViewer';
import RefreshListingsModal from '../components/properties/RefreshListingsModal';
import { downloadPhoto, downloadPhotosZip, safeFileName, zipEntryNames } from '../utils/photoDownload';
import { LAND_CONFIGURATIONS, LAND_CONFIGURATION_RANGES, landConfigurationOptionLabel, propertyLandConfiguration } from '../utils/landConfiguration';
import { AVAILABILITY_REVIEW_DAYS, PROPERTY_CITY_PRIORITY, PROPERTY_STATUSES, propertyCityColor } from '../components/properties/propertyConstants';
import { createProperty, deleteProperty, fetchProperties, fetchPropertyDrivePhotos, geocodePropertyPlace, propertyDriveImageUrl, setPropertyFavorite, updateProperty } from '../services/api';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const initialFilters = { search: '', status: '', city: '', propertyType: '', bedrooms: '', floorGroup: '', suite: '', landConfiguration: '', minPrice: '', maxPrice: '' };

const formatDate = value => value ? new Date(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : 'Não confirmada';
const whatsappDigits = value => String(value || '').replace(/\D/g, '');
const formatWhatsapp = value => {
  const digits = whatsappDigits(value);
  const local = digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits;
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  return value || '';
};
const propertyCoverUrl = property => property?.photoUrl || (property?.driveCoverFileId ? propertyDriveImageUrl(property.driveCoverFileId) : '');
const priceFilterNumber = value => {
  const digits = String(value || '').replace(/\D/g, '');
  return digits ? Number(digits) : null;
};
const formatPriceFilterInput = value => {
  const parsed = priceFilterNumber(value);
  return parsed === null ? '' : parsed.toLocaleString('pt-BR');
};

function PriceRangeFilter({ minPrice, maxPrice, onChange }) {
  return <div>
    <span className="mb-1.5 block text-xs font-bold text-gray-600">Faixa de valor</span>
    <div className="grid grid-cols-2 gap-2">
      <label className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">R$</span><input type="text" inputMode="numeric" aria-label="Valor mínimo" value={minPrice} onChange={event => onChange('minPrice', formatPriceFilterInput(event.target.value))} placeholder="Mínimo" className={`${compactControlClass} pl-9`} /></label>
      <label className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">R$</span><input type="text" inputMode="numeric" aria-label="Valor máximo" value={maxPrice} onChange={event => onChange('maxPrice', formatPriceFilterInput(event.target.value))} placeholder="Máximo" className={`${compactControlClass} pl-9`} /></label>
    </div>
  </div>;
}

const cleanPropertyTitle = value => String(value || '')
  .replace(/^\s*\d+(?:[.,]\d+)?\s*[-–]\s*/i, '')
  .replace(/\s*[-–]\s*\d+\s*(?:dorm(?:it[oó]rios?)?|quartos?).*$/i, '')
  .replace(/\s*,?\s*R\$\s*[\d.\s]+(?:,\d{2})?\s*$/i, '')
  .replace(/\s+/g, ' ')
  .trim();

const cleanCondominiumName = value => {
  const candidate = String(value || '')
    .split(/\s+\*\s+|\s+\|\s+|[.;]/)[0]
    .replace(/\s+[-–—]\s+.*$/, '')
    .replace(/\s+\d+\s*(?:dorm(?:it[oó]rios?)?|quartos?|metros?|m²).*$/i, '')
    .replace(/\s+\d+[º°]\s*(?:andar)?.*$/i, '')
    .replace(/\s+(?:em|no|na)\s+(?:sumar[eé]|hortol[aâ]ndia|nova odessa|americana|paul[ií]nia|campinas|monte mor).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!candidate || candidate.length < 3 || candidate.length > 70) return '';
  if (/^(?:fechado|com|possui|valor|mensal|r\$|de|e)\b/i.test(candidate)) return '';
  return candidate;
};

const condominiumFromProperty = property => {
  const addressAndDescription = [property.address, property.description].filter(Boolean).join(' | ');
  const condominium = addressAndDescription.match(/\bcondom[ií]nio\s+(.{3,120})/i);
  const condominiumName = cleanCondominiumName(condominium?.[1]);
  if (condominiumName) return condominiumName;
  const residential = String(property.description || '').match(/\bresidencial\s+(.{3,120})/i);
  return cleanCondominiumName(residential?.[1]);
};

const propertyCardTitle = property => {
  const type = String(property.propertyType || '').toLocaleLowerCase('pt-BR');
  const condominium = condominiumFromProperty(property);
  const storedTitle = cleanPropertyTitle(property.title);
  const titleWasAutomaticallyGenerated = storedTitle.localeCompare(String(property.neighborhood || ''), 'pt-BR', { sensitivity: 'base' }) === 0;
  if (storedTitle && !titleWasAutomaticallyGenerated) return storedTitle;
  if (type.includes('apartamento')) return condominium || property.neighborhood || storedTitle || 'Apartamento';
  if ((type.includes('casa') || type.includes('sobrado')) && condominium) return condominium;
  return property.neighborhood || storedTitle || property.propertyType || 'Imóvel';
};

const distanceInMeters = (first, second) => {
  const toRadians = value => value * Math.PI / 180;
  const earthRadius = 6371000;
  const latitudeDelta = toRadians(Number(second.latitude) - Number(first.latitude));
  const longitudeDelta = toRadians(Number(second.longitude) - Number(first.longitude));
  const latitude1 = toRadians(Number(first.latitude));
  const latitude2 = toRadians(Number(second.latitude));
  const value = Math.sin(latitudeDelta / 2) ** 2 + Math.cos(latitude1) * Math.cos(latitude2) * Math.sin(longitudeDelta / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};

function PropertyListCard({ property, selected, highlighted, onClick, onHover, onToggleFavorite, isFavoriteUpdating }) {
  const displayTitle = propertyCardTitle(property);
  const coverUrl = propertyCoverUrl(property);
  const driveCoverUrl = property.driveCoverFileId ? propertyDriveImageUrl(property.driveCoverFileId) : '';
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <div data-property-id={property.id} onMouseEnter={() => onHover(property.id)} onMouseLeave={() => onHover(null)} className={`relative w-full overflow-hidden rounded-xl border bg-white text-left transition [content-visibility:auto] [contain-intrinsic-size:76px] ${selected ? 'border-primary shadow-[0_6px_18px_rgba(49,91,120,0.14)] ring-2 ring-primary/10' : highlighted ? 'border-primary/50 shadow-sm ring-2 ring-primary/5' : 'border-slate-200/80 hover:border-primary/25 hover:shadow-sm'}`}>
      <button type="button" onClick={onClick} className="block w-full text-left">
        <div className="flex gap-2.5 p-2.5">
        <div className="flex h-[52px] w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100">
          {coverUrl && !imageFailed ? <img src={coverUrl} alt="" loading="lazy" decoding="async" onError={event => { if (driveCoverUrl && !event.currentTarget.dataset.driveFallback && event.currentTarget.src !== driveCoverUrl) { event.currentTarget.dataset.driveFallback = 'true'; event.currentTarget.src = driveCoverUrl; return; } setImageFailed(true); }} className="h-full w-full object-cover" /> : <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 text-gray-300"><ImageIcon className="h-5 w-5" /><span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide">Sem foto</span></div>}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1.5"><p className="line-clamp-2 pr-7 text-sm font-bold leading-4 text-gray-900" title={displayTitle}>{displayTitle}</p><ChevronRight className="h-4 w-4 shrink-0 text-gray-300" /></div>
          <p className="mt-0.5 text-sm font-bold leading-5 text-primary">{property.price ? currency.format(property.price) : 'Valor não informado'}</p>
          <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[10px] leading-4 text-gray-500">{property.code && <span className="shrink-0 font-bold text-gray-400">{property.code}</span>}{property.code && <span className="text-gray-300">·</span>}<StatusBadge status={property.status} size="xs" />{property.bedrooms !== null && property.bedrooms !== undefined && <span className="shrink-0">· {property.bedrooms} dorm.</span>}</div>
        </div>
        </div>
      </button>
      <button type="button" onClick={() => onToggleFavorite(property)} disabled={isFavoriteUpdating} aria-label={property.isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'} title={property.isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'} className={`absolute right-8 top-2 z-10 rounded-lg p-1.5 transition disabled:opacity-50 ${property.isFavorite ? 'bg-amber-50 text-amber-500 hover:bg-amber-100' : 'text-gray-300 hover:bg-amber-50 hover:text-amber-500'}`}>
        <Star className="h-4 w-4" fill={property.isFavorite ? 'currentColor' : 'none'} />
      </button>
    </div>
  );
}

const accentless = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');
const informed = value => value !== null && value !== undefined && value !== '';
const hasCoordinates = property => [property.latitude, property.longitude].every(value => informed(value) && Number.isFinite(Number(value)));

const cityPriority = new Map(PROPERTY_CITY_PRIORITY.map((city, index) => [city, index]));
const compareCities = (first, second) => (cityPriority.get(first) ?? PROPERTY_CITY_PRIORITY.length) - (cityPriority.get(second) ?? PROPERTY_CITY_PRIORITY.length)
  || first.localeCompare(second, 'pt-BR');

const propertyFilter = filters => {
  const search = filters.search.trim().toLocaleLowerCase('pt-BR');
  const searchDigits = search.replace(/\D/g, '');
  const minPrice = priceFilterNumber(filters.minPrice);
  const maxPrice = priceFilterNumber(filters.maxPrice);
  return property => {
    const matchesText = [property.title, property.code, property.address, property.neighborhood, property.ownerName].some(value => String(value || '').toLocaleLowerCase('pt-BR').includes(search));
    const matchesWhatsapp = searchDigits && whatsappDigits(property.ownerWhatsapp).includes(searchDigits);
    if (search && !matchesText && !matchesWhatsapp) return false;
    if (filters.status && property.status !== filters.status) return false;
    if (filters.city && property.city !== filters.city) return false;
    if (filters.propertyType && property.propertyType !== filters.propertyType) return false;
    if (filters.bedrooms && Number(property.bedrooms || 0) < Number(filters.bedrooms)) return false;
    if (filters.floorGroup === 'ground' && (property.floor === null || property.floor === undefined || Number(property.floor) !== 0)) return false;
    if (filters.floorGroup === 'upper' && (property.floor === null || property.floor === undefined || Number(property.floor) < 1)) return false;
    if (filters.floorGroup === 'unknown' && property.floor !== null && property.floor !== undefined) return false;
    if (filters.suite === 'yes' && (property.suites === null || property.suites === undefined || Number(property.suites) < 1)) return false;
    if (filters.suite === 'no' && Number(property.suites || 0) > 0) return false;
    if (filters.landConfiguration === 'unknown' && propertyLandConfiguration(property)) return false;
    if (filters.landConfiguration && filters.landConfiguration !== 'unknown' && propertyLandConfiguration(property) !== filters.landConfiguration) return false;
    const hasPrice = property.price !== null && property.price !== undefined && property.price !== '' && Number.isFinite(Number(property.price));
    if ((minPrice !== null || maxPrice !== null) && !hasPrice) return false;
    if (minPrice !== null && Number(property.price) < minPrice) return false;
    if (maxPrice !== null && Number(property.price) > maxPrice) return false;
    return true;
  };
};

// Legenda que filtra: cada cidade com a cor do pin e a contagem; clicar de novo mostra todas.
function CityChips({ chips, activeCity, onToggle, className }) {
  if (!chips.length) return null;
  return <div role="group" aria-label="Filtrar o mapa por cidade" className={className}>
    {chips.map(({ city, count, color }) => {
      const active = activeCity === city;
      return <button key={city} type="button" aria-pressed={active} onClick={() => onToggle(city)} title={active ? 'Mostrar todas as cidades' : `Mostrar só ${city}`}
        className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-bold shadow-sm backdrop-blur transition ${active
          ? 'border-primary bg-primary text-white'
          : `border-gray-200 bg-white/95 text-gray-700 hover:border-primary/30 hover:text-primary ${activeCity ? 'opacity-75 hover:opacity-100' : ''}`}`}>
        <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white" style={{ backgroundColor: color }} aria-hidden="true" />
        {city}
        <span className={`tabular-nums ${active ? 'text-white/80' : 'text-gray-400'}`}>{count}</span>
      </button>;
    })}
  </div>;
}

// O endereço vindo do site já costuma trazer bairro e cidade: só acrescenta o que falta.
// Importações antigas gravaram o texto "Endereço não informado" no lugar do endereço.
const addressWords = value => accentless(value).split(/[^a-z0-9]+/).filter(word => word.length > 2);
const propertyAddressLines = property => {
  const rawStreet = String(property.address || '').trim();
  const street = /^endere[cç]o n[aã]o informado\.?$/i.test(rawStreet) ? '' : rawStreet;
  const streetWords = new Set(addressWords(street));
  // Já está no endereço se todas as palavras aparecem nele, em qualquer ordem
  // ("Porto Belo Condomínio" dentro de "CONDOMÍNIO PORTO BELO - Rua ...").
  const alreadyInStreet = value => {
    const words = addressWords(value);
    return words.length > 0 && words.every(word => streetWords.has(word));
  };
  const area = [property.neighborhood, property.city]
    .map(value => String(value || '').trim())
    .filter((value, index, list) => value && !alreadyInStreet(value) && list.findIndex(item => accentless(item) === accentless(value)) === index);
  return { street, area: area.join(' · ') };
};

const propertyMapsUrl = property => {
  const hasCoordinates = informed(property.latitude) && informed(property.longitude);
  const query = hasCoordinates ? `${property.latitude},${property.longitude}` : [property.address, property.neighborhood, property.city].filter(Boolean).join(', ');
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : '';
};

// Mesmo critério do Dashboard: nunca confirmada ou confirmada há AVAILABILITY_REVIEW_DAYS dias ou mais.
const propertyAvailability = value => {
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return { label: 'Disponibilidade nunca confirmada', stale: true };
  const now = new Date();
  const days = Math.max(0, Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())) / 86400000));
  const when = days === 0 ? 'hoje' : days === 1 ? 'ontem' : days < 60 ? `há ${days} dias` : days < 365 ? `há ${Math.floor(days / 30)} meses` : 'há mais de um ano';
  return { label: `Disponibilidade confirmada ${when}`, title: `Confirmada em ${formatDate(value)}`, stale: days >= AVAILABILITY_REVIEW_DAYS };
};

const propertySubtitle = property => [
  property.propertyType,
  property.propertyType === 'Apartamento' && informed(property.floor) ? (Number(property.floor) === 0 ? 'Térreo' : `${property.floor}º andar`) : null,
  property.condition,
].filter((value, index, list) => value && list.findIndex(item => accentless(item) === accentless(value)) === index).join(' · ');

const squareMeters = value => (informed(value) && Number(value) > 0 ? `${number.format(value)} m²` : null);
const oneDecimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const fileSize = bytes => (bytes >= 1048576 ? `${oneDecimal.format(bytes / 1048576)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

// As métricas mudam conforme o tipo: terreno não tem dormitório, casa mostra o terreno etc.
const propertyMetrics = property => {
  const type = accentless(property.propertyType);
  const bedrooms = { icon: BedDouble, label: 'Dorm.', value: property.bedrooms };
  const suites = { icon: Bath, label: 'Suítes', value: property.suites };
  const bathrooms = informed(property.bathrooms) ? [{ icon: ShowerHead, label: 'Banh.', value: property.bathrooms }] : [];
  const parking = { icon: Car, label: 'Vagas', value: property.parkingSpaces };
  const area = { icon: Ruler, label: 'Área', value: squareMeters(property.area) };
  const land = squareMeters(property.landArea) ? [{ icon: LandPlot, label: 'Terreno', value: squareMeters(property.landArea) }] : [];
  if (type === 'lote' || type === 'terreno') return [{ icon: LandPlot, label: 'Terreno', value: squareMeters(property.landArea) || squareMeters(property.area) }];
  if (type === 'comercial') return [area, ...bathrooms, parking];
  if (type === 'apartamento') return [bedrooms, suites, ...bathrooms, parking, area];
  return [bedrooms, suites, parking, area, ...land];
};

const plural = (count, singular, pluralForm) => `${count} ${Number(count) === 1 ? singular : pluralForm}`;

// Resumo para mandar ao cliente. Só bairro e cidade: o endereço exato fica com a imobiliária.
const propertyShareText = (property, title) => {
  const details = [
    Number(property.bedrooms) > 0 ? `${property.bedrooms} dorm.` : null,
    Number(property.suites) > 0 ? plural(property.suites, 'suíte', 'suítes') : null,
    Number(property.parkingSpaces) > 0 ? plural(property.parkingSpaces, 'vaga', 'vagas') : null,
    squareMeters(property.area),
  ].filter(Boolean).join(' · ');
  const region = [property.neighborhood, property.city].filter(Boolean).join(', ');
  return [
    `🏡 *${title}*${property.code ? ` (${property.code})` : ''}`,
    propertySubtitle(property),
    `💰 ${property.price ? currency.format(property.price) : 'Valor sob consulta'}`,
    details ? `📐 ${details}` : '',
    region ? `📍 ${region}` : '',
    property.sourceUrl ? `🔗 ${property.sourceUrl}` : '',
  ].filter(Boolean).join('\n');
};

const copyToClipboard = async (text, success) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(success);
  } catch {
    toast.error('Não foi possível copiar. Tente novamente.');
  }
};

function DetailMetric({ icon, label, value }) {
  const Icon = icon;
  const display = informed(value) ? String(value) : '—';
  return <div className="min-w-0 bg-white px-2.5 py-3"><Icon className="h-4 w-4 text-primary" aria-hidden="true" /><p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">{label}</p><p className="mt-0.5 truncate text-sm font-bold text-slate-800" title={display}>{display}</p></div>;
}

// Sem cor de texto aqui: cada botão define a sua (duas classes de cor competem e a errada pode vencer).
const headerIconBase = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition hover:bg-slate-100 disabled:opacity-50';
const headerIconClass = `${headerIconBase} text-gray-500 hover:text-gray-700`;

function PropertyDetail({ property, onClose, onEdit, onDelete, onToggleFavorite, isFavoriteUpdating, canManageEngineerings, onOpenEngineering, onCreateEngineering, engineeringRevision, active, mapExpanded = false }) {
  const mobile = useMobileLayout();
  const [drivePhotos, setDrivePhotos] = useState([]);
  const [activePhoto, setActivePhoto] = useState(0);
  const [failedPhotoIds, setFailedPhotoIds] = useState(() => new Set());
  const [isLoadingPhotos, setIsLoadingPhotos] = useState(Boolean(property.driveFolderUrl));
  const [expanded, setExpanded] = useState(false);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [photoDownload, setPhotoDownload] = useState(null);
  const titleId = useId();
  const panelRef = useRef(null);
  const titleRef = useRef(null);
  const actionsRef = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    let active = true;
    if (!property.driveFolderUrl) return undefined;
    fetchPropertyDrivePhotos(property.id)
      .then(result => active && setDrivePhotos(Array.isArray(result.files) ? result.files : []))
      .catch(() => active && setDrivePhotos([]))
      .finally(() => active && setIsLoadingPhotos(false));
    return () => { active = false; };
  }, [property.driveFolderUrl, property.id]);

  const siteCover = property.photoUrl ? [{ id: 'site-cover', name: property.title, url: property.photoUrl }] : [];
  const driveGallery = drivePhotos.map(file => ({ id: file.id, name: file.name, url: propertyDriveImageUrl(file.id), downloadable: true }));
  const gallery = [...siteCover, ...driveGallery].filter(photo => !failedPhotoIds.has(photo.id));
  if (!gallery.length && !siteCover.length && !isLoadingPhotos && propertyCoverUrl(property) && !failedPhotoIds.has('cover')) gallery.push({ id: 'cover', name: property.title, url: propertyCoverUrl(property) });
  const displayedPhotoIndex = Math.min(activePhoto, Math.max(0, gallery.length - 1));
  const displayedPhoto = gallery[displayedPhotoIndex];
  const copyOwnerWhatsapp = async () => {
    try {
      await navigator.clipboard.writeText(formatWhatsapp(property.ownerWhatsapp));
      toast.success('Contato do proprietário copiado.');
    } catch {
      toast.error('Não foi possível copiar o contato.');
    }
  };
  useEffect(() => {
    if (!active || !expanded) return;
    const previousFocus = document.activeElement;
    titleRef.current?.focus({ preventScroll: true });
    return () => {
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [active, expanded]);

  useEffect(() => {
    if (!active) return;
    const closeActions = event => {
      if (!actionsRef.current?.contains(event.target)) actionsRef.current?.removeAttribute('open');
    };
    const handleKey = event => {
      if (event.defaultPrevented || photosOpen) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (actionsRef.current?.open) {
          actionsRef.current.removeAttribute('open');
          actionsRef.current.querySelector('summary')?.focus();
        } else if (expanded) setExpanded(false);
        else closeRef.current();
      }
      if (event.key !== 'Tab' || !expanded) return;
      event.stopImmediatePropagation();
      const nodes = [...panelRef.current.querySelectorAll('button:not([disabled]), a[href], summary, [tabindex="0"]')]
        .filter(node => {
          const closedDetails = node.closest('details:not([open])');
          return node.getClientRects().length > 0 && (!closedDetails || closedDetails.firstElementChild === node);
        });
      const first = nodes[0], last = nodes.at(-1);
      if (!nodes.length) return;
      if (!nodes.includes(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('pointerdown', closeActions);
    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('pointerdown', closeActions);
      document.removeEventListener('keydown', handleKey, true);
    };
  }, [active, expanded, photosOpen]);

  const runAction = callback => {
    actionsRef.current?.removeAttribute('open');
    callback();
  };
  const summary = mobile && !expanded;
  const displayTitle = cleanPropertyTitle(property.title) || propertyCardTitle(property);
  const displayPrice = property.price ? currency.format(property.price) : 'Valor sob consulta';
  const subtitle = propertySubtitle(property);
  const addressLines = propertyAddressLines(property);
  const mapsUrl = propertyMapsUrl(property);
  const availability = propertyAvailability(property.lastAvailabilityCheck);
  const metrics = propertyMetrics(property);
  const landConfiguration = propertyLandConfiguration(property);
  const otherData = [
    landConfiguration ? { label: 'Configuração do terreno', value: `${landConfiguration} · ${LAND_CONFIGURATION_RANGES[landConfiguration]}` } : null,
    property.captador ? { label: 'Captador', value: property.captador, icon: UserRound } : null,
  ].filter(Boolean);
  const photoFailed = id => setFailedPhotoIds(current => new Set(current).add(id));

  // Avisos do download embaixo, no centro: em cima ficariam sobre os botões da galeria e da ficha.
  const downloadToast = { position: 'bottom-center' };
  // Download das fotos do Drive (a capa do site fica de fora: é de outro endereço e já costuma estar na pasta).
  const photoFilePrefix = safeFileName([property.code, displayTitle].filter(Boolean).join(' - '), 'Imovel');
  const drivePhotosBytes = drivePhotos.reduce((sum, file) => sum + (Number(file.size) || 0), 0);
  const downloadAllHint = `Baixar ${plural(driveGallery.length, 'foto', 'fotos')} do Drive${drivePhotosBytes ? ` (${fileSize(drivePhotosBytes)})` : ''} em um arquivo .zip`;
  const downloadAllPhotos = async () => {
    if (photoDownload || !driveGallery.length) return;
    const total = driveGallery.length;
    setPhotoDownload({ done: 0, total });
    try {
      const { saved, failed } = await downloadPhotosZip({ photos: driveGallery, zipName: `${photoFilePrefix} - fotos.zip`, onProgress: done => setPhotoDownload({ done, total }) });
      if (!saved) toast.error('Não foi possível baixar as fotos. Tente novamente.', downloadToast);
      else if (failed) toast.warning(`${saved} de ${total} fotos baixadas. ${failed === 1 ? '1 foto não pôde ser baixada.' : `${failed} fotos não puderam ser baixadas.`}`, downloadToast);
      else toast.success(`${plural(saved, 'foto baixada', 'fotos baixadas')} em um arquivo .zip.`, downloadToast);
    } catch {
      toast.error('Não foi possível baixar as fotos. Tente novamente.', downloadToast);
    } finally {
      setPhotoDownload(null);
    }
  };
  const downloadSinglePhoto = async photo => {
    const [name] = zipEntryNames([photo]);
    try {
      await downloadPhoto({ url: photo.url, fileName: property.code ? `${safeFileName(property.code)} - ${name}` : name });
    } catch {
      toast.error('Não foi possível baixar a foto. Tente novamente.', downloadToast);
    }
  };
  const photoDownloadLabel = photoDownload ? `Baixando ${photoDownload.done} de ${photoDownload.total}` : 'Baixar fotos';

  if (!active) return null;
  return createPortal(<>
    {expanded && <button type="button" tabIndex={-1} onClick={() => setExpanded(false)} aria-label="Recolher ficha do imóvel" className="fixed inset-0 z-[85] bg-slate-950/40 backdrop-blur-[2px]" />}
    <aside ref={panelRef} role={expanded ? 'dialog' : undefined} aria-modal={expanded || undefined} aria-labelledby={titleId}
      className={`fixed flex min-h-0 flex-col overflow-hidden border border-slate-200 bg-white shadow-2xl ${expanded ? 'z-[90]' : mapExpanded ? 'z-[84]' : 'z-[60]'} ${mobile
        ? `inset-x-0 bottom-0 rounded-t-2xl ${expanded ? 'h-[90dvh]' : 'max-h-[65dvh]'}`
        : expanded ? 'inset-x-4 inset-y-4 mx-auto max-w-3xl rounded-2xl' : `bottom-3 right-4 w-[390px] rounded-2xl ${mapExpanded ? 'top-3' : 'top-[148px]'}`}`}>
      {summary ? <div className="mobile-safe-bottom overflow-y-auto p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100">
            {displayedPhoto ? <img src={displayedPhoto.url} alt="" onError={() => photoFailed(displayedPhoto.id)} className="h-full w-full object-cover" /> : <Home className="h-7 w-7 text-slate-400" />}
          </div>
          <div className="min-w-0 flex-1"><p className="text-xs font-bold text-primary">{property.code || property.propertyType || 'Imóvel'}</p><h2 id={titleId} className="mt-1 line-clamp-2 break-words text-sm font-bold leading-5 text-gray-900">{displayTitle}</h2><p className="mt-1 text-base font-bold text-primary">{displayPrice}</p></div>
          <button type="button" onClick={onClose} aria-label="Fechar dados do imóvel" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        <Button onClick={() => setExpanded(true)} className="mt-3 h-11 w-full">Ver detalhes<ChevronRight className="h-4 w-4" /></Button>
      </div> : <>
      <header className="shrink-0 border-b border-slate-200 px-4 pb-3 pt-2">
        <div className="flex items-center justify-between gap-2">
          {property.code
            ? <button type="button" onClick={() => copyToClipboard(property.code, `Código ${property.code} copiado.`)} title="Copiar código" aria-label={`Copiar código ${property.code}`} className="-ml-1.5 inline-flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-[11px] font-bold uppercase tracking-wide text-primary transition hover:bg-primary/5"><span className="truncate">{property.code}</span><Copy className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" /></button>
            : <span className="text-[11px] font-bold uppercase tracking-wide text-primary">Imóvel</span>}
          <div className="flex shrink-0 items-center">
            <button type="button" onClick={() => onToggleFavorite(property)} disabled={isFavoriteUpdating} aria-label={property.isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'} title={property.isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'} className={`${headerIconBase} ${property.isFavorite ? 'text-amber-500 hover:text-amber-600' : 'text-gray-500 hover:text-amber-500'}`}><Star className="h-[18px] w-[18px]" fill={property.isFavorite ? 'currentColor' : 'none'} /></button>
            <button type="button" onClick={onEdit} aria-label="Editar imóvel" title="Editar imóvel" className={headerIconClass}><Pencil className="h-4 w-4" /></button>
            {property.sourceUrl && <a href={property.sourceUrl} target="_blank" rel="noreferrer" aria-label="Abrir anúncio no site" title="Abrir anúncio no site" className={headerIconClass}><Globe2 className="h-4 w-4" /></a>}
            <button type="button" onClick={() => setExpanded(current => !current)} aria-label={expanded ? 'Recolher detalhes do imóvel' : 'Ampliar ficha do imóvel'} title={expanded ? 'Recolher detalhes' : 'Ampliar ficha'} className={headerIconClass}>{expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</button>
            <button type="button" onClick={onClose} aria-label="Fechar dados do imóvel" title="Fechar" className={headerIconClass}><X className="h-5 w-5" /></button>
          </div>
        </div>
        <h2 ref={titleRef} id={titleId} tabIndex={-1} title={displayTitle} className="mt-0.5 line-clamp-2 break-words text-base font-bold leading-6 text-gray-900 outline-none">{displayTitle}</h2>
        {subtitle && <p className="text-xs font-medium text-slate-500">{subtitle}</p>}
        <p className="mt-1 text-lg font-bold leading-6 text-primary">{displayPrice}</p>
      </header>
      <div role="region" aria-label="Informações do imóvel" tabIndex={0} className="thin-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className={`relative bg-gradient-to-br from-slate-200 to-slate-100 ${expanded && !mobile ? 'h-[clamp(120px,30dvh,280px)]' : 'h-[clamp(100px,22dvh,180px)]'}`}>
          {displayedPhoto ? <button type="button" onClick={() => setPhotosOpen(true)} aria-label="Ampliar fotos do imóvel" className="block h-full w-full"><img src={displayedPhoto.url} alt={displayedPhoto.name || displayTitle} onError={() => photoFailed(displayedPhoto.id)} className="h-full w-full object-cover" /></button> : <div className="flex h-full items-center justify-center">{isLoadingPhotos ? <Loader2 className="h-7 w-7 animate-spin text-primary" /> : <Home className="h-12 w-12 text-gray-300" />}</div>}
          {/* Ações das fotos juntas, sobre a foto: "Ver fotos" só indica (o clique cai na foto), "Baixar fotos" é botão. */}
          {displayedPhoto && <div className="pointer-events-none absolute right-3 top-3 flex items-center gap-1.5">
            {driveGallery.length > 0 && <button type="button" onClick={downloadAllPhotos} disabled={Boolean(photoDownload)} aria-label={downloadAllHint} title={downloadAllHint} data-photo-download
              className="pointer-events-auto inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-slate-950/70 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-slate-950/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:cursor-progress">
              {photoDownload ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Download className="h-3.5 w-3.5" aria-hidden="true" />}
              <span aria-hidden="true">{photoDownload ? `${photoDownload.done}/${photoDownload.total}` : 'Baixar fotos'}</span>
            </button>}
            <span className="sr-only" aria-live="polite">{photoDownload ? photoDownloadLabel : ''}</span>
            <span aria-hidden="true" className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-slate-950/70 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm"><Images className="h-3.5 w-3.5" />Ver fotos</span>
          </div>}
          {gallery.length > 1 && <><button type="button" onClick={() => setActivePhoto((displayedPhotoIndex - 1 + gallery.length) % gallery.length)} aria-label="Foto anterior" className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-gray-700 shadow hover:bg-white"><ChevronLeft className="h-4 w-4" /></button><button type="button" onClick={() => setActivePhoto((displayedPhotoIndex + 1) % gallery.length)} aria-label="Próxima foto" className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-gray-700 shadow hover:bg-white"><ChevronRight className="h-4 w-4" /></button><span className="absolute bottom-3 right-3 rounded-full bg-gray-950/70 px-2.5 py-1 text-[11px] font-bold text-white">{displayedPhotoIndex + 1}/{gallery.length}</span></>}
        </div>
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <StatusBadge status={property.status} />
          <span title={availability.title} className={`inline-flex items-center gap-1.5 text-xs font-semibold ${availability.stale ? 'text-amber-700' : 'text-emerald-700'}`}>{availability.stale ? <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <CalendarCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}{availability.label}</span>
        </div>
        <div className="mt-3.5 flex gap-2 text-sm leading-5">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
          <div className="min-w-0 flex-1 break-words">
            {addressLines.street ? <p className="text-gray-700">{addressLines.street}</p> : <p className="italic text-gray-400">Endereço não informado</p>}
            {addressLines.area && <p className="text-gray-500">{addressLines.area}</p>}
            {mapsUrl && <a href={mapsUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">Abrir no Google Maps<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /></a>}
          </div>
        </div>
        <div className="mt-4 grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200" style={{ gridTemplateColumns: `repeat(${Math.min(metrics.length, 5)}, minmax(0, 1fr))` }}>
          {metrics.map(metric => <DetailMetric key={metric.label} {...metric} />)}
        </div>

        <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
          {property.description && <details className="group overflow-hidden rounded-xl border border-slate-200 bg-white"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 [&::-webkit-details-marker]:hidden"><span>Descrição do anúncio</span><ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-90" /></summary><div className="whitespace-pre-wrap break-words border-t border-slate-100 bg-slate-50/60 px-3.5 py-3 text-sm leading-6 text-gray-600">{property.description}</div></details>}
          {canManageEngineerings && <PropertyEngineeringSummary property={property} onOpen={onOpenEngineering} onCreate={onCreateEngineering} revision={engineeringRevision} active={active} />}
          {otherData.length > 0 && <details open className="group overflow-hidden rounded-xl border border-slate-200 bg-white">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 [&::-webkit-details-marker]:hidden"><span>Outros dados</span><ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-90" /></summary>
            <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-3.5 py-3 text-sm">
              {otherData.map(({ label, value, icon: Icon }) => <div key={label} className="flex items-center justify-between gap-3"><span className="flex items-center gap-1.5 text-gray-500">{Icon && <Icon className="h-4 w-4" aria-hidden="true" />}{label}</span><strong className="text-right text-gray-800">{value}</strong></div>)}
            </div>
          </details>}
          {(property.ownerName || property.ownerWhatsapp) && <details className="group overflow-hidden rounded-xl border border-slate-200 bg-white"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 [&::-webkit-details-marker]:hidden"><span className="flex items-center gap-2"><UserRound className="h-4 w-4 text-primary" />Dados do proprietário</span><ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-90" /></summary><div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-3.5 py-3 text-sm">{property.ownerName && <div className="flex items-center justify-between gap-3"><span className="text-gray-500">Nome</span><strong className="text-right text-gray-800">{property.ownerName}</strong></div>}{property.ownerWhatsapp && <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-1.5 text-gray-500"><MessageCircle className="h-4 w-4" />WhatsApp</span><button type="button" onClick={copyOwnerWhatsapp} title="Copiar contato" className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 font-bold text-emerald-700 transition hover:bg-emerald-100"><span>{formatWhatsapp(property.ownerWhatsapp)}</span><Copy className="h-3.5 w-3.5" /></button></div>}</div></details>}
          {property.additionalInformation && <details className="group overflow-hidden rounded-xl border border-slate-200 bg-white"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 [&::-webkit-details-marker]:hidden"><span>Informações complementares</span><ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-90" /></summary><div className="whitespace-pre-wrap break-words border-t border-slate-100 bg-slate-50/60 px-3.5 py-3 text-sm leading-6 text-gray-600">{property.additionalInformation}</div></details>}
        </div>
      </div>
      </div>
      <footer className="mobile-safe-bottom flex shrink-0 items-center gap-2 border-t border-slate-200 bg-slate-50 p-3">
        <Link to={`/agenda?newProperty=${property.id}`} className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99]"><CalendarPlus className="h-4 w-4 shrink-0" />Agendar visita</Link>
        <button type="button" onClick={() => copyToClipboard(propertyShareText(property, displayTitle), 'Resumo copiado. É só colar no WhatsApp do cliente.')} title="Copiar resumo para enviar ao cliente" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-gray-600 transition hover:bg-slate-100"><Share2 className="h-4 w-4" />Compartilhar</button>
        <details ref={actionsRef} className="group relative shrink-0">
          <summary aria-label="Mais ações" title="Mais ações" className="flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-gray-600 hover:bg-slate-100 [&::-webkit-details-marker]:hidden"><MoreHorizontal className="h-4 w-4" /></summary>
          <div className="absolute bottom-[calc(100%+12px)] right-0 z-10 max-h-[min(65dvh,280px)] w-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
            <Link to={`/tasks?view=social&newProperty=${property.id}`} onClick={() => actionsRef.current?.removeAttribute('open')} aria-label="Criar publicação deste imóvel" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold text-gray-700 hover:bg-slate-100"><Megaphone className="h-4 w-4" />Publicar</Link>
            <button type="button" onClick={() => runAction(onDelete)} aria-label="Excluir imóvel" className="mt-1 flex min-h-11 w-full items-center gap-3 rounded-lg border-t border-slate-100 px-3 text-left text-sm font-semibold text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" />Excluir</button>
          </div>
        </details>
      </footer>
      </>}
    </aside>
    {photosOpen && <PropertyPhotoViewer photos={gallery} index={displayedPhotoIndex} onIndexChange={setActivePhoto} onPhotoError={photoFailed} onClose={() => setPhotosOpen(false)}
      onDownloadPhoto={downloadSinglePhoto} onDownloadAll={driveGallery.length ? downloadAllPhotos : undefined} downloadAllCount={driveGallery.length} downloadAllHint={downloadAllHint} downloadProgress={photoDownload} />}
  </>, document.body);
}

function DeleteModal({ property, onClose, onConfirm, isDeleting }) {
  const dialogRef = useRef(null);
  useDialog(dialogRef, { onClose, busy: isDeleting });
  return <div className="fixed inset-0 z-[9700] flex items-center justify-center bg-gray-950/40 p-4 backdrop-blur-[2px]"><button type="button" className="absolute inset-0" onClick={onClose} aria-label="Cancelar exclusão" /><div ref={dialogRef} role="alertdialog" aria-modal="true" aria-labelledby="delete-property-title" className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600"><Trash2 className="h-5 w-5" /></span><h2 id="delete-property-title" className="mt-4 text-lg font-bold text-gray-900">Excluir imóvel?</h2><p className="mt-2 text-sm leading-6 text-gray-500">O imóvel <strong>{cleanPropertyTitle(property.title)}</strong> será removido do mapa e não poderá ser recuperado.</p><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-sm font-bold text-gray-600 hover:bg-gray-100">Cancelar</button><button type="button" disabled={isDeleting} onClick={onConfirm} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50">{isDeleting && <Loader2 className="h-4 w-4 animate-spin" />}Excluir imóvel</button></div></div></div>;
}

export default function PropertiesMap({ active = true, onOpenEngineering, onCreateEngineering, engineeringRevision = 0, toolbarTarget }) {
  const { user } = useAuth();
  const canManageEngineerings = ['ADM', 'ASSISTENTE'].includes(user?.role);
  const mobile = useMobileLayout();
  const [mobileView, setMobileView] = useState('map');
  const [mobileFilters, setMobileFilters] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const propertyListRef = useRef(null);
  const sidebarResizeRef = useRef(null);
  const [properties, setProperties] = useState([]);
  const [filters, setFilters] = useState(initialFilters);
  const [selectedProperty, setSelectedProperty] = useState(null);
  const [hoveredPropertyId, setHoveredPropertyId] = useState(null);
  const [editingProperty, setEditingProperty] = useState(undefined);
  const [creationLocation, setCreationLocation] = useState(null);
  const [addressQuery, setAddressQuery] = useState('');
  const [locatedAddress, setLocatedAddress] = useState(null);
  const [isLocatingAddress, setIsLocatingAddress] = useState(false);
  const [deletePending, setDeletePending] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [favoritePending, setFavoritePending] = useState(() => new Set());
  const [showListingRefresh, setShowListingRefresh] = useState(false);
  const [collapsedCities, setCollapsedCities] = useState(() => new Set());
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(350);
  const [mapExpanded, setMapExpanded] = useState(false);

  // Tela cheia: o mapa cobre o sistema (a ficha, avisos e janelas continuam por cima) e, quando o navegador
  // permite, também entra em tela cheia de verdade. Esc ou sair da tela cheia do navegador volta ao normal.
  const toggleMapExpanded = useCallback(() => {
    if (mapExpanded) {
      setMapExpanded(false);
      return;
    }
    setMapExpanded(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
  }, [mapExpanded]);
  useEffect(() => {
    if (!mapExpanded) return undefined;
    const leaveWithBrowser = () => { if (!document.fullscreenElement) setMapExpanded(false); };
    const leaveWithEscape = event => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
      setMapExpanded(false);
    };
    document.addEventListener('fullscreenchange', leaveWithBrowser);
    window.addEventListener('keydown', leaveWithEscape);
    return () => {
      document.removeEventListener('fullscreenchange', leaveWithBrowser);
      window.removeEventListener('keydown', leaveWithEscape);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [mapExpanded]);

  const loadProperties = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchProperties();
      setProperties(Array.isArray(data) ? data : []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const applyListingUpdates = useCallback(refreshed => {
    const byId = new Map(refreshed.map(property => [property.id, property]));
    setProperties(current => current.map(property => byId.get(property.id) || property));
    setSelectedProperty(current => current ? byId.get(current.id) || current : current);
  }, []);

  const settleListingRefresh = useCallback(async (job, notify) => {
    try {
      const data = await fetchProperties();
      if (Array.isArray(data)) {
        setProperties(data);
        setSelectedProperty(current => current ? data.find(property => property.id === current.id) || current : current);
      }
      if (notify && job.status === 'completed') toast.success(job.failed.length ? 'Atualização concluída. Alguns imóveis precisam de revisão.' : 'Atualização dos imóveis concluída.');
    } catch {
      // The durable job remains authoritative; a later page load resynchronizes the map.
    }
  }, []);

  const listingRefresh = usePropertyListingRefresh({ onUpdated: applyListingUpdates, onSettled: settleListingRefresh });
  const listingRefreshLabel = listingRefresh.error && listingRefresh.job ? 'Retomar atualização' : ['running', 'waiting'].includes(listingRefresh.job?.status)
    ? 'Acompanhar atualização'
    : ['paused', 'cancelled'].includes(listingRefresh.job?.status) && listingRefresh.job.pendingCount > 0
      ? 'Retomar atualização' : 'Atualizar Imóveis';

  useEffect(() => { loadProperties(); }, [loadProperties]);

  useEffect(() => {
    if (!active || isLoading) return;
    const requestedPropertyId = Number(searchParams.get('property'));
    if (!requestedPropertyId) return;
    const property = properties.find(item => item.id === requestedPropertyId);
    if (!property) return;
    setSelectedProperty(property);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('property');
    setSearchParams(nextParams, { replace: true });
  }, [active, isLoading, properties, searchParams, setSearchParams]);

  useEffect(() => {
    if (!selectedProperty?.id || !propertyListRef.current) return undefined;
    const city = String(selectedProperty.city || '').trim() || 'Cidade não informada';
    if (collapsedCities.has(city)) {
      setCollapsedCities(current => {
        const next = new Set(current);
        next.delete(city);
        return next;
      });
      return undefined;
    }
    const frame = requestAnimationFrame(() => {
      const card = propertyListRef.current?.querySelector(`[data-property-id="${selectedProperty.id}"]`);
      card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [collapsedCities, selectedProperty?.city, selectedProperty?.id]);

  const cities = useMemo(() => [...new Set(properties.map(item => item.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [properties]);
  const propertyTypes = useMemo(() => [...new Set(properties.map(item => item.propertyType).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [properties]);
  // Os botões de cidade no mapa contam os imóveis com os demais filtros, para dar para trocar de cidade direto.
  const propertiesBeforeCity = useMemo(() => properties.filter(propertyFilter({ ...filters, city: '' })), [filters, properties]);
  const filtered = useMemo(() => filters.city ? propertiesBeforeCity.filter(property => property.city === filters.city) : propertiesBeforeCity, [filters.city, propertiesBeforeCity]);
  const cityChips = useMemo(() => {
    const counts = new Map();
    propertiesBeforeCity.forEach(property => {
      const city = String(property.city || '').trim();
      if (city) counts.set(city, (counts.get(city) || 0) + 1);
    });
    if (filters.city && !counts.has(filters.city)) counts.set(filters.city, 0);
    return [...counts.entries()].sort(([first], [second]) => compareCities(first, second)).map(([city, count]) => ({ city, count, color: propertyCityColor(city) }));
  }, [filters.city, propertiesBeforeCity]);
  const minPriceFilter = priceFilterNumber(filters.minPrice);
  const maxPriceFilter = priceFilterNumber(filters.maxPrice);
  const priceFilterLabel = minPriceFilter !== null && maxPriceFilter !== null
    ? `${currency.format(minPriceFilter)} a ${currency.format(maxPriceFilter)}`
    : minPriceFilter !== null
      ? `A partir de ${currency.format(minPriceFilter)}`
      : maxPriceFilter !== null ? `Até ${currency.format(maxPriceFilter)}` : '';
  const activeFilterChips = useMemo(() => [
    filters.search.trim() ? { field: 'search', label: `Busca: ${filters.search.trim()}` } : null,
    filters.status ? { field: 'status', label: filters.status } : null,
    filters.city ? { field: 'city', label: filters.city } : null,
    filters.propertyType ? { field: 'propertyType', label: filters.propertyType } : null,
    filters.bedrooms ? { field: 'bedrooms', label: `${filters.bedrooms}+ dormitórios` } : null,
    filters.floorGroup ? { field: 'floorGroup', label: filters.floorGroup === 'ground' ? 'Andar: térreo' : filters.floorGroup === 'upper' ? 'Andar: 1º ou superior' : 'Andar: não informado' } : null,
    filters.suite ? { field: 'suite', label: filters.suite === 'yes' ? 'Suíte: sim' : 'Suíte: não' } : null,
    filters.landConfiguration ? { field: 'landConfiguration', label: filters.landConfiguration === 'unknown' ? 'Terreno: não informado' : `Terreno: ${filters.landConfiguration}` } : null,
    priceFilterLabel ? { field: 'priceRange', label: priceFilterLabel } : null,
  ].filter(Boolean), [filters, priceFilterLabel]);
  const mappedCount = filtered.filter(hasCoordinates).length;
  const mappedLabel = mappedCount === filtered.length ? (filtered.length === 1 ? 'no mapa' : 'todos no mapa') : mappedCount === 0 ? 'nenhum com localização no mapa' : null;
  const listingRefreshTotal = useMemo(() => properties.filter(property => /https?:\/\/(?:www\.)?motiveimoveis\.com/i.test(property.sourceUrl || '')).length, [properties]);
  const cityGroups = useMemo(() => {
    const groups = new Map();
    for (const property of filtered) {
      const city = String(property.city || '').trim() || 'Cidade não informada';
      if (!groups.has(city)) groups.set(city, []);
      groups.get(city).push(property);
    }
    return [...groups.entries()]
      .map(([city, items]) => ({
        city,
        color: propertyCityColor(city),
        items: [...items].sort((first, second) => {
          if (Boolean(first.isFavorite) !== Boolean(second.isFavorite)) return first.isFavorite ? -1 : 1;
          const firstPrice = Number(first.price) > 0 ? Number(first.price) : Number.POSITIVE_INFINITY;
          const secondPrice = Number(second.price) > 0 ? Number(second.price) : Number.POSITIVE_INFINITY;
          return firstPrice - secondPrice || String(first.title || '').localeCompare(String(second.title || ''), 'pt-BR');
        }),
      }))
      .sort((first, second) => compareCities(first.city, second.city));
  }, [filtered]);
  const nearbyProperties = useMemo(() => {
    if (!locatedAddress) return [];
    return properties.filter(property => Number.isFinite(Number(property.latitude)) && Number.isFinite(Number(property.longitude)) && distanceInMeters(locatedAddress, property) <= 80).slice(0, 5);
  }, [locatedAddress, properties]);

  const selectProperty = useCallback(property => setSelectedProperty(property), []);
  const createAtLocation = useCallback(location => {
    setSelectedProperty(null);
    setLocatedAddress(null);
    setCreationLocation(location);
    setEditingProperty(null);
  }, []);
  const selectAddressResult = async suggestion => {
    setAddressQuery(suggestion.description);
    setIsLocatingAddress(true);
    try {
      const result = await geocodePropertyPlace(suggestion.placeId);
      setSelectedProperty(null);
      setLocatedAddress(result);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setIsLocatingAddress(false);
    }
  };
  const selectSearchProperty = property => {
    setAddressQuery(property.title);
    setLocatedAddress(null);
    setSelectedProperty(property);
  };
  const createLocatedProperty = () => {
    if (!locatedAddress) return;
    setCreationLocation(locatedAddress);
    setEditingProperty(null);
  };
  const updateFilter = (field, value) => setFilters(current => ({ ...current, [field]: value }));
  const clearFilter = field => {
    if (field === 'priceRange') {
      setFilters(current => ({ ...current, minPrice: '', maxPrice: '' }));
      return;
    }
    updateFilter(field, '');
  };
  const toggleCityFilter = city => setFilters(current => ({ ...current, city: current.city === city ? '' : city }));
  const updatePropertyTypeFilter = value => setFilters(current => ({
    ...current,
    propertyType: value,
    ...(!['Casa', 'Sobrado'].includes(value) ? { landConfiguration: '' } : {}),
    ...(value !== 'Apartamento' ? { floorGroup: '' } : {}),
  }));
  const toggleCity = city => setCollapsedCities(current => {
    const next = new Set(current);
    if (next.has(city)) next.delete(city);
    else next.add(city);
    return next;
  });

  const startSidebarResize = event => {
    if (isSidebarCollapsed) return;
    sidebarResizeRef.current = { startX: event.clientX, startWidth: sidebarWidth };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const resizeSidebar = event => {
    if (!sidebarResizeRef.current) return;
    const nextWidth = sidebarResizeRef.current.startWidth + event.clientX - sidebarResizeRef.current.startX;
    setSidebarWidth(Math.min(480, Math.max(290, nextWidth)));
  };
  const finishSidebarResize = event => {
    sidebarResizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const closePropertyForm = () => {
    setEditingProperty(undefined);
    setCreationLocation(null);
  };

  const saveProperty = async form => {
    setIsSaving(true);
    try {
      const saved = editingProperty ? await updateProperty(editingProperty.id, form) : await createProperty(form);
      setProperties(current => editingProperty ? current.map(item => item.id === saved.id ? saved : item) : [saved, ...current]);
      setSelectedProperty(saved);
      setEditingProperty(undefined);
      setCreationLocation(null);
      setLocatedAddress(null);
      toast.success(editingProperty ? 'Imóvel atualizado no mapa.' : 'Imóvel cadastrado no mapa.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const closeListingRefresh = useCallback(() => setShowListingRefresh(false), []);
  const openListingRefresh = () => {
    setShowListingRefresh(true);
    void listingRefresh.refresh();
  };

  const confirmDelete = async () => {
    if (!deletePending) return;
    setIsDeleting(true);
    try {
      await deleteProperty(deletePending.id);
      setProperties(current => current.filter(item => item.id !== deletePending.id));
      if (selectedProperty?.id === deletePending.id) setSelectedProperty(null);
      setDeletePending(null);
      toast.success('Imóvel excluído do mapa.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const toggleFavorite = async property => {
    if (favoritePending.has(property.id)) return;
    const isFavorite = !property.isFavorite;
    setFavoritePending(current => new Set(current).add(property.id));
    setProperties(current => current.map(item => item.id === property.id ? { ...item, isFavorite } : item));
    setSelectedProperty(current => current?.id === property.id ? { ...current, isFavorite } : current);
    try {
      const saved = await setPropertyFavorite(property.id, isFavorite);
      setProperties(current => current.map(item => item.id === saved.id ? saved : item));
      setSelectedProperty(current => current?.id === saved.id ? saved : current);
      toast.success(isFavorite ? 'Imóvel adicionado aos favoritos.' : 'Imóvel removido dos favoritos.');
    } catch (error) {
      setProperties(current => current.map(item => item.id === property.id ? { ...item, isFavorite: property.isFavorite } : item));
      setSelectedProperty(current => current?.id === property.id ? { ...current, isFavorite: property.isFavorite } : current);
      toast.error(error.message);
    } finally {
      setFavoritePending(current => {
        const next = new Set(current);
        next.delete(property.id);
        return next;
      });
    }
  };

  const mapActions = <div className="hidden items-center gap-2 lg:flex">
    <Button variant="secondary" onClick={openListingRefresh} disabled={!listingRefreshTotal && !listingRefresh.job}><RefreshCw className="h-4 w-4" />{listingRefreshLabel}</Button>
    <Button onClick={() => { setCreationLocation(null); setEditingProperty(null); }}><Plus className="h-4 w-4" />Cadastrar imóvel</Button>
  </div>;

  return (
    <div className="flex h-full min-h-[400px] flex-col overflow-hidden bg-[#E8EEF1] dark:bg-[#101923]">
      {active && toolbarTarget && createPortal(mapActions, toolbarTarget)}
      <header className="max-h-[38dvh] shrink-0 overflow-y-auto border-b border-slate-200 bg-white px-3 py-2 lg:mx-3 lg:mt-3 lg:max-h-none lg:overflow-visible lg:rounded-t-2xl lg:border lg:px-5 lg:py-3">
        {mobile && <div className="mb-2 flex items-center gap-2"><div className="flex min-w-0 flex-1 rounded-xl bg-gray-100 p-1" aria-label="Visualização dos imóveis">{[['map', 'Mapa'], ['list', 'Lista']].map(([value, label]) => <button key={value} type="button" aria-pressed={mobileView === value} onClick={() => setMobileView(value)} className={`min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold ${mobileView === value ? 'bg-white text-primary shadow-sm' : 'text-gray-500'}`}>{label}</button>)}</div><button type="button" aria-expanded={mobileFilters} onClick={() => setMobileFilters(true)} className="relative min-h-11 rounded-xl border px-3 text-sm font-semibold text-gray-600"><SlidersHorizontal className="mr-1.5 inline h-4 w-4" />Filtros{activeFilterChips.length > 0 && <span className="ml-1 rounded-full bg-primary px-1.5 py-0.5 text-[10px] text-white">{activeFilterChips.length}</span>}</button></div>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="whitespace-nowrap text-xs font-semibold text-slate-500"><strong className="text-slate-800">{filtered.length}</strong> {filtered.length === 1 ? 'imóvel' : 'imóveis'}{filtered.length > 0 && <> · {mappedLabel || <><strong className="text-slate-800">{mappedCount}</strong> no mapa</>}</>}</p>
          {!toolbarTarget && mapActions}
        </div>
        <div className="mt-2 hidden gap-2 lg:grid lg:grid-cols-3 xl:grid-cols-[minmax(200px,1fr)_minmax(150px,180px)_minmax(150px,170px)_minmax(140px,170px)_minmax(140px,150px)_auto]">
          <label className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" /><input value={filters.search} onChange={event => updateFilter('search', event.target.value)} placeholder="Buscar imóvel, código ou proprietário" className={`${compactControlClass} pl-9`} /></label>
          <FancySelect size="compact" ariaLabel="Filtrar por status" value={filters.status} onChange={value => updateFilter('status', value)} placeholder="Todos os status" options={[{ value: '', label: 'Todos os status' }, ...PROPERTY_STATUSES.map(item => ({ value: item, label: item }))]} />
          <FancySelect size="compact" ariaLabel="Filtrar por cidade" value={filters.city} onChange={value => updateFilter('city', value)} placeholder="Todas as cidades" options={[{ value: '', label: 'Todas as cidades' }, ...cities.map(item => ({ value: item, label: item }))]} />
          <FancySelect size="compact" ariaLabel="Filtrar por tipo" value={filters.propertyType} onChange={updatePropertyTypeFilter} placeholder="Todos os tipos" options={[{ value: '', label: 'Todos os tipos' }, ...propertyTypes.map(item => ({ value: item, label: item }))]} />
          <FancySelect size="compact" ariaLabel="Filtrar por dormitórios" value={filters.bedrooms} onChange={value => updateFilter('bedrooms', value)} placeholder="Dormitórios" options={[{ value: '', label: 'Dormitórios' }, ...[1, 2, 3, 4].map(item => ({ value: String(item), label: `${item}+` }))]} />
          <details className="group relative z-30">
            <summary className={`${compactControlClass} flex cursor-pointer list-none items-center justify-between gap-2 whitespace-nowrap font-bold text-gray-600 [&::-webkit-details-marker]:hidden`}><span className="inline-flex items-center gap-2"><SlidersHorizontal className="h-4 w-4" />Mais filtros</span><ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" /></summary>
            <div className="relative mt-2 w-full lg:absolute lg:right-0 lg:top-[calc(100%+6px)] lg:mt-0 lg:w-72 space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-xl">
              <PriceRangeFilter minPrice={filters.minPrice} maxPrice={filters.maxPrice} onChange={updateFilter} />
              <label className="block"><span className="mb-1.5 block text-xs font-bold text-gray-600">Suíte</span><FancySelect size="compact" ariaLabel="Filtrar por suíte" value={filters.suite} onChange={value => updateFilter('suite', value)} placeholder="Todas" options={[{ value: '', label: 'Todas' }, { value: 'yes', label: 'Sim' }, { value: 'no', label: 'Não' }]} /></label>
              {(!filters.propertyType || filters.propertyType === 'Apartamento') && <label className="block"><span className="mb-1.5 block text-xs font-bold text-gray-600">Andar</span><FancySelect size="compact" ariaLabel="Filtrar por andar" value={filters.floorGroup} onChange={value => updateFilter('floorGroup', value)} placeholder="Todos" options={[{ value: '', label: 'Todos' }, { value: 'ground', label: 'Térreo' }, { value: 'upper', label: '1º andar ou superior' }, { value: 'unknown', label: 'Não informado' }]} /></label>}
              {(!filters.propertyType || ['Casa', 'Sobrado'].includes(filters.propertyType)) && <label className="block"><span className="mb-1.5 block text-xs font-bold text-gray-600">Configuração do terreno</span><FancySelect size="compact" ariaLabel="Filtrar por configuração do terreno" value={filters.landConfiguration} onChange={value => updateFilter('landConfiguration', value)} placeholder="Todas" options={[{ value: '', label: 'Todas' }, ...LAND_CONFIGURATIONS.map(item => ({ value: item, label: landConfigurationOptionLabel(item) })), { value: 'unknown', label: 'Não informado' }]} /></label>}
            </div>
          </details>
        </div>
        {activeFilterChips.length > 0 && <div className="mt-2 hidden flex-wrap items-center gap-1.5 rounded-xl border border-primary/10 bg-primary/[0.04] px-2.5 py-2 lg:flex"><span className="mr-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-primary">Filtros ativos</span>{activeFilterChips.map(chip => <button key={chip.field} type="button" onClick={() => clearFilter(chip.field)} aria-label={`Remover filtro ${chip.label}`} className="inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-white px-2.5 py-1 text-xs font-bold text-primary shadow-sm hover:bg-primary/5">{chip.label}<X className="h-3 w-3" /></button>)}<span className="ml-auto text-xs font-semibold text-gray-500">{plural(filtered.length, 'resultado', 'resultados')}</span><button type="button" onClick={() => setFilters(initialFilters)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold text-gray-500 hover:bg-white hover:text-gray-700"><FilterX className="h-3.5 w-3.5" />Limpar todos</button></div>}
      </header>

      {mobile && mobileFilters && <div className="fixed inset-0 z-[80] bg-gray-950/35 backdrop-blur-[1px]" role="presentation" onClick={() => setMobileFilters(false)}>
        <section role="dialog" aria-modal="true" aria-label="Filtros e ações do mapa" onClick={event => event.stopPropagation()} className="mobile-safe-bottom absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-white shadow-2xl">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white px-4 py-3"><div><h2 className="font-bold text-gray-900">Filtros e ações</h2><p className="text-xs text-gray-500">{plural(filtered.length, 'imóvel encontrado', 'imóveis encontrados')}</p></div><button type="button" onClick={() => setMobileFilters(false)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-gray-100 text-gray-600" aria-label="Fechar filtros"><X className="h-5 w-5" /></button></div>
          <div className="space-y-4 p-4">
            <label className="relative block"><Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" /><input value={filters.search} onChange={event => updateFilter('search', event.target.value)} placeholder="Buscar imóvel, código ou proprietário" className={`${compactControlClass} pl-9`} /></label>
            <div className="grid grid-cols-2 gap-3">
              <FancySelect size="compact" ariaLabel="Filtrar por status" value={filters.status} onChange={value => updateFilter('status', value)} placeholder="Todos os status" options={[{ value: '', label: 'Todos os status' }, ...PROPERTY_STATUSES.map(item => ({ value: item, label: item }))]} />
              <FancySelect size="compact" ariaLabel="Filtrar por cidade" value={filters.city} onChange={value => updateFilter('city', value)} placeholder="Todas as cidades" options={[{ value: '', label: 'Todas as cidades' }, ...cities.map(item => ({ value: item, label: item }))]} />
              <FancySelect size="compact" ariaLabel="Filtrar por tipo" value={filters.propertyType} onChange={updatePropertyTypeFilter} placeholder="Todos os tipos" options={[{ value: '', label: 'Todos os tipos' }, ...propertyTypes.map(item => ({ value: item, label: item }))]} />
              <FancySelect size="compact" ariaLabel="Filtrar por dormitórios" value={filters.bedrooms} onChange={value => updateFilter('bedrooms', value)} placeholder="Dormitórios" options={[{ value: '', label: 'Dormitórios' }, ...[1, 2, 3, 4].map(item => ({ value: String(item), label: `${item}+` }))]} />
              <div className="col-span-2"><PriceRangeFilter minPrice={filters.minPrice} maxPrice={filters.maxPrice} onChange={updateFilter} /></div>
              <FancySelect size="compact" ariaLabel="Filtrar por suíte" value={filters.suite} onChange={value => updateFilter('suite', value)} placeholder="Todas as suítes" options={[{ value: '', label: 'Todas as suítes' }, { value: 'yes', label: 'Com suíte' }, { value: 'no', label: 'Sem suíte' }]} />
              {(!filters.propertyType || filters.propertyType === 'Apartamento') && <FancySelect size="compact" ariaLabel="Filtrar por andar" value={filters.floorGroup} onChange={value => updateFilter('floorGroup', value)} placeholder="Todos os andares" options={[{ value: '', label: 'Todos os andares' }, { value: 'ground', label: 'Térreo' }, { value: 'upper', label: '1º andar ou superior' }, { value: 'unknown', label: 'Andar não informado' }]} />}
              {(!filters.propertyType || ['Casa', 'Sobrado'].includes(filters.propertyType)) && <FancySelect size="compact" className="col-span-2" ariaLabel="Filtrar por configuração do terreno" value={filters.landConfiguration} onChange={value => updateFilter('landConfiguration', value)} placeholder="Todos os terrenos" options={[{ value: '', label: 'Todos os terrenos' }, ...LAND_CONFIGURATIONS.map(item => ({ value: item, label: landConfigurationOptionLabel(item) })), { value: 'unknown', label: 'Não informado' }]} />}
            </div>
            {activeFilterChips.length > 0 && <button type="button" onClick={() => setFilters(initialFilters)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gray-100 text-sm font-bold text-gray-600"><FilterX className="h-4 w-4" />Limpar todos os filtros</button>}
            <div className="border-t border-gray-100 pt-4"><p className="mb-3 text-xs font-bold uppercase tracking-wider text-gray-400">Ações rápidas</p><div className="grid gap-2"><Button variant="secondary" onClick={() => { setMobileFilters(false); openListingRefresh(); }} disabled={!listingRefreshTotal && !listingRefresh.job} className="w-full"><RefreshCw className="h-4 w-4" />{listingRefreshLabel}</Button><Button onClick={() => { setMobileFilters(false); setCreationLocation(null); setEditingProperty(null); }} className="w-full"><Plus className="h-4 w-4" />Cadastrar imóvel</Button></div></div>
            <Button onClick={() => setMobileFilters(false)} size="lg" className="w-full">Ver {plural(filtered.length, 'imóvel', 'imóveis')}</Button>
          </div>
        </section>
      </div>}

      <div style={{ '--property-sidebar-width': isSidebarCollapsed ? '0px' : `${sidebarWidth}px` }} className="grid min-h-0 flex-1 border-slate-200 transition-[grid-template-columns] duration-200 lg:mx-3 lg:mb-3 lg:overflow-hidden lg:rounded-b-2xl lg:border-x lg:border-b lg:grid-cols-[var(--property-sidebar-width)_minmax(0,1fr)]">
        <aside ref={propertyListRef} className={`${mobile && mobileView !== 'list' ? 'hidden' : ''} order-2 overflow-y-auto border-r border-slate-200 bg-slate-50/95 p-3 dark:border-[#314454] dark:bg-[#14212d] lg:order-1 ${isSidebarCollapsed ? 'lg:overflow-hidden lg:border-r-0 lg:p-0' : ''}`}>
          {isLoading ? <LoadingState label="Carregando imóveis..." description="Organizando a lista por cidade e disponibilidade." /> : filtered.length ? <div className="space-y-3">{cityGroups.map(group => { const collapsed = collapsedCities.has(group.city); return <section key={group.city}><button type="button" onClick={() => toggleCity(group.city)} aria-expanded={!collapsed} className={`sticky -top-3 z-10 -mx-1 flex w-[calc(100%+8px)] items-center justify-between border-b border-gray-200 bg-gray-50/95 px-2 py-2.5 text-left backdrop-blur transition hover:bg-gray-100 dark:border-[#314454] dark:bg-[#182b38]/95 dark:hover:bg-[#213849] ${collapsed ? 'mb-0' : 'mb-2'}`}><span className="flex min-w-0 items-center gap-2 text-xs font-extrabold uppercase tracking-[0.08em] text-gray-700 dark:text-slate-200"><ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${collapsed ? '-rotate-90' : ''}`} /><span className="h-3 w-3 shrink-0 rounded-full ring-4 ring-white dark:ring-[#182b38]" style={{ backgroundColor: group.color }} />{group.city}</span><span className="flex items-center gap-1.5"><span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600"><Star className="h-3 w-3" fill="currentColor" />{group.items.filter(item => item.isFavorite).length}</span><span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-gray-500 ring-1 ring-gray-200">{group.items.length}</span></span></button>{!collapsed && <div className="space-y-2">{group.items.map(property => <PropertyListCard key={property.id} property={property} selected={selectedProperty?.id === property.id} highlighted={hoveredPropertyId === property.id} onClick={() => setSelectedProperty(property)} onHover={setHoveredPropertyId} onToggleFavorite={toggleFavorite} isFavoriteUpdating={favoritePending.has(property.id)} />)}</div>}</section>; })}</div> : <EmptyState icon={Building2} title="Nenhum imóvel encontrado" description="Ajuste os filtros ou cadastre um novo imóvel para começar." />}
        </aside>
        <main className={`${mobile && mobileView !== 'map' && !mapExpanded ? 'hidden' : ''} ${mapExpanded ? 'fixed inset-0 z-[82]' : 'relative order-1 lg:order-2'} min-h-0 overflow-hidden bg-slate-100`}>
          {!isSidebarCollapsed && !mapExpanded && <div role="separator" aria-label="Ajustar largura da lista" aria-orientation="vertical" onPointerDown={startSidebarResize} onPointerMove={resizeSidebar} onPointerUp={finishSidebarResize} onPointerCancel={finishSidebarResize} className="absolute inset-y-0 -left-1 z-30 hidden w-2 touch-none cursor-col-resize lg:block"><span className="absolute inset-y-0 left-1/2 w-px bg-transparent transition hover:bg-primary/40" /></div>}
          {!mapExpanded && <button type="button" onClick={() => setIsSidebarCollapsed(current => !current)} title={isSidebarCollapsed ? 'Expandir lista de imóveis' : 'Recolher lista de imóveis'} aria-label={isSidebarCollapsed ? 'Expandir lista de imóveis' : 'Recolher lista de imóveis'} className="absolute left-3 top-4 z-30 hidden h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-primary shadow-xl transition hover:border-primary/30 hover:bg-primary/5 lg:flex">{isSidebarCollapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}</button>}
          <PropertyMap properties={filtered} selectedPropertyId={selectedProperty?.id} hoveredPropertyId={hoveredPropertyId} locatedAddress={locatedAddress} onSelect={selectProperty} onHover={setHoveredPropertyId} onCreateAtLocation={createAtLocation} expanded={mapExpanded} onToggleExpanded={toggleMapExpanded} />
          <div className={`absolute left-3 right-3 top-3 z-20 lg:right-auto lg:top-4 lg:w-[min(470px,calc(100%-80px))] ${mapExpanded ? 'lg:left-4' : 'lg:left-16'}`}>
            <PropertyAddressSearch value={addressQuery} onChange={setAddressQuery} properties={properties} onSelectProperty={selectSearchProperty} onSelectAddress={selectAddressResult} placeholder={mobile ? 'Buscar endereço ou condomínio' : 'Localizar endereço ou condomínio no mapa...'} />
            {mobile && <CityChips chips={cityChips} activeCity={filters.city} onToggle={toggleCityFilter} className="no-scrollbar -mx-3 mt-2 flex gap-1.5 overflow-x-auto px-3 pb-1" />}
            {isLocatingAddress && <div className="mt-2 flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-600 shadow-lg"><Loader2 className="h-4 w-4 animate-spin text-primary" />Localizando endereço no mapa...</div>}
            {locatedAddress && !isLocatingAddress && (
              <div className="mt-2 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
                <div className="flex gap-3 p-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600"><MapPin className="h-5 w-5" /></span><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wide text-purple-600">Endereço localizado</p><p className="mt-1 text-sm font-bold leading-5 text-gray-800">{locatedAddress.formattedAddress || locatedAddress.address}</p></div></div>
                {nearbyProperties.length > 0 && <div className="mx-3 mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="text-xs font-bold text-amber-800">Encontramos {plural(nearbyProperties.length, 'imóvel próximo', 'imóveis próximos')}</p><div className="mt-2 space-y-1">{nearbyProperties.slice(0, 3).map(property => <button key={property.id} type="button" onClick={() => selectSearchProperty(property)} className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-amber-800 hover:bg-amber-100">{property.code ? `${property.code} · ` : ''}{property.title}</button>)}</div></div>}
                <div className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50 p-3"><button type="button" onClick={() => { setLocatedAddress(null); setAddressQuery(''); }} className="rounded-lg px-3 py-2 text-xs font-bold text-gray-500 hover:bg-gray-200">Limpar</button><button type="button" onClick={createLocatedProperty} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-white hover:bg-[#274D68]"><Plus className="h-4 w-4" />Cadastrar neste endereço</button></div>
              </div>
            )}
          </div>
          {/* Acima do logo do Google (que não pode ficar coberto) e longe dos botões do mapa, à direita. */}
          {!mobile && <CityChips chips={cityChips} activeCity={filters.city} onToggle={toggleCityFilter} className="absolute bottom-8 left-3 z-10 flex max-w-[calc(100%-80px)] flex-wrap gap-1.5" />}
        </main>
      </div>

      {selectedProperty && <PropertyDetail key={`detail-${selectedProperty.id}`}property={selectedProperty} onClose={() => setSelectedProperty(null)} onEdit={() => setEditingProperty(selectedProperty)} onDelete={() => setDeletePending(selectedProperty)} onToggleFavorite={toggleFavorite} isFavoriteUpdating={favoritePending.has(selectedProperty.id)} canManageEngineerings={canManageEngineerings} onOpenEngineering={onOpenEngineering} onCreateEngineering={onCreateEngineering} engineeringRevision={engineeringRevision} mapExpanded={mapExpanded} active={active && editingProperty === undefined && !deletePending && !mobileFilters && !showListingRefresh} />}
      {active && editingProperty !== undefined && <PropertyFormModal key={editingProperty ? `form-${editingProperty.id}` : `form-${creationLocation?.latitude || 'new'}:${creationLocation?.longitude || ''}`}property={editingProperty} initialLocation={editingProperty ? null : creationLocation} properties={properties} onClose={closePropertyForm} onSave={saveProperty} isSaving={isSaving} />}
      {showListingRefresh && <RefreshListingsModal total={listingRefreshTotal} {...listingRefresh} onClose={closeListingRefresh} onStart={listingRefresh.start} onResume={listingRefresh.resume} onCancel={listingRefresh.cancel} onRetry={listingRefresh.refresh} />}
      {deletePending && <DeleteModal property={deletePending} onClose={() => setDeletePending(null)} onConfirm={confirmDelete} isDeleting={isDeleting} />}
    </div>
  );
}
