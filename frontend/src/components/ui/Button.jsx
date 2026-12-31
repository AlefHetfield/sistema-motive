import { Loader2 } from 'lucide-react';

const variants = {
  primary: 'bg-primary text-white hover:bg-primary-hover focus-visible:ring-primary/30',
  secondary: 'border border-gray-300 bg-white text-gray-800 hover:bg-gray-50 focus-visible:ring-primary/30',
  primarySoft: 'border border-transparent bg-primary/10 text-primary hover:bg-primary/15 focus-visible:ring-primary/30',
  success: 'bg-primary text-white hover:bg-primary-hover focus-visible:ring-primary/30',
  successSoft: 'border border-transparent bg-emerald-100 text-emerald-700 hover:bg-emerald-200 focus-visible:ring-primary/30',
  warning: 'bg-amber-500 text-white hover:bg-amber-600 focus-visible:ring-amber-500/30',
  danger: 'bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500/30',
  dangerSoft: 'bg-red-50 text-red-700 hover:bg-red-100 focus-visible:ring-red-500/30',
  // Sobre a faixa azul: ação principal, ação secundária e botão só de ícone.
  band: 'bg-marca-200 text-marca-800 hover:bg-marca-100 focus-visible:ring-white',
  bandSoft: 'bg-white/10 text-white hover:bg-white/20 focus-visible:ring-white',
  bandGhost: 'text-marca-200 hover:bg-white/10 hover:text-white focus-visible:ring-white',
  ghost: 'text-gray-700 hover:bg-gray-100 hover:text-gray-900 focus-visible:ring-primary/30',
};

const sizes = {
  sm: 'h-9 rounded-lg px-3.5 text-[13px]',
  md: 'h-10 rounded-xl px-4 text-sm',
  lg: 'h-12 rounded-xl px-5 text-sm',
  icon: 'h-10 w-10 rounded-xl',
  touch: 'h-11 w-11 rounded-xl',
};

export default function Button({
  children,
  className = '',
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingLabel,
  disabled,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`ui-button ui-button--${variant} inline-flex shrink-0 items-center justify-center gap-2 font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {loading && loadingLabel ? loadingLabel : children}
    </button>
  );
}
