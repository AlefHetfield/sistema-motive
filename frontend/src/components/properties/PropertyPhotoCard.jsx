import { memo } from 'react';
import { Check, Plus, Star } from 'lucide-react';
import StatusBadge from '../ui/StatusBadge';
import PropertyPhoto from './PropertyPhoto';
import { propertyCityColor } from './propertyConstants';
import { accentless, propertyAvailability, propertyCardTitle } from '../../utils/propertyDisplay';
import { propertyFacts, propertyPrice } from '../../utils/propertyShare';
import { propertyGaps } from '../../utils/propertyMapView';

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

// Um imóvel na parede de fotos. `pending`: a pendência que está filtrando a lista; o cartão diz qual é a dele.
// memo: passar o mouse redesenha só os cartões que mudaram de destaque, não a parede inteira.
const PropertyPhotoCard = memo(function PropertyPhotoCard({ property, highlighted, picked, picking, pending, isFavoriteUpdating, onOpen, onHover, onToggleFavorite, onTogglePick }) {
  const title = propertyCardTitle(property);
  const facts = propertyFacts(property).join(', ');
  const place = [property.neighborhood, property.city].map(value => String(value || '').trim()).filter((value, index) => value && (index === 1 || !accentless(title).includes(accentless(value)))).join(', ');
  const notice = pending === 'incomplete' ? `Revisar: ${propertyGaps(property).join(', ')}` : pending === 'availability' ? propertyAvailability(property.lastAvailabilityCheck).label : '';
  const favoriteLabel = property.isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
  return <article data-property-id={property.id} onMouseEnter={() => onHover(property.id)} onMouseLeave={() => onHover(null)} className="group relative min-w-0 [contain-intrinsic-size:auto_320px] [content-visibility:auto]">
    <button type="button" onClick={() => onOpen(property)} className={`block w-full rounded-lg text-left ${focusRing} focus-visible:ring-inset focus-visible:ring-offset-0`}>
      <span className={`relative block aspect-[4/3] overflow-hidden rounded-lg bg-slate-100 ${picked || highlighted ? 'after:absolute after:inset-0 after:rounded-lg after:border-[3px] after:border-primary' : ''}`}>
        <PropertyPhoto property={property} className="transition-transform duration-300 motion-safe:group-hover:scale-[1.03]" />
        {property.status && property.status !== 'Disponível' && <StatusBadge status={property.status} className="absolute bottom-2 left-2" />}
      </span>
      <span className="block px-0.5 pb-1 pt-2.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className={`tabular-nums ${Number(property.price) > 0 ? 'font-wide text-lg font-semibold leading-6 text-slate-900' : 'text-sm font-medium leading-6 text-slate-600'}`}>{propertyPrice(property, 'Valor não informado')}</span>
          {property.code && <span className="shrink-0 text-xs text-slate-500">{property.code}</span>}
        </span>
        <span title={title} className="mt-0.5 line-clamp-2 text-sm font-medium leading-5 text-slate-800">{title}</span>
        {facts && <span className="mt-0.5 block text-[13px] leading-5 text-slate-600">{facts}</span>}
        {place && <span className="mt-0.5 flex items-center gap-1.5 text-[13px] leading-5 text-slate-500"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: propertyCityColor(property.city) }} aria-hidden="true" /><span className="truncate">{place}</span></span>}
        {notice && <span className="mt-0.5 block text-[13px] font-medium leading-5 text-amber-700">{notice}</span>}
      </span>
    </button>
    <button type="button" aria-pressed={picked} onClick={() => onTogglePick(property.id)} aria-label={`Separar ${title} para o cliente`} title={picked ? 'Tirar dos separados' : 'Separar para o cliente'}
      className={`absolute left-2 top-2 inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold shadow-sm transition-colors lg:h-9 lg:min-w-9 ${focusRing} ${picked ? 'bg-primary text-white hover:bg-primary-hover' : 'bg-white/95 text-slate-800 hover:bg-white hover:text-primary'}`}>
      {picked ? <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
      <span className={picked || picking ? '' : 'hidden group-hover:inline group-focus-within:inline'}>{picked ? 'Separado' : 'Separar'}</span>
    </button>
    <button type="button" onClick={() => onToggleFavorite(property)} disabled={isFavoriteUpdating} aria-label={favoriteLabel} title={favoriteLabel}
      className={`absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-lg bg-white/95 shadow-sm transition-colors hover:bg-white disabled:opacity-60 lg:h-9 lg:w-9 ${focusRing} ${property.isFavorite ? 'text-primary' : 'text-slate-600 hover:text-primary'}`}>
      <Star className="h-4 w-4" fill={property.isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>
  </article>;
});
export default PropertyPhotoCard;
