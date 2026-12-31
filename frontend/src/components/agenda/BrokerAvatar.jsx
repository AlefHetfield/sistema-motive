import { clientInitials } from '../../utils/clientAvatar';

const SIZES = { xs: 'h-5 min-w-5 px-0.5 text-[10px]', sm: 'h-6 min-w-6 px-0.5 text-[11px]', md: 'h-7 min-w-7 px-1 text-xs' };

// Iniciais do corretor. Neutro, para não competir com a cor do tipo.
export default function BrokerAvatar({ name, size = 'sm', className = '' }) {
  return <span aria-hidden="true" title={name} data-broker-avatar="" className={`inline-flex shrink-0 items-center justify-center rounded-md bg-white font-semibold leading-none text-slate-700 dark:!bg-slate-700 dark:!text-slate-100 ${SIZES[size]} ${className}`}>{clientInitials(name)}</span>;
}
