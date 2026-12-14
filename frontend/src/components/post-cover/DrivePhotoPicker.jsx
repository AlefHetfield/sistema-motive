import { useRef, useState } from 'react';
import { Check, ExternalLink, Images, X } from 'lucide-react';
import Button from '../ui/Button';
import useDialog from '../ui/useDialog';
import { propertyDriveImageUrl, propertyDriveThumbUrl } from '../../services/api';
import { photoSourceNames } from '../../utils/photoSource';

const POSITIONS = 3;
const POSITION_LABELS = ['Foto 1 · principal', 'Foto 2', 'Foto 3'];

// Miniatura leve (do Drive ou do Google Fotos); se ela falhar, usa a foto inteira.
function DriveThumb({ id, className }) {
  const [fallback, setFallback] = useState(false);
  return <img src={fallback ? propertyDriveImageUrl(id) : propertyDriveThumbUrl(id)} alt="" loading="lazy" decoding="async"
    onError={() => setFallback(true)} className={className} />;
}

// Estado inicial: o que já está na capa (foto do Drive, foto do computador ou nada) em cada posição.
const initialSelection = (photos, files) => Array.from({ length: POSITIONS }, (_, index) => {
  const photo = photos[index];
  if (!photo) return null;
  if (photo.driveId) return { kind: 'drive', file: files.find(file => file.id === photo.driveId) || { id: photo.driveId, name: photo.name } };
  return { kind: 'local', url: photo.url, name: photo.name };
});

/**
 * Janela para escolher as fotos da capa entre as do imóvel (pasta do Drive ou álbum do Google Fotos). As fotos entram na ordem dos cliques
 * (a 1ª é a principal); clicar numa foto marcada tira ela da capa.
 * onApply recebe as 3 posições: { kind: 'drive', file } | { kind: 'local' } | null.
 */
export default function DrivePhotoPicker({ files, photos, slotCount, folderUrl, propertyTitle, onClose, onApply }) {
  const names = photoSourceNames(folderUrl);
  const dialogRef = useRef(null);
  const [selection, setSelection] = useState(() => initialSelection(photos, files));
  const [notice, setNotice] = useState('');
  useDialog(dialogRef, { onClose });

  const positionOf = id => selection.findIndex(entry => entry?.kind === 'drive' && entry.file.id === id);
  const clearPosition = index => {
    setSelection(selection.map((entry, position) => (position === index ? null : entry)));
    setNotice('');
  };
  const toggle = file => {
    const index = positionOf(file.id);
    if (index >= 0) { clearPosition(index); return; }
    const free = selection.findIndex(entry => !entry);
    if (free < 0) {
      setNotice('As 3 fotos já foram escolhidas. Clique numa foto marcada para tirá-la e escolher outra.');
      return;
    }
    setSelection(selection.map((entry, position) => (position === free ? { kind: 'drive', file } : entry)));
    setNotice('');
  };
  const chosen = selection.filter(Boolean).length;

  return <div className="mobile-safe-overlay fixed inset-0 z-[10000] flex items-center justify-center bg-gray-950/45 p-2 backdrop-blur-sm sm:p-4">
    <button type="button" className="absolute inset-0" onClick={onClose} aria-label="Fechar a escolha de fotos" tabIndex={-1} />
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="drive-picker-title" aria-describedby="drive-picker-help"
      className="relative flex h-[min(92dvh,900px)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <header className="flex items-start justify-between gap-4 border-b border-gray-100 px-4 py-4 sm:px-6">
        <div className="flex min-w-0 gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Images className="h-5 w-5" aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 id="drive-picker-title" className="text-lg font-bold text-gray-900">Fotos {names.from}</h2>
            <p className="truncate text-sm text-gray-500">{files.length} {files.length === 1 ? 'foto' : 'fotos'}{propertyTitle ? ` · ${propertyTitle}` : ''}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {folderUrl && <a href={folderUrl} target="_blank" rel="noopener noreferrer" className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-primary hover:bg-primary/5 sm:inline-flex">
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />{names.open}
          </a>}
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700" aria-label="Fechar"><X className="h-5 w-5" /></button>
        </div>
      </header>

      <p id="drive-picker-help" className="border-b border-gray-100 bg-gray-50 px-4 py-2.5 text-xs text-gray-600 sm:px-6">
        Clique nas fotos na ordem da capa: a 1ª é a principal. {slotCount === 1 ? 'A capa quadrada usa só a foto 1; as fotos 2 e 3 entram na vertical.' : 'Na vertical, a foto 1 fica em cima e as fotos 2 e 3 embaixo.'} Clique numa foto marcada para tirá-la.
      </p>

      <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5" aria-label={`Fotos ${names.inPlace}`}>
          {files.map(file => {
            const index = positionOf(file.id);
            const selected = index >= 0;
            return <li key={file.id}>
              <button type="button" onClick={() => toggle(file)} aria-pressed={selected} title={file.name}
                aria-label={`${file.name}${selected ? `, ${POSITION_LABELS[index].toLowerCase()} da capa` : ''}`}
                className={`group relative block aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-100 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30 ${selected ? 'ring-4 ring-[#C08C35]' : 'hover:ring-2 hover:ring-slate-300'}`}>
                <DriveThumb id={file.id} className={`h-full w-full object-cover transition duration-200 ${selected ? '' : 'group-hover:scale-[1.03]'}`} />
                {selected && <span aria-hidden="true" className="absolute left-2 top-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-[#C08C35] px-2 text-sm font-black text-white shadow-md">{index + 1}</span>}
              </button>
            </li>;
          })}
        </ul>
      </div>

      <footer className="border-t border-gray-100 bg-gray-50 px-4 py-3 sm:px-6">
        <p role="status" aria-live="polite" className={`mb-2 text-xs font-medium text-amber-700 ${notice ? '' : 'sr-only'}`}>{notice || `${chosen} de ${POSITIONS} fotos escolhidas.`}</p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <ol className="flex gap-2" aria-label="Fotos escolhidas para a capa">
            {selection.map((entry, index) => <li key={index}>
              <button type="button" disabled={!entry} onClick={() => clearPosition(index)}
                aria-label={entry ? `Tirar ${entry.kind === 'local' ? 'a foto do computador' : entry.file.name} da ${POSITION_LABELS[index].toLowerCase()}` : `${POSITION_LABELS[index]}: vazia`}
                className={`relative flex h-14 w-[4.5rem] items-end overflow-hidden rounded-lg border-2 p-1 text-left text-[10px] font-bold leading-3 sm:w-20 ${entry ? 'border-[#C08C35] text-white [text-shadow:0_1px_2px_rgba(0,0,0,.8)] hover:opacity-80' : 'border-dashed border-gray-300 text-gray-400'} ${index >= slotCount ? 'opacity-70' : ''}`}>
                {entry?.kind === 'drive' && <DriveThumb id={entry.file.id} className="absolute inset-0 h-full w-full object-cover" />}
                {entry?.kind === 'local' && <img src={entry.url} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                <span className="relative">{index === 0 ? 'Foto 1' : POSITION_LABELS[index]}{entry?.kind === 'local' ? ' · PC' : ''}</span>
              </button>
            </li>)}
          </ol>
          <div className="flex gap-2 sm:justify-end">
            <Button variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button onClick={() => onApply(selection)} className="flex-1 whitespace-nowrap sm:flex-none"><Check className="h-4 w-4" aria-hidden="true" />Usar estas fotos</Button>
          </div>
        </div>
      </footer>
    </div>
  </div>;
}
