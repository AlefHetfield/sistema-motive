import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';
import { fetchTrashedClients } from '../services/api';
import { purgeFromTrash, restoreFromTrash } from '../utils/clientTrash';
import { formatRelativeTime } from '../utils/relativeTime';
import ConfirmModal from './ConfirmModal';
import Button from './ui/Button';
import { EmptyState, LoadingState } from './ui/FeedbackState';
import useDialog from './ui/useDialog';

const count = (total, singular, plural) => (total ? `${total} ${total === 1 ? singular : plural}` : null);

const records = client => [
  count(client.contratos, 'contrato', 'contratos'),
  count(client.simulacoes, 'simulação', 'simulações'),
].filter(Boolean);

const purgeWarning = client => [
  records(client).length > 0 && `O cadastro será apagado com ${records(client).join(' e ')}.`,
  'Esta ação não pode ser desfeita.',
].filter(Boolean).join(' ');

const purgeDate = value => {
  const days = Math.ceil((new Date(value) - Date.now()) / 86400000);
  if (days <= 0) return 'Será apagado na próxima madrugada';
  return `Será apagado em ${days} ${days === 1 ? 'dia' : 'dias'}`;
};

const details = client => [
  client.status,
  client.imovel,
  client.corretor && `Corretor: ${client.corretor}`,
  ...records(client),
].filter(Boolean).join(' · ');

export default function ClientTrashModal({ canPurge = false, onClose, onChange }) {
  const [clients, setClients] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [restoringId, setRestoringId] = useState(null);
  const [purging, setPurging] = useState(null);
  const dialogRef = useRef(null);
  useDialog(dialogRef, { onClose });

  useEffect(() => {
    let disposed = false;
    fetchTrashedClients()
      .then(data => { if (!disposed) setClients(data); })
      .catch(error => {
        console.error('Erro ao abrir a lixeira:', error);
        if (!disposed) setFailed(true);
      });
    return () => { disposed = true; };
  }, [attempt]);

  const retry = () => { setFailed(false); setAttempt(current => current + 1); };

  const removeFromList = client => setClients(current => current.filter(item => item.id !== client.id));

  const restore = async client => {
    setRestoringId(client.id);
    if (await restoreFromTrash(client, onChange)) removeFromList(client);
    setRestoringId(null);
  };

  const purge = async () => {
    if (await purgeFromTrash(purging)) removeFromList(purging);
  };

  return (
    <>
      <div className="mobile-safe-overlay fixed inset-0 z-[9700] flex items-center justify-center bg-gray-950/45 p-4 backdrop-blur-sm">
        <button type="button" tabIndex={-1} className="absolute inset-0" onClick={onClose} aria-label="Fechar lixeira" />
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="client-trash-title" className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
          <header className="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 sm:px-6">
            <div>
              <h2 id="client-trash-title" className="text-lg font-bold text-gray-900">Lixeira de clientes</h2>
              <p className="mt-1 text-sm text-gray-500">Ao restaurar, o cliente volta para a mesma etapa, com contratos, simulações e tarefas. Depois de 90 dias na lixeira, ele é apagado de vez.</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700">
              <X className="h-5 w-5" />
            </button>
          </header>
          <div className="overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
            {failed ? (
              <EmptyState icon={Trash2} title="Não foi possível abrir a lixeira" description="Verifique sua conexão com a internet." action={<Button variant="secondary" onClick={retry}>Tentar novamente</Button>} />
            ) : !clients ? (
              <LoadingState label="Abrindo a lixeira..." />
            ) : !clients.length ? (
              <EmptyState icon={Trash2} title="A lixeira está vazia" description="Clientes excluídos aparecem aqui e podem ser restaurados." />
            ) : (
              <ul className="divide-y divide-gray-100">
                {clients.map(client => (
                  <li key={client.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-gray-900">{client.nome || 'Cliente sem nome'}</p>
                      <p className="mt-0.5 break-words text-xs leading-5 text-gray-500">{details(client)}</p>
                      <p className="text-xs leading-5 text-gray-500">Excluído por {client.excluidoPor || 'alguém da equipe'} {formatRelativeTime(client.excluidoEm)} · {purgeDate(client.apagaEm)}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button variant="primarySoft" className="min-h-11 flex-1 sm:min-h-0" loading={restoringId === client.id} disabled={restoringId !== null} onClick={() => restore(client)} aria-label={`Restaurar ${client.nome || 'cliente sem nome'}`}>
                        {restoringId !== client.id && <RotateCcw className="h-4 w-4" aria-hidden="true" />}
                        Restaurar
                      </Button>
                      {canPurge && (
                        <Button variant="dangerSoft" className="min-h-11 sm:min-h-0" disabled={restoringId !== null} onClick={() => setPurging(client)} aria-label={`Apagar ${client.nome || 'cliente sem nome'} de vez`}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          Apagar
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <ConfirmModal
        isOpen={Boolean(purging)}
        onClose={() => setPurging(null)}
        onConfirm={purge}
        title="Apagar cliente de vez"
        message={`Apagar ${purging?.nome || 'este cliente'} definitivamente?`}
        warning={purging ? purgeWarning(purging) : ''}
        confirmText="Apagar de vez"
        confirmColor="red"
      />
    </>
  );
}
