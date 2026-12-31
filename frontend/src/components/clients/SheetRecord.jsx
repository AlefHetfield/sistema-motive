import { useEffect, useState } from 'react';
import { PauseCircle } from 'lucide-react';
import { fetchPropertyDetails } from '../../services/api';
import { formatClientCommission, getClientCommissionBreakdown } from '../../utils/clientCommission';
import { moment, moneyOrBlank as currency } from '../../utils/clientFormat';
import { clientTab, formatDay, resumeLabel } from '../../utils/clientPath';
import { taskToday } from '../../utils/taskDates';
import PropertyShot from '../agenda/PropertyShot';
import PropertyDetailsModal from '../properties/PropertyDetailsModal';
import Button from '../ui/Button';
import { textAreaClass } from '../ui/styles';
import PaymentToggle from './PaymentToggle';
import { Fact, Section } from './SheetParts';

function Waiting({ client, onResume }) {
  const { text, due } = resumeLabel(client, taskToday());
  return <div className="mx-5 mt-5 flex gap-3 rounded-lg bg-slate-100 p-4 sm:mx-6">
    <PauseCircle size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-slate-600" />
    <div className="min-w-0 flex-1 text-sm leading-5 text-slate-800">
      <p><strong className="font-semibold text-slate-900">Em espera: {client.motivoEspera || 'motivo não informado'}</strong></p>
      <p className={due ? 'font-semibold text-amber-700' : 'text-slate-600'}>{text}</p>
      {client.observacaoEspera && <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{client.observacaoEspera}</p>}
      {client.pausadoPor && <p className="mt-2 text-[13px] text-slate-600">Por {client.pausadoPor}{client.pausadoEm && `, em ${formatDay(client.pausadoEm)}`}</p>}
    </div>
    <Button size="sm" className="max-lg:h-11" onClick={() => onResume(client)}>Retomar</Button>
  </div>;
}

// O imóvel ligado ao mapa mostra a foto e abre os dados completos.
function LinkedProperty({ id }) {
  const [property, setProperty] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetchPropertyDetails(id, { signal: controller.signal }).then(setProperty).catch(() => {});
    return () => controller.abort();
  }, [id]);
  if (!property) return null;
  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className="mb-4 flex w-full items-center gap-3 rounded-lg bg-slate-50 p-2 text-left hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <PropertyShot property={property} className="h-16 w-24 shrink-0 rounded-md" />
      <span className="min-w-0 text-sm leading-5"><span className="block truncate font-semibold text-slate-900">{property.title || property.code}</span><span className="block truncate text-slate-600">{[property.code, currency(property.price), property.status].filter(Boolean).join(', ')}</span><span className="block font-semibold text-primary">Ver o imóvel</span></span>
    </button>
    {open && <PropertyDetailsModal propertyId={property.id} onClose={() => setOpen(false)} />}
  </>;
}

// As observações se escrevem aqui mesmo, sem abrir o cadastro.
function Notes({ client, onSave }) {
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (draft.trim() === (client.observacoes || '').trim()) { setDraft(null); return; }
    setSaving(true);
    if (await onSave(client, draft.trim())) setDraft(null);
    setSaving(false);
  };
  const editing = draft !== null;
  return <Section title="Observações" action={!editing && <Button variant="ghost" size="sm" className="-mr-3 max-lg:h-11" onClick={() => setDraft(client.observacoes || '')}>{client.observacoes ? 'Alterar' : 'Escrever'}</Button>}>
    {editing
      ? <><textarea autoFocus rows={5} aria-label="Observações" value={draft} disabled={saving} onChange={event => setDraft(event.target.value)} className={textAreaClass} /><div className="mt-2 flex justify-end gap-2"><Button variant="ghost" size="sm" className="max-lg:h-11" disabled={saving} onClick={() => setDraft(null)}>Cancelar</Button><Button size="sm" className="max-lg:h-11" loading={saving} loadingLabel="Salvando…" onClick={save}>Salvar</Button></div></>
      : <p className="whitespace-pre-wrap text-sm leading-6 text-slate-800 [overflow-wrap:anywhere]">{client.observacoes || <span className="text-slate-600">Nenhuma observação.</span>}</p>}
  </Section>;
}

function Commission({ client }) {
  const { gross, discounts, net, requiresReview } = getClientCommissionBreakdown(client);
  const line = (label, value, key) => <div key={key} className="flex flex-wrap justify-between gap-x-4 text-slate-600"><dt className="min-w-0 [overflow-wrap:anywhere]">{label}</dt><dd className="tabular-nums">{value}</dd></div>;
  return <div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm leading-6">
    <dl>{line('Comissão bruta', formatClientCommission(gross), 'gross')}{discounts.map((discount, index) => line(discount.descricao, `− ${formatClientCommission(discount.valor)}`, index))}
      <div className="mt-2 flex flex-wrap justify-between gap-x-4 border-t border-slate-200 pt-2 font-semibold text-slate-900"><dt>Comissão líquida estimada</dt><dd className="tabular-nums text-primary">{formatClientCommission(net)}</dd></div></dl>
    {requiresReview && <p role="alert" className="mt-2 font-semibold text-amber-700">Os descontos passam da comissão bruta. Revise no cadastro.</p>}
  </div>;
}

/** A primeira aba da ficha: o que se consulta todo dia. */
export default function SheetRecord({ client, showMoney, isAdmin, actions }) {
  const final = clientTab(client) !== 'active';
  return <div className="divide-y divide-slate-200">
    {client.emEspera && <div className="pb-5"><Waiting client={client} onResume={actions.resume} /></div>}
    <Section title="Imóvel">
      {client.propertyId && <LinkedProperty key={client.propertyId} id={client.propertyId} />}
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <Fact label="Imóvel" wide>{client.imovel}</Fact>
        <Fact label="Cidade">{client.cidade}</Fact>
        <Fact label="Matrícula" copy={client.matricula}>{client.matricula}</Fact>
      </dl>
    </Section>
    <Section title="Atendimento">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <Fact label="Responsável">{client.responsavel}</Fact>
        <Fact label="Corretor">{client.corretor}</Fact>
        <Fact label="Agência" copy={client.agencia}>{client.agencia}</Fact>
        {!showMoney && <Fact label="Modalidade">{client.modalidade}</Fact>}
        {(final || client.dataAssinaturaContrato) && <Fact label="Assinatura do contrato">{formatDay(client.dataAssinaturaContrato)}</Fact>}
      </dl>
    </Section>
    {showMoney && <Section title="Financiamento">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2"><Fact label="Valor financiado">{currency(client.valorFinanciado)}</Fact><Fact label="Modalidade">{client.modalidade}</Fact></dl>
      <div className="-mx-3 mt-3 flex flex-wrap"><PaymentToggle large client={client} field="remuneracaoPaga" onToggle={actions.pay} /><PaymentToggle large client={client} field="comissaoPaga" onToggle={actions.pay} /></div>
      {isAdmin && client.venda && <Commission client={client} />}
    </Section>}
    <Notes key={client.id} client={client} onSave={actions.notes} />
    {client.ultimaAtualizacao && <p className="px-5 py-4 text-[13px] text-slate-600 sm:px-6">Última alteração em {moment(client.ultimaAtualizacao)}{client.ultimoUsuarioAlteracao && `, por ${client.ultimoUsuarioAlteracao}`}</p>}
  </div>;
}
