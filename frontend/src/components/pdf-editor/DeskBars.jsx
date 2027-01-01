import { Download, FilePlus2, RotateCw, Trash2, X } from 'lucide-react';
import { SIZE_LIMITS } from '../../utils/pdfDesk';
import FancySelect from '../FancySelect';
import Button from '../ui/Button';
import { quietButton } from './classes';

const bar = 'mobile-safe-bottom sticky bottom-0 z-40 border-t border-slate-200 bg-white lg:!pb-0';
const row = 'mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 px-3 pt-3 lg:px-7 lg:pb-3 compact:px-4';

/** O que vai sair e o botão de baixar, sempre à vista. */
export function OutputBar({ summary, label, limit, onLimit, progress, onDownload }) {
  return <section aria-label="Baixar" className={bar}><div className={row}>
    <p role="status" className="min-w-0 flex-1 text-sm leading-5 text-slate-700 max-lg:basis-full">{summary}</p>
    <div className="flex items-center gap-2.5 max-lg:flex-1"><span aria-hidden="true" className="text-sm text-slate-700 max-sm:hidden">Tamanho por arquivo</span>
      <FancySelect floating size="compact" ariaLabel="Tamanho por arquivo" disabled={Boolean(progress)} value={limit} onChange={onLimit} options={SIZE_LIMITS} className="w-36 max-lg:flex-1 max-lg:[&_.ui-select-trigger]:h-11" /></div>
    <Button onClick={onDownload} loading={Boolean(progress)} loadingLabel={progress ? `Gerando ${Math.min(progress.done + 1, progress.total)} de ${progress.total}…` : ''} className="tabular-nums max-lg:h-11 max-lg:flex-1"><Download size={17} aria-hidden="true" />{label}</Button>
  </div></section>;
}

/** Ações sobre as folhas marcadas. */
export function PickedBar({ count, total, onAll, onClear, onTurn, onSplit, onRemove }) {
  return <section aria-label="Páginas marcadas" className={bar}><div className={`${row} !gap-x-1`}>
    <button type="button" onClick={onClear} aria-label="Desmarcar todas" title="Desmarcar todas (Esc)" className={quietButton}><X size={18} aria-hidden="true" /></button>
    <p role="status" className="text-sm font-semibold text-slate-900">{count} {count === 1 ? 'marcada' : 'marcadas'}</p>
    {count < total && <button type="button" onClick={onAll} className={quietButton}>Marcar todas</button>}
    <div className="flex items-center gap-1 max-lg:w-full max-lg:justify-between lg:ml-auto">
      <button type="button" onClick={onTurn} className={quietButton}><RotateCw size={16} aria-hidden="true" />Girar</button>
      <button type="button" onClick={onSplit} className={quietButton}><FilePlus2 size={16} aria-hidden="true" />Pôr em outro arquivo</button>
      <button type="button" onClick={onRemove} className={quietButton}><Trash2 size={16} aria-hidden="true" />Tirar</button>
    </div>
  </div></section>;
}
