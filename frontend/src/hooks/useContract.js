import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { fetchClientContracts, fetchClients, fetchClientSimulations, fetchProperties } from '../services/api';
import { dateKey } from '../utils/agendaDates';
import { emptyContract, emptyPerson, fillFromClient, fillFromProperty, hasContent } from '../utils/contractFill';
import useContractDraft, { readContractDraft } from './useContractDraft';

// Um aviso por vez: desfazer só vale para a última troca.
export const NOTICE = 'contrato';
const UNDO_TIME = 10_000;
export const today = () => dateKey(new Date());
const blank = () => ({ data: emptyContract(today()), clientId: null, register: false });

// Um contrato antigo pode não ter todos os campos de hoje.
const complete = data => {
  const empty = emptyContract(today());
  const people = list => (list?.length ? list.slice(0, 2).map(person => ({ ...emptyPerson(), ...person })) : [emptyPerson()]);
  return { vendedores: people(data.vendedores), compradores: people(data.compradores), imovel: { ...empty.imovel, ...data.imovel }, valores: { ...empty.valores, ...data.valores }, contrato: { ...empty.contrato, ...data.contrato } };
};

// Pela ficha do cliente chega um contrato para abrir (`contractData`) ou só o cliente; senão, volta o rascunho.
function startingPoint(userId, clientAccess, state) {
  const saved = readContractDraft(userId);
  const draft = saved && hasContent(saved.data) ? { data: complete(saved.data), clientId: clientAccess ? Number(saved.clientId) || null : null, register: Boolean(clientAccess && saved.register) } : null;
  const clientId = clientAccess ? Number(state?.contractClientId || state?.clientId) || null : null;
  if (state?.contractData) return { contract: { data: complete(state.contractData), clientId, register: false }, opened: true, draft };
  if (clientId) return { contract: blank(), fillWith: clientId, draft };
  return { contract: draft || blank(), draft: null };
}

/**
 * O contrato em edição: os dados, o cliente a que pertence e as listas de onde ele pode ser preenchido. Toda troca que
 * substitui o que estava na tela pode ser desfeita. `start`: o `location.state` de quem abriu a página.
 */
export default function useContract({ userId, clientAccess, start }) {
  const [first] = useState(() => startingPoint(userId, clientAccess, start));
  const [contract, setContract] = useState(first.contract);
  const [clients, setClients] = useState(clientAccess ? null : []);
  const [properties, setProperties] = useState(null);
  const [failed, setFailed] = useState({ clients: false, properties: false });
  const [filling, setFilling] = useState(Boolean(first.fillWith));
  const [generated, setGenerated] = useState(null);
  const current = useRef(contract);
  const mounted = useRef(false);
  const job = useRef(0);
  const propertyList = useRef(null);
  useEffect(() => { current.current = contract; }, [contract]);

  const change = useCallback((section, values) => setContract(now => ({ ...now, data: { ...now.data, [section]: typeof values === 'function' ? values(now.data[section]) : values } })), []);

  /** Troca o contrato inteiro. `back`: para onde o "Desfazer" leva; o que estava na tela, se não vier outro. */
  const replace = useCallback((next, message, { back = current.current, undo = 'Desfazer' } = {}) => {
    job.current += 1;
    setFilling(false);
    setContract(next);
    if (message) toast.success(message, { id: NOTICE, ...(back ? { duration: UNDO_TIME, action: { label: undo, onClick: () => { job.current += 1; setFilling(false); setContract(back); } } } : { action: undefined }) });
  }, []);

  const chooseClient = useCallback(async (client, options) => {
    if (!client) { setContract(now => ({ ...now, clientId: null })); return; }
    const mine = job.current += 1;
    setFilling(true);
    const [simulations, contracts, map] = await Promise.all([fetchClientSimulations(client.id).catch(() => []), fetchClientContracts(client.id).catch(() => []), propertyList.current]);
    if (!mounted.current || mine !== job.current) return;
    const now = current.current;
    // Trocar de cliente começa do zero: o contrato não mistura o imóvel de um com o comprador do outro.
    const base = now.clientId && now.clientId !== client.id ? blank().data : now.data;
    const data = fillFromClient(base, { client, property: map?.find(item => item.id === client.propertyId), simulation: simulations[0], contract: contracts[0]?.contractData });
    replace({ data, clientId: client.id, register: false }, `Preenchido com o cadastro de ${client.nome}.`, options);
  }, [replace]);

  const chooseProperty = useCallback(property => {
    const now = current.current;
    if (!property) { setContract({ ...now, data: { ...now.data, imovel: { ...now.data.imovel, propertyId: undefined } } }); return; }
    replace({ ...now, data: fillFromProperty(now.data, property) }, 'Preenchido com o imóvel do mapa.');
  }, [replace]);

  useEffect(() => {
    mounted.current = true;
    propertyList.current ??= fetchProperties().then(list => (Array.isArray(list) ? list : []));
    propertyList.current = propertyList.current.catch(() => { if (mounted.current) setFailed(now => ({ ...now, properties: true })); return []; });
    propertyList.current.then(list => { if (mounted.current) setProperties(list); });
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!clientAccess) return undefined;
    let active = true;
    fetchClients().then(list => {
      if (!active) return;
      setClients(list);
      const asked = list.find(client => client.id === first.fillWith);
      if (asked) chooseClient(asked, { back: first.draft, undo: 'Voltar ao rascunho' });
      else setFilling(false);
      // A ficha pode ter sido excluída depois que o rascunho foi guardado.
      setContract(now => (now.clientId && !list.some(client => client.id === now.clientId) ? { ...now, clientId: null } : now));
    }).catch(() => { if (active) { setFailed(now => ({ ...now, clients: true })); setFilling(false); setContract(now => ({ ...now, clientId: now.clientId || first.fillWith || null })); } });
    return () => { active = false; };
  }, [clientAccess, chooseClient, first]);

  const announced = useRef(false);
  useEffect(() => {
    if (!first.opened || announced.current) return;
    announced.current = true;
    toast.success('Contrato aberto.', { id: NOTICE, ...(first.draft ? { duration: UNDO_TIME, action: { label: 'Voltar ao rascunho', onClick: () => setContract(first.draft) } } : {}) });
  }, [first]);

  // Depois de gerado, o contrato está em "Gerados": só volta a ser rascunho se for alterado.
  const done = generated?.data === contract.data;
  const draftFailed = useContractDraft(userId, !done && hasContent(contract.data) ? contract : null);

  return {
    ...contract, done: done ? generated : null, clients, properties, failed, filling, draftFailed,
    client: clients?.find(item => item.id === contract.clientId) || null,
    change, replace, chooseClient, chooseProperty,
    link: client => setContract(now => ({ ...now, clientId: client?.id || null, register: false })),
    setRegister: register => setContract(now => ({ ...now, register })),
    open: (data, clientId) => replace({ data: complete(data), clientId: clientAccess ? clientId : null, register: false }, 'Contrato aberto.'),
    startOver: () => replace(blank(), 'Novo contrato em branco.'),
    finish: (made, client) => {
      toast.dismiss(NOTICE);
      setGenerated({ id: made.id, data: contract.data });
      if (!client) return;
      setClients(list => [client, ...(list || [])]);
      setContract(now => ({ ...now, clientId: client.id, register: false }));
    },
  };
}
