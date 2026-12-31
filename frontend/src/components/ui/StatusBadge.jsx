import { Loader2 } from 'lucide-react';
import { getStatusDefinition } from './statusDefinitions';

const toneClasses = {
  blue: 'border-transparent bg-blue-100 text-blue-700',
  green: 'border-transparent bg-emerald-200 text-emerald-800',
  amber: 'border-transparent bg-amber-100 text-amber-700',
  red: 'border-transparent bg-red-100 text-red-700',
  gray: 'border-transparent bg-gray-100 text-gray-600',
  purple: 'border-transparent bg-purple-100 text-purple-700',
  brown: 'border-transparent bg-amber-100 text-amber-900',
};

const solidToneClasses = {
  blue: 'border-blue-500 bg-blue-500 text-white',
  green: 'border-emerald-600 bg-emerald-600 text-white',
  amber: 'border-amber-500 bg-amber-500 text-white',
  red: 'border-red-600 bg-red-600 text-white',
  gray: 'border-gray-500 bg-gray-500 text-white',
  purple: 'border-purple-600 bg-purple-600 text-white',
  brown: 'border-amber-800 bg-amber-800 text-white',
};

const sizes = {
  xs: 'gap-1 px-1.5 py-0.5 text-[11px]',
  sm: 'gap-1.5 px-2.5 py-1 text-xs',
  md: 'gap-1.5 px-3 py-1.5 text-xs',
};

export default function StatusBadge({ status, label, tone, icon, loading = false, size = 'sm', solid = false, className = '' }) {
  const definition = getStatusDefinition(status || label);
  const IconComponent = icon || definition.icon;
  const resolvedTone = tone || definition.tone;
  const displayLabel = label || definition.label || status;
  const palette = solid ? solidToneClasses : toneClasses;

  return (
    <span className={`inline-flex max-w-full items-center rounded-md border font-semibold leading-none ${sizes[size]} ${palette[resolvedTone] || palette.blue} ${className}`} title={displayLabel} aria-busy={loading} role="status">
      {loading ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : IconComponent ? <IconComponent className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
      <span className="truncate">{displayLabel}</span>
    </span>
  );
}
