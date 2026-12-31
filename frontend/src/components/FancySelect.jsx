import { Fragment, useState, useRef, useEffect, useId, useLayoutEffect, useMemo } from 'react';
import { ChevronDown, Check, Search } from 'lucide-react';

const GAP = 6;
const EDGE = 8;

// Opções seguidas com o mesmo `group` ficam juntas, com o nome do grupo em cima.
const inGroups = options => options.reduce((groups, option) => {
  const last = groups.at(-1);
  if (last && last.name === option.group) last.options.push(option);
  else groups.push({ name: option.group, options: [option] });
  return groups;
}, []);

function normalizeTypeahead(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
}

/**
 * A lista de opções do sistema. `floating`: dentro de um painel que rola (Popover), a lista abre por cima dele em vez de
 * ser cortada, usa o espaço que houver na tela e pode ser mais larga que o campo.
 * Cada opção: { value, label, hint, icon, disabled, group, muted (o "qualquer" de um filtro) }.
 */
export default function FancySelect({
  options = [],
  value = '',
  onChange,
  placeholder = 'Selecione...',
  className = '',
  disabled = false,
  ariaLabel,
  size = 'default',
  typeahead = false,
  searchable = false,
  searchPlaceholder = 'Buscar opção...',
  inlineMenu = false,
  floating = false,
  id,
  describedBy = '',
}) {
  // O leitor de tela lê o rótulo (ariaLabel) e, em seguida, a opção escolhida.
  const valueId = useId();
  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [place, setPlace] = useState(null);
  const selectedOptionRef = useRef(null);
  const searchInputRef = useRef(null);
  const typeBufferRef = useRef('');
  const typeTimerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); // o Esc fecha só a lista, não o diálogo que contém o select
      if (floating) {
        event.stopPropagation(); // nem o painel de filtros
        triggerRef.current?.focus({ preventScroll: true });
      }
      setOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape, floating);
    return () => document.removeEventListener('keydown', closeOnEscape, floating);
  }, [open, floating]);

  useLayoutEffect(() => {
    if (!open || !floating) return undefined;
    const field = triggerRef.current.getBoundingClientRect();
    const menu = menuRef.current.getBoundingClientRect();
    const below = window.innerHeight - field.bottom - GAP - EDGE;
    const above = field.top - GAP - EDGE;
    const up = menu.height > below && above > below;
    const width = Math.max(menu.width, field.width);
    setPlace({
      left: Math.max(EDGE, Math.min(field.left, window.innerWidth - width - EDGE)), minWidth: field.width, maxHeight: up ? above : below,
      ...(up ? { bottom: window.innerHeight - field.top + GAP } : { top: field.bottom + GAP }),
    });
    // Presa à tela, a lista não acompanha o painel quando ele rola.
    const close = event => { if (!menuRef.current?.contains(event.target)) setOpen(false); };
    window.addEventListener('scroll', close, true);
    return () => { window.removeEventListener('scroll', close, true); setPlace(null); };
  }, [open, floating]);

  useEffect(() => {
    if (!open) return;
    selectedOptionRef.current?.scrollIntoView({ block: 'nearest' });
  }, [open, value]);

  useEffect(() => {
    if (!open || !searchable) return undefined;
    const frame = window.requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open, searchable]);

  useEffect(() => () => {
    if (typeTimerRef.current) window.clearTimeout(typeTimerRef.current);
  }, []);

  const selected = options.find((option) => option.value === value);
  const filteredOptions = useMemo(() => {
    const query = normalizeTypeahead(searchQuery);
    if (!query) return options;
    return options.filter((option) => normalizeTypeahead(`${option.label} ${option.value || ''} ${option.searchText || ''}`).includes(query));
  }, [options, searchQuery]);

  const toggleOpen = () => {
    if (!open) {
      setSearchQuery('');
      const rect = containerRef.current?.getBoundingClientRect();
      setDropUp(Boolean(rect && window.innerHeight - rect.bottom < 280 && rect.top > 280));
    }
    setOpen((current) => !current);
  };

  const chooseByKeyboard = (event) => {
    if (!typeahead || disabled || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
    const character = normalizeTypeahead(event.key);
    if (!character) return;

    event.preventDefault();
    if (typeTimerRef.current) window.clearTimeout(typeTimerRef.current);
    typeBufferRef.current += character;

    let match = options.find((option) => !option.disabled && normalizeTypeahead(option.label).startsWith(typeBufferRef.current));
    if (!match && typeBufferRef.current.length > 1) {
      typeBufferRef.current = character;
      match = options.find((option) => !option.disabled && normalizeTypeahead(option.label).startsWith(character));
    }

    if (match) onChange?.(match.value);
    typeTimerRef.current = window.setTimeout(() => {
      typeBufferRef.current = '';
    }, 800);
  };

  const moveSelection = (direction) => {
    const enabledOptions = options.filter((option) => !option.disabled);
    if (!enabledOptions.length) return;
    const currentIndex = enabledOptions.findIndex((option) => option.value === value);
    const nextIndex = currentIndex < 0 ? 0 : Math.min(Math.max(currentIndex + direction, 0), enabledOptions.length - 1);
    onChange?.(enabledOptions[nextIndex].value);
  };

  const renderOption = (option) => {
    const isSelected = option.value === value;
    return (
      <button
        ref={isSelected ? selectedOptionRef : null}
        type="button"
        key={option.value ?? option.label}
        role="option"
        aria-selected={isSelected}
        disabled={option.disabled}
        onClick={(event) => {
          // Prevent an enclosing label from clicking the trigger and reopening the menu.
          event.preventDefault();
          if (option.disabled) return;
          onChange?.(option.value);
          setOpen(false);
          if (floating) triggerRef.current?.focus({ preventScroll: true });
        }}
        className={`ui-select-option flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-all ${floating ? 'min-h-9 max-lg:min-h-11' : 'min-h-10'} ${option.disabled ? 'cursor-not-allowed text-gray-300' : isSelected ? 'bg-primary/10 font-semibold text-primary' : 'text-gray-800 hover:bg-slate-50'}`}
      >
        {isSelected ? <Check className="h-4 w-4 shrink-0 text-primary" /> : <span className="w-4 shrink-0" />}
        {option.icon}
        <span className={option.hint ? 'shrink-0' : 'truncate'}>{option.label}</span>
        {option.hint && <span className="ml-auto min-w-0 max-w-[16rem] truncate pl-3 text-[13px] font-normal text-slate-500">{option.hint}</span>}
      </button>
    );
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        aria-describedby={`${valueId} ${describedBy}`.trim()}
        disabled={disabled}
        onClick={toggleOpen}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) setOpen(true);
            moveSelection(event.key === 'ArrowDown' ? 1 : -1);
            return;
          }
          chooseByKeyboard(event);
        }}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`ui-select-trigger flex w-full items-center justify-between rounded-xl border border-gray-200 bg-white text-sm shadow-[0_1px_2px_rgba(23,47,67,0.04)] outline-none transition-all focus:border-primary focus:ring-4 focus:ring-primary/10 ${size === 'compact' ? 'h-10 px-3' : 'h-11 px-3.5'} ${disabled ? 'cursor-not-allowed bg-gray-100 text-gray-400 opacity-70' : 'cursor-pointer hover:border-gray-300 hover:bg-slate-50/60'}`}
      >
        <span id={valueId} className={`flex min-w-0 items-center gap-2 ${selected && !selected.muted ? 'text-gray-800' : 'text-gray-500'}`}>
          {selected?.icon}
          <span className="truncate">{selected ? selected.label : placeholder}</span>
        </span>
        <ChevronDown size={16} className={`shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div ref={menuRef} role="listbox" aria-label={ariaLabel} style={floating ? { position: 'fixed', ...(place || { visibility: 'hidden' }) } : undefined} className={`ui-select-menu ${floating ? 'z-[70] flex w-max max-w-[calc(100vw-1rem)] flex-col' : inlineMenu ? 'relative mt-2' : `absolute z-[70] min-w-full ${dropUp ? 'bottom-full mb-2' : 'mt-2'}`} overflow-hidden rounded-2xl border border-gray-200 bg-white p-1.5 shadow-[0_18px_45px_rgba(23,47,67,0.18)]`}>
          {searchable && (
            <div className="relative mb-1.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  if (filteredOptions.length === 1 && !filteredOptions[0].disabled) {
                    onChange?.(filteredOptions[0].value);
                    setOpen(false);
                  }
                }}
                placeholder={searchPlaceholder}
                aria-label={`Pesquisar em ${ariaLabel || 'opções'}`}
                autoComplete="off"
                className="ui-select-search h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-primary focus:bg-white focus:!ring-4 focus:!ring-primary/10 focus:!ring-offset-0 focus-visible:!ring-4 focus-visible:!ring-primary/10 focus-visible:!ring-offset-0"
              />
            </div>
          )}
          <div className={`overflow-y-auto ${floating ? 'min-h-0' : 'max-h-60'}`}>
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-3 text-center text-sm text-gray-400">Nenhuma opção encontrada</div>
            ) : (
              inGroups(filteredOptions).map((group, index) => (group.name
                ? <div key={group.name} role="group" aria-label={group.name}><p aria-hidden="true" className="px-3 pb-0.5 pt-2 text-xs font-semibold text-slate-600">{group.name}</p>{group.options.map(renderOption)}</div>
                : <Fragment key={index}>{group.options.map(renderOption)}</Fragment>))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
