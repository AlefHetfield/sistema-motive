import { informed } from '../../utils/propertyDisplay';

// Uma métrica da faixa de características (dormitórios, vagas, área…): ícone, valor e rótulo.
export default function PropertyMetric({ icon, label, value }) {
  const Icon = icon;
  const display = informed(value) ? String(value) : '—';
  return <div className="flex min-w-0 flex-col px-2.5 py-3"><Icon className="h-4 w-4 text-slate-500" aria-hidden="true" /><p className="order-last mt-0.5 truncate text-[11px] leading-4 text-slate-600" title={label}>{label}</p><p className="mt-1.5 truncate text-sm font-semibold tabular-nums text-slate-900" title={display}>{display}</p></div>;
}
