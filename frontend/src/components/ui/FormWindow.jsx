import { useId, useRef } from 'react';
import { X } from 'lucide-react';
import Button from './Button';
import useDialog from './useDialog';

/** Janela pequena de formulário; no celular encosta embaixo. `action`: o nome do botão principal. */
export default function FormWindow({ title, children, action, busy, failure, onSubmit, onClose }) {
  const ref = useRef(null);
  const id = useId();
  useDialog(ref, { onClose, busy, escape: 'pristine' });
  return <div className="mobile-safe-overlay fixed inset-0 z-[80] flex items-end justify-center bg-gray-950/50 sm:items-center sm:p-4" role="presentation">
    <form ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} onSubmit={event => { event.preventDefault(); if (!busy) onSubmit(); }} className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
      <header className="flex shrink-0 items-center justify-between gap-3 py-2.5 pl-5 pr-3">
        <h2 id={id} className="font-wide min-w-0 truncate text-base font-semibold text-slate-900">{title}</h2>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Fechar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X size={20} aria-hidden="true" /></button>
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-5 pt-1">{children}</div>
      <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
        {failure && <p role="alert" className="w-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{failure}</p>}
        <Button variant="ghost" className="max-lg:h-11" disabled={busy} onClick={onClose}>Cancelar</Button>
        <Button type="submit" className="max-lg:h-11 max-lg:flex-1" loading={busy} loadingLabel="Salvando…">{action}</Button>
      </footer>
    </form>
  </div>;
}
