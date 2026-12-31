import { useId, useRef, useState } from 'react';
import { maskMoney, moneyFromNumber, parseMoney } from '../../utils/moneyInput';
import { controlClass, formLabelClass } from '../ui/styles';
import { inputTone, useProblem } from './formState';

export const Problem = ({ id, problem }) => problem && <p id={id} className={`mt-1 text-[13px] leading-5 ${problem.missing ? 'text-amber-700' : 'text-red-700'}`}>{problem.message}</p>;

/** `data-field` é por onde a folha, a régua e o "próximo" encontram o campo. */
export function FieldBox({ field, label, id, className = '', note, children }) {
  const problem = useProblem(field);
  return <div data-field={field} className={`min-w-0 ${className}`}>
    <label htmlFor={id} className={formLabelClass}>{label}</label>
    {children(problem, problem ? `${id}-problem` : undefined)}
    <Problem id={`${id}-problem`} problem={problem} />
    {note}
  </div>;
}

export function TextField({ field, label, value, onChange, className, note, ...props }) {
  const id = useId();
  return <FieldBox field={field} label={label} id={id} className={className} note={note}>
    {(problem, describedBy) => <input id={id} type="text" autoComplete="off" value={value} onChange={event => onChange(event.target.value)} aria-invalid={problem ? true : undefined} aria-describedby={describedBy} className={`${controlClass} ${inputTone(problem)}`} {...props} />}
  </FieldBox>;
}

export function MoneyField({ field, label, value, onChange, className }) {
  const id = useId();
  return <FieldBox field={field} label={label} id={id} className={className}>
    {(problem, describedBy) => <MoneyInput id={id} value={value} onChange={onChange} aria-invalid={problem ? true : undefined} aria-describedby={describedBy} className={inputTone(problem)} />}
  </FieldBox>;
}

export function MoneyInput({ value, onChange, className = '', ...props }) {
  const type = text => { const masked = maskMoney(text, 11); if (masked !== null) onChange(Number(parseMoney(masked)) || 0); };
  return <span className="relative block">
    <span aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-500">R$</span>
    <input type="text" inputMode="numeric" autoComplete="off" placeholder="0,00" value={value ? moneyFromNumber(value) : ''} onChange={event => type(event.target.value)} className={`${controlClass} !pl-10 text-right font-semibold tabular-nums ${className}`} {...props} />
  </span>;
}

const plain = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();

/** Texto livre com sugestões: dá para escolher da lista ou escrever outra coisa. */
export function SuggestField({ field, label, value, onChange, options, className, note, ...props }) {
  const id = useId();
  const listId = `${id}-list`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef(null);
  const text = plain(value);
  const known = options.some(option => plain(option) === text);
  // Com uma opção já escolhida, abrir mostra todas.
  const shown = !text || known ? options : options.filter(option => plain(option).includes(text));
  const visible = open && shown.length > 0;
  const choose = option => { onChange(option); setOpen(false); setActive(-1); };
  const keydown = event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { setOpen(true); return; }
      if (shown.length) setActive(index => (index + (event.key === 'ArrowDown' ? 1 : index < 0 ? 0 : -1) + shown.length) % shown.length);
    } else if (event.key === 'Enter' && visible && shown[active]) {
      event.preventDefault();
      choose(shown[active]);
    } else if (event.key === 'Escape' && visible) {
      event.preventDefault();
      setOpen(false);
    }
  };
  return <FieldBox field={field} label={label} id={id} className={className} note={note}>
    {(problem, describedBy) => <div className="relative">
      <input ref={inputRef} id={id} type="text" role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={visible} aria-controls={listId} aria-activedescendant={visible && shown[active] ? `${listId}-${active}` : undefined}
        aria-invalid={problem ? true : undefined} aria-describedby={describedBy} value={value} className={`${controlClass} ${inputTone(problem)}`}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => { setOpen(false); setActive(-1); }} onKeyDown={keydown}
        onChange={event => { onChange(event.target.value); setOpen(true); setActive(-1); }} {...props} />
      {visible && <ul id={listId} role="listbox" aria-label={label} className="app-floating absolute left-0 top-full z-[60] mt-1.5 max-h-64 w-full min-w-[14rem] overflow-y-auto rounded-xl p-1.5 text-sm">
        {shown.map((option, index) => <li key={option} id={`${listId}-${index}`} role="option" aria-selected={option === value}
          onPointerDown={event => event.preventDefault()} onClick={() => { choose(option); inputRef.current?.focus(); setOpen(false); }} onPointerMove={() => setActive(index)}
          className={`flex min-h-10 cursor-pointer items-center rounded-lg px-2.5 py-1.5 text-slate-900 max-lg:min-h-11 ${index === active ? 'bg-primary/10' : ''} ${option === value ? 'font-semibold' : ''}`}>{option}</li>)}
      </ul>}
    </div>}
  </FieldBox>;
}
