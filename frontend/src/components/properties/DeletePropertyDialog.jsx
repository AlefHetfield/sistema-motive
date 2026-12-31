import { useRef } from 'react';
import Button from '../ui/Button';
import useDialog from '../ui/useDialog';
import { propertyName } from '../../utils/propertyShare';

export default function DeletePropertyDialog({ property, onClose, onConfirm, isDeleting }) {
  const dialogRef = useRef(null);
  useDialog(dialogRef, { onClose, busy: isDeleting });
  return <div className="fixed inset-0 z-[9700] flex items-center justify-center bg-gray-950/50 p-4">
    <button type="button" tabIndex={-1} className="absolute inset-0" onClick={isDeleting ? undefined : onClose} aria-label="Cancelar exclusão" />
    <div ref={dialogRef} role="alertdialog" aria-modal="true" aria-labelledby="delete-property-title" aria-describedby="delete-property-text" className="relative w-full max-w-md rounded-2xl bg-white shadow-xl">
      <div className="p-5"><h2 id="delete-property-title" className="font-wide text-lg font-semibold text-slate-900">Excluir imóvel?</h2><p id="delete-property-text" className="mt-2 text-sm leading-6 text-slate-600"><strong className="font-semibold text-slate-800">{[property.code, propertyName(property)].filter(Boolean).join(', ')}</strong> sai do sistema e não pode ser recuperado.</p></div>
      <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3"><Button variant="ghost" onClick={onClose} disabled={isDeleting}>Cancelar</Button><Button variant="danger" loading={isDeleting} loadingLabel="Excluindo…" onClick={onConfirm}>Excluir imóvel</Button></div>
    </div>
  </div>;
}
