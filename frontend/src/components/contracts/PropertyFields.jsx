import { useId, useState } from 'react';
import { formLabelClass, optionClass, textAreaClass } from '../ui/styles';
import { Problem, SuggestField, TextField } from './fields';
import { linkClass, useProblem } from './formState';

const TYPES = ['casa', 'apartamento', 'terreno'];
const MORE_TYPES = ['casa em condomínio', 'chácara', 'sala comercial', 'galpão'];

function TypeField({ value, onChange }) {
  const [writing, setWriting] = useState(false);
  const problem = useProblem('imovel.categoria');
  const other = writing || Boolean(value && !TYPES.includes(value));
  return <div data-field="imovel.categoria" role="group" aria-label="Tipo do imóvel" className="min-w-0">
    <span className={formLabelClass}>Tipo do imóvel</span>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {TYPES.map(type => <button key={type} type="button" aria-pressed={!other && value === type} onClick={() => { setWriting(false); onChange(type); }} className={`h-11 text-center text-sm font-medium capitalize ${optionClass(!other && value === type)} ${!other && value === type ? 'text-primary' : 'text-slate-800'}`}>{type}</button>)}
      <button type="button" aria-pressed={other} onClick={() => { setWriting(true); if (TYPES.includes(value)) onChange(''); }} className={`h-11 text-center text-sm font-medium ${optionClass(other)} ${other ? 'text-primary' : 'text-slate-800'}`}>Outro</button>
    </div>
    {other && <SuggestField field="imovel.categoria" label="Qual tipo" value={value} onChange={onChange} options={MORE_TYPES} maxLength={50} className="mt-3" />}
    {!other && <Problem id="contrato-tipo-problem" problem={problem} />}
  </div>;
}

/** `registries`: os cartórios dos contratos já gerados. */
export default function PropertyFields({ property, onChange, registries }) {
  const id = useId();
  const [describing, setDescribing] = useState(false);
  const described = describing || Boolean(property.descricao);
  const text = key => ({ field: `imovel.${key}`, value: property[key], onChange: value => onChange({ [key]: value }) });
  return <div className="space-y-4">
    <TypeField value={property.categoria} onChange={categoria => onChange({ categoria })} />
    <TextField {...text('endereco')} label="Endereço do imóvel" placeholder="Rua, número, bairro, cidade/UF" maxLength={350} />
    <div className="grid gap-x-3 gap-y-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
      <TextField {...text('matricula')} label="Matrícula" maxLength={80} />
      {registries.length ? <SuggestField {...text('cartorio')} label="Cartório" options={registries} maxLength={180} /> : <TextField {...text('cartorio')} label="Cartório" maxLength={180} />}
    </div>
    {described ? <div data-field="imovel.descricao">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={formLabelClass}>Descrição da matrícula</label>
        <button type="button" onClick={() => { setDescribing(false); onChange({ descricao: '' }); }} className={linkClass}>Voltar ao texto pronto</button>
      </div>
      <textarea id={id} rows={6} maxLength={2500} value={property.descricao} onChange={event => onChange({ descricao: event.target.value })} aria-describedby={`${id}-note`} placeholder="Cole aqui a descrição como está na matrícula." className={textAreaClass} />
      <p id={`${id}-note`} className="mt-1 text-[13px] leading-5 text-slate-600">No contrato, ela entra no lugar do tipo, endereço, matrícula e cartório.</p>
    </div> : <button type="button" onClick={() => { setDescribing(true); setTimeout(() => document.getElementById(id)?.focus()); }} className={linkClass}>Usar a descrição completa da matrícula</button>}
  </div>;
}
