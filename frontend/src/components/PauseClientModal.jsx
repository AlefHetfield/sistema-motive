import { useRef, useState } from 'react';
import { Calendar, Clock3, PauseCircle, X } from 'lucide-react';
import FancySelect from './FancySelect';
import Button from './ui/Button';
import { controlClass, formLabelClass, textAreaClass } from './ui/styles';
import useDialog from './ui/useDialog';

const REASONS = [
    'Aguardando cliente',
    'Documentação pendente',
    'Dependência bancária',
    'Imóvel ou obra',
    'Decisão comercial',
    'Outro',
];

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
    if (!value) return '';
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
    if (!match) return null;
    const [, day, month, year] = match;
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return null;
    return `${year}-${month}-${day}`;
};

export default function PauseClientModal({ client, onClose, onConfirm }) {
    const [reason, setReason] = useState('');
    const [note, setNote] = useState('');
    const [resumeDate, setResumeDate] = useState('');
    const [dateText, setDateText] = useState('');
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const dialogRef = useRef(null);
    useDialog(dialogRef, { onClose, escape: 'pristine', busy: isSaving });

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!reason) {
            setError('Selecione o motivo da espera.');
            return;
        }

        const parsedDate = parseDateBR(dateText);
        if (dateText && !parsedDate) {
            setError('Informe uma data válida no formato DD/MM/AAAA.');
            return;
        }
        if (parsedDate && parsedDate < getToday()) {
            setError('A data prevista não pode estar no passado.');
            return;
        }

        setIsSaving(true);
        setError('');
        try {
            await onConfirm(client, { reason, note: note.trim(), resumeDate: parsedDate || '' });
        } catch (submitError) {
            setError(submitError?.message || 'Não foi possível colocar o cliente em espera.');
            setIsSaving(false);
        }
    };

    return (
        <div className="mobile-safe-overlay fixed inset-0 z-[10000] flex items-center justify-center p-4">
            <button type="button" className="absolute inset-0 bg-gray-950/50" onClick={onClose} aria-label="Fechar" />
            <form ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="pause-client-title" onSubmit={handleSubmit} className="relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
                <header className="flex shrink-0 items-start justify-between gap-3 px-4 pt-5 sm:px-6">
                    <div>
                        <h2 id="pause-client-title" className="text-lg font-semibold text-slate-900 font-wide">Colocar em espera</h2>
                        <p className="mt-1 text-sm text-slate-500">{client.nome} continuará na etapa “{client.status}”.</p>
                    </div>
                    <button type="button" onClick={onClose} disabled={isSaving} className="rounded-lg p-1.5 text-slate-500 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50" aria-label="Fechar modal"><X size={20} /></button>
                </header>

                <div className="space-y-5 overflow-y-auto p-4 sm:p-6">
                    <div>
                        <label htmlFor="wait-reason" className={formLabelClass}>Motivo da espera</label>
                        <FancySelect ariaLabel="Motivo da espera" value={reason} onChange={(value) => { setReason(value); setError(''); }} placeholder="Selecione um motivo" options={REASONS.map(option => ({ value: option, label: option }))} />
                    </div>

                    <div>
                        <label htmlFor="wait-note" className={formLabelClass}>Observação <span className="font-normal text-slate-500">(opcional)</span></label>
                        <textarea id="wait-note" value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={500} placeholder="Registre o que precisa acontecer antes da retomada" className={`${textAreaClass} resize-none`} />
                    </div>

                    <div>
                        <label htmlFor="resume-date-text" className={formLabelClass}>Previsão de retomada <span className="font-normal text-slate-500">(opcional)</span></label>
                        <div className="relative">
                            <Clock3 size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                            <input id="resume-date-text" type="text" inputMode="numeric" maxLength={10} placeholder="DD/MM/AAAA" value={dateText} onChange={(event) => { const text = maskDateBR(event.target.value); setDateText(text); setResumeDate(parseDateBR(text) || ''); setError(''); }} className={`${controlClass} pl-10 pr-12`} />
                            <Calendar size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-500" />
                            <input type="date" aria-label="Selecionar previsão de retomada" min={getToday()} value={resumeDate} onChange={(event) => { setResumeDate(event.target.value); setDateText(formatDateBR(event.target.value)); setError(''); }} className="absolute right-0 top-0 h-full w-12 cursor-pointer opacity-0" />
                        </div>
                        <p className="mt-2 text-xs text-gray-500">A data gera uma indicação visual; a retomada continua sendo confirmada manualmente.</p>
                    </div>

                    {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
                </div>

                <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-6">
                    <Button variant="ghost" onClick={onClose} disabled={isSaving}>Cancelar</Button>
                    <Button type="submit" disabled={!reason} loading={isSaving} loadingLabel="Salvando..."><PauseCircle size={17} aria-hidden="true" />Colocar em espera</Button>
                </footer>
            </form>
        </div>
    );
}
