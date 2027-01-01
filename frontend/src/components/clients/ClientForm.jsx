import { useId, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useUnsaved from '../../hooks/useUnsaved';
import { getClientCommissionBreakdown, isVaniaBroker } from '../../utils/clientCommission';
import { filterOptions, sameCpf, similarNames } from '../../utils/clientList';
import { clientName } from '../../utils/clientName';
import { clientTab, stageName } from '../../utils/clientPath';
import { formatCPF, isValidCPF } from '../../utils/cpf';
import { phoneDigits } from '../../utils/leadOptions';
import { maskMoney, moneyFromNumber, parseMoney } from '../../utils/moneyInput';
import { typePhone } from '../../utils/phone';
import Drawer from '../agenda/Drawer';
import Button from '../ui/Button';
import { controlClass, formLabelClass, optionClass, textAreaClass } from '../ui/styles';
import CommissionFields from './CommissionFields';
import PropertyField from './PropertyField';

const MODALITIES = ['FGTS', 'SBPE', 'Pró-Cotista'];
const TEXTS = ['nome', 'imovel', 'corretor', 'responsavel', 'agencia', 'modalidade', 'observacoes', 'matricula', 'cidade'];
const PLACE = { active: 'Ativos', signed: 'Assinados', archived: 'Arquivados' };

const startingForm = (client, isAdmin) => ({
  propertyId: client?.propertyId || null,
  ...Object.fromEntries(TEXTS.map(name => [name, client?.[name] || ''])),
  cpf: formatCPF(client?.cpf),
  telefone: typePhone(client?.telefone),
  valorFinanciado: Number(client?.valorFinanciado) ? moneyFromNumber(client.valorFinanciado) : '',
  venda: Boolean(client?.venda),
  comissaoEstimada: isAdmin ? moneyFromNumber(client?.comissaoEstimada) : '',
  visitaDiego: isAdmin && client?.visitaDiego === true,
  reservaAnuncios: isAdmin && client?.reservaAnuncios === true,
  descontosComissao: isAdmin && Array.isArray(client?.descontosComissao)
    ? client.descontosComissao.map((item, index) => ({ key: `s${index}`, descricao: item.descricao || '', valor: moneyFromNumber(item.valor) })) : [],
});

const Field = ({ id, label, children, className = '' }) => <div className={`min-w-0 ${className}`}><label htmlFor={id} className={formLabelClass}>{label}</label>{children}</div>;
const Part = ({ title, children }) => <fieldset className="border-t border-slate-200 px-5 py-5 first:border-t-0 first:pt-1"><legend className="sr-only">{title}</legend><p aria-hidden="true" className="font-wide mb-3 text-[15px] font-semibold text-slate-900">{title}</p><div className="grid gap-4 sm:grid-cols-2">{children}</div></fieldset>;
const Notice = ({ id, className = '', children }) => <p id={id} role="status" className={`flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-[13px] leading-5 text-amber-900 ${className}`}><AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" /><span className="min-w-0">{children}</span></p>;
const Suggestions = ({ id, names }) => <datalist id={id}>{names.map(name => <option key={name} value={name} />)}</datalist>;

/**
 * Cadastro do cliente, para criar ou editar. `onSave` devolve erro (com mensagem) quando não grava, e o que foi digitado fica.
 * `draft`: o começo do cadastro de quem vem de Interessados; ao salvar, o interessado (`leadId`) é encerrado junto.
 * `onUnsaved` diz se há algo digitado que ainda não foi salvo.
 */
export default function ClientForm({ client = null, draft = null, clients = [], onSave, onClose, onOpenClient, onUnsaved }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADM';
  const [form, setForm] = useState(() => startingForm(client || draft, isAdmin));
  const [byMap, setByMap] = useState(!client || Boolean(client.propertyId));
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  const base = useId();
  const change = fields => { setFailure(''); setForm(current => ({ ...current, ...fields })); };
  const input = (name, more = {}) => ({ id: name, value: form[name], onChange: event => change({ [name]: event.target.value }), autoComplete: 'off', className: controlClass, ...more });

  useUnsaved(onUnsaved, form);

  // A lista de municípios é grande e só é baixada aqui. Sem ela, o servidor acerta a cidade ao salvar.
  const fixCity = async () => {
    if (!form.cidade.trim()) return;
    const { cityName } = await import('../../utils/cityName').catch(() => ({}));
    const city = cityName?.(form.cidade) || form.cidade;
    if (city !== form.cidade) setForm(current => (current.cidade === form.cidade ? { ...current, cidade: city } : current));
  };

  const names = useMemo(() => {
    const brokers = filterOptions([{ corretor: 'Vânia' }, ...clients], 'corretor').filter(name => !isVaniaBroker(name));
    return { corretor: ['Vânia', ...brokers], responsavel: filterOptions(clients, 'responsavel'), cidade: filterOptions(clients, 'cidade') };
  }, [clients]);

  const repeated = sameCpf(clients, form.cpf, client?.id)[0];
  const wrongCpf = form.cpf.length === 14 && !isValidCPF(form.cpf);
  const phone = phoneDigits(form.telefone);
  const wrongPhone = Boolean(form.telefone.trim()) && !phone;
  const [asked, setAsked] = useState(false);
  // Quem já está no sistema com o nome parecido. Com o CPF repetido, o aviso do CPF já diz quem é.
  const alike = useMemo(() => (client && clientName(form.nome) === clientName(client.nome) ? [] : similarNames(clients, form.nome, client?.id)), [clients, client, form.nome]).filter(item => item.id !== repeated?.id);
  const openLink = target => onOpenClient && <button type="button" onClick={() => onOpenClient(target)} className="rounded-sm font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Abrir a ficha</button>;
  const discounts = form.descontosComissao.map(item => ({ descricao: item.descricao.trim(), valor: parseMoney(item.valor) }));
  const breakdown = isAdmin ? getClientCommissionBreakdown({ ...form, comissaoEstimada: parseMoney(form.comissaoEstimada), descontosComissao: discounts }) : null;
  const incomplete = Object.values(errors).some(item => item.descricao || item.valor);
  const review = Boolean(breakdown?.requiresReview);

  const submit = async event => {
    event.preventDefault();
    if (saving) return;
    setAsked(true);
    if (wrongPhone) { document.getElementById('telefone')?.focus(); return; }
    if (isAdmin) {
      const problems = {};
      form.descontosComissao.forEach((item, index) => {
        const problem = {};
        if (!discounts[index].descricao) problem.descricao = 'Informe a descrição do desconto.';
        if (discounts[index].valor === null || Number(discounts[index].valor) === 0) problem.valor = 'Informe um valor maior que zero.';
        if (Object.keys(problem).length) problems[item.key] = problem;
      });
      setErrors(problems);
      const [first] = Object.keys(problems);
      if (first) { requestAnimationFrame(() => document.querySelector(`[data-field="${first}-${problems[first].descricao ? 'descricao' : 'valor'}"]`)?.focus()); return; }
      if (review) { document.getElementById('comissaoEstimada')?.focus(); return; }
    }
    setSaving(true);
    setFailure('');
    const { comissaoEstimada, visitaDiego, reservaAnuncios, descontosComissao, ...fields } = form;
    void descontosComissao;
    const amount = parseMoney(form.valorFinanciado);
    try {
      await onSave({
        ...(client ? { id: client.id } : { status: 'Documentação Recebida', ...(draft ? { leadId: draft.leadId } : {}) }),
        ...fields,
        // Vai só quando muda: `undefined` não chega ao servidor.
        telefone: phone === (client?.telefone || '') ? undefined : phone || null,
        nome: clientName(form.nome),
        corretor: form.corretor.trim(),
        propertyId: byMap ? form.propertyId : null,
        cpf: form.cpf.replace(/\D/g, '') || null,
        agencia: form.agencia.replace(/\D/g, '') || null,
        valorFinanciado: amount === null ? null : Number(amount),
        ...(isAdmin ? { comissaoEstimada: parseMoney(comissaoEstimada), visitaDiego, reservaAnuncios, descontosComissao: discounts } : {}),
      });
    } catch (problem) {
      setFailure(problem.message || 'Não foi possível salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return <Drawer id="client-form" title={client ? `Editar ${client.nome || 'cliente'}` : 'Novo cliente'} onClose={onClose} form={submit} busy={saving} escape="pristine" dismissible={false} width="max-w-[38rem]"
    footer={<>{failure && <p role="alert" className="w-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{failure}</p>}<div className="ml-auto flex gap-2 max-lg:w-full"><Button variant="ghost" className="max-lg:h-11 max-lg:flex-1" disabled={saving} onClick={onClose}>Cancelar</Button><Button type="submit" className="max-lg:h-11 max-lg:flex-1" disabled={review} loading={saving} loadingLabel="Salvando…">{client ? 'Salvar cliente' : 'Cadastrar cliente'}</Button></div></>}>
    {draft && <p className="mx-5 mb-4 rounded-lg bg-slate-100 px-3.5 py-2.5 text-[13px] leading-5 text-slate-800">Os dados vieram de Interessados. Ao salvar, {draft.nome} passa para Viraram clientes.</p>}
    <Part title="Cliente">
      <Field id="nome" label="Nome" className="sm:col-span-2"><input {...input('nome', { onBlur: () => { if (clientName(form.nome) !== form.nome) change({ nome: clientName(form.nome) }); } })} required autoCapitalize="words" maxLength={160} autoFocus={!client} aria-describedby={alike.length ? `${base}-alike` : undefined} /></Field>
      {alike.length > 0 && <Notice id={`${base}-alike`} className="sm:col-span-2"><span className="font-semibold">Nome parecido com quem já está no sistema.</span> Confira se não é a mesma pessoa.{alike.slice(0, 3).map(item => <span key={item.id} className="mt-1 block">{item.nome}, em {PLACE[clientTab(item)]} ({[stageName(item), item.imovel].filter(Boolean).join(', ')}). {openLink(item)}</span>)}</Notice>}
      <Field id="cpf" label="CPF"><input {...input('cpf', { onChange: event => change({ cpf: formatCPF(event.target.value) }) })} inputMode="numeric" placeholder="000.000.000-00" aria-describedby={repeated || wrongCpf ? `${base}-cpf` : undefined} /></Field>
      <Field id="telefone" label="WhatsApp"><input {...input('telefone', { onChange: event => change({ telefone: typePhone(event.target.value) }) })} type="tel" inputMode="tel" placeholder="(19) 99999-0000" aria-describedby={asked && wrongPhone ? `${base}-phone` : undefined} aria-invalid={(asked && wrongPhone) || undefined} /></Field>
      {(repeated || wrongCpf) && <Notice id={`${base}-cpf`} className="sm:col-span-2">{repeated
        ? <>{repeated.nome} já tem este CPF, em {PLACE[clientTab(repeated)]} ({stageName(repeated)}). {openLink(repeated)}</>
        : 'Os números deste CPF não conferem. Vale revisar.'}</Notice>}
      {asked && wrongPhone && <Notice id={`${base}-phone`} className="sm:col-span-2">Complete o WhatsApp com o DDD.</Notice>}
    </Part>
    <Part title="Imóvel">
      <PropertyField form={form} byMap={byMap} onByMap={setByMap} onChange={change} />
      <Field id="cidade" label="Cidade"><input {...input('cidade', { onBlur: fixCity })} list={`${base}-cidades`} /><Suggestions id={`${base}-cidades`} names={names.cidade} /></Field>
      <Field id="matricula" label="Matrícula"><input {...input('matricula')} /></Field>
    </Part>
    <Part title="Equipe e agência">
      <Field id="corretor" label="Corretor"><input {...input('corretor')} required list={`${base}-corretores`} data-brokers /><Suggestions id={`${base}-corretores`} names={names.corretor} /></Field>
      <Field id="responsavel" label="Responsável"><input {...input('responsavel')} list={`${base}-responsaveis`} /><Suggestions id={`${base}-responsaveis`} names={names.responsavel} /></Field>
      <Field id="agencia" label="Agência (número)"><input {...input('agencia', { onChange: event => change({ agencia: event.target.value.replace(/\D/g, '') }) })} inputMode="numeric" /></Field>
    </Part>
    <Part title="Financiamento">
      <div role="group" aria-label="Modalidade" className="sm:col-span-2"><p className={formLabelClass}>Modalidade</p><div className="flex flex-wrap gap-2">{MODALITIES.map(name => <button key={name} type="button" aria-pressed={form.modalidade === name} onClick={() => change({ modalidade: form.modalidade === name ? '' : name })} className={`${optionClass(form.modalidade === name)} min-h-10 px-3 text-sm max-lg:min-h-11`}>{name}</button>)}</div></div>
      <Field id="valorFinanciado" label="Valor financiado (R$)"><input {...input('valorFinanciado', { onChange: event => { const value = maskMoney(event.target.value, 11); if (value !== null) change({ valorFinanciado: value }); } })} inputMode="numeric" placeholder="0,00" /></Field>
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 self-end text-sm font-medium text-slate-800"><input id="venda" type="checkbox" checked={form.venda} onChange={event => change({ venda: event.target.checked })} className="h-4 w-4 accent-primary" /><span>Venda<span className="block text-xs font-normal text-slate-600">Marque quando houver comissão de venda</span></span></label>
      {isAdmin && (form.venda || incomplete) && <div className="sm:col-span-2"><CommissionFields form={form} breakdown={breakdown} errors={errors} onChange={change} onErrors={setErrors} /></div>}
      {isAdmin && !form.venda && incomplete && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:col-span-2">Há descontos incompletos. Preencha ou remova essas linhas antes de salvar.</p>}
    </Part>
    <Part title="Observações">
      <textarea {...input('observacoes', { className: textAreaClass })} aria-label="Observações" rows={4} placeholder="O que a equipe precisa saber" className={`${textAreaClass} sm:col-span-2`} />
    </Part>
  </Drawer>;
}
