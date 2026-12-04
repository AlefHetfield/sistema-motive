import { informed } from '../../utils/propertyDisplay';

// Uma métrica da faixa de características (dormitórios, vagas, área…): ícone, rótulo e valor.
export default function PropertyMetric({ icon, label, value }) {
  const Icon = icon;
  const display = informed(value) ? String(value) : '—';
  return <div className="min-w-0 bg-white px-2.5 py-3"><Icon className="h-4 w-4 text-primary" aria-hidden="true" /><p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">{label}</p><p className="mt-0.5 truncate text-sm font-bold text-slate-800" title={display}>{display}</p></div>;
}
