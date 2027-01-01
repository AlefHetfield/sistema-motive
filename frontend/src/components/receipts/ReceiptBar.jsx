import { ArrowRight, Check, Download } from 'lucide-react';
import { plural } from '../../utils/clientFormat';
import { monthName } from '../../utils/receipt';
import Button from '../ui/Button';

/** O que falta, o próximo passo e gerar. Com `done`, o PDF já foi baixado e nada mudou desde então. */
export default function ReceiptBar({ problems, month, done, generating, onNext, onGenerate }) {
  const [next] = problems;
  return <section aria-label="Situação do recibo" className="mobile-safe-bottom sticky bottom-0 z-40 border-t border-slate-200 bg-white lg:!pb-0">
    <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-3 pt-3 lg:px-7 lg:pb-3 compact:px-4">
      {next ? <button type="button" onClick={onNext} className="group flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:min-h-10">
        <i aria-hidden="true" className="deed-mark !static shrink-0" data-state="missing" />
        <span className="flex min-w-0 items-baseline gap-x-2 max-lg:flex-col">
          <span role="status" className="shrink-0 font-semibold tabular-nums text-slate-900">{problems.length === 1 ? 'Falta 1 dado' : `Faltam ${plural(problems.length, 'dado', 'dados')}`}</span>
          <span className="max-w-full truncate text-slate-600 group-hover:text-primary max-lg:text-[13px] max-lg:leading-4">{next.missing ? '' : 'conferir '}{next.label}</span>
        </span>
        <ArrowRight size={16} aria-hidden="true" className="shrink-0 text-primary" />
      </button> : <p className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm font-semibold text-slate-900 lg:min-h-10">
        <Check size={18} strokeWidth={2.75} aria-hidden="true" className="shrink-0 text-primary" /><span role="status">{done ? `Recibo de ${monthName(month).toLowerCase()} baixado` : 'Tudo preenchido'}</span>
      </p>}
      <Button onClick={onGenerate} loading={generating} loadingLabel="Gerando…" className="max-lg:h-11"><Download size={17} aria-hidden="true" />{done ? 'Baixar de novo' : 'Gerar PDF'}</Button>
    </div>
  </section>;
}
