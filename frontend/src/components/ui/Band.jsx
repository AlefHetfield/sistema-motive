import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white';

// Quando as abas não cabem (celular), a escolhida fica centralizada, sem mexer na rolagem da página.
function useCenteredSelection(value) {
  const rowRef = useRef(null);
  useEffect(() => {
    const row = rowRef.current;
    const selected = row?.querySelector('[data-selected]');
    if (!selected || row.scrollWidth <= row.clientWidth) return;
    const box = selected.getBoundingClientRect();
    const left = row.scrollLeft + box.left - row.getBoundingClientRect().left - (row.clientWidth - box.width) / 2;
    row.scrollTo?.({ left: Math.max(0, left) });
  }, [value]);
  return rowRef;
}

/**
 * Topo azul das telas de trabalho. A primeira linha leva as abas e, à direita, as ações (`actions`);
 * `children` vem embaixo. `fluid` tira a largura máxima, para telas de ponta a ponta (mapa).
 */
export default function Band({ tabs, actions, children, fluid = false }) {
  return <div className="process-band shrink-0">
    <div className={`mx-auto px-3 lg:px-7 compact:px-4 ${fluid ? '' : 'max-w-[1600px]'} ${children ? 'pb-4 pt-1 lg:pb-6 lg:pt-5 compact:pb-4 compact:pt-3' : 'py-1 lg:py-3.5 compact:py-2.5'}`}>
      {(tabs || actions) && <div className="flex items-center justify-between gap-1 lg:flex-wrap lg:gap-3">
        {tabs}
        {/* No celular, sem abas (o nome da tela some da faixa), as ações ocupam a largura toda. */}
        {actions && <div className="flex shrink-0 items-center gap-2 max-lg:[.hidden+&]:flex-1">{actions}</div>}
      </div>}
      {children}
    </div>
  </div>;
}

/**
 * Nome e descrição da tela sobre a faixa, para telas sem abas. No celular o nome já está na barra de cima.
 * Com `id`, é o `h1` da página; sem ele, o `h1` vem do AppLayout e aqui o nome só aparece.
 */
export function BandTitle({ id, title, description }) {
  const Title = id ? 'h1' : 'span';
  return <div className="hidden min-h-10 min-w-0 flex-1 flex-wrap items-baseline gap-x-4 gap-y-1 pt-1.5 lg:flex">
    <Title id={id} aria-hidden={id ? undefined : true} className="text-xl font-semibold leading-7 tracking-[-0.015em] text-white [font-stretch:125%]">{title}</Title>
    {description && <p className="text-sm text-marca-300">{description}</p>}
  </div>;
}

/**
 * Abas em letra larga sobre a faixa. Cada aba: `{ value, label, count?, to?, id?, disabled?, title? }`. Com `to`, a
 * aba é um endereço (link com aria-current); sem ele, um botão que chama `onChange` quando a escolha muda.
 */
export function BandTabs({ label, tabs, value, onChange }) {
  const rowRef = useCenteredSelection(value);
  const linked = tabs.some(tab => tab.to);
  const Row = linked ? 'nav' : 'div';
  return <Row ref={rowRef} role={linked ? undefined : 'tablist'} aria-label={label} className="no-scrollbar flex min-w-0 flex-1 overflow-x-auto lg:flex-none lg:gap-2">
    {tabs.map(tab => {
      const selected = tab.value === value;
      const className = `inline-flex min-h-11 flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-2 text-sm font-semibold transition-colors lg:min-h-10 lg:flex-none lg:px-3 lg:text-xl lg:tracking-[-0.015em] lg:[font-stretch:125%] lg:first:-ml-3 ${focusRing} ${selected ? 'text-white' : tab.disabled ? 'cursor-not-allowed text-marca-300/50' : 'text-marca-300 hover:text-white'}`;
      const content = <span>
        <span className={`pb-1 ${selected ? 'border-b-[3px] border-marca-200' : ''}`}>{tab.label}</span>
        {tab.count != null && <>{' '}<span className="text-sm font-normal tabular-nums tracking-normal [font-stretch:100%]">{tab.count}</span></>}
      </span>;
      return tab.to
        ? <Link key={tab.value} id={tab.id} to={tab.to} data-selected={selected || undefined} aria-current={selected ? 'page' : undefined} className={className}>{content}</Link>
        : <button key={tab.value} id={tab.id} type="button" role="tab" disabled={tab.disabled} title={tab.title} data-selected={selected || undefined} aria-selected={selected} onClick={() => { if (!selected) onChange(tab.value); }} className={className}>{content}</button>;
    })}
  </Row>;
}

/**
 * Etapas numeradas sobre a faixa. `current` é a aberta e `furthest` a mais avançada já liberada: as seguintes
 * ficam travadas e apontam para `helpId`, o texto que explica como liberá-las.
 */
export function BandSteps({ label, steps, current, furthest, onChange, helpId }) {
  const rowRef = useCenteredSelection(current);
  return <nav ref={rowRef} aria-label={label} className="no-scrollbar flex min-w-0 flex-1 overflow-x-auto xl:gap-2">
    {steps.map((step, index) => {
      const active = index === current;
      const locked = index > furthest;
      const done = index < furthest;
      return <button key={step} type="button" disabled={locked} data-selected={active || undefined} aria-current={active ? 'step' : undefined} aria-describedby={locked ? helpId : undefined} onClick={() => onChange(index)}
        className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-sm font-semibold transition-colors first:pl-1 lg:min-h-10 lg:text-base lg:[font-stretch:116%] lg:first:-ml-1 xl:text-lg ${focusRing} ${active ? 'text-white' : locked ? 'cursor-not-allowed text-marca-300/60' : 'text-marca-200 hover:text-white'}`}>
        <span className="inline-flex w-4 justify-center text-sm font-normal tabular-nums [font-stretch:100%]">{done && !active ? <Check size={16} strokeWidth={2.5} aria-hidden="true" /> : index + 1}</span>
        <span className={`pb-0.5 ${active ? 'border-b-[3px] border-marca-200 pt-[3px]' : ''}`}>{step}</span>
      </button>;
    })}
  </nav>;
}

/** Escolha entre formas de ver a mesma tela. `shortLabels`: só o ícone em janelas estreitas; o nome continua para o leitor de tela. */
export function BandToggle({ label, options, value, onChange, shortLabels = false, className = '' }) {
  return <div role="group" aria-label={label} className={`flex items-center rounded-lg bg-white/10 p-1 ${className}`}>
    {options.map(option => {
      const Icon = option.icon;
      const pressed = option.value === value;
      return <button key={option.value} type="button" title={shortLabels ? option.label : undefined} aria-pressed={pressed} onClick={() => onChange(option.value)}
        className={`flex min-h-9 min-w-0 flex-auto items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors lg:min-h-8 ${focusRing} ${pressed ? 'bg-marca-200 text-marca-800' : 'text-marca-200 hover:text-white'}`}>
        {Icon && <Icon size={16} aria-hidden="true" className="shrink-0" />}
        <span className={shortLabels ? 'sr-only xl:not-sr-only' : ''}>{option.label}</span>
      </button>;
    })}
  </div>;
}
