import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Search, UserRound, X } from 'lucide-react';
import { fetchClients, saveClientSimulation } from '../services/api';
import Button from './ui/Button';
import { controlClass } from './ui/styles';
import useDialog from './ui/useDialog';

export default function SaveSimulationModal({ simulationData, onClose, onSaved }) {
    const [clients, setClients] = useState([]);
    const [search, setSearch] = useState('');
    const [selectedClient, setSelectedClient] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState('');
    const dialogRef = useRef(null);
    useDialog(dialogRef, { onClose, busy: isSaving });

    useEffect(() => {
        let active = true;
        fetchClients()
            .then(data => active && setClients(Array.isArray(data) ? data : []))
            .catch(() => active && setError('Não foi possível carregar os clientes.'))
            .finally(() => active && setIsLoading(false));
        return () => { active = false; };
    }, []);

    const filteredClients = useMemo(() => {
        const query = search.trim().toLocaleLowerCase('pt-BR');
        if (!query) return clients.slice(0, 8);
        const digits = query.replace(/\D/g, '');
        return clients.filter(client => {
            const name = String(client.nome || '').toLocaleLowerCase('pt-BR');
            const cpf = String(client.cpf || '').replace(/\D/g, '');
            return name.includes(query) || (digits && cpf.includes(digits));
        }).slice(0, 8);
    }, [clients, search]);

    const handleSave = async () => {
        if (!selectedClient || isSaving) return;
        setIsSaving(true);
        setError('');
        try {
            const saved = await saveClientSimulation(selectedClient.id, simulationData);
            onSaved(saved, selectedClient);
        } catch (saveError) {
            setError(saveError.message || 'Não foi possível salvar a simulação.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="mobile-safe-overlay fixed inset-0 z-[10000] flex items-center justify-center bg-gray-950/50 p-4">
            <button type="button" className="absolute inset-0" onClick={onClose} aria-label="Fechar" />
            <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="save-simulation-title" className="relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
                <header className="flex items-start justify-between gap-4 px-5 pb-3 pt-5 sm:px-6">
                    <div>
                        <h2 id="save-simulation-title" className="font-wide text-lg font-semibold text-slate-900">Salvar no cadastro do cliente</h2>
                        <p className="mt-1 text-sm text-gray-500">Selecione quem receberá esta simulação no histórico.</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Fechar" className="-mr-2 -mt-1 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><X className="h-5 w-5" /></button>
                </header>

                <div className="space-y-3 overflow-y-auto px-5 pb-5 pt-1 sm:px-6">
                    <div className="relative">
                        <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" aria-hidden="true" />
                        <input autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar por nome ou CPF" aria-label="Buscar por nome ou CPF" className={`${controlClass} pl-10`} />
                    </div>

                    <div className="max-h-72 overflow-y-auto">
                        {isLoading ? (
                            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando clientes...</div>
                        ) : filteredClients.length ? filteredClients.map(client => {
                            const selected = selectedClient?.id === client.id;
                            return (
                                <button key={client.id} type="button" onClick={() => setSelectedClient(client)} aria-pressed={selected} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${selected ? 'bg-primary/10' : 'hover:bg-slate-50'}`}>
                                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${selected ? 'bg-primary text-white' : 'bg-slate-100 text-slate-500'}`}>{selected ? <Check className="h-5 w-5" /> : <UserRound className="h-5 w-5" />}</span>
                                    <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-900">{client.nome || 'Cliente sem nome'}</span><span className="mt-0.5 block truncate text-xs text-slate-500">{client.cpf || 'CPF não informado'} · {client.imovel || 'Imóvel não informado'}</span></span>
                                </button>
                            );
                        }) : <p className="p-5 text-center text-sm text-slate-500">Nenhum cliente encontrado.</p>}
                    </div>
                    {error && <p className="rounded-lg bg-red-50 px-3.5 py-3 text-sm text-red-700">{error}</p>}
                </div>

                <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-100 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                    <Button variant="ghost" onClick={onClose}>Cancelar</Button>
                    <Button disabled={!selectedClient} loading={isSaving} onClick={handleSave}>Salvar simulação</Button>
                </footer>
            </div>
        </div>
    );
}
