import { useRef, useState } from 'react';
import { ChevronUp, Copy, Download, FolderArchive, Save, Share2 } from 'lucide-react';
import Button from '../ui/Button';
import Popover from '../ui/Popover';

const item = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50';

/** Guardar e exportar, sempre à vista. */
export default function CoverBar({ status, missing, onMissing, canSave, saving, onSave, mainLabel, exporting, onDownload, onShare, onCopy, onAll, mobile }) {
  const [open, setOpen] = useState(false);
  const moreRef = useRef(null);
  const busy = Boolean(exporting);
  const run = action => () => { setOpen(false); action(); };
  return <section aria-label="Guardar e baixar" className="mobile-safe-bottom sticky bottom-0 z-40 border-t border-slate-200 bg-white lg:!pb-0">
    <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-3 pt-3 lg:px-7 lg:pb-3 compact:px-4">
      {missing ? <button type="button" onClick={onMissing} className="flex min-h-11 min-w-0 flex-1 items-center rounded-lg text-left text-sm font-semibold text-amber-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:min-h-10">{missing}</button>
        : <p role="status" className="min-w-0 flex-1 text-[13px] leading-5 text-slate-600 max-lg:line-clamp-2">{status}</p>}
      {canSave && <Button variant="secondary" onClick={onSave} loading={saving} loadingLabel="Guardando…" aria-label="Guardar no imóvel" title="Guardar no imóvel sem baixar" className="max-lg:h-11 max-lg:w-11 max-lg:px-0"><Save size={17} aria-hidden="true" /><span className="max-lg:hidden">Guardar</span></Button>}
      <Button ref={moreRef} variant="secondary" aria-haspopup="dialog" aria-expanded={open} aria-label="Outras formas de exportar" disabled={busy} onClick={() => setOpen(value => !value)} className="max-lg:h-11 max-lg:w-11 max-lg:px-0"><span className="max-lg:hidden">Mais</span><ChevronUp size={17} aria-hidden="true" /></Button>
      {mobile && onShare ? <Button onClick={onShare} loading={busy} loadingLabel="Gerando…" className="max-lg:h-11"><Share2 size={17} aria-hidden="true" />Enviar</Button>
        : <Button onClick={onDownload} loading={busy} loadingLabel="Gerando…" className="max-lg:h-11"><Download size={17} aria-hidden="true" />{mainLabel}</Button>}
    </div>
    {open && <Popover anchorRef={moreRef} label="Outras formas de exportar" align="right" className="w-72" onClose={() => setOpen(false)}>
      <div className="p-1.5">
        {mobile && onShare && <button type="button" className={item} onClick={run(onDownload)}><Download size={17} aria-hidden="true" />{mainLabel}</button>}
        {!mobile && onShare && <button type="button" className={item} onClick={run(onShare)}><Share2 size={17} aria-hidden="true" />Compartilhar</button>}
        {onCopy && <button type="button" className={item} onClick={run(onCopy)}><Copy size={17} aria-hidden="true" />Copiar a imagem</button>}
        <button type="button" className={item} onClick={run(onAll)}><FolderArchive size={17} aria-hidden="true" />Todos os formatos (.zip)</button>
      </div>
    </Popover>}
  </section>;
}
