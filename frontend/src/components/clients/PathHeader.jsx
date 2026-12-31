import { KeyRound, PenLine } from 'lucide-react';
import { clientsText } from '../../utils/clientFormat';
import { PATHS, SCALES } from '../../utils/clientPath';

const alertText = (tab, count) => (tab === 'signed' ? `${count} com pendência` : `${count} ${count === 1 ? 'parado' : 'parados'}`);

function Phase({ tab, phase, index, last, known, selected, onSelect, style }) {
  const alert = known && phase.alerts > 0 ? alertText(tab, phase.alerts) : '';
  return <button type="button" aria-pressed={selected} disabled={!known} data-empty={phase.count === 0 || undefined} className="path-phase" style={style} onClick={() => onSelect(selected ? null : index)}
    aria-label={`${phase.label}: ${known ? clientsText(phase.count) : 'sem a contagem'}${alert ? `, ${alert}` : ''}`} title={selected ? 'Mostrar todas as fases' : `Mostrar só ${phase.label}`}>
    <span className="path-phase-count">{known ? phase.count : '\u00a0'}{alert && <span className="path-phase-alert"><span className="lg:hidden">{phase.alerts}</span><span className="max-lg:hidden">{tab === 'signed' ? `${phase.alerts} pend.` : alert}</span></span>}</span>
    <span className="path-phase-name"><span className="lg:hidden">{phase.short || phase.label}</span><span className="max-lg:hidden">{phase.label}</span>{tab === 'signed' && last && <KeyRound size={13} aria-hidden="true" className="ml-1.5 inline max-lg:hidden" />}</span>
  </button>;
}

/**
 * A régua das etapas, no topo azul. Cada fase diz quantos clientes tem, quantos estão parados e filtra a lista.
 * `known`: se a lista já chegou; antes disso não há número para mostrar.
 */
export default function PathHeader({ tab, phases, selected, onSelect, known, board = false }) {
  const { units, end } = SCALES[tab];
  return <div role="group" aria-label={PATHS[tab].label} className={board ? 'client-board' : 'path-scale'} data-head="" style={{ '--units': units }}>
    {phases.map((phase, index) => <Phase key={phase.label} tab={tab} phase={phase} index={index} last={index === phases.length - 1} known={known} selected={selected === index} onSelect={onSelect} style={{ '--from': phase.from, '--to': phase.to }} />)}
    {end !== null && !board && <span data-end="" className="path-phase" style={{ '--from': end, '--to': units }}><span className="path-phase-count"><PenLine size={17} aria-hidden="true" /></span><span className="path-phase-name">Assinatura</span></span>}
  </div>;
}
