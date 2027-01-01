import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { LandPlot, MapPin, Search, X } from 'lucide-react';
import { FIELD_LABELS, applyPatch, filledFields, readSearch } from '../../utils/matriculaQuery';
import { initialFilters } from '../../utils/matriculaSearchParams';
import { parseStreet } from '../../utils/matriculaStreets';
import { entries, fieldText, title } from '../../utils/matriculaText';
import { BandToggle } from '../ui/Band';

const ICONS = { read: Search, street: MapPin, neighborhood: LandPlot };
const CITIES = [{ value: 'sumare', label: 'Sumaré' }, { value: 'hortolandia', label: 'Hortolândia' }, { value: '', label: 'Todas' }];
// "Rua Modelo" já diz que é uma rua.
const selfNamed = (field, text) => field === 'street' && Boolean(parseStreet(text).type);

// O que falta é o que a pessoa deve escrever em seguida.
function hintFor(filters) {
  if (!filledFields(filters).length) return 'Endereço, bairro ou matrícula';
  if (filters.registration || filters.fiscal || filters.q) return 'Buscar outro imóvel';
  if (filters.block) return filters.lot ? 'Outro lote, quadra ou endereço' : 'Lote';
  if (filters.neighborhood && !filters.block) return filters.street ? 'Número ou quadra' : 'Quadra, lote ou rua';
  return filters.number ? 'Bairro, quadra ou lote' : 'Número, bairro ou quadra';
}

function Option({ option }) {
  const Icon = ICONS[option.kind];
  const fields = filledFields({ ...initialFilters, ...option.patch }).filter(([field]) => field !== option.kind);
  return <>
    <Icon size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-slate-500" />
    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
      {option.name && <span className="font-semibold text-slate-900">{title(option.name)}{fields.length > 0 && ', '}</span>}
      {fields.map(([field, text], index) => <span key={field}>{index > 0 && ', '}{!selfNamed(field, text) && <span className="text-slate-600">{field === 'q' ? 'em qualquer campo:' : FIELD_LABELS[field].toLocaleLowerCase('pt-BR')} </span>}<span className="font-semibold text-slate-900">{fieldText(field, text)}</span></span>)}
    </span>
    {(option.total || option.city) && <span className="shrink-0 text-right text-[13px] leading-6 text-slate-600 max-sm:max-w-[8rem]">{option.kind === 'street' ? 'Em' : option.city ? 'Bairro de' : 'Bairro'}{option.city && ` ${option.city}`}{option.total && `, ${entries(option.total)}`}</span>}
  </>;
}

/**
 * O campo único. Escrever mostra o que dá para buscar; Enter fica com a primeira leitura. Cada coisa entendida vira uma etiqueta, e o
 * que se escreve depois completa a busca. Como no campo de cidade do Simulador, a lista não depende do foco: no celular ele se perde.
 */
export default function SearchBox({ filters, catalog, onSearch, onClear }) {
  const listId = useId();
  const boxRef = useRef(null), inputRef = useRef(null);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const options = useMemo(() => readSearch(text, catalog, filters), [text, catalog, filters]);
  const showing = open && options.length > 0;
  const chips = filledFields(filters);
  const city = CITIES.some(item => item.value === filters.city) ? CITIES : [...CITIES, { value: filters.city, label: catalog.cities.find(item => item.value === filters.city)?.label || title(filters.city) }];

  useEffect(() => {
    if (!showing) return undefined;
    const outside = event => { if (!boxRef.current.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [showing]);

  const search = option => {
    if (!option) { inputRef.current.focus(); return; }
    setText(''); setOpen(false); setActive(0);
    // No celular, fechar o teclado mostra o resultado.
    if (window.matchMedia?.('(pointer: coarse)').matches) inputRef.current.blur();
    onSearch(applyPatch(filters, option.patch));
  };
  const keydown = event => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!options.length) return;
      event.preventDefault();
      if (showing) setActive(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length); else setOpen(true);
    } else if (event.key === 'Escape') { event.preventDefault(); if (showing) setOpen(false); else setText(''); }
    else if (event.key === 'Backspace' && !text && chips.length) remove(chips.at(-1)[0]);
  };
  const remove = field => { const rest = { ...filters, [field]: '' }; if (filledFields(rest).length) onSearch(rest); else onClear(); };

  return <div className="mt-1 lg:mt-4">
    <div className="flex gap-3 max-lg:flex-col lg:items-center">
      <form ref={boxRef} role="search" className="relative min-w-0 flex-1" onSubmit={event => { event.preventDefault(); search(options[showing ? active : 0]); }}>
        <Search size={20} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-3.5 text-slate-500" />
        <input ref={inputRef} type="text" role="combobox" aria-label="O que buscar" aria-autocomplete="list" aria-expanded={showing} aria-controls={listId} aria-activedescendant={showing ? `${listId}-${active}` : undefined}
          value={text} maxLength={180} autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" placeholder={hintFor(filters)}
          onChange={event => { setText(event.target.value); setOpen(true); setActive(0); }} onClick={() => setOpen(true)} onKeyDown={keydown} onBlur={event => { if (event.relatedTarget && !boxRef.current.contains(event.relatedTarget)) setOpen(false); }}
          className="app-control h-12 w-full rounded-xl border border-transparent bg-white pl-11 pr-28 text-base text-slate-900 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-marca-300 max-sm:pr-14" />
        <button type="submit" className="absolute right-1 top-1 flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-300 max-sm:w-11 max-sm:px-0"><Search size={18} aria-hidden="true" className="sm:hidden" /><span className="max-sm:sr-only">Buscar</span></button>
        {showing && <ul id={listId} role="listbox" aria-label="O que dá para buscar" className="app-floating absolute inset-x-0 top-full z-[60] mt-1.5 max-h-[22rem] overflow-y-auto rounded-xl p-1.5 text-sm leading-6 text-slate-900">
          {options.map((option, index) => <li key={option.id} id={`${listId}-${index}`} role="option" aria-selected={index === active}
            onPointerDown={event => event.preventDefault()} onClick={() => search(option)} onPointerMove={event => { if (event.pointerType === 'mouse') setActive(index); }}
            className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg px-2.5 py-2.5 ${index === active ? 'bg-primary/10' : ''}`}><Option option={option} /></li>)}
        </ul>}
      </form>
      {/* Matrícula e indicador fiscal são procurados em todas as cidades. */}
      {!filters.registration && !filters.fiscal && <BandToggle label="Cidade" options={city} value={filters.city} onChange={value => onSearch({ ...filters, city: value })} className="shrink-0" />}
    </div>
    {chips.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2">
      {chips.map(([field, value]) => <button key={field} type="button" onClick={() => remove(field)} aria-label={`Tirar ${FIELD_LABELS[field]}: ${fieldText(field, value)}`} title="Tirar da busca"
        className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-lg bg-white/10 pl-3 pr-2 text-sm text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-lg:min-h-11">
        <span className="min-w-0 truncate">{!selfNamed(field, value) && <span className="text-marca-200">{FIELD_LABELS[field]} </span>}<span className="font-semibold">{fieldText(field, value)}</span></span><X size={15} aria-hidden="true" className="shrink-0 text-marca-200" /></button>)}
      <button type="button" onClick={() => { onClear(); setText(''); inputRef.current.focus(); }} className="min-h-9 rounded-lg px-2.5 text-sm font-semibold text-marca-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-lg:min-h-11">Nova busca</button>
    </div>}
  </div>;
}
