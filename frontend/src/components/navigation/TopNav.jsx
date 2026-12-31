import { useSyncExternalStore } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import logoSymbol from '../../assets/logo-symbol.png';
import { groupItems, splitDesktop } from '../../utils/navigation';
import AccountPanel from './AccountPanel';
import useDisclosure from './useDisclosure';

// Quantas páginas cabem direto na barra, conforme a largura da janela.
const WIDTHS = [['(min-width: 1700px)', 10], ['(min-width: 1360px)', 8]];
const subscribe = notify => {
  const queries = WIDTHS.map(([query]) => window.matchMedia(query));
  queries.forEach(query => query.addEventListener('change', notify));
  return () => queries.forEach(query => query.removeEventListener('change', notify));
};
const barLimit = () => WIDTHS.find(([query]) => window.matchMedia(query).matches)?.[1] ?? 6;

function ToolsMenu({ items }) {
  const { pathname } = useLocation();
  const { open, toggle, rootRef, triggerRef } = useDisclosure();
  const current = items.find(item => item.to === pathname);
  return (
    <div ref={rootRef} className="relative flex">
      <button ref={triggerRef} type="button" aria-expanded={open} aria-controls="tools-menu" data-active={Boolean(current) || undefined} data-open={open || undefined} onClick={toggle} className="top-nav-link">
        Ferramentas<ChevronDown size={15} aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id="tools-menu" className="app-floating absolute left-0 top-full z-10 mt-1.5 w-[23rem] rounded-xl p-2">
          {groupItems(items).map(group => (
            <section key={group.label} aria-label={group.label} className="[&+&]:mt-2 [&+&]:border-t [&+&]:border-gray-200 [&+&]:pt-2">
              <p className="px-3 pb-1 pt-1.5 text-[13px] text-gray-600">{group.label}</p>
              {group.items.map(({ to, label, menuLabel, description, icon }) => {
                const Icon = icon;
                return (
                  <Link key={to} to={to} aria-current={to === pathname ? 'page' : undefined} className="flex gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary aria-[current=page]:bg-primary/10">
                    <Icon size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-gray-900">{menuLabel || label}</span>
                      <span className="mt-0.5 block text-[13px] leading-[1.35] text-gray-600">{description}</span>
                    </span>
                  </Link>
                );
              })}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function AccountMenu({ user, items, onLogout }) {
  const { open, toggle, rootRef, triggerRef } = useDisclosure();
  const { pathname } = useLocation();
  const firstName = user?.nome?.trim().split(/\s+/)[0] || 'Conta';
  return (
    <div ref={rootRef} className="relative">
      <button ref={triggerRef} type="button" aria-expanded={open} aria-controls="account-menu" aria-label={`Conta de ${user?.nome || 'usuário'}`} onClick={toggle}
        className="flex h-10 items-center gap-2 rounded-lg pl-1.5 pr-2 text-sm font-medium text-gray-800 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <span aria-hidden="true" className={`flex h-7 w-7 items-center justify-center rounded-md text-[13px] font-semibold ${items.some(item => item.to === pathname) ? 'bg-primary text-white' : 'bg-marca-200 text-marca-800'}`}>{firstName.charAt(0).toUpperCase()}</span>
        <span className="max-w-[8rem] truncate">{firstName}</span>
        <ChevronDown size={15} aria-hidden="true" className={`text-gray-500 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div id="account-menu" className="app-floating absolute right-0 top-full z-10 mt-1.5 w-80 rounded-xl p-2"><AccountPanel user={user} items={items} onLogout={onLogout} /></div>}
    </div>
  );
}

// Menu do computador, só com o símbolo: no tamanho da barra a assinatura do logo não se lê, e ele inteiro está na
// entrada. No tema escuro o grafite do símbolo vira cinza-claro (invert + hue-rotate) e o azul continua azul.
// `children` fica à direita, antes da conta (as notificações).
export default function TopNav({ items, user, onLogout, children }) {
  const { pathname } = useLocation();
  const limit = useSyncExternalStore(subscribe, barLimit);
  const { direct, more, account } = splitDesktop(items, limit);
  return (
    <header className="top-nav">
      <Link to="/" aria-label="Motive, página inicial" className="mr-3 flex shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary xl:mr-5">
        <img src={logoSymbol} alt="" className="h-7 w-auto compact:h-6 dark:hue-rotate-180 dark:invert" />
      </Link>
      <nav aria-label="Menu principal" className="flex min-w-0 flex-1 items-center">
        {direct.map(({ to, label, menuLabel }) => <Link key={to} to={to} aria-current={to === pathname ? 'page' : undefined} className="top-nav-link">{menuLabel || label}</Link>)}
        {more.length > 0 && <ToolsMenu items={more} />}
      </nav>
      <div className="flex shrink-0 items-center gap-1">
        {children}
        <AccountMenu user={user} items={account} onLogout={onLogout} />
      </div>
    </header>
  );
}
