import { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { deleteClientSimulation, downloadContractDocx } from '../../services/api';
import { moment, moneyOrBlank as currency } from '../../utils/clientFormat';
import { productName } from '../../utils/housingProduct';
import DeleteSimulationModal from '../DeleteSimulationModal';
import Button from '../ui/Button';
import { ListState, Section } from './SheetParts';

const Entry = ({ title, lines, children }) => <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 first:pt-0"><div className="min-w-0 flex-1 basis-56"><p className="text-sm font-semibold leading-5 text-slate-900 [overflow-wrap:anywhere]">{title}</p>{lines.filter(Boolean).map((line, index) => <p key={index} className="text-[13px] leading-5 text-slate-600 [overflow-wrap:anywhere]">{line}</p>)}</div><div className="flex shrink-0 items-center gap-1">{children}</div></li>;

/** Contratos e simulações do cliente. Abrir leva à tela que os criou, já preenchida. */
export default function SheetDocuments({ client, contracts, simulations, onClose }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [downloading, setDownloading] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const goTo = (path, state) => { onClose(); navigate(path, { state }); };

  const download = async contract => {
    setDownloading(contract.id);
    try {
      const { blob, fileName } = await downloadContractDocx(contract.id);
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement('a'), { href: url, download: fileName });
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (failure) { toast.error(failure.message || 'Não foi possível baixar o contrato.'); } finally { setDownloading(null); }
  };
  const remove = async () => {
    setDeleting(true);
    try {
      await deleteClientSimulation(client.id, removing.id);
      simulations.remove(removing.id);
      setRemoving(null);
      toast.success('Simulação excluída.');
    } catch (failure) { toast.error(failure.message || 'Não foi possível excluir a simulação.'); } finally { setDeleting(false); }
  };

  return <div className="divide-y divide-slate-200">
    <Section title="Contratos" action={<Button variant="primarySoft" size="sm" className="max-lg:h-11" onClick={() => goTo('/contract-generator', { contractClientId: client.id })}>Novo contrato</Button>}>
      <ListState list={contracts} empty="Nenhum contrato gerado para este cliente." error="Não foi possível carregar os contratos.">
        <ul className="divide-y divide-slate-200">{contracts.items?.map(contract => <Entry key={contract.id} title={contract.buyerName || 'Contrato de compra e venda'} lines={[[currency(contract.propertyValue) && `Imóvel de ${currency(contract.propertyValue)}`, currency(contract.financed) && `${currency(contract.financed)} financiados`].filter(Boolean).join(', '), `${moment(contract.createdAt)}, por ${contract.createdByName}`]}>
          <Button variant="ghost" size="sm" className="max-lg:h-11" onClick={() => goTo('/contract-generator', { contractClientId: client.id, contractData: contract.contractData })}>Abrir</Button>
          <Button variant="ghost" size="icon" className="max-lg:h-11 max-lg:w-11" loading={downloading === contract.id} loadingLabel=" " title="Baixar em Word" aria-label={`Baixar em Word o contrato de ${moment(contract.createdAt)}`} onClick={() => download(contract)}><Download size={17} aria-hidden="true" /></Button>
        </Entry>)}</ul>
      </ListState>
    </Section>
    <Section title="Simulações">
      <ListState list={simulations} empty="Nenhuma simulação salva para este cliente." error="Não foi possível carregar as simulações.">
        <ul className="divide-y divide-slate-200">{simulations.items?.map(simulation => <Entry key={simulation.id} title={`${currency(simulation.financed) || 'Sem valor'} em ${simulation.term} meses`}
          lines={[simulation.bank === 'CAIXA' ? `CAIXA, ${productName(simulation, ', ')}` : productName(simulation), `Parcela de ${currency(simulation.firstInstallment)}, imóvel de ${currency(simulation.propertyValue)}`, `${moment(simulation.createdAt)}, por ${simulation.createdByName}`]}>
          <Button variant="ghost" size="sm" className="max-lg:h-11" onClick={() => goTo('/simulador', { housingSimulation: simulation })}>Abrir</Button>
          {(user?.role === 'ADM' || simulation.createdById === user?.id) && <Button variant="ghost" size="icon" className="max-lg:h-11 max-lg:w-11" title="Excluir simulação" aria-label="Excluir simulação" onClick={() => setRemoving(simulation)}><Trash2 size={17} aria-hidden="true" /></Button>}
        </Entry>)}</ul>
      </ListState>
    </Section>
    <DeleteSimulationModal simulation={removing} clientName={client.nome} isDeleting={deleting} onCancel={() => !deleting && setRemoving(null)} onConfirm={remove} />
  </div>;
}
