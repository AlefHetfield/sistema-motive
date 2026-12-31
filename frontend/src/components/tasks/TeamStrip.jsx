// Quem está com o quê: tarefas pendentes e atrasadas de cada pessoa, sobre a faixa azul. Clicar mostra só as dela.
export default function TeamStrip({ users, people, total, value, onChange }) {
  const load = new Map((people || []).map(item => [item.id, item]));
  const rows = users
    .map(user => ({ ...user, total: load.get(user.id)?.total || 0, overdue: load.get(user.id)?.overdue || 0 }))
    .filter(user => user.isActive || user.total > 0 || value === String(user.id))
    .sort((a, b) => b.overdue - a.overdue || b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
  const item = (key, name, count, overdue) => {
    const pressed = value === key;
    return <button key={key || 'all'} type="button" aria-pressed={pressed} onClick={() => onChange(pressed ? '' : key)} className={`min-h-[54px] min-w-28 shrink-0 rounded-lg px-3 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white ${pressed ? 'bg-marca-200' : 'bg-white/10 hover:bg-white/20'}`}>
      <span className={`block max-w-40 truncate text-[13px] font-semibold ${pressed ? 'text-marca-800' : count ? 'text-white' : 'text-marca-200'}`}>{name}</span>
      {people && <span className={`mt-0.5 block whitespace-nowrap text-xs tabular-nums ${pressed ? 'text-marca-700' : 'text-marca-200'}`}>
        {count === 0 ? 'nada pendente' : `${count} ${count === 1 ? 'pendente' : 'pendentes'}`}
        {overdue > 0 && <span className="ml-1.5 rounded bg-tijolo-500 px-1 py-px font-semibold text-white">{overdue} {overdue === 1 ? 'atrasada' : 'atrasadas'}</span>}
      </span>}
    </button>;
  };
  return <div role="group" aria-label="Tarefas por pessoa" className="no-scrollbar flex gap-2 overflow-x-auto">
    {item('', 'Toda a equipe', total || 0, rows.reduce((sum, user) => sum + user.overdue, 0))}
    {rows.map(user => item(String(user.id), `${user.nome}${user.isActive ? '' : ' (inativo)'}`, user.total, user.overdue))}
  </div>;
}
