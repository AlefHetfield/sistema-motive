import { ImageIcon } from 'lucide-react';
import usePropertyCover from '../../hooks/usePropertyCover';

// Foto de capa, ocupando todo o espaço de quem a contém. Sem nenhuma, diz que está sem foto.
export default function PropertyPhoto({ property, className = '', label = true }) {
  const { ref, url, searching, onError } = usePropertyCover(property);
  return <span ref={ref} className="block h-full w-full">
    {url ? <img src={url} alt="" loading="lazy" decoding="async" onError={onError} className={`h-full w-full object-cover ${className}`} />
      : <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs text-slate-500">{!searching && <><ImageIcon className="h-5 w-5" aria-hidden="true" />{label && 'Sem foto'}</>}</span>}
  </span>;
}
