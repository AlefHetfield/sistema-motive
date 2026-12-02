import { clientCreatedLabel, clientInitials } from '../utils/clientAvatar';

const PALETTES = [
  'bg-indigo-50 text-indigo-700',
  'bg-green-50 text-green-700',
  'bg-rose-50 text-rose-700',
  'bg-amber-50 text-amber-700',
  'bg-sky-50 text-sky-700',
];

const SIZES = {
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-11 w-11 text-sm',
};

// Cor estável por nome, para o mesmo cliente sempre aparecer igual.
function paletteFor(name) {
  let hash = 0;
  for (const char of String(name || '')) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return PALETTES[Math.abs(hash) % PALETTES.length];
}

export default function ClientAvatar({ name, createdAt, size = 'md' }) {
  return (
    <div
      aria-hidden="true"
      title={clientCreatedLabel(createdAt) || undefined}
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${SIZES[size] || SIZES.md} ${paletteFor(name)}`}
    >
      {clientInitials(name)}
    </div>
  );
}
