import { ArrowRight, Check, Copy, Download, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { plural } from '../../utils/clientFormat';
import Button from '../ui/Button';

const bar = 'mobile-safe-bottom sticky bottom-0 z-40 border-t border-slate-200 bg-white';
const row = 'mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-2 gap-y-2 px-3 pt-3 lg:px-7 lg:pb-3 compact:px-4';
const iconOnPhone = 'max-lg:h-11 max-lg:w-11 max-lg:px-0';

/** O que falta, o próximo passo e gerar. Com `done`, o contrato já está pronto e sem mudança desde então. */
export default function ContractBar({ problems, done, generating, downloading, onNext, onCopy, onPages, onGenerate, onDownload, onStartOver }) {
  if (done) return <section aria-label="Contrato gerado" className={`${bar} lg:!pb-0`}>
    <div className={row}>
      <p role="status" className="mr-auto flex min-h-10 items-center gap-2 text-sm font-semibold text-slate-900"><Check size={18} strokeWidth={2.75} aria-hidden="true" className="text-primary" />Contrato gerado</p>
      <Link to="?tab=gerados" className="inline-flex h-10 items-center rounded-xl px-3 text-sm font-semibold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:h-11">Ver em Gerados</Link>
      <Button variant="secondary" onClick={onStartOver} className="max-lg:h-11 max-lg:flex-1">Começar outro</Button>
      <Button onClick={onDownload} loading={downloading} loadingLabel="Baixando…" className="max-lg:h-11 max-lg:flex-1"><Download size={17} aria-hidden="true" />Baixar de novo</Button>
    </div>
  </section>;
  const [next] = problems;
  return <section aria-label="Situação do contrato" className={`${bar} lg:!pb-0`}>
    <div className={`${row} max-lg:flex-nowrap`}>
      {next ? <button type="button" onClick={onNext} data-next className="group flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:min-h-10">
        <i aria-hidden="true" className="deed-mark !static shrink-0" data-state="missing" />
        <span className="flex min-w-0 items-baseline gap-x-2 max-lg:flex-col">
          <span role="status" className="shrink-0 font-semibold tabular-nums text-slate-900">{problems.length === 1 ? 'Falta 1 dado' : `Faltam ${plural(problems.length, 'dado', 'dados')}`}</span>
          <span className="max-w-full truncate text-slate-600 group-hover:text-primary max-lg:text-[13px] max-lg:leading-4">{next.missing ? '' : 'conferir '}{next.label}{next.owner ? ` do ${next.owner}` : ''}</span>
        </span>
        <ArrowRight size={16} aria-hidden="true" className="shrink-0 text-primary" />
      </button> : <p role="status" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm font-semibold text-slate-900 lg:min-h-10"><Check size={18} strokeWidth={2.75} aria-hidden="true" className="shrink-0 text-primary" />Tudo preenchido</p>}
      {next && <Button variant="ghost" onClick={onCopy} title="Copiar a lista do que falta, para mandar no WhatsApp" aria-label="Copiar o que falta" className={iconOnPhone}><Copy size={17} aria-hidden="true" /><span className="max-lg:hidden">Copiar o que falta</span></Button>}
      <Button variant="secondary" onClick={onPages} aria-label="Ver páginas" className={iconOnPhone}><FileText size={17} aria-hidden="true" /><span className="max-lg:hidden">Ver páginas</span></Button>
      <Button onClick={onGenerate} loading={generating} loadingLabel="Gerando…" aria-label="Gerar em Word" className="max-lg:h-11"><Download size={17} aria-hidden="true" />Gerar<span className="-ml-1 max-lg:hidden">em Word</span></Button>
    </div>
  </section>;
}
