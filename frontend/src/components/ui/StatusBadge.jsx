import { Loader2 } from 'lucide-react';
import { getStatusDefinition } from './statusDefinitions';

const toneClasses = {
  blue: 'border-blue-200 bg-blue-50 text-blue-700',
  green: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-700',
  red: 'border-red-200 bg-red-50 text-red-700',
  gray: 'border-gray-200 bg-gray-100 text-gray-600',
  purple: 'border-purple-200 bg-purple-50 text-purple-700',
  brown: 'border-amber-800 bg-amber-100 text-amber-900',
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
  xs: 'gap-1 px-2 py-0.5 text-[10px]',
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
    <span className={`inline-flex max-w-full items-center rounded-full border font-semibold leading-none ${sizes[size]} ${palette[resolvedTone] || palette.blue} ${className}`} title={displayLabel} aria-busy={loading} role="status">
      {loading ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : IconComponent ? <IconComponent className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
      <span className="truncate">{displayLabel}</span>
    </span>
  );
}
