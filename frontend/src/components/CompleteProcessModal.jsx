import { useRef, useState } from 'react';
import { Calendar, CheckCircle2, Home, X } from 'lucide-react';
import Button from './ui/Button';
import { controlClass, formLabelClass } from './ui/styles';
import useDialog from './ui/useDialog';

const getToday = () => {
    const now = new Date();
    const offset = now.getTimezoneOffset();
    return new Date(now.getTime() - offset * 60 * 1000).toISOString().split('T')[0];
};

const formatDateBR = (isoDate) => {
    if (!isoDate) return '';
    const [year, month, day] = isoDate.split('-');
    return `${day}/${month}/${year}`;
};

const maskDateBR = (value) => {
    const digits = value.replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};

const parseDateBR = (value) => {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
    if (!match) return null;

    const [, day, month, year] = match;
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (
        date.getUTCFullYear() !== Number(year)
        || date.getUTCMonth() !== Number(month) - 1
        || date.getUTCDate() !== Number(day)
    ) return null;

    return `${year}-${month}-${day}`;
};

const CompleteProcessModal = ({ client, onClose, onConfirm }) => {
    const [signatureDate, setSignatureDate] = useState(getToday);
    const [dateText, setDateText] = useState(() => formatDateBR(getToday()));
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState('');
    const dialogRef = useRef(null);
    useDialog(dialogRef, { onClose, busy: isSaving });

    const handleSubmit = async (event) => {
        event.preventDefault();
        const parsedDate = parseDateBR(dateText);
        if (!parsedDate) {
            setError('Informe uma data válida no formato DD/MM/AAAA.');
            return;
        }
        if (parsedDate > getToday()) {
            setError('A data da assinatura não pode estar no futuro.');
            return;
        }

        setIsSaving(true);
        setError('');
        try {
            await onConfirm(client, parsedDate);
        } catch (submitError) {
            setError(submitError?.message || 'Não foi possível concluir o processo.');
            setIsSaving(false);
        }
    };

    return (
        <div className="mobile-safe-overlay fixed inset-0 z-[10000] flex items-center justify-center p-4">
            <button type="button" className="absolute inset-0 bg-gray-950/50" onClick={onClose} aria-label="Fechar" />
            <form ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="complete-process-title" onSubmit={handleSubmit} className="relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
                <div className="flex shrink-0 items-start justify-between gap-3 px-4 pt-5 sm:px-6">
                    <div>
                        <h2 id="complete-process-title" className="text-lg font-semibold text-slate-900 font-wide">Concluir processo</h2>
                        <p className="mt-1 text-sm text-slate-500">O cliente será movido para Assinados.</p>
                    </div>
                    <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-gray-100 hover:text-gray-700" aria-label="Fechar modal">
                        <X size={20} />
                    </button>
                </div>

                <div className="space-y-5 overflow-y-auto p-4 sm:p-6">
                    <div className="rounded-lg bg-slate-50 px-4 py-3">
                        <p className="font-semibold text-gray-900">{client.nome}</p>
                        <div className="mt-1 flex items-center gap-1.5 text-sm text-gray-500">
                            <Home size={14} />
                            <span className="truncate">{client.imovel || 'Imóvel não informado'}</span>
                        </div>
                    </div>

                    <div>
                        <label htmlFor="signature-date" className={formLabelClass}>Data da assinatura</label>
                        <div className="relative">
                            <Calendar size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                            <input
                                id="signature-date"
                                type="text"
                                inputMode="numeric"
                                placeholder="DD/MM/AAAA"
                                required
                                maxLength={10}
                                value={dateText}
                                onChange={(event) => {
                                    const nextText = maskDateBR(event.target.value);
                                    setDateText(nextText);
                                    setSignatureDate(parseDateBR(nextText) || '');
                                    setError('');
                                }}
                                className={`${controlClass} pl-10 pr-12`}
                            />
                            <Calendar size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-500" />
                            <input
                                type="date"
                                aria-label="Selecionar data no calendário"
                                max={getToday()}
                                value={signatureDate}
                                onChange={(event) => {
                                    setSignatureDate(event.target.value);
                                    setDateText(formatDateBR(event.target.value));
                                    setError('');
                                }}
                                className="absolute right-0 top-0 h-full w-12 cursor-pointer opacity-0"
                            />
                        </div>
                        <p className="mt-2 text-xs text-gray-500">A conclusão e a data serão salvas juntas.</p>
                    </div>

                    {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
                </div>

                <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-6">
                    <Button variant="ghost" onClick={onClose} disabled={isSaving}>Cancelar</Button>
                    <Button type="submit" disabled={!signatureDate} loading={isSaving} loadingLabel="Concluindo..."><CheckCircle2 size={17} aria-hidden="true" />Concluir e mover</Button>
                </div>
            </form>
        </div>
    );
};

export default CompleteProcessModal;
