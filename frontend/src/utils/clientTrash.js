import { toast } from 'sonner';
import { deleteClient, purgeClient, restoreClient } from '../services/api';

const nameOf = client => client.nome || 'Cliente sem nome';

// Texto da confirmação, igual na lista e no Kanban.
export const trashConfirmation = client => ({
  title: 'Excluir cliente',
  message: `Mover ${nameOf(client)} para a lixeira?`,
  warning: 'O cliente sai das listas e dos relatórios. Contratos, simulações e tarefas ficam guardados e voltam se ele for restaurado em até 90 dias.',
  confirmText: 'Mover para a lixeira',
  confirmColor: 'red',
});

// Devolve true se restaurou. Os avisos já saem daqui.
export async function restoreFromTrash(client, onChange) {
  try {
    await restoreClient(client.id);
    toast.success(`${nameOf(client)} foi restaurado`);
    onChange?.();
    return true;
  } catch (error) {
    console.error('Erro ao restaurar cliente:', error);
    toast.error(error.message || 'Não foi possível restaurar o cliente');
    return false;
  }
}

// Devolve true se apagou. Os avisos já saem daqui.
export async function purgeFromTrash(client) {
  try {
    await purgeClient(client.id);
    toast.success(`${nameOf(client)} foi apagado de vez`);
    return true;
  } catch (error) {
    console.error('Erro ao apagar cliente da lixeira:', error);
    toast.error(error.message || 'Não foi possível apagar o cliente');
    return false;
  }
}

export async function moveClientToTrash(client, onChange) {
  try {
    await deleteClient(client.id);
    toast.success(`${nameOf(client)} foi para a lixeira`, {
      duration: 8000,
      action: { label: 'Desfazer', onClick: () => restoreFromTrash(client, onChange) },
    });
    onChange?.();
  } catch (error) {
    console.error('Erro ao excluir cliente:', error);
    toast.error(error.message || 'Não foi possível excluir o cliente');
  }
}
