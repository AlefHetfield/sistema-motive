import { useMemo, useState } from 'react';
import { hasHouseNumber, lotsOf, sidesOf } from '../../utils/matriculaPlan';
import { normalizeText } from '../../utils/matriculaStreets';
import { count, entries, title, titles } from '../../utils/matriculaText';
import { linkButton } from '../ui/styles';

// Na busca por rua, o nome achado vem antes dos outros do mesmo lado.
function orderedNames(side, byStreet) {
  if (!byStreet) return side.names;
  const found = new Set(side.lots.flatMap(lot => lot.records).filter(record => record.match).map(record => normalizeText(record.endereco)));
  return [...side.names].sort((a, b) => found.has(normalizeText(b)) - found.has(normalizeText(a)));
}

function Lot({ lot, selected, guess, onSelect }) {
  const numbered = lot.records.find(hasHouseNumber);
  const blank = lot.records.every(record => !record.matriculaDisponivel);
  const label = `${lot.lot ? 'Lote ' : ''}${lot.label || 'sem nome'}${numbered ? `, número ${numbered.numero.trim()}` : ''}${blank ? ', sem matrícula na base' : ''}${lot.records.length > 1 ? `, ${entries(lot.records.length)}` : ''}${lot.match ? ', achado na busca' : ''}`;
  return <li className="contents"><button type="button" className="lot" data-match={lot.match || undefined} data-guess={guess || undefined} data-blank={blank || undefined} aria-pressed={selected} aria-label={label} title={title(lot.records[0].endereco)} onClick={onSelect}>
    <b>{lot.label || 'Sem nome'}</b>{numbered && <small>nº {numbered.numero.trim()}</small>}{lot.records.length > 1 && <i aria-hidden="true">{lot.records.length}</i>}
  </button></li>;
}

/**
 * Uma quadra, com os lados em que há algo achado; os outros ficam a um toque. `selected`: a chave do lote aberto.
 * Em `block.between`, os lotes entre os quais deve ficar o número buscado.
 */
export default function BlockPlan({ block, byStreet, selected, onSelect }) {
  const [whole, setWhole] = useState(false);
  const lots = useMemo(() => lotsOf(block.records), [block]);
  const sides = useMemo(() => sidesOf(lots), [lots]);
  const [from, to] = (block.between || []).map(key => lots.findIndex(lot => lot.key === key));
  const relevant = side => side.lots.some(lot => lot.match || lot.key === selected);
  const visible = whole ? sides : sides.filter(relevant);
  const hidden = sides.length - visible.length;
  const found = lots.filter(lot => lot.match).length;
  return <section aria-label={`Quadra ${block.block}, ${title(block.name)}`} className="min-w-0">
    <header className="mb-2 flex min-h-9 flex-wrap items-baseline gap-x-3">
      <h3 className="font-wide text-lg font-semibold text-slate-900">Quadra {block.block}</h3>
      <p className="text-sm text-slate-600">{count(lots.length, 'lote', 'lotes')}{found > 0 && found < lots.length && `, ${count(found, 'achado', 'achados')}`}</p>
    </header>
    <div className="space-y-3">
      {visible.map(side => { const names = orderedNames(side, byStreet); return <div key={side.lots[0].key}>
        <ol className="lots">{side.lots.map(lot => { const index = lots.indexOf(lot); return <Lot key={lot.key} lot={lot} selected={selected === lot.key} guess={index >= from && index <= to} onSelect={() => onSelect(block, lot)} />; })}</ol>
        <p className="road"><span><b>{side.areas ? 'Áreas comuns e outras' : names.length ? title(names[0]) : 'Rua não informada'}</b>{!side.areas && names.length > 1 && <em>, também {titles(names.slice(1, 3))}</em>}</span></p>
      </div>; })}
    </div>
    {hidden > 0 && <button type="button" onClick={() => setWhole(true)} className={`${linkButton} -ml-2.5 mt-1`}>Ver a quadra inteira, mais {count(hidden, 'lado', 'lados')}</button>}
  </section>;
}
