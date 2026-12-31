import { X } from 'lucide-react';
import Button from '../ui/Button';
import StatusBadge from '../ui/StatusBadge';
import PropertyPhoto from './PropertyPhoto';
import { propertyCardTitle } from '../../utils/propertyDisplay';
import { propertyFacts, propertyPrice } from '../../utils/propertyShare';

// Resumo do imóvel clicado no mapa. data-map-panel: o mapa anda o bastante para o ponto não ficar atrás dele.
// Fica acima do logo do Google, que não pode ser coberto.
export default function PropertyPeek({ property, picked, onOpen, onTogglePick, onClose }) {
  const title = propertyCardTitle(property);
  return <aside data-map-panel aria-label="Imóvel escolhido no mapa" className="absolute inset-x-3 bottom-8 z-20 rounded-2xl bg-white p-3 shadow-xl lg:right-auto lg:w-[min(400px,calc(100%-76px))]">
    <div className="flex gap-3">
      <button type="button" onClick={() => onOpen(property)} aria-label={`Abrir a ficha de ${title}`} className="relative h-24 w-32 shrink-0 overflow-hidden rounded-lg bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"><PropertyPhoto key={property.id} property={property} /></button>
      <div className="min-w-0 flex-1">
        <p className="font-wide pr-8 text-lg font-semibold leading-6 tabular-nums text-slate-900">{propertyPrice(property, 'Valor não informado')}</p>
        <p title={title} className="mt-0.5 line-clamp-2 text-sm font-medium leading-5 text-slate-800">{title}</p>
        <p className="mt-0.5 text-[13px] leading-5 text-slate-600">{[property.code, ...propertyFacts(property)].filter(Boolean).join(', ')}</p>
        {property.status && property.status !== 'Disponível' && <StatusBadge status={property.status} size="xs" className="mt-1" />}
      </div>
    </div>
    <div className="mt-3 flex gap-2">
      <Button onClick={() => onOpen(property)} className="flex-1">Ver ficha</Button>
      <Button variant="secondary" aria-pressed={picked} onClick={() => onTogglePick(property.id)} className="flex-1">{picked ? 'Tirar dos separados' : 'Separar'}</Button>
    </div>
    <button type="button" onClick={onClose} aria-label="Fechar resumo do imóvel" className="absolute right-1.5 top-1.5 flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"><X className="h-5 w-5" aria-hidden="true" /></button>
  </aside>;
}
