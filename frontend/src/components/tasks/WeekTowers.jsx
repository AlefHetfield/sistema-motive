import { useDroppable } from '@dnd-kit/core';
import './weekTowers.css';

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const describe = ({ title, count, late }, done) => `${title}: ${count ? plural(count, done ? 'concluída' : 'tarefa', done ? 'concluídas' : 'tarefas') : done ? 'nada concluído' : 'nada marcado'}${late ? `, ${plural(late, 'atrasada', 'atrasadas')}` : ''}`;

function Tower({ tower, tallest, focus, onFocus, dragging, done }) {
  // Só dá para soltar onde há uma data certa.
  const target = Boolean(tower.date) && !done;
  const { setNodeRef, isOver } = useDroppable({ id: `tower-${tower.key}`, data: { day: tower.key }, disabled: !target });
  const pressed = focus === tower.key;
  return <button ref={setNodeRef} type="button" className="tower" aria-pressed={pressed} aria-label={describe(tower, done)} onClick={() => onFocus(pressed ? '' : tower.key)}
    data-weekend={tower.weekend || undefined} data-dim={(focus && !pressed) || undefined} data-over={isOver || undefined} data-target={(dragging && target) || undefined}>
    <span className="tower-plot" aria-hidden="true">
      <span className="tower-count" data-empty={!tower.count || undefined}>{tower.count || ''}</span>
      {dragging && target && <span className="tower-ghost" />}
      <span className="tower-floors" style={{ '--count': tower.count, '--tallest': tallest }}>
        {tower.floors.map(floor => <span key={floor.id} className="tower-floor" data-state={floor.state} />)}
      </span>
    </span>
    <span className="tower-name" aria-hidden="true">{tower.name}</span>
    <span className="tower-number" aria-hidden="true">{tower.number ?? ' '}</span>
  </button>;
}

/**
 * A semana como prédios: um por dia, um andar por tarefa (atrasadas na base de hoje, em laranja). Clicar mostra só
 * aquele dia; soltar uma tarefa em cima marca o dia dela. `done`: os últimos dias, com o que foi concluído. `empty`:
 * o que dizer quando a semana não tem nenhum prédio.
 */
export default function WeekTowers({ towers, focus, onFocus, dragging = false, done = false, empty = '' }) {
  const tallest = Math.max(5, ...towers.map(tower => tower.count));
  const vacant = empty && !dragging && towers.every(tower => !tower.count);
  return <div role="group" aria-label={done ? 'Concluídas nos últimos sete dias' : 'Tarefas por dia'} className="week-towers" data-dense={tallest > 20 || undefined}>
    {towers.map(tower => <Tower key={tower.key} tower={tower} tallest={tallest} focus={focus} onFocus={onFocus} dragging={dragging} done={done} />)}
    {vacant && <p className="week-vacant">{empty}</p>}
  </div>;
}
