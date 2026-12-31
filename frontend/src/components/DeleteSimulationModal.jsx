import { useEffect } from 'react';
import { Trash2, X } from 'lucide-react';
import { productName } from '../utils/housingProduct';
import Button from './ui/Button';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export default function DeleteSimulationModal({ simulation, clientName, isDeleting, onCancel, onConfirm }) {
    useEffect(() => {
        if (!simulation) return undefined;
        const handleKeyDown = event => {
            if (event.key === 'Escape' && !isDeleting) onCancel();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [simulation, isDeleting, onCancel]);

    if (!simulation) return null;

    const program = productName(simulation, ' - ');

    return (
        <div className="mobile-safe-overlay fixed inset-0 z-[10000] flex items-center justify-center bg-gray-950/50 p-4">
            <button type="button" className="absolute inset-0" disabled={isDeleting} onClick={onCancel} aria-label="Cancelar exclusão" />
            <div role="alertdialog" aria-modal="true" aria-labelledby="delete-simulation-title" aria-describedby="delete-simulation-description" className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-xl">
                <header className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-6">
                    <div>
                        <h2 id="delete-simulation-title" className="font-wide text-lg font-semibold text-slate-900">Excluir simulação?</h2>
                        <p id="delete-simulation-description" className="mt-1 text-sm leading-5 text-slate-600">Ela será removida do histórico de {clientName || 'cliente'}. Esta ação não pode ser desfeita. O valor financiado atual do cadastro não será alterado.</p>
                    </div>
                    <button type="button" disabled={isDeleting} onClick={onCancel} className="-mr-2 -mt-1 rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40" aria-label="Fechar"><X className="h-5 w-5" /></button>
                </header>

                <div className="px-5 py-5 sm:px-6">
                    <div className="rounded-lg bg-slate-50 px-4 py-3.5">
                        <p className="text-sm font-semibold text-slate-800">{simulation.bank}: {program} · {simulation.system}</p>
                        <dl className="mt-3 grid grid-cols-2 gap-3">
                            <div><dt className="text-xs text-slate-500">Financiamento</dt><dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">{currency.format(Number(simulation.financed))}</dd></div>
                            <div><dt className="text-xs text-slate-500">Parcela estimada</dt><dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">{currency.format(Number(simulation.firstInstallment))}</dd></div>
                        </dl>
                    </div>
                </div>

                <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                    <Button variant="ghost" disabled={isDeleting} onClick={onCancel}>Cancelar</Button>
                    <Button variant="danger" loading={isDeleting} loadingLabel="Excluindo..." onClick={onConfirm}><Trash2 className="h-4 w-4" aria-hidden="true" /> Excluir simulação</Button>
                </footer>
            </div>
        </div>
    );
}
