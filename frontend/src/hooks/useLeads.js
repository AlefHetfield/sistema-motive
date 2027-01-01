import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteLead, fetchLeads, fetchProperties, registerLeadContact, saveLead } from '../services/api';

const REFRESH_INTERVAL = 30000;

/** Os interessados que a pessoa pode ver, os imóveis para cruzar com eles e o que se grava. As gravações devolvem erro com mensagem quando não dão certo. */
export default function useLeads() {
  const [data, setData] = useState({ leads: null, owners: [] });
  const [error, setError] = useState('');
  const [offers, setOffers] = useState({ items: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  const mutation = useRef(0);
  const refreshedAt = useRef(0);
  const reload = useCallback(() => setAttempt(value => value + 1), []);

  useEffect(() => {
    let current = true;
    const startedAt = mutation.current;
    refreshedAt.current = Date.now();
    fetchLeads()
      .then(result => {
        if (!current) return;
        setError('');
        // Uma leitura não troca o que foi gravado enquanto ela chegava.
        setData(known => (startedAt === mutation.current || !known.leads ? result : known));
      })
      .catch(failure => { if (current) setError(failure.message || 'Não foi possível buscar os interessados.'); });
    // Sem os imóveis a lista funciona do mesmo jeito: só o cruzamento espera.
    fetchProperties({ view: 'offers' })
      .then(items => { if (current) setOffers({ items, failed: false }); })
      .catch(() => { if (current) setOffers(known => ({ ...known, failed: !known.items })); });
    return () => { current = false; };
  }, [attempt]);

  // Ao voltar para a janela (depois de falar no WhatsApp, por exemplo), busca o que mudou.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState !== 'hidden' && Date.now() - refreshedAt.current > REFRESH_INTERVAL) reload(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [reload]);

  const put = saved => {
    mutation.current += 1;
    setData(known => {
      const leads = known.leads || [];
      return { ...known, leads: leads.some(lead => lead.id === saved.id) ? leads.map(lead => (lead.id === saved.id ? saved : lead)) : [saved, ...leads] };
    });
    return saved;
  };
  return {
    ...data, error, reload, properties: { ...offers, retry: reload },
    save: async (id, fields) => put(await saveLead(id, fields)),
    contact: async (id, fields) => put(await registerLeadContact(id, fields)),
    remove: async id => {
      await deleteLead(id);
      mutation.current += 1;
      setData(known => ({ ...known, leads: known.leads.filter(lead => lead.id !== id) }));
    },
  };
}
