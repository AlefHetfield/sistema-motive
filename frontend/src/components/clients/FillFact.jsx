import { useEffect, useRef, useState } from 'react';
import { PencilLine, X } from 'lucide-react';
import { formatCPF, isValidCPF } from '../../utils/cpf';
import { maskMoney, parseMoney } from '../../utils/moneyInput';
import { phoneDigits } from '../../utils/leadOptions';
import { typePhone } from '../../utils/phone';
import { searchable } from '../../utils/clientList';
import Button from '../ui/Button';
import { controlClass, optionClass } from '../ui/styles';
import PropertyField from './PropertyField';
import { Fact } from './SheetParts';

const same = value => value;
// `typed`: como o campo fica enquanto se digita. `read`: o que gravar, ou undefined enquanto falta alguma coisa (`missing` diz o quê).
const FIELDS = {
  telefone: { type: 'tel', inputMode: 'tel', placeholder: '(19) 99999-0000', typed: typePhone, read: value => phoneDigits(value) || undefined, missing: 'Complete o número com o DDD.' },
  cpf: { inputMode: 'numeric', placeholder: '000.000.000-00', typed: formatCPF, read: value => (value.length === 14 ? value.replace(/\D/g, '') : undefined), missing: 'Complete os 11 números do CPF.' },
  valorFinanciado: { inputMode: 'numeric', placeholder: '0,00', typed: value => maskMoney(value, 11), read: value => Number(parseMoney(value)) || undefined, missing: 'Informe o valor.' },
  agencia: { inputMode: 'numeric', placeholder: 'Só o número', typed: value => value.replace(/\D/g, '') },
};
const MODALITIES = ['FGTS', 'SBPE', 'Pró-Cotista'];
const choice = `${optionClass(false)} min-h-10 px-3 text-sm text-slate-900 max-lg:min-h-11`;

/** O campo aberto na própria ficha. Os nomes já usados gravam com um toque. */
function Filler({ ref, name, label, names = [], notice, onSave, onClose }) {
  const { typed = same, read = text => text.trim() || undefined, missing = 'Escreva alguma coisa.', ...input } = FIELDS[name] || {};
  const [value, setValue] = useState('');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async result => {
    if (saving) return;
    if (result === undefined) { setProblem(missing); return; }
    setSaving(true);
    setProblem('');
    try { await onSave({ [name]: result }); onClose(); } catch (failure) { setProblem(failure.message || 'Não foi possível salvar. Tente de novo.'); setSaving(false); }
  };
  const term = searchable(value.trim());
  const choices = name === 'modalidade' ? MODALITIES : names.filter(item => searchable(item).includes(term) && searchable(item) !== term).slice(0, 8);
  const note = problem || (name === 'cpf' && value.length === 14 && !isValidCPF(value) ? 'Os números deste CPF não conferem. Vale revisar.' : notice?.(value));

  return <form ref={ref} className="sm:col-span-2" onSubmit={event => { event.preventDefault(); save(read(value)); }} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); } }}>
    <p className="text-[13px] leading-5 text-slate-600">{label}</p>
    {name !== 'modalidade' && <div className="mt-1 flex items-center gap-1.5">
      <input autoFocus autoComplete="off" aria-label={label} {...input} value={value} disabled={saving} className={`${controlClass} !w-0 min-w-0 flex-1`}
        onChange={event => { const next = typed(event.target.value); if (next !== null) { setValue(next); setProblem(''); } }} />
      <Button type="submit" className="h-11" loading={saving} loadingLabel="Salvando…">Salvar</Button>
      <Button variant="ghost" size="touch" aria-label="Cancelar" title="Cancelar" disabled={saving} onClick={onClose}><X size={18} aria-hidden="true" /></Button>
    </div>}
    {choices.length > 0 && <div role="group" aria-label={`${label}: opções`} className="mt-2 flex flex-wrap gap-2">{choices.map(item => <button key={item} type="button" disabled={saving} onClick={() => save(item)} className={choice}>{item}</button>)}
      {name === 'modalidade' && <Button variant="ghost" size="touch" aria-label="Cancelar" title="Cancelar" disabled={saving} onClick={onClose}><X size={18} aria-hidden="true" /></Button>}</div>}
    {note && <p role={problem ? 'alert' : 'status'} className={`mt-1.5 text-[13px] leading-5 ${problem ? 'text-red-700' : 'text-amber-800'}`}>{note}</p>}
  </form>;
}

function PropertyFiller({ ref, client, onSave, onClose }) {
  const [form, setForm] = useState({ propertyId: null, imovel: '', cidade: client.cidade || '' });
  const [byMap, setByMap] = useState(true);
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async event => {
    event.preventDefault();
    if (saving) return;
    const imovel = form.imovel.trim();
    if (byMap ? !form.propertyId : !imovel) { setProblem(byMap ? 'Escolha um imóvel.' : 'Escreva qual é o imóvel.'); return; }
    setSaving(true);
    try { await onSave(byMap ? { propertyId: form.propertyId, imovel, ...(form.cidade !== (client.cidade || '') ? { cidade: form.cidade } : {}) } : { imovel }); onClose(); } catch (failure) { setProblem(failure.message || 'Não foi possível salvar. Tente de novo.'); setSaving(false); }
  };
  return <form ref={ref} className="grid gap-2.5 sm:col-span-2 sm:grid-cols-2" onSubmit={save}>
    <PropertyField form={form} byMap={byMap} onByMap={value => { setByMap(value); setProblem(''); }} onChange={fields => { setForm(current => ({ ...current, ...fields })); setProblem(''); }} />
    <div className="flex items-center justify-end gap-2 sm:col-span-2">{problem && <p role="alert" className="mr-auto text-[13px] leading-5 text-red-700">{problem}</p>}<Button variant="ghost" size="sm" className="max-lg:h-11" disabled={saving} onClick={onClose}>Cancelar</Button><Button type="submit" size="sm" className="max-lg:h-11" loading={saving} loadingLabel="Salvando…">Salvar</Button></div>
  </form>;
}

/**
 * Um dado da ficha que se preenche nela mesma: sem nada, "Não informado" abre só aquele campo. O que já está preenchido se
 * muda em "Editar cadastro". `name`: o campo do cliente; `names`: o que já foi usado nele; `onSave(patch)` rejeita se não gravou.
 * `start`: já começa aberto, e a ficha rola até ele.
 */
export default function FillFact({ client, name, label, copy, wide, names, notice, start = false, onSave, children }) {
  const [open, setOpen] = useState(start && !children);
  const box = useRef(null);
  useEffect(() => {
    if (!start) return undefined;
    // Depois que a ficha se pôs no alto.
    const frame = window.requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'center' }));
    return () => window.cancelAnimationFrame(frame);
  }, [start]);
  if (open) return name === 'imovel' ? <PropertyFiller ref={box} client={client} onSave={onSave} onClose={() => setOpen(false)} /> : <Filler ref={box} name={name} label={label} names={names} notice={notice} onSave={onSave} onClose={() => setOpen(false)} />;
  return <Fact label={label} copy={copy} wide={wide}>{children || <button type="button" aria-label={`Preencher ${label}`} title="Preencher" onClick={() => setOpen(true)} className="-my-1 flex min-h-8 items-center gap-1.5 rounded font-normal text-slate-600 underline decoration-slate-400 decoration-dotted underline-offset-4 hover:text-primary hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:min-h-11">Não informado<PencilLine size={14} aria-hidden="true" className="shrink-0" /></button>}</Fact>;
}
