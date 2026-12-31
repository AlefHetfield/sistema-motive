import { Plus } from 'lucide-react';
import { GROUPS, personTitle } from '../../utils/contractForm';
import { agreeMarital, emptyPerson, maritalOptions, samePerson } from '../../utils/contractFill';
import { formatCPF } from '../../utils/cpf';
import Button from '../ui/Button';
import { formLabelClass, optionClass } from '../ui/styles';
import { SuggestField, TextField } from './fields';
import { linkClass } from './formState';

const TREATMENTS = [['M', 'Inscrito'], ['F', 'Inscrita']];

function PersonFields({ group, index, person, first, title, onChange, onRemove, cpfNote }) {
  const field = key => `${group}.${index}.${key}`;
  const text = key => ({ field: field(key), value: person[key], onChange: value => onChange({ [key]: value }) });
  const copyAddress = first?.endereco.trim() && first.endereco !== person.endereco;
  return <fieldset className="min-w-0">
    {title && <div className="mb-2 flex min-h-9 items-center justify-between gap-3">
      <legend className="float-left text-sm font-semibold text-slate-900 first-letter:uppercase">{title}</legend>
      {onRemove && <Button variant="ghost" size="sm" onClick={onRemove} aria-label={`Remover ${title}`} className="-mr-2 max-lg:h-11">Remover</Button>}
    </div>}
    <div className="clear-both grid grid-cols-6 gap-x-3 gap-y-4">
      <TextField {...text('nome')} label="Nome completo" maxLength={160} className="col-span-6" />
      <TextField {...text('cpf')} label="CPF" inputMode="numeric" placeholder="000.000.000-00" onChange={value => onChange({ cpf: formatCPF(value) })} className="col-span-6 sm:col-span-3" note={cpfNote} />
      <div className="col-span-6 grid grid-cols-[minmax(0,1fr)_5rem_3.75rem] gap-2 sm:col-span-3">
        <TextField {...text('rg')} label="RG" maxLength={30} />
        <TextField {...text('orgaoEmissor')} label="Órgão" aria-label="Órgão emissor do RG" maxLength={20} onChange={value => onChange({ orgaoEmissor: value.toUpperCase() })} />
        <TextField {...text('ufRg')} label="UF" aria-label="UF do RG" maxLength={2} onChange={value => onChange({ ufRg: value.toUpperCase() })} />
      </div>
      <SuggestField {...text('estadoCivil')} label="Estado civil" maxLength={50} options={maritalOptions(person.genero)} className="col-span-6 sm:col-span-3" />
      <div role="group" aria-label={`Tratamento no texto${title ? `, ${title}` : ''}`} className="col-span-6 min-w-0 sm:col-span-3">
        <span className={formLabelClass}>Tratamento no texto</span>
        <div className="grid grid-cols-2 gap-2">{TREATMENTS.map(([value, label]) => <button key={value} type="button" aria-pressed={person.genero === value} onClick={() => onChange({ genero: value, estadoCivil: agreeMarital(person.estadoCivil, value) })} className={`h-11 text-center text-sm font-medium ${optionClass(person.genero === value)} ${person.genero === value ? 'text-primary' : 'text-slate-800'}`}>{label}</button>)}</div>
      </div>
      <TextField {...text('endereco')} label="Endereço completo" placeholder="Rua, número, bairro, cidade/UF" maxLength={350} className="col-span-6"
        note={copyAddress && <button type="button" onClick={() => onChange({ endereco: first.endereco })} className={`mt-1.5 ${linkClass}`}>Usar o mesmo endereço do 1º {GROUPS[group]}</button>} />
    </div>
  </fieldset>;
}

/** `cpfNote(person)`: o que dizer embaixo do CPF (ficha encontrada, ficha diferente). `onRemove(index)`: com volta. */
export default function PeopleFields({ group, people, onChange, onRemove, cpfNote }) {
  const update = (index, values) => onChange(list => list.map((person, at) => (at === index ? { ...person, ...values } : person)));
  const add = () => {
    onChange(list => [...list, emptyPerson()]);
    setTimeout(() => document.querySelector(`[data-field="${group}.1.nome"] input`)?.focus());
  };
  return <div className="space-y-7">
    {people.map((person, index) => <PersonFields key={index} group={group} index={index} person={person} first={index ? people[0] : null} title={people.length > 1 ? personTitle(group, index, people.length) : ''}
      onChange={values => update(index, values)} onRemove={people.length > 1 ? () => onRemove(index) : null} cpfNote={cpfNote?.(person, index)} />)}
    {people.length > 1 && samePerson(people[0], people[1]) && <p role="alert" className="text-[13px] leading-5 text-amber-700">Os dois {group} parecem ser a mesma pessoa.</p>}
    {people.length < 2 && <Button variant="primarySoft" size="sm" onClick={add} className="max-lg:h-11"><Plus size={16} aria-hidden="true" />Adicionar 2º {GROUPS[group]}</Button>}
  </div>;
}
