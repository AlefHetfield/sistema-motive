import { Copy } from 'lucide-react';
import copyText from '../agenda/copyText';
import Button from '../ui/Button';

export const Section = ({ title, action, children }) => <section className="px-5 py-5 sm:px-6"><div className="mb-3 flex min-h-9 items-center justify-between gap-3"><h3 className="font-wide text-[15px] font-semibold text-slate-900">{title}</h3>{action}</div>{children}</section>;

/** Um dado da ficha. `copy`: o texto que o botão de copiar leva. */
export function Fact({ label, copy, wide = false, children }) {
  return <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
    <dt className="text-[13px] leading-5 text-slate-600">{label}</dt>
    <dd className="flex min-w-0 items-center gap-1 text-sm font-semibold leading-6 text-slate-900"><span className="min-w-0 [overflow-wrap:anywhere]">{children || <span className="font-normal text-slate-500">Não informado</span>}</span>
      {copy && <button type="button" onClick={() => copyText(copy, `${label} copiado.`)} aria-label={`Copiar ${label.toLocaleLowerCase('pt-BR')}`} title="Copiar" className="-my-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:h-11 max-lg:w-11"><Copy size={14} aria-hidden="true" /></button>}</dd>
  </div>;
}

/** Carregando, erro com nova tentativa, vazio ou a lista. */
export function ListState({ list, empty, error, children }) {
  if (list.failed) return <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-50 py-2 pl-3.5 pr-2 text-sm text-red-700">{error}<Button size="sm" variant="secondary" onClick={list.retry}>Tentar de novo</Button></div>;
  if (!list.items) return <div role="status" className="space-y-2"><span className="sr-only">Carregando…</span>{[1, 2].map(item => <div key={item} aria-hidden="true" className="h-14 rounded-lg bg-slate-100 motion-safe:animate-pulse" />)}</div>;
  return list.items.length ? children : <p className="text-sm text-slate-600">{empty}</p>;
}
