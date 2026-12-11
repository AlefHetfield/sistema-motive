import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Download, FolderDown, ImageIcon, Loader2, WandSparkles, X } from 'lucide-react';
import Button from '../ui/Button';
import PhotoDownloadMenu from './PhotoDownloadMenu';

// No celular só o ícone aparece (o nome fica no aria-label); a área de toque continua com 44px.
const actionClass = 'inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-progress disabled:opacity-70';

// photoEditorHref(fotoId): link do editor de fotos já nesta foto (só existe quando o imóvel tem fotos no Drive).
// photoEditorNewTab: abre o editor em outra aba, para quem está no meio de um formulário (ex.: tarefa) não perder nada.
export default function PropertyPhotoViewer({ photos = [], index = 0, onIndexChange, onPhotoError, onClose, onDownloadPhoto, onDownloadAll, downloadOptions = null, downloadAllCount = 0, downloadAllHint, downloadProgress, photoEditorHref, photoEditorNewTab = false }) {
  const [savingPhotoId, setSavingPhotoId] = useState(null);
  const titleId = useId();
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const displayedIndex = Math.min(Math.max(index, 0), Math.max(photos.length - 1, 0));
  const photo = photos[displayedIndex];
  const actionsRef = useRef({ onClose, onIndexChange, index: displayedIndex, count: photos.length });

  useEffect(() => {
    actionsRef.current = { onClose, onIndexChange, index: displayedIndex, count: photos.length };
  }, [onClose, onIndexChange, displayedIndex, photos.length]);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus({ preventScroll: true });

    const handleKeyDown = event => {
      const current = actionsRef.current;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        current.onClose();
        return;
      }
      if (current.count > 1 && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const direction = event.key === 'ArrowLeft' ? -1 : 1;
        current.onIndexChange((current.index + direction + current.count) % current.count);
        return;
      }
      if (event.key !== 'Tab') return;
      event.stopImmediatePropagation();
      const buttons = [...(dialogRef.current?.querySelectorAll('button:not([disabled]), a[href]') || [])];
      const first = buttons[0];
      const last = buttons.at(-1);
      if (!first) return;
      if (!dialogRef.current.contains(document.activeElement)) {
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
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);

  const previousPhoto = () => onIndexChange((displayedIndex - 1 + photos.length) % photos.length);
  const nextPhoto = () => onIndexChange((displayedIndex + 1) % photos.length);
  const downloadCurrentPhoto = async () => {
    if (!photo || savingPhotoId) return;
    setSavingPhotoId(photo.id);
    try {
      await onDownloadPhoto(photo);
    } finally {
      setSavingPhotoId(null);
    }
  };
  const allLabel = downloadProgress ? `${downloadProgress.kind === 'enhanced' ? 'Realçando' : 'Baixando'} ${downloadProgress.done} de ${downloadProgress.total}` : `Baixar todas (${downloadAllCount})`;

  return createPortal(
    <div className="mobile-safe-overlay fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-2 backdrop-blur-sm sm:p-5">
      <button type="button" tabIndex={-1} aria-label="Fechar visualização das fotos" onClick={onClose} className="absolute inset-0" />
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="relative flex h-full max-h-[900px] min-h-0 w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-3 py-2 sm:px-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-sm font-bold text-slate-900">Fotos do imóvel</h2>
            <p aria-live="polite" aria-atomic="true" className="mt-0.5 text-xs text-slate-500">{photos.length ? `${displayedIndex + 1} de ${photos.length}` : 'Nenhuma foto disponível'}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {photo?.downloadable && photoEditorHref && <Link to={photoEditorHref(photo.id)} target={photoEditorNewTab ? '_blank' : undefined} rel={photoEditorNewTab ? 'noopener' : undefined} aria-label={`Editar esta foto no editor de fotos${photoEditorNewTab ? ' (abre em outra aba)' : ''}`} title="Clarear, corrigir a cor e endireitar" className={actionClass}>
              <WandSparkles size={18} aria-hidden="true" /><span className="hidden sm:inline">Editar foto</span>
            </Link>}
            {photo?.downloadable && onDownloadPhoto && <button type="button" onClick={downloadCurrentPhoto} disabled={Boolean(savingPhotoId)} aria-label="Baixar esta foto" title="Baixar esta foto" className={actionClass}>
              {savingPhotoId ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}<span className="hidden sm:inline">Baixar foto</span>
            </button>}
            {onDownloadAll && <PhotoDownloadMenu options={downloadOptions} onDownload={onDownloadAll} disabled={Boolean(downloadProgress)} label={downloadProgress ? allLabel : downloadAllHint || allLabel} title={downloadAllHint || allLabel} buttonClassName={actionClass}>
              {downloadProgress ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <FolderDown size={18} aria-hidden="true" />}<span className="hidden sm:inline">{allLabel}</span>
            </PhotoDownloadMenu>}
            <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Fechar galeria de fotos" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"><X size={20} aria-hidden="true" /></button>
          </div>
        </header>
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-slate-100 dark:bg-slate-950">
          {photo ? <img src={photo.url} alt={photo.name || `Foto ${displayedIndex + 1} do imóvel`} onError={() => onPhotoError?.(photo.id)} className="h-full min-h-0 w-full object-contain" /> : <p className="flex items-center gap-2 px-4 text-sm text-slate-500"><ImageIcon size={20} aria-hidden="true" />Nenhuma foto disponível</p>}
          {photos.length > 1 && <>
            <Button variant="secondary" size="icon" onClick={previousPhoto} aria-label="Foto anterior" className="absolute left-2 top-1/2 min-h-11 min-w-11 -translate-y-1/2 sm:left-4"><ChevronLeft size={22} aria-hidden="true" /></Button>
            <Button variant="secondary" size="icon" onClick={nextPhoto} aria-label="Próxima foto" className="absolute right-2 top-1/2 min-h-11 min-w-11 -translate-y-1/2 sm:right-4"><ChevronRight size={22} aria-hidden="true" /></Button>
          </>}
        </div>
      </section>
    </div>, document.body,
  );
}
