import { useRef, useState } from 'react';
import { ArrowUpToLine, ChevronUp, CloudAlert, Download, Eye, EyeOff, Palette, Settings2, Share2, X } from 'lucide-react';
import { PHOTO_STYLES } from '../../utils/photoStyles';
import Button from '../ui/Button';
import Popover from '../ui/Popover';
import OutputPanel from './OutputPanel';
import { quietButton } from './classes';
import { RoomPicker } from './parts';

const bar = 'mobile-safe-bottom sticky bottom-0 z-40 border-t border-slate-200 bg-white lg:!pb-0';
const row = 'mx-auto flex max-w-[1600px] items-center gap-2 px-3 pt-3 lg:px-7 lg:pb-3 compact:px-4';
const menuItem = 'flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

/** O que aconteceu com o que foi mudado: salvando, salvo ou com erro (com "Tentar de novo"). */
export function SaveLine({ session, children }) {
  const { saveState, orderState } = session;
  if (saveState === 'error' || orderState === 'error') {
    return <p role="alert" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] leading-5 text-amber-700"><CloudAlert size={16} className="shrink-0" aria-hidden="true" />
      <span>{saveState === 'error' ? 'Os ajustes não foram salvos.' : 'A ordem não foi salva.'} <button type="button" onClick={saveState === 'error' ? session.retrySave : session.retryOrder} className="font-semibold underline">Tentar de novo</button></span></p>;
  }
  return <p role="status" className="min-w-0 flex-1 text-[13px] leading-5 text-slate-600 max-lg:line-clamp-2">{saveState === 'saving' || orderState === 'saving' ? 'Salvando no imóvel…' : children}</p>;
}

/** Saída e download, sempre à vista. Sem `outputProps`, a aba Saída já está na tela. */
export function OutputBar({ session, status, outputProps, summary, exporter, label, onDownload, onShare }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { progress, busy } = exporter;
  const working = progress?.kind === 'all' ? `Gerando ${progress.done + 1} de ${progress.total}…` : 'Gerando…';
  return <section aria-label="Baixar as fotos" className={bar}>
    <div className={row}>
      <SaveLine session={session}>{status}</SaveLine>
      {outputProps && <Button ref={ref} variant="secondary" aria-haspopup="dialog" aria-expanded={open} aria-label={`Como as fotos saem: ${summary}`} disabled={busy} onClick={() => setOpen(value => !value)} className="max-lg:h-11 max-lg:w-11 max-lg:px-0"><Settings2 size={17} aria-hidden="true" /><span className="max-lg:hidden">{summary}</span><ChevronUp size={16} aria-hidden="true" className="max-lg:hidden" /></Button>}
      {onShare && <Button variant="secondary" aria-label="Compartilhar" disabled={busy} onClick={onShare} className="max-lg:h-11 max-lg:w-11 max-lg:px-0"><Share2 size={17} aria-hidden="true" /></Button>}
      <Button disabled={!onDownload} onClick={onDownload} loading={busy} loadingLabel={working} className="max-lg:h-11"><Download size={17} aria-hidden="true" />{label}</Button>
    </div>
    {open && <Popover anchorRef={ref} label="Como as fotos saem" align="right" className="w-[24rem]" onClose={() => setOpen(false)}><div className="p-4"><OutputPanel {...outputProps} /></div></Popover>}
  </section>;
}

/** Ações sobre as fotos marcadas. `room`: o cômodo de todas, ou undefined se são diferentes. */
export function SelectionBar({ photos, room, suggestion, hidden, canLead, exporter, original, onAll, onRoom, onStyle, onHide, onLead, onDownload, onClear }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { progress, busy } = exporter;
  const button = `${quietButton} shrink-0 whitespace-nowrap max-lg:min-h-11`;
  return <section aria-label="Fotos marcadas" className={bar}>
    <div className={`${row} max-lg:flex-wrap`}>
      <p role="status" className="flex items-center gap-1 text-sm font-semibold text-slate-900 max-lg:flex-1">
        <button type="button" onClick={onClear} aria-label="Desmarcar todas" title="Desmarcar todas (Esc)" className={button}><X size={18} aria-hidden="true" /></button>{photos.length} {photos.length === 1 ? 'marcada' : 'marcadas'}
        {onAll && <button type="button" onClick={onAll} className={`${button} font-medium`}>Marcar todas</button>}
      </p>
      <div className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto max-lg:order-last max-lg:w-full lg:flex-1 lg:justify-center">
        <RoomPicker value={room} suggestion={suggestion} onPick={onRoom} label="Cômodo" className={button} />
        {!original && <button ref={ref} type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(value => !value)} className={button}><Palette size={16} aria-hidden="true" />Estilo</button>}
        {canLead && <button type="button" onClick={onLead} className={button}><ArrowUpToLine size={16} aria-hidden="true" />Usar como capa</button>}
        <button type="button" onClick={onHide} className={button}>{hidden ? <Eye size={16} aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />}{hidden ? 'Voltar ao anúncio' : 'Tirar do anúncio'}</button>
      </div>
      <Button onClick={onDownload} loading={busy} loadingLabel={progress?.kind === 'all' ? `${progress.done + 1} de ${progress.total}…` : 'Gerando…'} className="max-lg:h-11"><Download size={17} aria-hidden="true" />Baixar {photos.length === 1 ? 'esta' : photos.length}</Button>
    </div>
    {open && <Popover anchorRef={ref} label="Estilo das fotos marcadas" className="w-72" onClose={() => setOpen(false)}><div className="p-1.5">
      {PHOTO_STYLES.map(style => <button key={style.id} type="button" onClick={() => { setOpen(false); onStyle(style.id); }} className={menuItem}><span>{style.label}</span><span className="text-[13px] font-normal text-slate-500">{style.hint}</span></button>)}
    </div></Popover>}
  </section>;
}
