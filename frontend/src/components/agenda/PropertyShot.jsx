import { Building2 } from 'lucide-react';
import usePropertyCover from '../../hooks/usePropertyCover';

// Foto do imóvel do compromisso; sem foto, o desenho de um prédio. `aria-hidden`: o lugar já está escrito ao lado.
export default function PropertyShot({ property, className = '' }) {
  const { ref, url, onError } = usePropertyCover(property);
  return <span ref={ref} aria-hidden="true" className={`flex items-center justify-center overflow-hidden bg-slate-200 text-slate-500 ${className}`}>
    {url ? <img key={url} src={url} alt="" loading="lazy" draggable={false} onError={onError} className="h-full w-full object-cover" /> : <Building2 size={18} />}
  </span>;
}
