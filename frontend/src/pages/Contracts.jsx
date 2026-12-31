import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { FilePlus2 } from 'lucide-react';
import { toast } from 'sonner';
import copyText from '../components/agenda/copyText';
import ClosingFields from '../components/contracts/ClosingFields';
import ContractBar from '../components/contracts/ContractBar';
import ContractPages from '../components/contracts/ContractPages';
import downloadContract from '../components/contracts/downloadContract';
import { ContractFormContext, linkClass } from '../components/contracts/formState';
import focusField, { showPart } from '../components/contracts/focusField';
import GeneratedList from '../components/contracts/GeneratedList';
import { ClosingPaper, PaymentPaper, PeoplePaper, PropertyPaper, TitlePaper } from '../components/contracts/Paper';
import PartRail from '../components/contracts/PartRail';
import PaymentFields from '../components/contracts/PaymentFields';
import PeopleFields from '../components/contracts/PersonFields';
import PropertyFields from '../components/contracts/PropertyFields';
import Sources from '../components/contracts/Sources';
import Band, { BandTabs } from '../components/ui/Band';
import Button from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import useContract from '../hooks/useContract';
import useRemoteList from '../hooks/useRemoteList';
import { createClientContract, createContractWithNewClient, createStandaloneContract, fetchContracts } from '../services/api';
import { sameCpf } from '../utils/clientList';
import { contractProblems, partProgress, personTitle, requestText } from '../utils/contractForm';
import { hasContent } from '../utils/contractFill';
import '../components/contracts/contracts.css';

// A parte do contrato que está no meio da tela.
function useVisiblePart(active) {
  const [part, setPart] = useState('');
  useEffect(() => {
    if (!active || !window.IntersectionObserver) return undefined;
    const observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) setPart(entry.target.dataset.row); }), { rootMargin: '-35% 0px -60% 0px' });
    document.querySelectorAll('[data-row]').forEach(row => observer.observe(row));
    return () => observer.disconnect();
  }, [active]);
  return part;
}

/** Os campos de uma parte e, ao lado, o texto que ela escreve no contrato. */
function Row({ id, title, state, fields, children }) {
  return <section id={id ? `parte-${id}` : undefined} data-row={id || ''} aria-label={title} className="deed-row">
    <div className="deed-fields">{title && <h2 className="deed-part">{title}</h2>}{fields}</div>
    <div className="deed-paper">{state && <i aria-hidden="true" className="deed-mark" data-state={state} />}<div className="deed-text">{children}</div></div>
  </section>;
}

export default function Contracts() {
  const { user, canAccessClients } = useAuth();
  const clientAccess = canAccessClients();
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const tab = params.get('tab') === 'gerados' ? 'made' : 'new';
  const contract = useContract({ userId: user.id, clientAccess, start: location.state });
  const { data, client, clientId, change } = contract;
  const [made, setMade] = useState(0);
  const list = useRemoteList(fetchContracts, 'contracts', { version: made });
  const [active, setActive] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [pages, setPages] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const visiblePart = useVisiblePart(tab === 'new');

  // O que veio da ficha do cliente já foi usado: recarregar a página não pode desfazer o que se digitou depois.
  useEffect(() => { if (location.state) navigate(`${location.pathname}${location.search}`, { replace: true, state: null }); }, [location, navigate]);

  const problems = useMemo(() => contractProblems(data), [data]);
  const parts = useMemo(() => partProgress(data, problems), [data, problems]);
  const form = useMemo(() => ({ problems: new Map(problems.map(problem => [problem.field, problem])), revealed, active }), [problems, revealed, active]);
  const registries = useMemo(() => [...new Set((list.items || []).map(item => item.registry).filter(Boolean))], [list.items]);
  const merge = section => values => change(section, now => ({ ...now, ...values }));
  const stateOf = id => (parts.find(part => part.id === id).pending ? 'missing' : 'done');

  const removePerson = group => index => contract.replace({ data: { ...data, [group]: data[group].filter((_, at) => at !== index) }, clientId, register: contract.register }, `${personTitle(group, index, 2)} removido.`);
  const goTo = part => { const next = problems.find(problem => problem.part === part.id); if (next) focusField(next.field); else showPart(part.id); };
  const goNext = () => { if (problems[0]) focusField(problems[0].field); };
  const startOver = () => { setRevealed(false); contract.startOver(); showPart('inicio'); };

  const save = useCallback(async id => {
    setDownloading(true);
    try { await downloadContract(id); return true; } catch (error) { toast.error(error.message || 'Não foi possível baixar o contrato.'); return false; } finally { setDownloading(false); }
  }, []);
  const generate = async () => {
    if (problems.length) { setRevealed(true); goNext(); return; }
    setGenerating(true);
    try {
      const registering = !clientId && clientAccess && contract.register;
      const result = registering ? await createContractWithNewClient(data) : { contract: clientId ? await createClientContract(clientId, data) : await createStandaloneContract(data) };
      contract.finish(result.contract, result.client);
      setRevealed(false);
      setMade(result.contract.id);
      if (await save(result.contract.id)) toast.success(registering ? 'Contrato gerado e comprador cadastrado.' : 'Contrato gerado.');
    } catch (error) { toast.error(error.message || 'Não foi possível gerar o contrato.'); } finally { setGenerating(false); }
  };

  // O CPF digitado pode ser de alguém que já tem ficha, ou não ser o da ficha escolhida.
  const buyerNote = (person, index) => {
    if (index || !clientAccess) return null;
    if (!client) {
      const [known] = sameCpf(contract.clients || [], person.cpf);
      return known && !clientId ? <p className="mt-1.5 text-[13px] leading-5 text-slate-700">Já tem ficha: {known.nome}. <button type="button" onClick={() => { contract.link(known); toast.success(`Contrato vinculado a ${known.nome}.`); }} className={linkClass}>Guardar na ficha</button></p> : null;
    }
    const typed = person.cpf.replace(/\D/g, '');
    const other = client.cpf && typed.length === 11 && !data.compradores.some(buyer => sameCpf([client], buyer.cpf).length);
    return other ? <p role="alert" className="mt-1.5 text-[13px] leading-5 text-amber-700">Não é o CPF de {client.nome}, onde o contrato vai ficar. <button type="button" onClick={() => contract.link(null)} className={linkClass}>Desvincular</button></p> : null;
  };

  const track = event => setActive(event.type === 'blur' ? '' : event.target.closest('[data-field]')?.dataset.field || '');
  const pickSlot = event => { const slot = event.target.closest('[data-slot]'); if (slot) focusField(slot.dataset.slot); };
  const openPages = () => setPages(true);

  return <ContractFormContext.Provider value={form}>
    <Band tabs={<BandTabs label="Contratos" value={tab} tabs={[{ value: 'new', label: 'Novo contrato', to: '/contract-generator' }, { value: 'made', label: 'Gerados', count: list.items?.length, to: '?tab=gerados' }]} />}
      actions={tab === 'new' && hasContent(data) && <Button variant="bandSoft" onClick={startOver} aria-label="Começar outro contrato" className="max-lg:h-11 max-lg:w-11 max-lg:px-0"><FilePlus2 size={17} aria-hidden="true" /><span className="max-lg:hidden">Começar outro</span></Button>} />
    {tab === 'made' ? <GeneratedList list={list} user={user} onOpen={full => { contract.open(full.contractData, full.clientId); setRevealed(false); navigate('/contract-generator'); }} /> : <>
      <PartRail parts={parts} current={active.split('.')[0] || visiblePart} onGo={goTo} />
      <div id="parte-inicio" className="deed" onFocus={track} onBlur={() => setActive('')}>
        <Row fields={<Sources contract={contract} clientAccess={clientAccess} />}><TitlePaper /></Row>
        <div className="contents" onClick={pickSlot}>
          <Row id="vendedores" title="Vendedores" state={stateOf('vendedores')} fields={<PeopleFields group="vendedores" people={data.vendedores} onChange={update => change('vendedores', update)} onRemove={removePerson('vendedores')} />}>
            <PeoplePaper group="vendedores" people={data.vendedores} />
          </Row>
          <Row id="compradores" title="Compradores" state={stateOf('compradores')} fields={<PeopleFields group="compradores" people={data.compradores} onChange={update => change('compradores', update)} onRemove={removePerson('compradores')} cpfNote={buyerNote} />}>
            <PeoplePaper group="compradores" people={data.compradores} />
          </Row>
          <Row id="imovel" title="Imóvel" state={stateOf('imovel')} fields={<PropertyFields property={data.imovel} onChange={merge('imovel')} registries={registries} />}>
            <PropertyPaper property={data.imovel} />
          </Row>
          <Row id="valores" title="Pagamento" state={stateOf('valores')} fields={<PaymentFields valores={data.valores} onChange={merge('valores')} />}>
            <PaymentPaper valores={data.valores} onOpenPages={openPages} />
          </Row>
          <Row id="contrato" title="Data e registro" state={stateOf('contrato')} fields={<ClosingFields contrato={data.contrato} onChange={merge('contrato')} client={client} linked={Boolean(clientId)} canRegister={clientAccess} register={contract.register} onRegister={contract.setRegister} />}>
            <ClosingPaper data={data} />
          </Row>
        </div>
      </div>
      <ContractBar problems={problems} done={contract.done} generating={generating} downloading={downloading} onNext={goNext} onPages={openPages} onGenerate={generate} onStartOver={startOver}
        onCopy={() => copyText(requestText(problems, data), 'Lista copiada. É só colar no WhatsApp.')} onDownload={() => save(contract.done.id)} />
      {pages && <ContractPages data={data} onClose={() => setPages(false)} />}
    </>}
  </ContractFormContext.Provider>;
}
