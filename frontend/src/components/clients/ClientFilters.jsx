import { useMemo, useRef, useState } from 'react';
import { ArrowDownUp, Check, SlidersHorizontal, X } from 'lucide-react';
import { CLIENT_STATUS_PHASES } from '../../utils/clientStatus';
import { EMPTY_FILTERS, FILTER_LABELS, filterOptions, filterValueLabel, NEEDS_COMMISSION, NO_STAGE } from '../../utils/clientList';
import { SIGNED_STAGE_PHASES } from '../../utils/signedStage';
import FancySelect from '../FancySelect';
import Button from '../ui/Button';
import Popover from '../ui/Popover';
import { getStatusDefinition, statusToneIconClasses } from '../ui/statusDefinitions';
import { formLabelClass } from '../ui/styles';

const focusWhite = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

/** Os atalhos da aba, com quantos há em cada um (depois que a lista chega). Um por vez. */
export function QuickFilters({ items, value, onChange, known }) {
  return <div role="group" aria-label="Atalhos" className="flex min-w-0 items-center gap-1 max-lg:no-scrollbar max-lg:-mx-3 max-lg:overflow-x-auto max-lg:px-3">
    {items.map(item => {
      const pressed = item.key === value;
      return <button key={item.key} type="button" aria-pressed={pressed} title={item.hint} disabled={!item.count && !pressed} onClick={() => onChange(pressed ? '' : item.key)}
        className={`flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm transition-colors max-lg:min-h-11 ${focusWhite} ${pressed ? 'bg-marca-200 font-semibold text-marca-800' : 'text-marca-200 hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-60'}`}>
        {item.label}{known && <span className={`font-semibold tabular-nums ${pressed ? '' : item.alert && item.count ? 'text-amber-300' : 'text-white'}`}>{item.count}</span>}
      </button>;
    })}
  </div>;
}

const ANY = { value: '', label: 'Qualquer', muted: true };
const FilterSelect = ({ name, value, options, onChange }) => <div className="min-w-0"><span aria-hidden="true" className={formLabelClass}>{FILTER_LABELS[name]}</span>
  <FancySelect floating typeahead size="compact" className="max-lg:[&_.ui-select-trigger]:h-11" ariaLabel={FILTER_LABELS[name]} value={value} onChange={onChange} options={[ANY, ...options]} />
</div>;

// As etapas com o mesmo desenho e as mesmas fases do menu que muda a etapa de um cliente.
const stageOption = (value, group, look = value) => {
  const { icon: Icon, tone } = getStatusDefinition(look);
  return { value, label: filterValueLabel('status', value), group, icon: <Icon size={16} aria-hidden="true" className={`shrink-0 ${statusToneIconClasses[tone] || 'text-gray-500'}`} /> };
};
const inPhases = phases => phases.flatMap(phase => phase.statuses.map(status => stageOption(status, phase.label)));
const STAGES = { active: inPhases(CLIENT_STATUS_PHASES), signed: [stageOption(NO_STAGE, undefined, 'Assinado'), ...inPhases(SIGNED_STAGE_PHASES)] };

export function FiltersButton({ clients, tab, filters, isAdmin, onChange }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const count = Object.values(filters).filter(Boolean).length;
  const options = useMemo(() => {
    const listed = key => filterOptions(clients, key).map(value => ({ value, label: filterValueLabel(key, value) }));
    return Object.fromEntries(['responsavel', 'corretor', 'cidade', 'agencia', 'modalidade', 'mes'].map(key => [key, listed(key)]));
  }, [clients]);
  // Um atalho de outra tela pode pedir um mês ainda sem assinaturas.
  const months = filters.mes && !options.mes.some(item => item.value === filters.mes) ? [{ value: filters.mes, label: filterValueLabel('mes', filters.mes) }, ...options.mes] : options.mes;
  const select = (name, list) => (list.length > 0 || filters[name]) && <FilterSelect key={name} name={name} value={filters[name]} options={list} onChange={value => onChange({ ...filters, [name]: value })} />;
  return <>
    <Button ref={buttonRef} variant="bandSoft" className="max-lg:h-11" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(value => !value)}><SlidersHorizontal size={16} aria-hidden="true" />Filtros{count > 0 && <span className="tabular-nums">({count})</span>}</Button>
    {open && <Popover anchorRef={buttonRef} align="right" label="Filtros de clientes" onClose={() => setOpen(false)} className="w-[30rem] p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {tab !== 'archived' && select('status', STAGES[tab])}
        {tab !== 'active' && select('mes', months)}
        {select('responsavel', options.responsavel)}
        {select('corretor', options.corretor)}
        {select('cidade', options.cidade)}
        {select('agencia', options.agencia)}
        {select('modalidade', options.modalidade)}
        {select('venda', ['sim', 'nao', isAdmin && NEEDS_COMMISSION].filter(Boolean).map(value => ({ value, label: filterValueLabel('venda', value) })))}
      </div>
      <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" disabled={!count} onClick={() => onChange(EMPTY_FILTERS)}>Limpar filtros</Button><Button onClick={() => { setOpen(false); buttonRef.current?.focus(); }}>Pronto</Button></div>
    </Popover>}
  </>;
}

export function SortButton({ options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const current = options.find(option => option.value === value) || options[0];
  return <>
    <Button ref={buttonRef} variant="bandGhost" className="min-w-0 max-lg:h-11 max-lg:w-11 max-lg:!px-0" aria-haspopup="dialog" aria-expanded={open} aria-label={`Ordenar: ${current.label}`} title={`Ordenar: ${current.label}`} onClick={() => setOpen(state => !state)}><ArrowDownUp size={16} aria-hidden="true" className="shrink-0" /><span className="truncate max-xl:hidden">{current.label}</span></Button>
    {open && <Popover anchorRef={buttonRef} align="right" label="Ordenar" onClose={() => setOpen(false)} className="w-64 p-1.5">
      {options.map(option => <button key={option.value} type="button" aria-pressed={option.value === current.value} data-autofocus={option.value === current.value ? '' : undefined} onClick={() => { onChange(option.value); setOpen(false); buttonRef.current?.focus(); }}
        className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-sm hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary max-lg:min-h-11 ${option.value === current.value ? 'font-semibold text-primary' : 'text-slate-800'}`}>{option.label}{option.value === current.value && <Check size={16} aria-hidden="true" />}</button>)}
    </Popover>}
  </>;
}

/** O que está filtrando agora, em palavras; cada um sai com um clique. */
export function FilterChips({ chips, onRemove, onClear }) {
  if (!chips.length) return null;
  return <div className="flex flex-wrap items-center gap-1.5 pb-3">
    {chips.map(chip => <button key={chip.key} type="button" onClick={() => onRemove(chip.key)} aria-label={`Tirar o filtro ${chip.label}: ${chip.value}`} className={`flex min-h-8 items-center gap-1.5 rounded-md bg-white/10 pl-2.5 pr-1.5 text-[13px] text-white hover:bg-white/20 max-lg:min-h-11 ${focusWhite}`}><span className="text-marca-200">{chip.label}</span>{chip.value}<X size={14} aria-hidden="true" className="text-marca-200" /></button>)}
    <button type="button" onClick={onClear} className={`min-h-8 rounded-md px-2 text-[13px] font-semibold text-marca-200 hover:text-white max-lg:min-h-11 ${focusWhite}`}>Limpar tudo</button>
  </div>;
}
