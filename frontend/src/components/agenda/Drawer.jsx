import { useRef } from 'react';
import { X } from 'lucide-react';
import useDialog from '../ui/useDialog';

/**
 * Painel à direita (tela inteira no celular). `form`: o painel é um formulário e este é o `onSubmit`. `footer` fica sempre à
 * vista. `header` troca o topo padrão: precisa trazer o título, com o id `${id}-title`, e o botão de fechar.
 */
export default function Drawer({ id, title, onClose, form, busy = false, escape = 'always', footer, header, dismissible = true, width = 'max-w-[32rem]', children }) {
  const dialogRef = useRef(null);
  useDialog(dialogRef, { onClose, escape, busy });
  const Panel = form ? 'form' : 'section';
  return <div className="fixed inset-0 z-[70] flex justify-end bg-gray-950/50" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && dismissible && !busy) onClose(); }}>
    <Panel ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} data-drawer={id} onSubmit={form} className={`mobile-safe-bottom flex h-full w-full flex-col bg-white shadow-xl ${width}`}>
      {header || <header className="flex shrink-0 items-center justify-between gap-3 py-2.5 pl-5 pr-3">
        <h2 id={`${id}-title`} className="font-wide min-w-0 truncate text-base font-semibold text-slate-900">{title}</h2>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Fechar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X size={19} aria-hidden="true" /></button>
      </header>}
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {footer && <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-200 px-5 py-3">{footer}</footer>}
    </Panel>
  </div>;
}
