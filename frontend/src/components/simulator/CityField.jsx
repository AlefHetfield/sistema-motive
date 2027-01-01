import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MUNICIPAL_LIMITS } from '../../data/municipalLimits';
import { wholeMoney } from '../../utils/simulatorForm';
import { PROPERTY_CITY_PRIORITY } from '../properties/propertyConstants';

const VISIBLE = 8;
const plain = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
const cityText = city => (city ? `${city.name}, ${city.uf}` : '');

// Todos os municípios em uma lista só; montada na primeira vez que o campo abre.
let allCities = null;
function cities() {
  allCities ||= Object.entries(MUNICIPAL_LIMITS).flatMap(([uf, items]) => items.map(([name, limit]) => {
    const near = uf === 'SP' ? PROPERTY_CITY_PRIORITY.indexOf(name) : -1;
    return { uf, name, limit, key: plain(name), full: `${plain(name)} ${plain(uf)}`, rank: near < 0 ? 99 : near };
  }));
  return allCities;
}

// Sem busca, as cidades da região; na busca, primeiro as que começam com o texto e, entre elas, as da região.
function findCities(query) {
  const text = plain(query).replace(/,/g, ' ').replace(/\s+/g, ' ');
  if (!text) return cities().filter(city => city.rank < 99).sort((a, b) => a.rank - b.rank);
  return cities()
    .filter(city => city.full.includes(text))
    .sort((a, b) => b.full.startsWith(text) - a.full.startsWith(text) || a.rank - b.rank || a.key.localeCompare(b.key, 'pt-BR') || a.uf.localeCompare(b.uf))
    .slice(0, VISIBLE);
}

/**
 * O município em um campo só: digitar parte do nome já encontra, com o teto do Minha Casa, Minha Vida ao lado.
 * Aberto, o campo fica vazio para a busca e a cidade escolhida aparece como dica. A lista não depende do foco: no celular ele
 * se perde ao fechar o teclado ou ao tocar na lista, então ela só fecha ao escolher, ao tocar fora ou ao ir para outro campo.
 */
export default function CityField({ id, city, onChange, className, invalid, describedBy }) {
  const listId = useId();
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  // null: fechado, mostrando a cidade escolhida.
  const [query, setQuery] = useState(null);
  const [active, setActive] = useState(0);
  const open = query !== null;
  const options = useMemo(() => (open ? findCities(query) : []), [open, query]);

  const show = () => { setQuery(''); setActive(0); };
  const close = () => { setQuery(null); setActive(0); };
  const clear = () => { if (city) onChange({ uf: '', municipality: '' }); };
  const type = value => {
    // Fechado, o campo mostra a cidade: apagar o nome dela tira a cidade.
    if (!open && !value.trim()) clear();
    setQuery(value);
    setActive(0);
  };
  const choose = option => {
    onChange({ uf: option.uf, municipality: option.name });
    close();
  };
  const pick = option => {
    // Sair do campo primeiro: fecha o teclado do celular, que senão ainda escreveria a palavra em andamento por cima.
    inputRef.current.blur();
    choose(option);
  };
  useEffect(() => {
    if (!open) {
      // Fechou com o foco no campo (Enter ou Esc): digitar de novo troca o nome, não emenda nele.
      if (document.activeElement === inputRef.current) inputRef.current.select();
      return undefined;
    }
    const outside = event => { if (!boxRef.current.contains(event.target)) close(); };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [open]);
  const keydown = event => {
    if (!open) {
      if (event.key === 'ArrowDown') { event.preventDefault(); show(); }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (options.length) setActive(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
    } else if (event.key === 'Enter' && options[active]) {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if ((event.key === 'Backspace' || event.key === 'Delete') && !query) clear();
  };

  return <div ref={boxRef} className="relative">
    <input ref={inputRef} id={id} type="text" role="combobox" autoComplete="off" spellCheck={false} aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-invalid={invalid || undefined} aria-describedby={describedBy}
      aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
      placeholder={cityText(city) || 'Digite a cidade'} value={open ? query : cityText(city)} className={className}
      onFocus={show} onClick={() => { if (!open) show(); }} onBlur={event => { if (event.relatedTarget && !boxRef.current.contains(event.relatedTarget)) close(); }}
      onChange={event => type(event.target.value)} onKeyDown={keydown} />
    {open && <ul id={listId} role="listbox" aria-label="Municípios" className="app-floating absolute left-0 top-full z-[70] mt-1.5 max-h-[21rem] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-xl p-1.5 text-sm">
      {options.map((option, index) => <li key={`${option.uf}-${option.name}`} id={`${listId}-${index}`} role="option" aria-selected={index === active}
        // Rolar a lista com o dedo não fecha o teclado.
        onPointerDown={event => event.preventDefault()} onClick={() => pick(option)} onPointerMove={event => { if (event.pointerType === 'mouse') setActive(index); }}
        className={`flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 ${index === active ? 'bg-primary/10' : ''}`}>
        <span className="min-w-0 font-medium text-slate-900">{option.name}, {option.uf}</span>
        <span className="shrink-0 text-xs tabular-nums text-slate-500">teto {wholeMoney(option.limit)}</span>
      </li>)}
      {!options.length && <li className="px-2.5 py-3 text-slate-600">Nenhuma cidade com esse nome.</li>}
    </ul>}
  </div>;
}
