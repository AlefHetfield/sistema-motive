import { useEffect, useId, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { fetchProperties } from '../../services/api';
import { getClientCommissionBreakdown, isVaniaBroker } from '../../utils/clientCommission';
import { filterOptions, sameCpf } from '../../utils/clientList';
import { clientName } from '../../utils/clientName';
import { clientTab, stageName } from '../../utils/clientPath';
import { clientPropertyLabel, propertyOption } from '../../utils/clientProperty';
import { formatCPF, isValidCPF } from '../../utils/cpf';
import { maskMoney, moneyFromNumber, parseMoney } from '../../utils/moneyInput';
import Drawer from '../agenda/Drawer';
import FancySelect from '../FancySelect';
import Button from '../ui/Button';
import { controlClass, formLabelClass, optionClass, textAreaClass } from '../ui/styles';
import CommissionFields from './CommissionFields';

const MODALITIES = ['FGTS', 'SBPE', 'Pró-Cotista'];
const TEXTS = ['nome', 'imovel', 'corretor', 'responsavel', 'agencia', 'modalidade', 'observacoes', 'matricula', 'cidade'];
const PLACE = { active: 'Ativos', signed: 'Assinados', archived: 'Arquivados' };

const startingForm = (client, isAdmin) => ({
  propertyId: client?.propertyId || null,
  ...Object.fromEntries(TEXTS.map(name => [name, client?.[name] || ''])),
  cpf: formatCPF(client?.cpf),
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
const Suggestions = ({ id, names }) => <datalist id={id}>{names.map(name => <option key={name} value={name} />)}</datalist>;

/**
 * Cadastro do cliente, para criar ou editar. `onSave` devolve erro (com mensagem) quando não grava, e o que foi digitado fica.
 * `draft`: o começo do cadastro de quem vem de Interessados; ao salvar, o interessado (`leadId`) é encerrado junto.
 */
export default function ClientForm({ client = null, draft = null, clients = [], onSave, onClose, onOpenClient }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADM';
  const [form, setForm] = useState(() => startingForm(client || draft, isAdmin));
  const [byMap, setByMap] = useState(!client || Boolean(client.propertyId));
  const [properties, setProperties] = useState({ list: null, failed: false });
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  const base = useId();
  const change = fields => { setFailure(''); setForm(current => ({ ...current, ...fields })); };
  const input = (name, more = {}) => ({ id: name, value: form[name], onChange: event => change({ [name]: event.target.value }), autoComplete: 'off', className: controlClass, ...more });

  useEffect(() => {
    let current = true;
    fetchProperties()
      .then(list => { if (current) setProperties({ list: Array.isArray(list) ? list : [], failed: false }); })
      .catch(() => { if (current) setProperties({ list: [], failed: true }); });
    return () => { current = false; };
  }, []);

  const names = useMemo(() => {
    const brokers = filterOptions([{ corretor: 'Vânia' }, ...clients], 'corretor').filter(name => !isVaniaBroker(name));
    return { corretor: ['Vânia', ...brokers], responsavel: filterOptions(clients, 'responsavel'), cidade: filterOptions(clients, 'cidade') };
  }, [clients]);
  const options = useMemo(() => {
    const list = (properties.list || []).map(propertyOption);
    // O imóvel já ligado continua escolhido mesmo que não esteja mais no mapa.
    if (form.propertyId && !list.some(item => item.value === String(form.propertyId))) list.unshift({ value: String(form.propertyId), label: form.imovel || 'Imóvel ligado a este cliente' });
    return list;
  }, [properties.list, form.propertyId, form.imovel]);
  const pickProperty = value => {
    const property = properties.list?.find(item => String(item.id) === value);
    if (property) change({ propertyId: property.id, imovel: clientPropertyLabel(property), cidade: property.city || form.cidade });
  };

  const repeated = sameCpf(clients, form.cpf, client?.id)[0];
  const wrongCpf = form.cpf.length === 14 && !isValidCPF(form.cpf);
  const discounts = form.descontosComissao.map(item => ({ descricao: item.descricao.trim(), valor: parseMoney(item.valor) }));
  const breakdown = isAdmin ? getClientCommissionBreakdown({ ...form, comissaoEstimada: parseMoney(form.comissaoEstimada), descontosComissao: discounts }) : null;
  const incomplete = Object.values(errors).some(item => item.descricao || item.valor);
  const review = Boolean(breakdown?.requiresReview);

  const submit = async event => {
    event.preventDefault();
    if (saving) return;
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
      <Field id="nome" label="Nome" className="sm:col-span-2"><input {...input('nome', { onBlur: () => { if (clientName(form.nome) !== form.nome) change({ nome: clientName(form.nome) }); } })} required autoCapitalize="words" maxLength={160} autoFocus={!client} /></Field>
      <Field id="cpf" label="CPF"><input {...input('cpf', { onChange: event => change({ cpf: formatCPF(event.target.value) }) })} inputMode="numeric" placeholder="000.000.000-00" aria-describedby={repeated || wrongCpf ? `${base}-cpf` : undefined} /></Field>
      {(repeated || wrongCpf) && <p id={`${base}-cpf`} role="status" className="flex items-start gap-2 self-end rounded-lg bg-amber-50 px-3 py-2.5 text-[13px] leading-5 text-amber-900"><AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" /><span>{repeated
        ? <>{repeated.nome} já tem este CPF, em {PLACE[clientTab(repeated)]} ({stageName(repeated)}). {onOpenClient && <button type="button" onClick={() => onOpenClient(repeated)} className="rounded-sm font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Abrir a ficha</button>}</>
        : 'Os números deste CPF não conferem. Vale revisar.'}</span></p>}
    </Part>
    <Part title="Imóvel">
      <div role="group" aria-label="Origem do imóvel" className="flex gap-2 sm:col-span-2">
        {[[true, 'Escolher do mapa'], [false, 'Digitar']].map(([value, label]) => <button key={label} type="button" aria-pressed={byMap === value} onClick={() => setByMap(value)} className={`${optionClass(byMap === value)} min-h-10 px-3 text-sm max-lg:min-h-11`}>{label}</button>)}
      </div>
      <div className="min-w-0 sm:col-span-2">{byMap ? <>
        <FancySelect searchable ariaLabel="Imóvel do cliente" value={form.propertyId ? String(form.propertyId) : ''} onChange={pickProperty} disabled={!properties.list} placeholder={properties.list ? form.imovel || 'Escolha um imóvel' : 'Carregando imóveis…'} searchPlaceholder="Código, bairro, condomínio, proprietário ou valor" options={options} />
        {properties.failed && <p role="alert" className="mt-1.5 text-[13px] text-red-600">Não foi possível carregar os imóveis do mapa. Use “Digitar”.</p>}
      </> : <input {...input('imovel')} aria-label="Imóvel" placeholder="Código, condomínio ou endereço" />}</div>
      <Field id="cidade" label="Cidade"><input {...input('cidade')} list={`${base}-cidades`} /><Suggestions id={`${base}-cidades`} names={names.cidade} /></Field>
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
