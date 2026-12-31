import { useId, useRef, useState } from 'react';
import { Copy, MessageCircle, X } from 'lucide-react';
import { toast } from 'sonner';
import Button from '../ui/Button';
import StatusBadge from '../ui/StatusBadge';
import useDialog from '../ui/useDialog';
import { formLabelClass, textAreaClass } from '../ui/styles';
import PropertyPhoto from './PropertyPhoto';
import { clientMessage, defaultOpening, propertyName, propertyPrice, whatsappLink } from '../../utils/propertyShare';

const plural = (count, singular, pluralForm) => `${count} ${count === 1 ? singular : pluralForm}`;

// Imóveis separados para um cliente: a barra embaixo da página e a janela que monta a mensagem.
function ClientMessageDialog({ properties, onRemove, onOpenProperty, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const [opening, setOpening] = useState(null); // null: a frase padrão, que acompanha a quantidade
  useDialog(dialogRef, { onClose });
  const openingText = opening ?? defaultOpening(properties.length);
  const message = clientMessage(properties, openingText);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success('Mensagem copiada. É só colar no WhatsApp do cliente.');
    } catch {
      toast.error('Não foi possível copiar. Selecione o texto da mensagem e copie.');
    }
  };
  return <div className="mobile-safe-overlay fixed inset-0 z-[88] flex items-center justify-center bg-gray-950/50 p-3 lg:p-6">
    <button type="button" tabIndex={-1} aria-label="Fechar a mensagem" onClick={onClose} className="absolute inset-0" />
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="relative flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 py-2 pl-5 pr-2">
        <h2 id={titleId} className="font-wide text-lg font-semibold text-slate-900">Mensagem para o cliente</h2>
        <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"><X className="h-5 w-5" aria-hidden="true" /></button>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-6 overflow-y-auto p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:overflow-hidden">
        <ul aria-label="Imóveis separados" className="divide-y divide-slate-100 lg:min-h-0 lg:overflow-y-auto">
          {properties.map(property => <li key={property.id} className="flex items-center gap-3 py-2.5 first:pt-0">
            <button type="button" onClick={() => onOpenProperty(property)} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
              <span className="h-14 w-[4.5rem] shrink-0 overflow-hidden rounded bg-slate-100"><PropertyPhoto property={property} label={false} /></span>
              <span className="min-w-0"><span className="block text-sm font-semibold tabular-nums text-slate-900">{propertyPrice(property)}</span><span className="block truncate text-[13px] text-slate-600">{[property.code, propertyName(property)].filter(Boolean).join(', ')}</span>
                {property.status && property.status !== 'Disponível' && <StatusBadge status={property.status} size="xs" className="mt-0.5" />}</span>
            </button>
            <button type="button" onClick={() => onRemove(property.id)} aria-label={`Tirar ${propertyName(property)} dos separados`} title="Tirar dos separados" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"><X className="h-4 w-4" aria-hidden="true" /></button>
          </li>)}
        </ul>
        <div className="flex min-h-0 flex-col">
          <label className="block shrink-0"><span className={formLabelClass}>Começo da mensagem</span><textarea rows={2} value={openingText} onChange={event => setOpening(event.target.value)} className={textAreaClass} /></label>
          <p className={`${formLabelClass} mt-4 shrink-0`} id={`${titleId}-preview`}>O que o cliente recebe</p>
          <div role="region" aria-labelledby={`${titleId}-preview`} tabIndex={0} className="min-h-32 flex-1 select-text whitespace-pre-wrap break-words rounded-xl bg-slate-100 px-4 py-3 text-sm leading-6 text-slate-800 lg:overflow-y-auto">{message}</div>
          <p className="mt-2 shrink-0 text-xs leading-5 text-slate-500">Vai só o bairro e a cidade. O endereço e o proprietário não entram.</p>
        </div>
      </div>
      <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">
        <a href={whatsappLink(message)} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-800 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 lg:h-10 lg:flex-none"><MessageCircle className="h-4 w-4" aria-hidden="true" />Abrir no WhatsApp</a>
        <Button onClick={copy} className="max-lg:h-11 flex-1 lg:flex-none"><Copy className="h-4 w-4" aria-hidden="true" />Copiar mensagem</Button>
      </footer>
    </section>
  </div>;
}

export default function ClientPicks({ properties, active, onRemove, onClear, onOpenProperty }) {
  const [open, setOpen] = useState(false);
  if (!properties.length) {
    if (open) setOpen(false); // tirou o último pela janela: o próximo separado não pode reabri-la
    return null;
  }
  const shown = properties.slice(-5);
  return <>
    <section aria-label="Imóveis separados para o cliente" className="process-band relative z-30 flex shrink-0 items-center gap-3 px-3 py-2 lg:px-7 compact:px-4">
      <div className="hidden shrink-0 gap-1 sm:flex" aria-hidden="true">{shown.map(property => <span key={property.id} className="h-10 w-12 overflow-hidden rounded bg-white/10 [&_span]:text-marca-200"><PropertyPhoto property={property} label={false} /></span>)}</div>
      <p aria-live="polite" className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{plural(properties.length, 'imóvel separado', 'imóveis separados')}</p>
      <Button variant="bandGhost" onClick={onClear} className="px-3">Limpar</Button>
      <Button variant="band" onClick={() => setOpen(true)}><MessageCircle className="h-4 w-4" aria-hidden="true" /><span>Enviar<span className="max-sm:sr-only"> ao cliente</span></span></Button>
    </section>
    {open && active && <ClientMessageDialog properties={properties} onRemove={onRemove} onOpenProperty={property => { setOpen(false); onOpenProperty(property); }} onClose={() => setOpen(false)} />}
  </>;
}
