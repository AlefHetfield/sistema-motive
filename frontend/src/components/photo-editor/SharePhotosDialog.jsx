import { useRef } from 'react';
import { Check, FolderDown, Image, Images, LoaderCircle, Share2, X } from 'lucide-react';
import Button from '../ui/Button';
import useDialog from '../ui/useDialog';

const choice = 'flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-slate-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20';

/**
 * Compartilhar pelo celular. Preparar as fotos leva mais tempo do que o navegador espera depois de um toque, por isso
 * são dois passos: as fotos ficam prontas e um novo toque abre o compartilhamento.
 * state: { step: 'choose' | 'preparing' | 'ready', done, total, batches: [[File]], shared: Set, failed }.
 */
export default function SharePhotosDialog({ state, count, onOne, onAll, onShare, onZip, onClose }) {
  const dialogRef = useRef(null);
  useDialog(dialogRef, { onClose });
  const { step, done = 0, total = 0, batches = [], shared = new Set(), failed = 0 } = state;
  const ready = batches.reduce((sum, batch) => sum + batch.length, 0);
  let first = 1;

  return <div className="mobile-safe-overlay fixed inset-0 z-[10000] flex items-end justify-center bg-gray-950/45 p-3 backdrop-blur-sm sm:items-center">
    <button type="button" className="absolute inset-0" onClick={onClose} aria-label="Fechar" tabIndex={-1} />
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="share-photos-title" className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
      <header className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
        <h2 id="share-photos-title" className="text-lg font-bold text-gray-900">{step === 'ready' ? `${ready} ${ready === 1 ? 'foto pronta' : 'fotos prontas'}` : 'Compartilhar fotos'}</h2>
        <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"><X className="h-5 w-5" /></button>
      </header>
      <div className="space-y-3 p-5">
        {step === 'choose' && <>
          <button type="button" onClick={onOne} className={choice}><Image className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><span className="text-sm font-bold text-gray-900">Só esta foto</span></button>
          <button type="button" onClick={onAll} className={choice}><Images className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <span><span className="block text-sm font-bold text-gray-900">As {count} fotos</span><span className="block text-xs text-gray-500">Para o WhatsApp ou a galeria, sem .zip</span></span></button>
        </>}
        {step === 'preparing' && <div role="status" className="space-y-3">
          <p className="flex items-center gap-2 text-sm text-gray-700"><LoaderCircle className="h-4 w-4 text-primary motion-safe:animate-spin" aria-hidden="true" />Preparando {Math.min(done + 1, total)} de {total}…</p>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
        </div>}
        {step === 'ready' && <>
          {failed > 0 && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">{failed === 1 ? '1 foto não pôde ser preparada.' : `${failed} fotos não puderam ser preparadas.`}</p>}
          {batches.length > 1 && <p className="text-xs leading-5 text-gray-500">O celular compartilha poucas fotos por vez: envie um grupo e depois o outro.</p>}
          {batches.map((batch, index) => {
            const from = first;
            first += batch.length;
            const sent = shared.has(index);
            return <Button key={from} size="lg" className="w-full" variant={sent ? 'secondary' : 'primary'} onClick={() => onShare(index)}>
              {sent ? <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : <Share2 className="h-4 w-4" aria-hidden="true" />}
              {batches.length === 1 ? 'Compartilhar' : `Compartilhar ${from === first - 1 ? `a ${from}` : `${from} a ${first - 1}`}`}{sent && <span className="sr-only"> (já enviado)</span>}
            </Button>;
          })}
          <Button variant="ghost" className="w-full" onClick={onZip}><FolderDown className="h-4 w-4" aria-hidden="true" />Baixar em .zip</Button>
        </>}
      </div>
    </div>
  </div>;
}
