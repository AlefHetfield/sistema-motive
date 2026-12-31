import { Link } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useInterfaceSize } from '../../utils/interfaceSize';

const THEMES = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'system', label: 'Automático' },
];
const SIZES = [
  { value: 'compact', label: 'Compacto' },
  { value: 'comfortable', label: 'Confortável' },
  { value: 'auto', label: 'Automático' },
];
const ROLES = { ADM: 'Administrador', ASSISTENTE: 'Assistente', CORRETOR: 'Corretor' };

function Choice({ label, options, value, onChange, className = '' }) {
  return (
    <div role="group" aria-label={label} className={className}>
      <p className="mb-1.5 text-[13px] text-gray-600">{label}</p>
      <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-gray-100 p-0.5">
        {options.map(option => (
          <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}
            className={`min-h-11 rounded-md px-1 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:min-h-8 ${value === option.value ? 'bg-white text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// Quem está conectado, aparência, configurações e saída. O mesmo conteúdo no menu do computador e no do celular.
export default function AccountPanel({ user, items, onLogout }) {
  const { theme, setTheme } = useTheme();
  const { size, setSize } = useInterfaceSize();
  const row = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary';
  return (
    <>
      <div className="px-3 pb-3 pt-2">
        <p className="truncate font-semibold text-gray-900">{user?.nome || 'Usuário'}</p>
        <p className="mt-0.5 break-all text-[13px] text-gray-600">{user?.email}</p>
        {ROLES[user?.role] && <p className="mt-0.5 text-[13px] text-gray-600">{ROLES[user.role]}</p>}
      </div>
      <div className="space-y-3 border-y border-gray-200 px-3 py-3">
        <Choice label="Aparência" options={THEMES} value={theme} onChange={setTheme} />
        <Choice label="Tamanho da interface" options={SIZES} value={size} onChange={setSize} className="hidden lg:block" />
      </div>
      <div className="pt-1.5">
        {items.map(({ to, label, icon }) => {
          const Icon = icon;
          return <Link key={to} to={to} className={`${row} text-gray-800 hover:bg-gray-100`}><Icon size={18} aria-hidden="true" className="text-gray-500" />{label}</Link>;
        })}
        <button type="button" onClick={onLogout} className={`${row} text-gray-800 hover:bg-red-50 hover:text-red-700`}><LogOut size={18} aria-hidden="true" className="text-gray-500" />Sair</button>
      </div>
    </>
  );
}
