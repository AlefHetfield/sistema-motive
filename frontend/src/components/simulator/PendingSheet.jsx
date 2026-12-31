import { ArrowUp } from 'lucide-react';
import { missingText } from '../../utils/simulatorForm';

/** Antes do resultado: o que falta preencher e o traçado do desenho, no lugar em que ele vai aparecer. */
export default function PendingSheet({ readiness, system, onFocusField }) {
  const { missing, errors, ready } = readiness;
  const wrong = Object.entries(errors);
  const onlyCity = missing.length === 1 && missing[0].key === 'municipality';
  return <div className="pending">
    <div className="pending-text">
      <h2>{ready ? 'Calculando…' : missing.length ? `${missingText(missing)} para calcular` : 'Revise os dados'}</h2>
      {!ready && <p>{onlyCity ? 'O teto do Minha Casa, Minha Vida muda de uma cidade para outra.' : 'As linhas são calculadas juntas, e a escolhida abre aqui, com a entrada e todas as parcelas.'}</p>}
      <ul>
        {missing.map(item => <li key={item.key}><button type="button" onClick={() => onFocusField(item.key)}><ArrowUp size={16} aria-hidden="true" />Preencher {item.label}</button></li>)}
        {wrong.map(([key, message]) => <li key={key}><button type="button" data-error onClick={() => onFocusField(key)}>{message}</button></li>)}
      </ul>
    </div>
    <div aria-hidden="true" className="answer-top pending-drawing">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 100V11L100 0V100M0 58H100" /></svg>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d={system === 'SAC' ? 'M0 100V14L100 80V100M0 80H100' : 'M0 100V18H100V100M0 97Q74 88 100 18'} /></svg>
    </div>
  </div>;
}
