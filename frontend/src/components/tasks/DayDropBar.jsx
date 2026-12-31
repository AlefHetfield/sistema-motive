import { useDroppable } from '@dnd-kit/core';
import { createPortal } from 'react-dom';

function Day({ day }) {
  const { setNodeRef, isOver } = useDroppable({ id: `bar-${day.key}`, data: { day: day.key } });
  return <span ref={setNodeRef} className={`flex flex-1 flex-col items-center rounded-lg border-[1.5px] border-dashed py-2 ${isOver ? 'border-marca-200 bg-marca-200 text-marca-800' : 'border-marca-300/60 text-white'}`}>
    <span className="text-[13px] leading-4">{day.name}</span><span className="text-base font-semibold leading-5 tabular-nums">{day.number}</span>
  </span>;
}

// Os dias da semana no alto da janela, enquanto se arrasta uma tarefa com os prédios já fora da tela.
export default function DayDropBar({ days }) {
  return createPortal(<div aria-hidden="true" className="process-band fixed inset-x-0 top-[var(--topbar)] z-[60] px-3 py-2.5 shadow-lg lg:px-7">
    <div className="mx-auto flex max-w-[1600px] gap-2">{days.map(day => <Day key={day.key} day={day} />)}</div>
  </div>, document.body);
}
