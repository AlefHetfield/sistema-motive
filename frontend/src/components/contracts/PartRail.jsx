import { Check } from 'lucide-react';

/** As cinco partes do contrato e quanto falta em cada uma, sempre à vista. */
export default function PartRail({ parts, current, onGo }) {
  return <nav aria-label="Partes do contrato" className="process-band sticky top-0 z-30">
    <div className="rail mx-auto max-w-[1600px] px-3 lg:px-7 compact:px-4">
      {parts.map(part => {
        const complete = !part.pending && part.done === 1;
        return <button key={part.id} type="button" data-part={part.id} aria-current={current === part.id ? 'true' : undefined} onClick={() => onGo(part)} className="rail-part">
          <span className="rail-name"><span className="lg:hidden">{part.short}</span><span className="max-lg:hidden">{part.label}</span>
            {complete ? <Check size={15} strokeWidth={2.75} role="img" aria-label="completo" className="shrink-0" /> : <span className="rail-missing"><span className="max-lg:sr-only">{part.pending === 1 ? 'falta ' : 'faltam '}</span>{part.pending}</span>}</span>
          <span aria-hidden="true" className="rail-bar"><i style={{ width: `${part.done * 100}%` }} /></span>
        </button>;
      })}
    </div>
  </nav>;
}
