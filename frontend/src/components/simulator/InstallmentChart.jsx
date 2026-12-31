import { useMemo, useRef, useState } from 'react';
import { ageOn } from '../../utils/housingSimulator';
import { dateToISO, money, wholeMoney, yearsText } from '../../utils/simulatorForm';
import { monthAfter } from '../../utils/simulatorSchedule';
import useDragValue from './useDragValue';

const STEP = 12;
const MAX_POINTS = 48;
const monthYear = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric' });
const monthText = date => monthYear.format(date).replace('. de ', '/').replace(' de ', '/');
const LAYERS = [
  { id: 'amortization', name: 'Amortização', base: () => 0, top: row => row.amortization },
  { id: 'interest', name: 'Juros', base: row => row.amortization, top: row => row.amortization + row.interest },
  { id: 'insurance', name: 'Seguros e tarifa', base: row => row.amortization + row.interest, top: row => row.total },
];

/**
 * As parcelas da primeira à última, por dentro: amortização, juros e seguros. O fim do desenho é a quitação e pode ser
 * puxado para mudar o prazo; passar o mouse mostra cada mês.
 */
export default function InstallmentChart({ result, schedule, birthDate, start, maxTerm, onTerm }) {
  const plotRef = useRef(null);
  const [hovered, setHovered] = useState(null);
  const { term } = result;
  const domain = Math.max(maxTerm, term, STEP);
  const first = schedule[0].total;
  // Uma renda muito folgada achataria as parcelas: aí o limite vira só um texto.
  const limitFits = result.maxPayment > 0 && result.maxPayment <= first * 1.6;
  const top = Math.max(first, ...(schedule.length > 1 ? [schedule.at(-1).total] : []), limitFits ? result.maxPayment : 0) * 1.14;
  const x = month => month / domain * 100;
  const y = value => 100 - value / top * 100;

  const layers = useMemo(() => {
    const every = Math.max(1, Math.ceil(schedule.length / MAX_POINTS));
    const points = schedule.filter((_, index) => index % every === 0 || index === schedule.length - 1);
    const at = (row, index) => (index === 0 ? 0 : row.month / domain * 100);
    const height = value => 100 - value / top * 100;
    return LAYERS.map(layer => {
      const upper = points.map((row, index) => `${at(row, index).toFixed(3)},${height(layer.top(row)).toFixed(3)}`);
      const lower = points.map((row, index) => `${at(row, index).toFixed(3)},${height(layer.base(row)).toFixed(3)}`).reverse();
      return { ...layer, points: [...upper, ...lower].join(' ') };
    });
  }, [schedule, domain, top]);

  const birth = dateToISO(birthDate);
  const ageAt = date => (birth ? ageOn(birth, date) : null);
  const end = monthAfter(start, term);
  const monthUnder = event => {
    const box = plotRef.current.getBoundingClientRect();
    return (event.clientX - box.left) / box.width * domain;
  };
  const setTerm = months => onTerm(months >= maxTerm ? '' : String(months));
  const [dragging, drag] = useDragValue({ read: event => Math.max(STEP, Math.min(maxTerm, Math.round(monthUnder(event) / STEP) * STEP)), onChange: setTerm });
  const keydown = event => {
    const step = { ArrowUp: STEP, ArrowRight: STEP, ArrowDown: -STEP, ArrowLeft: -STEP, PageUp: STEP * 5, PageDown: -STEP * 5 }[event.key];
    if (!step && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    if (event.key === 'Home') setTerm(STEP);
    else if (event.key === 'End') setTerm(maxTerm);
    else setTerm(Math.max(STEP, step > 0 ? Math.floor((term + step) / STEP) * STEP : Math.ceil((term + step) / STEP) * STEP));
  };

  const row = !dragging && hovered ? schedule[hovered - 1] : null;
  const rowDate = row && monthAfter(start, row.month);
  const years = Array.from({ length: Math.floor((domain - 1) / 60) }, (_, index) => (index + 1) * 5);
  // Os nomes ficam dentro do desenho, onde cada faixa é mais alta: no começo ou, na amortização do PRICE, no fim.
  const labelAt = layer => {
    const atEnd = layer.id === 'amortization' && result.system === 'PRICE';
    const sample = schedule[Math.min(schedule.length - 1, Math.round(term * (atEnd ? .8 : .04)))];
    const [low, high] = [y(layer.base(sample)), y(layer.top(sample))];
    return { room: low - high, atEnd, style: { top: `${(low + high) / 2}%`, ...(atEnd ? { right: `${100 - x(term)}%` } : {}) } };
  };

  return <div className="slope" data-dragging={dragging || undefined}>
    <div ref={plotRef} className="slope-plot"
      onPointerMove={event => setHovered(Math.max(1, Math.min(term, Math.ceil(monthUnder(event)))))} onPointerLeave={() => setHovered(null)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="slope-areas">
        {layers.map(layer => <polygon key={layer.id} points={layer.points} className={`slope-${layer.id}`} vectorEffect="non-scaling-stroke" />)}
      </svg>
      {layers.map(layer => {
        const label = labelAt(layer);
        return label.room > 9 && <span key={layer.id} aria-hidden="true" data-end={label.atEnd || undefined} className={`slope-name slope-name-${layer.id}`} style={label.style}>{layer.name}</span>;
      })}
      {limitFits && <span className="slope-limit" style={{ top: `${y(result.maxPayment)}%` }}><b>Limite da renda: {money(result.maxPayment)}</b></span>}
      {row && <>
        <span aria-hidden="true" className="slope-cross" style={{ left: `${x(row.month)}%` }} />
        <div className="slope-tip app-floating" data-side={x(row.month) > 55 ? 'left' : 'right'} style={{ left: `${x(row.month)}%` }}>
          <p className="font-semibold text-slate-900">Parcela {row.month}: {money(row.total)}</p>
          <p className="text-slate-600">{monthText(rowDate)}{birth && `, aos ${ageAt(rowDate)} anos`}</p>
          <dl>
            {LAYERS.map(layer => <div key={layer.id}><dt><i className={`key key-${layer.id}`} />{layer.name}</dt><dd>{money(row[layer.id])}</dd></div>)}
            <div><dt>Saldo devedor</dt><dd>{money(row.balance)}</dd></div>
          </dl>
        </div>
      </>}
      <div role="slider" tabIndex={0} aria-label="Prazo" aria-valuemin={STEP} aria-valuemax={maxTerm} aria-valuenow={term} aria-valuetext={`${term} meses, ${yearsText(term)}`} title="Puxe para mudar o prazo" className="slope-handle" style={{ left: `${x(term)}%` }} onKeyDown={keydown} {...drag} />
    </div>
    <div className="slope-axis" aria-hidden="true">
      {years.map(year => <span key={year} style={{ left: `${x(year * 12)}%` }}>{year}{year === 5 ? ' anos' : ''}</span>)}
    </div>
    <p className="slope-end">Começa {birth ? `aos ${ageAt(start)} anos` : 'hoje'} e termina em {monthText(end)}{birth && `, aos ${ageAt(end)}`}.{!limitFits && result.maxPayment > 0 ? ` A renda permite parcela de até ${wholeMoney(result.maxPayment)}.` : ''}</p>
  </div>;
}
