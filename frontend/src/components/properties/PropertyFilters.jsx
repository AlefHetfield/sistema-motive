import { useEffect, useRef, useState } from 'react';
import { ChevronDown, FilterX, SlidersHorizontal, Star, X } from 'lucide-react';
import FancySelect from '../FancySelect';
import Button from '../ui/Button';
import useDialog from '../ui/useDialog';
import { compactControlClass, formLabelClass } from '../ui/styles';
import { PROPERTY_STATUSES } from './propertyConstants';
import { LAND_CONFIGURATIONS, landConfigurationOptionLabel } from '../../utils/landConfiguration';
import { priceFilterNumber } from '../../utils/propertyMapView';

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40';
const formatPrice = value => {
  const parsed = priceFilterNumber(value);
  return parsed === null ? '' : parsed.toLocaleString('pt-BR');
};
const options = (all, items) => [{ value: '', label: all }, ...items.map(item => (typeof item === 'string' ? { value: item, label: item } : item))];

function PriceRange({ filters, onChange }) {
  const field = (name, label, placeholder) => <label className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">R$</span>
    <input type="text" inputMode="numeric" aria-label={label} value={filters[name]} onChange={event => onChange(name, formatPrice(event.target.value))} placeholder={placeholder} className={`${compactControlClass} pl-9`} /></label>;
  return <fieldset><legend className={formLabelClass}>Faixa de valor</legend>
    <div className="grid grid-cols-2 gap-2">{field('minPrice', 'Valor mínimo', 'Mínimo')}{field('maxPrice', 'Valor máximo', 'Máximo')}</div>
  </fieldset>;
}

export function BedroomsFilter({ value, onChange, className = '' }) {
  return <div role="group" aria-label="Dormitórios" className={`flex h-11 items-center rounded-xl border border-gray-300 bg-white p-1 lg:h-10 ${className}`}>
    <span className="px-2 text-sm text-slate-600" aria-hidden="true">Dorm.</span>
    {['1', '2', '3', '4'].map(count => <button key={count} type="button" aria-pressed={value === count} aria-label={`${count} ou mais dormitórios`} onClick={() => onChange(value === count ? '' : count)}
      className={`h-full min-w-9 flex-1 rounded-lg px-1.5 text-sm font-semibold tabular-nums transition-colors ${focusRing} ${value === count ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-100'}`}>{count}+</button>)}
  </div>;
}

export function FavoritesFilter({ value, onChange, className = '' }) {
  return <button type="button" aria-pressed={Boolean(value)} onClick={() => onChange(value ? '' : 'yes')}
    className={`inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border px-3 text-sm font-semibold transition-colors lg:h-10 ${focusRing} ${value ? 'border-primary bg-primary/10 text-primary' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'} ${className}`}>
    <Star className="h-4 w-4" fill={value ? 'currentColor' : 'none'} aria-hidden="true" />Favoritos
  </button>;
}

// Os menos usados. `labels`: no computador cada campo tem nome em cima; no celular a própria opção já diz.
function MoreFields({ filters, onChange }) {
  const field = (label, control) => <div><span className={formLabelClass} aria-hidden="true">{label}</span>{control}</div>;
  return <>
    <PriceRange filters={filters} onChange={onChange} />
    {field('Status', <FancySelect size="compact" ariaLabel="Filtrar por status" value={filters.status} onChange={value => onChange('status', value)} placeholder="Todos os status" options={options('Todos os status', PROPERTY_STATUSES)} />)}
    {field('Suíte', <FancySelect size="compact" ariaLabel="Filtrar por suíte" value={filters.suite} onChange={value => onChange('suite', value)} placeholder="Todas" options={options('Todas', [{ value: 'yes', label: 'Com suíte' }, { value: 'no', label: 'Sem suíte' }])} />)}
    {(!filters.propertyType || filters.propertyType === 'Apartamento') && field('Andar', <FancySelect size="compact" ariaLabel="Filtrar por andar" value={filters.floorGroup} onChange={value => onChange('floorGroup', value)} placeholder="Todos" options={options('Todos', [{ value: 'ground', label: 'Térreo' }, { value: 'upper', label: '1º andar ou superior' }, { value: 'unknown', label: 'Não informado' }])} />)}
    {(!filters.propertyType || ['Casa', 'Sobrado'].includes(filters.propertyType)) && field('Configuração do terreno', <FancySelect size="compact" ariaLabel="Filtrar por configuração do terreno" value={filters.landConfiguration} onChange={value => onChange('landConfiguration', value)} placeholder="Todas" options={options('Todas', [...LAND_CONFIGURATIONS.map(item => ({ value: item, label: landConfigurationOptionLabel(item) })), { value: 'unknown', label: 'Não informado' }])} />)}
  </>;
}

const CityFilter = ({ filters, cities, onChange, className }) => <FancySelect size="compact" className={className} ariaLabel="Filtrar por cidade" value={filters.city} onChange={value => onChange('city', value)} placeholder="Todas as cidades" options={options('Todas as cidades', cities)} />;
const TypeFilter = ({ filters, types, onChange, className }) => <FancySelect size="compact" className={className} ariaLabel="Filtrar por tipo" value={filters.propertyType} onChange={value => onChange('propertyType', value)} placeholder="Todos os tipos" options={options('Todos os tipos', types)} />;

function MoreFilters({ filters, onChange, count }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = event => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const escape = event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
      rootRef.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return <div ref={rootRef} className="relative shrink-0">
    <button type="button" aria-expanded={open} aria-label={count ? `Mais filtros (${count} em uso)` : 'Mais filtros'} onClick={() => setOpen(current => !current)}
      className={`inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl border px-3 text-sm font-semibold transition-colors ${focusRing} ${count ? 'border-primary bg-primary/10 text-primary' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}>
      <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />Mais filtros{count > 0 && <span className="tabular-nums">{count}</span>}<ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
    </button>
    {open && <div role="group" aria-label="Mais filtros" className="absolute right-0 top-[calc(100%+6px)] z-50 w-80 space-y-3.5 rounded-xl border border-gray-200 bg-white p-4 shadow-xl"><MoreFields filters={filters} onChange={onChange} /></div>}
  </div>;
}

/** Filtros em linha, no computador. `moreCount`: quantos dos menos usados estão em uso. */
export default function PropertyFilters({ filters, cities, types, onChange, moreCount }) {
  return <>
    <CityFilter filters={filters} cities={cities} onChange={onChange} className="w-40 min-w-0" />
    <TypeFilter filters={filters} types={types} onChange={onChange} className="w-36 min-w-0" />
    <BedroomsFilter value={filters.bedrooms} onChange={value => onChange('bedrooms', value)} className="shrink-0" />
    <FavoritesFilter value={filters.favorites} onChange={value => onChange('favorites', value)} />
    <MoreFilters filters={filters} onChange={onChange} count={moreCount} />
  </>;
}

/** Filtros e ações numa folha que sobe, no celular. */
export function MobileFilters({ filters, cities, types, onChange, onClear, hasFilters, resultLabel, actions, onClose }) {
  const dialogRef = useRef(null);
  useDialog(dialogRef, { onClose });
  return <div className="fixed inset-0 z-[80] bg-gray-950/50" role="presentation" onClick={onClose}>
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-label="Filtros e ações dos imóveis" onClick={event => event.stopPropagation()} className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-3xl bg-white shadow-xl">
      <header className="flex shrink-0 items-center justify-between border-b border-slate-100 py-2 pl-4 pr-2"><h2 className="font-wide text-lg font-semibold text-slate-900">Filtros</h2><button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100" aria-label="Fechar filtros"><X className="h-5 w-5" /></button></header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <BedroomsFilter value={filters.bedrooms} onChange={value => onChange('bedrooms', value)} />
        <div className="grid grid-cols-2 gap-3">
          <CityFilter filters={filters} cities={cities} onChange={onChange} />
          <TypeFilter filters={filters} types={types} onChange={onChange} />
        </div>
        <FavoritesFilter value={filters.favorites} onChange={value => onChange('favorites', value)} className="w-full" />
        <MoreFields filters={filters} onChange={onChange} />
        <div className="grid gap-2 border-t border-slate-100 pt-4">{actions}</div>
      </div>
      <footer className="mobile-safe-bottom flex shrink-0 gap-2 border-t border-slate-100 px-4 pt-3">
        {hasFilters && <Button variant="ghost" size="lg" onClick={onClear}><FilterX className="h-4 w-4" aria-hidden="true" />Limpar</Button>}
        <Button size="lg" onClick={onClose} className="flex-1">{resultLabel}</Button>
      </footer>
    </section>
  </div>;
}
