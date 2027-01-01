import { useEffect, useMemo, useState } from 'react';
import { PauseCircle } from 'lucide-react';
import { fetchPropertyDetails } from '../../services/api';
import { formatClientCommission, getClientCommissionBreakdown } from '../../utils/clientCommission';
import { moment, moneyOrBlank as currency } from '../../utils/clientFormat';
import { filterOptions, sameCpf } from '../../utils/clientList';
import { clientTab, formatDay, resumeLabel } from '../../utils/clientPath';
import { clientCreatedLabel } from '../../utils/clientAvatar';
import { formatCPF } from '../../utils/cpf';
import { formatPhone, whatsappUrl } from '../../utils/phone';
import { taskToday } from '../../utils/taskDates';
import PropertyShot from '../agenda/PropertyShot';
import Button from '../ui/Button';
import { textAreaClass } from '../ui/styles';
import FillFact from './FillFact';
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
function LinkedProperty({ id, onOpen }) {
  const [property, setProperty] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetchPropertyDetails(id, { signal: controller.signal }).then(setProperty).catch(() => {});
    return () => controller.abort();
  }, [id]);
  if (!property) return null;
  return <button type="button" aria-haspopup="dialog" onClick={() => onOpen(property.id)} className="mb-4 flex w-full items-center gap-3 rounded-lg bg-slate-50 p-2 text-left hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
    <PropertyShot property={property} className="h-16 w-24 shrink-0 rounded-md" />
    <span className="min-w-0 text-sm leading-5"><span className="block truncate font-semibold text-slate-900">{property.title || property.code}</span><span className="block truncate text-slate-600">{[property.code, currency(property.price), property.status].filter(Boolean).join(', ')}</span><span className="block font-semibold text-primary">Ver o imóvel</span></span>
  </button>;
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

/** A primeira aba da ficha: o que se consulta todo dia. O que falta se preenche aqui mesmo. `clients`: de onde vêm os nomes já usados. */
export default function SheetRecord({ client, clients, mobile, showMoney, isAdmin, actions }) {
  const final = clientTab(client) !== 'active';
  const names = useMemo(() => Object.fromEntries(['responsavel', 'corretor', 'cidade', 'agencia'].map(key => [key, filterOptions(clients, key)])), [clients]);
  const fill = patch => actions.fill(client, patch);
  const fact = (name, label, more) => <FillFact client={client} name={name} label={label} names={names[name]} onSave={fill} {...more}>{more?.children ?? client[name]}</FillFact>;
  const phone = formatPhone(client.telefone);
  const cpf = formatCPF(client.cpf);
  const repeated = value => { const [other] = sameCpf(clients, value, client.id); return other && `${other.nome} já tem este CPF.`; };
  const created = mobile && clientCreatedLabel(client.createdAt);
  return <div className="divide-y divide-slate-200">
    {client.emEspera && <div className="pb-5"><Waiting client={client} onResume={actions.resume} /></div>}
    <Notes client={client} onSave={actions.notes} />
    <Section title="Contato" action={mobile && <Button variant="ghost" size="sm" className="-mr-3 max-lg:h-11" onClick={() => actions.send(client)}>Mandar andamento</Button>}>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {fact('telefone', 'WhatsApp', { copy: phone, children: phone && <a href={whatsappUrl(client.telefone)} target="_blank" rel="noreferrer" title="Abrir a conversa" className="whitespace-nowrap rounded-sm text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{phone}</a> })}
        {fact('cpf', 'CPF', { copy: cpf, notice: repeated, children: cpf })}
      </dl>
    </Section>
    <Section title="Imóvel">
      {client.propertyId && <LinkedProperty key={client.propertyId} id={client.propertyId} onOpen={actions.property} />}
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {fact('imovel', 'Imóvel', { wide: true })}
        {fact('cidade', 'Cidade')}
        {fact('matricula', 'Matrícula', { copy: client.matricula })}
      </dl>
    </Section>
    <Section title="Atendimento">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {fact('responsavel', 'Responsável')}
        {fact('corretor', 'Corretor')}
        {fact('agencia', 'Agência', { copy: client.agencia })}
        {!showMoney && fact('modalidade', 'Modalidade')}
        {(final || client.dataAssinaturaContrato) && <Fact label="Assinatura do contrato">{formatDay(client.dataAssinaturaContrato)}</Fact>}
      </dl>
    </Section>
    {showMoney && <Section title="Financiamento">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">{fact('valorFinanciado', 'Valor financiado', { children: Number(client.valorFinanciado) ? currency(client.valorFinanciado) : '' })}{fact('modalidade', 'Modalidade')}</dl>
      <div className="-mx-3 mt-3 flex flex-wrap"><PaymentToggle large client={client} field="remuneracaoPaga" onToggle={actions.pay} /><PaymentToggle large client={client} field="comissaoPaga" onToggle={actions.pay} /></div>
      {isAdmin && client.venda && <Commission client={client} />}
    </Section>}
    {(created || client.ultimaAtualizacao) && <p className="px-5 py-4 text-[13px] text-slate-600 sm:px-6">{[created && created.replace(' · ', ', em '), client.ultimaAtualizacao && `Última alteração em ${moment(client.ultimaAtualizacao)}${client.ultimoUsuarioAlteracao ? `, por ${client.ultimoUsuarioAlteracao}` : ''}`].filter(Boolean).join('. ')}</p>}
  </div>;
}
