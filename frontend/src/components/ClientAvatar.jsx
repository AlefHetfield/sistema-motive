import { clientCreatedLabel, clientInitials } from '../utils/clientAvatar';

const SIZES = {
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-11 w-11 text-sm',
};

// Cor única e neutra: na lista, cor só aparece no que anda ou pede atenção.
export default function ClientAvatar({ name, createdAt, size = 'md' }) {
  return (
    <div
      aria-hidden="true"
      title={clientCreatedLabel(createdAt) || undefined}
      className={`flex shrink-0 items-center justify-center rounded-lg font-semibold ${SIZES[size] || SIZES.md} bg-slate-100 text-slate-600`}
    >
      {clientInitials(name)}
    </div>
  );
}
