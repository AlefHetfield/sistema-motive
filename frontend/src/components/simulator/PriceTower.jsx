import { useRef } from 'react';
import { money, moneyField, share } from '../../utils/simulatorForm';
import useDragValue from './useDragValue';

const STEP = 1000;

/**
 * O imóvel como um prédio: embaixo a entrada, em cima o que o banco financia. A divisa pode ser puxada até a menor
 * entrada possível; quando a entrada pedida (`informed`, ou `null` sem pedido) não chega lá, o que falta aparece listrado.
 */
export default function PriceTower({ result, informed, entryLabel, lowest, onEntry }) {
  const towerRef = useRef(null);
  const { propertyValue, requiredEntry, financed } = result;
  const part = value => Math.max(0, Math.min(1, value / propertyValue));
  const paid = informed == null ? requiredEntry : Math.min(informed, requiredEntry);
  const gap = requiredEntry - paid;

  // Encostar na menor entrada deixa o campo vazio: é o mesmo que "a menor possível".
  const setEntry = value => onEntry(value <= lowest + 1 ? '' : moneyField(Math.min(value, propertyValue)));
  const [dragging, drag] = useDragValue({
    read: event => {
      const box = towerRef.current.getBoundingClientRect();
      return Math.max(lowest, Math.round((box.bottom - event.clientY) / box.height * propertyValue / STEP) * STEP);
    },
    onChange: setEntry,
  });
  const keydown = event => {
    const step = { ArrowUp: STEP, ArrowRight: STEP, ArrowDown: -STEP, ArrowLeft: -STEP, PageUp: STEP * 10, PageDown: -STEP * 10 }[event.key];
    if (!step && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    if (event.key === 'Home') setEntry(lowest);
    else if (event.key === 'End') setEntry(propertyValue);
    else setEntry(Math.max(lowest, step > 0 ? Math.floor((requiredEntry + step) / STEP) * STEP : Math.ceil((requiredEntry + step) / STEP) * STEP));
  };

  return <div className="tower" data-dragging={dragging || undefined}>
    <div ref={towerRef} className="tower-body">
      <div className="tower-shape" aria-hidden="true">
        <i className="tower-bank" style={{ height: `${part(financed) * 100}%` }} />
        {gap > .01 && <i className="tower-gap" style={{ height: `${part(gap) * 100}%` }} />}
        <i className="tower-entry" style={{ height: `${part(paid) * 100}%` }} />
      </div>
      <div role="slider" tabIndex={0} aria-label="Entrada" aria-orientation="vertical" aria-valuemin={Math.round(lowest)} aria-valuemax={Math.round(propertyValue)} aria-valuenow={Math.round(requiredEntry)} aria-valuetext={money(requiredEntry)} title="Puxe para mudar a entrada" className="tower-handle" style={{ bottom: `${part(requiredEntry) * 100}%` }} onKeyDown={keydown} {...drag} />
    </div>
    <dl className="tower-labels">
      <div className="tower-top"><dt>O banco financia</dt><dd>{money(financed)}</dd><dd className="tower-share">{share(result.quota)} do imóvel</dd></div>
      {gap > .01 && <div className="tower-missing"><dt>Ainda falta</dt><dd>{money(gap)}</dd></div>}
      <div className="tower-base"><dt>{entryLabel}</dt><dd>{money(paid)}</dd></div>
    </dl>
  </div>;
}
