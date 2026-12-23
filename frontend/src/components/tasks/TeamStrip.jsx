// Quem está com o quê: tarefas pendentes e atrasadas de cada pessoa. Clicar mostra só as dela.
export default function TeamStrip({ users, people, total, value, onChange }) {
  const load = new Map((people || []).map(item => [item.id, item]));
  const rows = users
    .map(user => ({ ...user, total: load.get(user.id)?.total || 0, overdue: load.get(user.id)?.overdue || 0 }))
    .filter(user => user.isActive || user.total > 0 || value === String(user.id))
    .sort((a, b) => b.overdue - a.overdue || b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
  const item = (key, name, count, overdue) => {
    const pressed = value === key;
    return <button key={key || 'all'} type="button" aria-pressed={pressed} onClick={() => onChange(pressed ? '' : key)} className={`min-h-[52px] min-w-28 shrink-0 rounded-lg border px-3 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${pressed ? 'border-primary bg-primary/10' : 'border-slate-200 bg-white hover:bg-slate-50'}`}>
      <span className={`block max-w-40 truncate text-[13px] font-semibold ${pressed ? 'text-primary' : count ? 'text-slate-900' : 'text-slate-500'}`}>{name}</span>
      {people && <span className="block whitespace-nowrap text-xs tabular-nums text-slate-500">
        {count === 0 ? 'nada pendente' : `${count} ${count === 1 ? 'pendente' : 'pendentes'}`}
        {overdue > 0 && <span className="font-semibold text-rose-700">, {overdue} {overdue === 1 ? 'atrasada' : 'atrasadas'}</span>}
      </span>}
    </button>;
  };
  return <div role="group" aria-label="Tarefas por pessoa" className="no-scrollbar flex gap-2 overflow-x-auto">
    {item('', 'Toda a equipe', total || 0, rows.reduce((sum, user) => sum + user.overdue, 0))}
    {rows.map(user => item(String(user.id), `${user.nome}${user.isActive ? '' : ' (inativo)'}`, user.total, user.overdue))}
  </div>;
}
