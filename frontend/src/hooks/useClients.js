import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { fetchClients, renameClients, saveClient } from '../services/api';
import { clientTab } from '../utils/clientPath';

const REFRESH_INTERVAL = 30000;
const pick = (source, keys) => Object.fromEntries(keys.map(key => [key, source[key]]));

/**
 * Os clientes e o que se grava neles. As mudanças aparecem na hora e voltam atrás se o servidor recusar. Cada gravação
 * manda só o que mudou, para não desfazer o que outra pessoa salvou enquanto isso.
 */
export default function useClients() {
  const [clients, setClients] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  // Gravações em andamento por cliente, na ordem em que foram pedidas.
  const queues = useRef(new Map());
  const mutation = useRef(0);
  const loading = useRef(false);
  const refreshedAt = useRef(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const reload = useCallback(() => setAttempt(value => value + 1), []);

  useEffect(() => {
    let current = true;
    const startedAt = mutation.current;
    loading.current = true;
    refreshedAt.current = Date.now();
    fetchClients()
      .then(result => {
        if (!current) return;
        setError('');
        // Uma leitura não pode trocar o que a pessoa mudou enquanto ela chegava por uma versão mais antiga.
        setClients(known => (startedAt === mutation.current || !known ? result : known));
      })
      .catch(failure => { if (current) setError(failure.message || 'Não foi possível buscar os clientes.'); })
      .finally(() => { if (current) loading.current = false; });
    return () => { current = false; };
  }, [attempt]);

  // Ao voltar para a janela, busca o que a equipe mudou.
  useEffect(() => {
    const refresh = () => {
      if (document.hidden || queues.current.size || loading.current || Date.now() - refreshedAt.current < REFRESH_INTERVAL) return;
      reload();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload]);

  const merge = useCallback((id, fields) => setClients(list => list && list.map(client => (client.id === id ? { ...client, ...fields } : client))), []);

  /**
   * Grava `patch` em um cliente. `fields`: o que mostrar enquanto grava; `message` e `undo` ({ patch, fields }): o aviso com
   * "Desfazer"; `failure`: o começo do aviso de erro. Devolve o cliente gravado, ou null se não deu certo.
   */
  const change = async (client, patch, { fields = patch, message = '', undo = null, failure = 'Não foi possível salvar', quiet = false } = {}) => {
    const before = pick(client, Object.keys(fields));
    mutation.current += 1;
    // Quem muda de etapa fica no lugar até a lista ser reordenada: a linha não foge do mouse.
    const place = 'status' in fields || 'etapaPosAssinatura' in fields
      ? { placedAs: client.placedAs || pick(client, ['status', 'statusSince', 'etapaPosAssinatura', 'etapaPosAssinaturaEm']) } : {};
    merge(client.id, { ...fields, ...place });
    const previous = queues.current.get(client.id) || Promise.resolve();
    const saving = previous.then(() => saveClient({ id: client.id, ...patch }));
    const settled = saving.catch(() => {});
    queues.current.set(client.id, settled);
    try {
      const saved = await saving;
      // Com outra gravação do mesmo cliente na fila, a resposta desta já está velha.
      if (mounted.current && queues.current.get(client.id) === settled) merge(client.id, saved);
      if (message) {
        toast.success(message, undo ? {
          id: `client-${client.id}-${Object.keys(patch).join('-')}`, duration: 8000,
          action: { label: 'Desfazer', onClick: () => { if (mounted.current) change({ ...client, ...saved, ...place }, undo.patch, { fields: undo.fields, failure: 'Não foi possível desfazer' }); } },
        } : undefined);
      }
      return saved;
    } catch (problem) {
      if (mounted.current) merge(client.id, before);
      if (quiet) throw problem;
      toast.error(`${failure}: ${problem.message || 'tente novamente.'}`);
      return null;
    } finally {
      if (queues.current.get(client.id) === settled) queues.current.delete(client.id);
    }
  };

  /** Troca vários nomes de uma vez: [{ id, from, to }]. Quem mudou enquanto isso fica de fora, e a lista é buscada de novo. */
  const rename = async items => {
    mutation.current += 1;
    const renamed = await renameClients(items);
    if (mounted.current) {
      const names = new Map(renamed.map(item => [item.id, item.to]));
      setClients(list => list && list.map(client => (names.has(client.id) ? { ...client, nome: names.get(client.id) } : client)));
      if (renamed.length < items.length) reload();
    }
    return renamed;
  };

  /** Cria ou edita pelo formulário. O erro volta para quem chamou, que o mostra junto dos campos. */
  const save = async payload => {
    mutation.current += 1;
    const saved = await saveClient(payload);
    if (!saved?.id) throw new Error('Resposta inválida do servidor.');
    if (mounted.current) {
      setClients(list => {
        const others = list || [];
        return others.some(client => client.id === saved.id) ? others.map(client => (client.id === saved.id ? { ...client, ...saved } : client)) : [saved, ...others];
      });
      if (clientTab(saved) === 'active' && !payload.id) reload();
    }
    return saved;
  };

  /** Põe cada linha no lugar certo da ordem escolhida. */
  const settle = useCallback(() => setClients(list => (list?.some(client => client.placedAs) ? list.map(client => ({ ...client, placedAs: undefined })) : list)), []);

  return { clients, error, reload, change, save, rename, settle };
}
