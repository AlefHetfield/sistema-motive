import { useState } from 'react';
import { AlertTriangle, Building2 } from 'lucide-react';
import { propertyDriveImageUrl } from '../../services/api';
import PropertyDetailsModal from '../properties/PropertyDetailsModal';

const price = value => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

// O imóvel da tarefa em uma linha: foto pequena (`thumb`), código e valor. O clique abre os dados completos.
export default function TaskPropertyLine({ property, thumb = true }) {
  const [failedCover, setFailedCover] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const cover = property.photoUrl || (property.driveCoverFileId ? propertyDriveImageUrl(property.driveCoverFileId) : '');
  const unavailable = property.status === 'Indisponível';
  return <>
    <button type="button" aria-haspopup="dialog" title={`${property.title}\nVer dados do imóvel`} aria-label={`Ver dados do imóvel ${property.code || property.title}`} onClick={() => setDetailsOpen(true)} className="inline-flex min-h-9 min-w-0 max-w-full items-center gap-2 rounded-md text-left outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/30">
      {thumb && <span className="flex h-8 w-11 shrink-0 items-center justify-center overflow-hidden rounded bg-slate-100 text-slate-400">
        {cover && failedCover !== cover ? <img src={cover} alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setFailedCover(cover)} /> : <Building2 size={15} aria-hidden="true" />}
      </span>}
      <span className="min-w-0 truncate">
        <span className="font-semibold">{property.code || property.title}</span>{property.price != null && `, ${price(property.price)}`}
        {!unavailable && property.status !== 'Disponível' && `, ${String(property.status).toLocaleLowerCase('pt-BR')}`}
      </span>
    </button>
    {unavailable && <span role="status" className="inline-flex items-center gap-1 font-semibold text-amber-700" title="Revise esta publicação antes de postar."><AlertTriangle size={14} aria-hidden="true" className="shrink-0" />Imóvel indisponível</span>}
    {detailsOpen && <PropertyDetailsModal key={property.id} propertyId={property.id} onClose={() => setDetailsOpen(false)} />}
  </>;
}
