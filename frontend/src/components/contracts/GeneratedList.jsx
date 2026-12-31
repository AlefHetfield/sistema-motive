import { useMemo, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { deleteClientContract, fetchContract } from '../../services/api';
import { money, moment, plural } from '../../utils/clientFormat';
import { ListState } from '../clients/SheetParts';
import SearchInput from '../SearchInput';
import Button from '../ui/Button';
import downloadContract from './downloadContract';

const plain = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
const monthOf = value => { const text = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(value)); return text[0].toLocaleUpperCase('pt-BR') + text.slice(1); };
const matches = (contract, words) => { const text = plain([contract.buyers, contract.sellers, contract.address, contract.client?.nome, contract.createdByName].join(' ')); return words.every(word => text.includes(word)); };
const byMonth = contracts => contracts.reduce((months, contract) => {
  const name = monthOf(contract.createdAt);
  if (months.at(-1)?.name === name) months.at(-1).contracts.push(contract); else months.push({ name, contracts: [contract] });
  return months;
}, []);

function Entry({ contract, busy, canDelete, onOpen, onDownload, onDelete }) {
  const [asking, setAsking] = useState(false);
  return <li className="made-row" data-contract={contract.id}>
    <div className="min-w-0">
      <p className="font-semibold text-slate-900 [overflow-wrap:anywhere]">{contract.buyers}</p>
      <p className="text-[13px] leading-5 text-slate-600">{contract.sellers ? `Vendedor: ${contract.sellers}` : 'Vendedor não informado'}</p>
    </div>
    <div className="min-w-0">
      <p className="line-clamp-2 text-sm leading-5 text-slate-800 [overflow-wrap:anywhere]">{contract.address || 'Imóvel descrito pela matrícula'}</p>
      <p className="text-[13px] leading-5 text-slate-600">{contract.client ? `Na ficha de ${contract.client.nome}` : 'Avulso'}</p>
    </div>
    <div className="min-w-0 lg:text-right">
      <p className="font-semibold tabular-nums text-slate-900">{money(contract.propertyValue)}</p>
      <p className="text-[13px] leading-5 text-slate-600">{moment(contract.createdAt)}, por {contract.createdByName}</p>
    </div>
    {asking ? <div role="group" aria-label="Confirmar exclusão" className="flex items-center justify-end gap-1.5">
      <span className="mr-auto text-[13px] text-slate-800 lg:mr-1">Excluir de vez?</span>
      <Button size="sm" variant="ghost" autoFocus onClick={() => setAsking(false)} className="max-lg:h-11">Não</Button>
      <Button size="sm" variant="danger" loading={busy === 'delete'} loadingLabel="Excluindo…" onClick={() => onDelete(contract)} className="max-lg:h-11">Excluir</Button>
    </div> : <div className="flex items-center justify-end gap-1">
      <Button size="sm" variant="primarySoft" loading={busy === 'open'} loadingLabel="Abrindo…" onClick={() => onOpen(contract)} className="max-lg:h-11 max-lg:flex-1">Abrir</Button>
      <Button size="sm" variant="ghost" loading={busy === 'download'} loadingLabel="Baixando…" onClick={() => onDownload(contract)} aria-label={`Baixar em Word o contrato de ${contract.buyers}`} className="max-lg:h-11 max-lg:flex-1"><Download size={16} aria-hidden="true" />Word</Button>
      {canDelete && <Button size="icon" variant="ghost" onClick={() => setAsking(true)} aria-label={`Excluir o contrato de ${contract.buyers}`} title="Excluir" className="max-lg:h-11 max-lg:w-11"><Trash2 size={16} aria-hidden="true" /></Button>}
    </div>}
  </li>;
}

/** Os contratos gerados que a pessoa pode ver. `onOpen(contract)`: o contrato inteiro, para editar de novo. */
export default function GeneratedList({ list, user, onOpen }) {
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState({ id: null, what: '' });
  const words = useMemo(() => plain(search).split(/\s+/).filter(Boolean), [search]);
  const shown = useMemo(() => (list.items || []).filter(contract => matches(contract, words)), [list.items, words]);
  const run = (what, action, failure) => async contract => {
    setBusy({ id: contract.id, what });
    try { await action(contract); } catch (error) { toast.error(error.message || failure); } finally { setBusy({ id: null, what: '' }); }
  };
  const open = run('open', async contract => onOpen(await fetchContract(contract.id)), 'Não foi possível abrir o contrato.');
  const download = run('download', contract => downloadContract(contract.id), 'Não foi possível baixar o contrato.');
  const remove = run('delete', async contract => { await deleteClientContract(contract.id); list.remove(contract.id); toast.success('Contrato excluído.'); }, 'Não foi possível excluir o contrato.');
  return <div className="mx-auto max-w-[1600px] px-3 pb-8 pt-4 lg:px-7 lg:pt-6 compact:px-4">
    <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2">
      <SearchInput value={search} onChange={setSearch} onClear={() => setSearch('')} label="Buscar contrato" placeholder="Nome ou endereço" className="w-full lg:max-w-sm" />
      {list.items && <p aria-live="polite" className="text-sm text-slate-600">{words.length ? `${shown.length} de ` : ''}{plural(list.items.length, 'contrato', 'contratos')}</p>}
    </div>
    <ListState list={list} empty="Nenhum contrato gerado ainda. O que você gerar aparece aqui, para baixar ou abrir de novo." error="Não foi possível carregar os contratos.">
      {shown.length ? byMonth(shown).map(month => <section key={month.name} className="mb-6">
        <h2 className="deed-part">{month.name}</h2>
        <ul className="overflow-hidden rounded-md bg-white">{month.contracts.map(contract => <Entry key={contract.id} contract={contract} busy={busy.id === contract.id ? busy.what : ''} canDelete={user?.role === 'ADM' || contract.createdById === user?.id} onOpen={open} onDownload={download} onDelete={remove} />)}</ul>
      </section>) : <p className="text-sm text-slate-600">Nenhum contrato com “{search.trim()}”.</p>}
    </ListState>
  </div>;
}
