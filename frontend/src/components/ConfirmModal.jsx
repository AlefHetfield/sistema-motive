import { useRef, useState } from 'react';
import { AlertTriangle, Archive, CheckCircle2, HelpCircle, Loader2, Trash2, X } from 'lucide-react';
import Button from './ui/Button';
import useDialog from './ui/useDialog';

const toneConfig = {
    red: { icon: Trash2, variant: 'danger' },
    green: { icon: CheckCircle2, variant: 'success' },
    orange: { icon: Archive, variant: 'primary' },
    purple: { icon: CheckCircle2, variant: 'primary' },
    blue: { icon: HelpCircle, variant: 'primary' },
};

export default function ConfirmModal({
    isOpen,
    onClose,
    onCancel,
    onConfirm,
    title,
    message,
    confirmText = 'Confirmar',
    cancelText = 'Cancelar',
    confirmColor = 'blue',
    warning,
}) {
    const [isConfirming, setIsConfirming] = useState(false);
    const confirmButtonRef = useRef(null);
    const dialogRef = useRef(null);
    const closeModal = onClose || onCancel;
    const tone = toneConfig[confirmColor] || toneConfig.blue;
    const Icon = tone.icon;

    useDialog(dialogRef, { open: isOpen, onClose: closeModal, busy: isConfirming, initialFocusRef: confirmButtonRef });

    if (!isOpen) return null;

    const handleConfirm = async () => {
        if (isConfirming) return;
        setIsConfirming(true);
        try {
            await onConfirm?.();
            closeModal?.();
        } finally {
            setIsConfirming(false);
        }
    };

    return (
        <div className="mobile-safe-overlay fixed inset-0 z-[10000] flex items-center justify-center bg-gray-950/50 p-4">
            <button type="button" className="absolute inset-0" disabled={isConfirming} onClick={() => closeModal?.()} aria-label="Cancelar ação" />
            <div ref={dialogRef} role="alertdialog" aria-modal="true" aria-labelledby="confirm-modal-title" aria-describedby="confirm-modal-description" className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-xl">
                <header className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-6 sm:pt-6">
                    <div className="min-w-0">
                        <h2 id="confirm-modal-title" className="text-lg font-semibold text-slate-900 font-wide">{title}</h2>
                        <p id="confirm-modal-description" className="mt-1.5 text-sm leading-6 text-slate-600">{message}</p>
                    </div>
                    <button type="button" disabled={isConfirming} onClick={() => closeModal?.()} className="-mr-2 -mt-1 rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40" aria-label="Fechar">
                        <X className="h-5 w-5" />
                    </button>
                </header>

                {warning && (
                    <div className="px-5 pt-4 sm:px-6">
                        <div className="flex gap-2.5 rounded-lg bg-amber-50 px-3.5 py-3 text-sm leading-5 text-amber-800">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <p>{warning}</p>
                        </div>
                    </div>
                )}

                <footer className="mt-5 flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                    <Button disabled={isConfirming} onClick={() => closeModal?.()} variant="ghost">{cancelText}</Button>
                    <Button ref={confirmButtonRef} disabled={isConfirming} onClick={handleConfirm} variant={tone.variant}>
                        {isConfirming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
                        {isConfirming ? 'Processando...' : confirmText}
                    </Button>
                </footer>
            </div>
        </div>
    );
}
