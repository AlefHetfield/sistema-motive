import { useId, useRef, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import Button from '../ui/Button';
import { compactControlClass } from '../ui/styles';
import useDialog from '../ui/useDialog';

const checkClass = 'h-[18px] w-[18px] shrink-0 accent-primary';

function NameRow({ fix, value, chosen, disabled, onValue, onChoose }) {
  const id = useId();
  return <li data-name-fix className="grid items-center gap-x-4 gap-y-2 border-t border-slate-200 py-2.5 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_1.25rem_minmax(0,1fr)]">
    <label className="flex min-h-9 min-w-0 cursor-pointer items-center gap-3 text-sm text-slate-700">
      <input type="checkbox" checked={chosen} disabled={disabled} onChange={event => onChoose(event.target.checked)} className={checkClass} />
      <span id={id} className="min-w-0 [overflow-wrap:anywhere]">{fix.from}</span>
    </label>
    <ArrowRight size={16} aria-hidden="true" className={`max-sm:hidden ${chosen ? 'text-slate-500' : 'text-slate-300'}`} />
    <div className="max-sm:pl-[30px]"><input value={chosen ? value : fix.from} disabled={disabled || !chosen} maxLength={160} autoComplete="off" aria-label={`Como fica ${fix.from}`} onChange={event => onValue(event.target.value)} onBlur={() => { if (!value.trim()) onValue(fix.to); }} className={`${compactControlClass} max-sm:h-11 ${chosen ? 'font-semibold' : ''}`} /></div>
  </li>;
}

/**
 * A conferência antes de padronizar: cada nome como está e como fica. Dá para acertar um acento no campo ou desmarcar quem
 * deve ficar como está. `onApply({ items, kept })` devolve erro (com mensagem) quando não grava, e a janela continua aberta.
 */
export default function ClientNamesModal({ fixes, onApply, onClose }) {
  // A lista de quando a janela abriu: uma atualização por trás não muda o que está sendo conferido.
  const [list] = useState(fixes);
  const [values, setValues] = useState(() => Object.fromEntries(fixes.map(fix => [fix.id, fix.to])));
  const [out, setOut] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const dialogRef = useRef(null);
  useDialog(dialogRef, { onClose, busy, escape: 'pristine' });

  const chosen = list.filter(fix => !out.has(fix.id));
  const choose = (id, on) => setOut(current => { const next = new Set(current); if (on) next.delete(id); else next.add(id); return next; });
  const apply = async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFailure('');
    try {
      await onApply({ items: chosen.map(fix => ({ id: fix.id, from: fix.from, to: values[fix.id].trim() || fix.to })), kept: list.filter(fix => out.has(fix.id)) });
    } catch (problem) {
      setFailure(problem.message || 'Não foi possível padronizar os nomes. Tente novamente.');
      setBusy(false);
    }
  };

  return <div className="mobile-safe-overlay fixed inset-0 z-[9700] flex items-center justify-center bg-gray-950/50 p-4 max-sm:p-0">
    <button type="button" tabIndex={-1} className="absolute inset-0" disabled={busy} onClick={onClose} aria-label="Fechar sem mudar nada" />
    <form ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="client-names-title" onSubmit={apply} className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl max-sm:h-full max-sm:max-h-none max-sm:rounded-none">
      <header className="flex items-start justify-between gap-4 px-5 pb-3 pt-4 sm:px-6">
        <div>
          <h2 id="client-names-title" className="font-wide text-lg font-semibold text-slate-900">Padronizar nomes</h2>
          <p className="mt-1 text-sm leading-5 text-slate-600">Confira como cada nome vai ficar. Acentos que faltam podem ser corrigidos no campo. Desmarque quem deve ficar como está.</p>
        </div>
        <button type="button" disabled={busy} onClick={onClose} aria-label="Fechar" className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"><X size={20} aria-hidden="true" /></button>
      </header>
      <div className="grid items-center gap-x-4 border-y border-slate-200 bg-slate-50 px-5 py-2 text-[13px] font-medium text-slate-700 sm:grid-cols-[minmax(0,1fr)_1.25rem_minmax(0,1fr)] sm:px-6">
        <label className="flex min-h-8 cursor-pointer items-center gap-3"><input type="checkbox" aria-label="Marcar todos" disabled={busy} checked={chosen.length === list.length} ref={node => { if (node) node.indeterminate = chosen.length > 0 && chosen.length < list.length; }} onChange={event => setOut(event.target.checked ? new Set() : new Set(list.map(fix => fix.id)))} className={checkClass} /><span className="sm:hidden">Marcar todos</span><span className="max-sm:hidden">Como está</span></label>
        <span aria-hidden="true" className="max-sm:hidden" /><span className="max-sm:hidden">Como fica</span>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto px-5 sm:px-6">{list.map(fix => <NameRow key={fix.id} fix={fix} value={values[fix.id]} chosen={!out.has(fix.id)} disabled={busy} onValue={value => setValues(current => ({ ...current, [fix.id]: value }))} onChoose={on => choose(fix.id, on)} />)}</ul>
      <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 sm:px-6">
        {failure && <p role="alert" className="w-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{failure}</p>}
        <Button variant="ghost" className="max-sm:h-11 max-sm:flex-1" disabled={busy} onClick={onClose}>Cancelar</Button>
        <Button type="submit" className="max-sm:h-11 max-sm:flex-1" loading={busy} loadingLabel="Padronizando…">{!chosen.length ? 'Deixar como está' : `Padronizar ${chosen.length} ${chosen.length === 1 ? 'nome' : 'nomes'}`}</Button>
      </footer>
    </form>
  </div>;
}
