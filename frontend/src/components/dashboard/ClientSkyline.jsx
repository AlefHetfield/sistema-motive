import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import useMobileLayout from '../../hooks/useMobileLayout';
import { clientsLink } from '../../utils/clientLinks';
import { STALLED_CLIENT_DAYS } from '../../utils/clientStatusAge';
import { stageAge } from '../../utils/dashboard';
import './clientSkyline.css';

const TIP_WIDTH = 224;
// Com mais barras do que isto os nomes não cabem embaixo delas, e a linha deles some.
const NAMED_BARS = 22;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const firstName = client => client.nome?.trim().split(/\s+/)[0] || 'Sem nome';
const describe = ({ client, days, state }) => `${client.nome || 'Cliente sem nome'}, ${stageAge({ client, days })}${state === 'waiting' ? ', em espera' : ''}`;

function Bar({ bar }) {
  return <>
    <span className="skyline-days" data-key={(bar.state === 'stalled' && bar.days < 100) || undefined}>{bar.days ?? '?'}</span>
    <span className="skyline-bar" data-state={bar.state} style={{ '--share': bar.share }} />
    <span className="skyline-name">{firstName(bar.client)}</span>
  </>;
}

// O que cada cor quer dizer, já com o número: faz o papel da legenda.
function Legend({ counts }) {
  const items = [
    ['moving', counts.moving, 'em andamento'],
    ['stalled', counts.stalled, `${counts.stalled === 1 ? 'parado' : 'parados'} há ${STALLED_CLIENT_DAYS} dias ou mais`],
    ['waiting', counts.waiting, 'em espera'],
    ['undated', counts.undated, 'sem data da etapa'],
  ].filter(([, count]) => count > 0);
  return <ul className="skyline-legend">
    {items.map(([state, count, label]) => <li key={state}><span className="skyline-swatch" data-state={state} aria-hidden="true" /><strong>{count}</strong> {label}</li>)}
  </ul>;
}

/**
 * Os clientes ativos como prédios: um por cliente, na fase dele, mais alto quanto mais tempo parado.
 * `skyline` vem de clientSkyline (utils/dashboard.js). A barra abre o cliente; o nome da fase, a lista da fase.
 * No teclado as barras são uma parada só: as setas passam de uma para outra. No celular, a fase inteira é o link.
 */
export default function ClientSkyline({ skyline, className = '' }) {
  const mobile = useMobileLayout();
  const chartRef = useRef(null);
  const [tip, setTip] = useState(null);
  const order = skyline.phases.flatMap(phase => phase.bars.map(bar => bar.client.id));
  const [tabStop, setTabStop] = useState(null);
  const reachable = order.includes(tabStop) ? tabStop : order[0];

  const crowded = skyline.phases.reduce((sum, phase) => sum + Math.max(phase.bars.length, 2), 0) > NAMED_BARS;

  const showTip = (bar, slot) => {
    const chart = chartRef.current.getBoundingClientRect();
    const left = slot.getBoundingClientRect().left - chart.left;
    setTip({ bar, left: Math.max(0, Math.min(left, chart.width - TIP_WIDTH)) });
  };
  const moveFocus = event => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const slots = [...chartRef.current.querySelectorAll('a.skyline-slot')];
    const next = step && slots[slots.indexOf(event.target) + step];
    if (!next || !slots.includes(event.target)) return;
    event.preventDefault();
    next.focus();
  };

  return <section aria-label="Clientes ativos por etapa" className={`client-skyline ${className}`} data-crowded={crowded || undefined}>
    <div ref={chartRef} className="skyline" style={{ '--limit': skyline.limit }} onKeyDown={moveFocus}>
      <p className="skyline-limit" aria-hidden="true"><span>{STALLED_CLIENT_DAYS} dias</span></p>
      <ol className="skyline-phases">
        {skyline.phases.map(phase => {
          const stalled = phase.bars.filter(bar => bar.state === 'stalled').length;
          return <li key={phase.label} className="skyline-phase" style={{ flexGrow: Math.max(phase.bars.length, 2) }}>
            <div className="skyline-plot">
              {phase.bars.map(bar => (mobile
                ? <span key={bar.client.id} aria-hidden="true" className="skyline-slot"><Bar bar={bar} /></span>
                : <Link key={bar.client.id} to={`/clients?client=${bar.client.id}`} aria-label={describe(bar)} tabIndex={bar.client.id === reachable ? 0 : -1} className="skyline-slot"
                    onMouseEnter={event => showTip(bar, event.currentTarget)} onMouseLeave={() => setTip(null)}
                    onFocus={event => { setTabStop(bar.client.id); showTip(bar, event.currentTarget); }} onBlur={() => setTip(null)}><Bar bar={bar} /></Link>))}
            </div>
            <Link to={clientsLink({ phase: phase.index })} className="skyline-phase-link" data-empty={!phase.bars.length || undefined}
              aria-label={`${phase.label}: ${plural(phase.bars.length, 'cliente', 'clientes')}${stalled ? `, ${plural(stalled, 'parado', 'parados')}` : ''}. Ver a lista`}>
              <span className="skyline-phase-full">{phase.label}</span><span className="skyline-phase-short">{phase.short || phase.label}</span> <strong>{phase.bars.length}</strong>
            </Link>
          </li>;
        })}
      </ol>
      {tip && <div className="skyline-tip app-floating" aria-hidden="true" style={{ left: tip.left, width: TIP_WIDTH, '--share': tip.bar.share }}>
        <strong>{tip.bar.client.nome || 'Cliente sem nome'}</strong>
        <span>{tip.bar.client.status}</span>
        <span>{tip.bar.days === null ? 'Sem data desta etapa' : tip.bar.days === 0 ? 'Nesta etapa desde hoje' : `Nesta etapa há ${plural(tip.bar.days, 'dia', 'dias')}`}{tip.bar.state === 'waiting' && ', em espera'}</span>
      </div>}
    </div>
    <Legend counts={skyline.counts} />
  </section>;
}
