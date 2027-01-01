import { useEffect, useId, useMemo, useState } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import useUnsaved from '../../hooks/useUnsaved';
import { fetchProperties } from '../../services/api';
import { clientName } from '../../utils/clientName';
import { clientPropertyLabel } from '../../utils/clientProperty';
import { LEAD_TABS, leadTab, roundMoney } from '../../utils/leadList';
import { LEAD_PROPERTY_TYPES, LEAD_SOURCES, phoneDigits } from '../../utils/leadOptions';
import { typePhone } from '../../utils/phone';
import { maskMoney, moneyFromNumber, parseMoney } from '../../utils/moneyInput';
import Drawer from '../agenda/Drawer';
import FancySelect from '../FancySelect';
import { PROPERTY_CITY_PRIORITY } from '../properties/propertyConstants';
import Button from '../ui/Button';
import { controlClass, formLabelClass, textAreaClass } from '../ui/styles';
import { Choices, ManyChoices, NextContact } from './parts';

const MONEY = ['maxPrice', 'income', 'downPayment'];
const BEDROOMS = [{ value: 0, label: 'Tanto faz' }, ...[1, 2, 3, 4].map(value => ({ value, label: `${value} ou mais` }))];

const startingForm = (lead, userId) => ({
  name: lead?.name || '', phone: typePhone(lead?.phone), source: lead?.source || '', ownerId: lead?.ownerId || userId, propertyTypes: lead?.propertyTypes || [], cities: lead?.cities || [], bedrooms: lead?.bedrooms || 0,
  details: lead?.details || '', propertyId: lead?.property?.id || null, nextContactAt: lead?.nextContactAt ?? undefined, ...Object.fromEntries(MONEY.map(name => [name, lead?.[name] ? moneyFromNumber(lead[name]) : ''])),
});
/** O formulário no formato da API. */
const fieldsOf = form => ({
  name: clientName(form.name), phone: phoneDigits(form.phone) || null, source: form.source || null, ownerId: form.ownerId, propertyTypes: form.propertyTypes, cities: form.cities, bedrooms: form.bedrooms || null,
  details: form.details.trim() || null, propertyId: form.propertyId, nextContactAt: form.nextContactAt ?? null, ...Object.fromEntries(MONEY.map(name => [name, Number(parseMoney(form[name])) || null])),
});

const Field = ({ id, label, children, className = '' }) => <div className={`min-w-0 ${className}`}>{id ? <label htmlFor={id} className={formLabelClass}>{label}</label> : <p className={formLabelClass}>{label}</p>}{children}</div>;
const Part = ({ title, children }) => <fieldset className="border-t border-slate-200 px-5 py-5 first:border-t-0 first:pt-1"><legend className="sr-only">{title}</legend><p aria-hidden="true" className="font-wide mb-3 text-[15px] font-semibold text-slate-900">{title}</p><div className="grid gap-4 sm:grid-cols-2">{children}</div></fieldset>;

function CityChoices({ value, onChange }) {
  const [other, setOther] = useState('');
  const options = [...PROPERTY_CITY_PRIORITY, ...value.filter(city => !PROPERTY_CITY_PRIORITY.includes(city))];
  const add = () => {
    const city = clientName(other);
    if (city && !value.includes(city)) onChange([...value, city]);
    setOther('');
  };
  return <>
    <ManyChoices label="Cidades" options={options} value={value} onChange={onChange} />
    <div className="mt-2 flex gap-2"><input type="text" aria-label="Outra cidade" placeholder="Outra cidade" autoComplete="off" maxLength={120} value={other} onChange={event => setOther(event.target.value)} onBlur={add} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add(); } }} className={`${controlClass} !w-52`} />
      {other.trim() && <Button variant="secondary" size="icon" className="max-lg:h-11 max-lg:w-11" aria-label="Incluir a cidade" title="Incluir a cidade" onClick={add}><Plus size={18} aria-hidden="true" /></Button>}</div>
  </>;
}

/** Cadastro do interessado, para criar ou editar. `owners`: quem pode atender, só para administradores. */
export default function LeadForm({ lead = null, leads, owners, userId, onSave, onClose, onOpen, onUnsaved }) {
  const [form, setForm] = useState(() => startingForm(lead, userId));
  useUnsaved(onUnsaved, form);
  const [properties, setProperties] = useState({ list: null, failed: false });
  const [failure, setFailure] = useState('');
  const [asked, setAsked] = useState(false);
  const [saving, setSaving] = useState(false);
  const base = useId();
  const open = !lead || leadTab(lead) === 'open';
  const change = fields => { setFailure(''); setForm(current => ({ ...current, ...fields })); };
  const input = (name, more = {}) => ({ id: `${base}-${name}`, value: form[name], onChange: event => change({ [name]: event.target.value }), autoComplete: 'off', className: controlClass, ...more });
  const money = name => input(name, { inputMode: 'numeric', placeholder: 'R$ 0,00', onChange: event => { const value = maskMoney(event.target.value, 11); if (value !== null) change({ [name]: value }); } });

  useEffect(() => {
    let current = true;
    fetchProperties()
      .then(list => { if (current) setProperties({ list: Array.isArray(list) ? list : [], failed: false }); })
      .catch(() => { if (current) setProperties({ list: [], failed: true }); });
    return () => { current = false; };
  }, []);
  const propertyOptions = useMemo(() => {
    const list = properties.list || [];
    const known = lead?.property && !list.some(item => item.id === lead.property.id) ? [lead.property, ...list] : list;
    return [{ value: '', label: 'Nenhum', muted: true }, ...known.map(item => ({
      value: String(item.id), label: clientPropertyLabel(item), hint: item.price ? roundMoney(Number(item.price)) : '', searchText: [item.title, item.neighborhood, item.address, item.city].filter(Boolean).join(' '),
    }))];
  }, [properties.list, lead]);
  const pickProperty = value => {
    const property = properties.list?.find(item => String(item.id) === value);
    // O imóvel do anúncio já diz por onde começar a procura de quem ainda não contou nada.
    change({
      propertyId: value ? Number(value) : null,
      ...(property?.city && !form.cities.length ? { cities: [property.city] } : {}),
      ...(LEAD_PROPERTY_TYPES.includes(property?.propertyType) && !form.propertyTypes.length ? { propertyTypes: [property.propertyType] } : {}),
    });
  };

  const digits = phoneDigits(form.phone);
  const wrongPhone = Boolean(form.phone.trim()) && !digits;
  const repeated = digits && leads.find(item => item.id !== lead?.id && item.phone === digits);

  const submit = async event => {
    event.preventDefault();
    if (saving) return;
    setAsked(true);
    if (wrongPhone) { document.getElementById(`${base}-phone`)?.focus(); return; }
    if (!lead && form.nextContactAt === undefined) { document.querySelector(`[data-next-contact] button`)?.focus(); return; }
    const fields = fieldsOf(form);
    const before = lead ? fieldsOf(startingForm(lead, userId)) : {};
    const changed = Object.fromEntries(Object.entries(fields).filter(([key, value]) => (key !== 'ownerId' || owners.length > 0) && (key !== 'nextContactAt' || open) && JSON.stringify(value) !== JSON.stringify(before[key])));
    if (!Object.keys(changed).length) { onClose(); return; }
    setSaving(true);
    try { await onSave(lead, changed); } catch (problem) { setFailure(problem.message || 'Não foi possível salvar. Tente novamente.'); setSaving(false); }
  };

  return <Drawer id="lead-form" title={lead ? `Editar ${lead.name}` : 'Novo interessado'} onClose={onClose} form={submit} busy={saving} escape="pristine" dismissible={false} width="max-w-[38rem]"
    footer={<>{failure && <p role="alert" className="w-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{failure}</p>}<div className="ml-auto flex gap-2 max-lg:w-full"><Button variant="ghost" className="max-lg:h-11 max-lg:flex-1" disabled={saving} onClick={onClose}>Cancelar</Button><Button type="submit" className="max-lg:h-11 max-lg:flex-1" loading={saving} loadingLabel="Salvando…">{lead ? 'Salvar' : 'Cadastrar'}</Button></div></>}>
    <Part title="Quem é">
      <Field id={`${base}-name`} label="Nome" className="sm:col-span-2"><input {...input('name', { onBlur: () => change({ name: clientName(form.name) }) })} required autoFocus={!lead} autoCapitalize="words" maxLength={160} /></Field>
      <Field id={`${base}-phone`} label="WhatsApp"><input {...input('phone', { onChange: event => change({ phone: typePhone(event.target.value) }) })} type="tel" inputMode="tel" placeholder="(19) 99999-0000" aria-describedby={`${base}-phone-note`} aria-invalid={(asked && wrongPhone) || undefined} /></Field>
      <Field label="De onde veio"><FancySelect ariaLabel="De onde veio" value={form.source} onChange={source => change({ source })} options={[{ value: '', label: 'Não informado', muted: true }, ...LEAD_SOURCES.map(value => ({ value, label: value }))]} /></Field>
      {(repeated || (asked && wrongPhone)) && <p id={`${base}-phone-note`} role="status" className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-[13px] leading-5 text-amber-900 sm:col-span-2"><AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" /><span>{repeated
        ? <>{repeated.name} já tem este WhatsApp ({LEAD_TABS.find(tab => tab.value === leadTab(repeated)).label}{owners.length > 0 && `, com ${repeated.ownerName}`}). <button type="button" onClick={() => onOpen(repeated)} className="rounded-sm font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Abrir a ficha</button></>
        : 'Complete o número com o DDD.'}</span></p>}
      {owners.length > 0 && <Field label="Quem atende" className="sm:col-span-2"><FancySelect ariaLabel="Quem atende" searchable={owners.length > 8} value={form.ownerId} onChange={ownerId => change({ ownerId })} options={owners.filter(owner => owner.isActive || owner.id === form.ownerId).map(owner => ({ value: owner.id, label: owner.isActive ? owner.nome : `${owner.nome} (sem acesso)` }))} /></Field>}
    </Part>
    {open && <Part title="Quando falar"><div data-next-contact className="sm:col-span-2"><NextContact withToday value={form.nextContactAt} onChange={nextContactAt => change({ nextContactAt })} problem={asked && !lead && form.nextContactAt === undefined ? 'Escolha um dia, ou "Não marcar".' : ''} /></div></Part>}
    <Part title="O que procura">
      <Field label="Imóvel que chamou a atenção" className="sm:col-span-2"><FancySelect searchable ariaLabel="Imóvel que chamou a atenção" value={form.propertyId ? String(form.propertyId) : ''} onChange={pickProperty} disabled={!properties.list} placeholder={properties.list ? 'Nenhum' : 'Carregando imóveis…'} searchPlaceholder="Código, bairro, condomínio ou endereço" options={propertyOptions} />
        {properties.failed && <p role="alert" className="mt-1.5 text-[13px] text-red-600">Não foi possível carregar os imóveis. Dá para salvar e escolher depois.</p>}</Field>
      <Field label="Tipo" className="sm:col-span-2"><ManyChoices label="Tipo" options={LEAD_PROPERTY_TYPES} value={form.propertyTypes} onChange={propertyTypes => change({ propertyTypes })} /></Field>
      <Field label="Cidades" className="sm:col-span-2"><CityChoices value={form.cities} onChange={cities => change({ cities })} /></Field>
      <Field label="Quartos" className="sm:col-span-2"><Choices label="Quartos" options={BEDROOMS} value={form.bedrooms} onChange={bedrooms => change({ bedrooms })} /></Field>
      <Field id={`${base}-maxPrice`} label="Até quanto (R$)"><input {...money('maxPrice')} /></Field>
      <Field id={`${base}-details`} label="Detalhes" className="sm:col-span-2"><textarea {...input('details', { className: textAreaClass })} rows={3} maxLength={2000} placeholder="Bairros, quintal, garagem, prazo para mudar…" /></Field>
    </Part>
    <Part title="Condições">
      <Field id={`${base}-income`} label="Renda familiar (R$)"><input {...money('income')} /></Field>
      <Field id={`${base}-downPayment`} label="Entrada disponível (R$)"><input {...money('downPayment')} /></Field>
    </Part>
  </Drawer>;
}
