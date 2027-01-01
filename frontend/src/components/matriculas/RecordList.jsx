import { ChevronRight } from 'lucide-react';
import { lotLine, placeLine, registrationLabel, streetLine } from '../../utils/matriculaText';

/** Os registros um por linha: matrícula, endereço, quadra e lote. */
export default function RecordList({ records, selected, onSelect }) {
  return <ul className="border border-slate-300 bg-white">{records.map(record => <li key={record.id} className="border-b border-slate-200 last:border-0">
    <button type="button" aria-pressed={selected === record.id} onClick={() => onSelect(record)} className={`grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-3.5 py-2 text-left text-sm transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:grid-cols-[7.5rem_minmax(0,1.4fr)_minmax(0,1fr)_auto] ${selected === record.id ? 'bg-primary/10' : ''}`}>
      <span className={`font-semibold tabular-nums ${record.matriculaDisponivel ? 'text-base text-primary' : 'text-sm text-amber-800'}`}>{registrationLabel(record)}</span>
      <ChevronRight size={17} aria-hidden="true" className="row-span-3 text-slate-400 sm:order-last sm:row-span-1" />
      <span className="min-w-0"><span className="block font-medium text-slate-900 [overflow-wrap:anywhere]">{streetLine(record)}</span><span className="block text-[13px] leading-5 text-slate-600">{placeLine(record)}</span></span>
      <span className="min-w-0 text-slate-700 [overflow-wrap:anywhere] max-sm:text-[13px]">{lotLine(record) || 'Sem quadra e lote'}</span>
    </button></li>)}</ul>;
}
