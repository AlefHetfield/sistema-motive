import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white';

/**
 * Topo verde das telas de trabalho. A primeira linha leva as abas e, à direita, as ações (`actions`);
 * `children` vem embaixo. `fluid` ocupa a janela toda (mapa) em vez da largura das folhas.
 */
export default function Band({ tabs, actions, children, fluid = false }) {
  return <div className="process-band shrink-0">
    <div className={`mx-auto px-3 compact:px-4 ${fluid ? 'lg:px-5' : 'max-w-[1600px] lg:px-7'} ${children ? 'pb-4 pt-1 lg:pb-6 lg:pt-5 compact:pb-4 compact:pt-3' : 'py-1 lg:py-3.5 compact:py-2.5'}`}>
      {(tabs || actions) && <div className="flex items-center justify-between gap-1 lg:flex-wrap lg:gap-3">
        {tabs}
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>}
      {children}
    </div>
  </div>;
}

/**
 * Abas em letra larga sobre a faixa. Cada aba: `{ value, label, count?, to?, id? }`. Com `to`, a aba é um
 * endereço (link com aria-current); sem ele, um botão que chama `onChange` quando a escolha muda.
 */
export function BandTabs({ label, tabs, value, onChange }) {
  const rowRef = useRef(null);
  const linked = tabs.some(tab => tab.to);

  // Quando as abas não cabem (celular), a escolhida fica centralizada, sem mexer na rolagem da página.
  useEffect(() => {
    const row = rowRef.current;
    const selected = row?.querySelector('[data-selected]');
    if (!selected || row.scrollWidth <= row.clientWidth) return;
    const box = selected.getBoundingClientRect();
    const left = row.scrollLeft + box.left - row.getBoundingClientRect().left - (row.clientWidth - box.width) / 2;
    row.scrollTo?.({ left: Math.max(0, left) });
  }, [value]);

  const Row = linked ? 'nav' : 'div';
  return <Row ref={rowRef} role={linked ? undefined : 'tablist'} aria-label={label} className="no-scrollbar flex min-w-0 flex-1 overflow-x-auto lg:flex-none lg:gap-2">
    {tabs.map(tab => {
      const selected = tab.value === value;
      const className = `inline-flex min-h-11 flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-2 text-sm font-semibold transition-colors lg:min-h-10 lg:flex-none lg:px-3 lg:text-xl lg:tracking-[-0.015em] lg:[font-stretch:125%] lg:first:-ml-3 ${focusRing} ${selected ? 'text-white' : 'text-mata-300 hover:text-white'}`;
      const content = <span>
        <span className={`pb-1 ${selected ? 'border-b-[3px] border-menta' : ''}`}>{tab.label}</span>
        {tab.count != null && <>{' '}<span className="text-sm font-normal tabular-nums tracking-normal [font-stretch:100%]">{tab.count}</span></>}
      </span>;
      return tab.to
        ? <Link key={tab.value} id={tab.id} to={tab.to} data-selected={selected || undefined} aria-current={selected ? 'page' : undefined} className={className}>{content}</Link>
        : <button key={tab.value} id={tab.id} type="button" role="tab" data-selected={selected || undefined} aria-selected={selected} onClick={() => { if (!selected) onChange(tab.value); }} className={className}>{content}</button>;
    })}
  </Row>;
}

/** Escolha entre formas de ver a mesma tela. `shortLabels`: só o ícone em janelas estreitas; o nome continua para o leitor de tela. */
export function BandToggle({ label, options, value, onChange, shortLabels = false, className = '' }) {
  return <div role="group" aria-label={label} className={`flex items-center rounded-lg bg-white/10 p-1 ${className}`}>
    {options.map(option => {
      const Icon = option.icon;
      const pressed = option.value === value;
      return <button key={option.value} type="button" title={shortLabels ? option.label : undefined} aria-pressed={pressed} onClick={() => onChange(option.value)}
        className={`flex min-h-9 min-w-0 flex-auto items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors lg:min-h-8 ${focusRing} ${pressed ? 'bg-menta text-mata-800' : 'text-menta hover:text-white'}`}>
        {Icon && <Icon size={16} aria-hidden="true" className="shrink-0" />}
        <span className={shortLabels ? 'sr-only xl:not-sr-only' : ''}>{option.label}</span>
      </button>;
    })}
  </div>;
}
