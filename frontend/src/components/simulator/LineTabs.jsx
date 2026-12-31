import { money, rate } from '../../utils/simulatorForm';

/** As linhas de crédito lado a lado, cada uma já calculada com os dados do topo. A escolhida se junta à folha de baixo. */
export default function LineTabs({ lines, selected, pending, onSelect }) {
  return <div role="tablist" aria-label="Modalidade" className="line-tabs" style={{ '--lines': lines.length }}>
    {lines.map(line => {
      const active = line.id === selected;
      const { result } = line;
      return <button key={line.id} id={`line-${line.id}`} type="button" role="tab" aria-selected={active} aria-controls="simulation-result" data-status={line.status} data-pending={pending || undefined} className="line-tab" onClick={() => onSelect(line)}>
        <span className="line-name"><span>{line.name}</span>{line.best && <span className="line-best">{line.best}</span>}</span>
        {line.status === 'waiting' && <span className="line-rule">{line.rule}</span>}
        {line.status === 'city' && <span className="line-stop">Escolha o município</span>}
        {line.status === 'blocked' && <span className="line-stop">{line.reason}</span>}
        {line.status === 'ok' && <>
          <span className="line-value">{money(result.installment.total)}</span>
          <span className="line-unit">1ª parcela</span>
          <span className="line-more">Entrada de {money(result.requiredEntry)}, taxa de {rate(result.rate.effective)}</span>
        </>}
      </button>;
    })}
  </div>;
}
