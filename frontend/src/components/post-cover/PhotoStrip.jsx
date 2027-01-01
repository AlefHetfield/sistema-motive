import { useRef } from 'react';
import { Check, Monitor } from 'lucide-react';
import { propertyDriveThumbUrl } from '../../services/api';

/**
 * Todas as fotos do imóvel em uma tira. `badges`: chave → número (o espaço da capa ou a página do carrossel).
 * `locals`: fotos do computador que estão nesta capa.
 */
export default function PhotoStrip({ files, locals, badges, hint, onChoose, onFile, notice }) {
  const inputRef = useRef(null);
  const tile = (key, name, image, extra = '') => {
    const badge = badges[key];
    return <button key={key} type="button" aria-pressed={Boolean(badge)} aria-label={`${name}${badge ? `, em uso: ${badge}` : ''}`} title={`${name}${extra}`} onClick={() => onChoose(key)} className="strip-photo">
      {image}
      {badge && <span className="strip-badge">{badge === true ? <Check size={12} strokeWidth={3} aria-hidden="true" /> : badge}</span>}
    </button>;
  };
  return <section aria-label="Fotos" className="work-photos">
    <p className="mb-2 text-[13px] leading-5 text-slate-600">{notice || hint}</p>
    <div className="strip photo-strip thin-scrollbar">
      <button type="button" onClick={() => inputRef.current?.click()} className="strip-add"><Monitor size={18} aria-hidden="true" /><span>Do computador</span></button>
      <input ref={inputRef} type="file" accept="image/*" aria-label="Escolher foto do computador" className="sr-only" tabIndex={-1} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) onFile(file); }} />
      {locals.map(photo => tile(photo.key, photo.name || 'Foto do computador', photo.src ? <img src={photo.src} alt="" /> : null))}
      {files.map((file, index) => tile(file.id, `Foto ${index + 1}`, <img src={propertyDriveThumbUrl(file.id)} alt="" loading="lazy" decoding="async" />, file.hidden ? ', fora do anúncio' : ''))}
    </div>
  </section>;
}
