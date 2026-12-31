import { FilterX, X } from 'lucide-react';
import FancySelect from '../FancySelect';
import { PROPERTY_SORTS } from '../../utils/propertyMapView';

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40';

// Quantos imóveis estão na tela, a ordem, as pendências e os filtros em uso.
// `inline`: as pendências na mesma linha da quantidade, para o mapa ficar com a altura.
// `area`: { on, limited, onToggle } quando o mapa já foi aberto; sem ele, a lista não depende do mapa.
export default function ResultsBar({ listed, total, withoutLocation, area, sort, onSort, pending, pendingCounts, onPending, chips, onRemoveChip, onClear, inline = false, className = '' }) {
  const pendingItems = [
    { key: 'availability', count: pendingCounts.availability, label: 'para confirmar', rest: ' disponibilidade' },
    { key: 'incomplete', count: pendingCounts.incomplete, label: 'com cadastro incompleto', short: 'incompletos' },
  ].filter(item => item.count > 0 || pending === item.key);
  const pendencies = pendingItems.length > 0 && <div role="group" aria-label="Pendências" className="flex flex-wrap items-center gap-x-5">
      {pendingItems.map(({ key, count, label, rest, short }) => <button key={key} type="button" aria-pressed={pending === key} onClick={() => onPending(pending === key ? '' : key)} title={pending === key ? 'Mostrar todos' : 'Mostrar só estes'}
        className={`inline-flex min-h-10 items-center rounded-lg text-[13px] font-medium text-amber-700 underline-offset-4 hover:underline lg:min-h-7 ${pending === key ? 'underline decoration-2' : ''} ${focusRing}`}><span className="tabular-nums">{count}</span>&nbsp;{short ? <><span className="max-sm:sr-only">{label}</span><span aria-hidden="true" className="sm:hidden">{short}</span></> : <span className="whitespace-pre">{label}<span className="max-sm:sr-only">{rest}</span></span>}</button>)}
    </div>;
  return <div className={className}>
    <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
      <div className="flex flex-wrap items-center gap-x-6">
        <p aria-live="polite" className="text-sm text-slate-600"><strong className="font-wide text-lg font-semibold tabular-nums text-slate-900">{listed}</strong> {area?.limited ? `de ${total} nesta área` : `${total === 1 ? 'imóvel' : 'imóveis'}${withoutLocation > 0 ? `, ${withoutLocation} sem localização` : ''}`}</p>
        {inline && pendencies}
      </div>
      <div className="flex items-center gap-x-4 gap-y-1.5">
        {area && <button type="button" role="switch" aria-checked={area.on} onClick={area.onToggle} className={`flex min-h-10 items-center gap-2 rounded-lg text-sm text-slate-700 ${focusRing}`}>
          Só a área do mapa
          <span aria-hidden="true" className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${area.on ? 'bg-primary' : 'bg-slate-300'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-[#ffffff] transition-all ${area.on ? 'left-[18px]' : 'left-0.5'}`} /></span>
        </button>}
        {onSort && <FancySelect size="compact" className="w-44 shrink-0" ariaLabel="Ordenar a lista" value={sort} onChange={onSort} options={PROPERTY_SORTS} />}
      </div>
    </div>
    {!inline && pendencies}
    {chips.length > 0 && <div role="group" aria-label="Filtros em uso" className="mt-1.5 flex flex-wrap items-center gap-2">
      {chips.map(chip => <button key={chip.field} type="button" onClick={() => onRemoveChip(chip.field)} aria-label={`Remover filtro ${chip.label}`} className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 text-[13px] font-medium text-primary transition-colors hover:bg-primary/15 lg:min-h-8 ${focusRing}`}>{chip.label}<X className="h-3.5 w-3.5" aria-hidden="true" /></button>)}
      <button type="button" onClick={onClear} className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-slate-600 hover:text-slate-900 lg:min-h-8 ${focusRing}`}><FilterX className="h-3.5 w-3.5" aria-hidden="true" />Limpar todos</button>
    </div>}
  </div>;
}
