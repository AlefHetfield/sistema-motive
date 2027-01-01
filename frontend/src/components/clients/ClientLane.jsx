import { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { NO_SIGNED_STAGE_LABEL } from '../../utils/signedStage';
import { clientTab, daysLabel, daysMatter, doneSegments, nextStage, pathState, pathStep, SCALES, stageDays } from '../../utils/clientPath';
import StageButton from './StageButton';
import StageMenu from './StageMenu';

const span = (from, to) => ({ '--from': from, '--to': to });
const LAST = 'Assinando Contrato';

/** A mesma barra em miniatura, sem régua: para o celular. */
export function MiniLane({ client }) {
  const { steps } = SCALES[clientTab(client)];
  const step = pathStep(client);
  return <span aria-hidden="true" className="lane-mini" data-state={pathState(client)}>{steps.map((_, index) => <i key={index} data-at={index < step ? 'done' : index === step ? 'now' : undefined} />)}</span>;
}

/**
 * A barra de um cliente na escala da régua. A ponta é a etapa atual: arrastar muda de etapa, clicar mostra todas. Depois da
 * ponta fica a próxima etapa (um clique avança) ou, quando falta só assinar, "Concluir". `allDays`: o tempo na etapa à vista em
 * todas as linhas; sem isso, o que é recente só aparece com o mouse.
 */
export default function ClientLane({ client, onStage, onFinish, note = null, allDays = false }) {
  const scale = SCALES[clientTab(client)];
  const step = pathStep(client);
  const state = pathState(client);
  const days = stageDays(client);
  const next = nextStage(client);
  const nextStep = !next ? -1 : next.finish ? scale.end : scale.steps.indexOf(next.stage);
  const laneRef = useRef(null);
  const tipRef = useRef(null);
  // Onde a ponta foi agarrada e, durante o arrasto, a casa embaixo do mouse.
  const grab = useRef(null);
  const [target, setTarget] = useState(null);
  const [menu, setMenu] = useState(false);
  const dragging = target !== null;
  const shown = target ?? step;
  const movable = !client.emEspera && step >= 0;

  useEffect(() => {
    if (!dragging) return undefined;
    const cancel = event => { if (event.key === 'Escape') { event.stopPropagation(); grab.current = { cancelled: true }; setTarget(null); } };
    window.addEventListener('keydown', cancel, true);
    return () => window.removeEventListener('keydown', cancel, true);
  }, [dragging]);

  const stepUnder = x => {
    const lane = laneRef.current.getBoundingClientRect();
    const cell = Math.floor((x - lane.left) / (lane.width / scale.units));
    // Só conclui quem já está na última etapa.
    const last = client.status === LAST ? scale.end : scale.steps.length - 1;
    return Math.max(0, Math.min(last, cell));
  };
  const down = event => {
    if (event.button || event.pointerType === 'touch') return;
    grab.current = { x: event.clientX, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const move = event => {
    const start = grab.current;
    if (!start || start.cancelled || (!start.moved && Math.abs(event.clientX - start.x) < 6)) return;
    start.moved = true;
    setMenu(false);
    setTarget(stepUnder(event.clientX));
  };
  const drop = event => {
    const start = grab.current;
    if (!start?.moved || start.cancelled) return;
    const to = stepUnder(event.clientX);
    setTarget(null);
    if (to === step) return;
    if (to === scale.end) onFinish(client); else onStage(client, scale.steps[to]);
  };
  // O clique vem logo depois de soltar: só abre a lista se a ponta não andou.
  const click = () => { const start = grab.current; grab.current = null; if (!start?.moved && !start?.cancelled) setMenu(value => !value); };

  const label = dragging ? (shown === scale.end ? 'Concluir o processo' : scale.steps[shown] || NO_SIGNED_STAGE_LABEL) : null;
  return <div ref={laneRef} className="lane" data-state={state} data-dragging={dragging || undefined} style={{ '--units': scale.units }}>
    {[...scale.phases.map(phase => phase.from), scale.end].filter(at => at !== null && at > shown + 1).map(at => <i key={at} aria-hidden="true" className="lane-mark" style={{ '--at': at }} />)}
    {doneSegments(clientTab(client), shown).map(({ from, to }) => <span key={from} aria-hidden="true" className="lane-done" style={span(from, to)} />)}
    {shown >= 0 && (movable
      ? <button ref={tipRef} type="button" tabIndex={-1} aria-hidden="true" title="Arraste para mudar de etapa" className="lane-tip" style={span(shown, shown === scale.end ? scale.units : shown + 1)} onPointerDown={down} onPointerMove={move} onPointerUp={drop} onPointerCancel={() => { grab.current = null; setTarget(null); }} onClick={click} />
      : <span aria-hidden="true" className="lane-tip" style={span(shown, shown + 1)} />)}
    {menu && <StageMenu client={client} anchorRef={tipRef} onPick={stage => onStage(client, stage)} onClose={() => setMenu(false)} />}
    {next?.finish && <button type="button" className="lane-finish" style={span(scale.end, scale.units)} aria-label={`Concluir o processo de ${client.nome}`} title="Informar a data da assinatura" onClick={() => onFinish(client)}>Concluir</button>}
    {next?.stage && nextStep === step + 1 && <button type="button" className="lane-ghost" style={span(nextStep, nextStep + 1)} aria-label={`Passar ${client.nome} para ${next.stage}`} title={`Passar para ${next.stage}`} onClick={() => onStage(client, next.stage)}><ChevronRight size={14} strokeWidth={2.5} aria-hidden="true" /></button>}
    <div className="lane-label" data-side={shown >= scale.steps.length / 2 ? 'end' : 'start'} style={span(Math.max(0, shown), Math.min(scale.units, Math.max(0, shown) + 1))}>
      {dragging ? <strong className="font-semibold text-primary">{label}</strong> : <>
        <StageButton client={client} onStage={onStage} />
        {note || (days !== null && <span data-quiet={allDays || daysMatter(client) ? undefined : ''} className={`lane-days ${state === 'alert' ? 'font-semibold text-amber-700' : 'text-slate-600'}`}>{daysLabel(days)}</span>)}
      </>}
    </div>
  </div>;
}
