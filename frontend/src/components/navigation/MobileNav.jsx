import { useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { groupItems, splitMobile } from '../../utils/navigation';
import useDialog from '../ui/useDialog';
import AccountPanel from './AccountPanel';

// Barra de baixo do celular: quatro páginas e o menu com todas as outras.
export function MobileTabBar({ items, menuOpen, onOpenMenu }) {
  const { pathname } = useLocation();
  const { tabs, rest } = splitMobile(items);
  return (
    <nav aria-label="Menu principal" className="tab-bar">
      {tabs.map(({ to, label, menuLabel, icon }) => {
        const Icon = icon;
        return <Link key={to} to={to} aria-current={to === pathname ? 'page' : undefined} className="tab-bar-item"><span className="tab-bar-icon"><Icon size={20} aria-hidden="true" /></span>{menuLabel || label}</Link>;
      })}
      <button type="button" aria-haspopup="dialog" aria-expanded={menuOpen} data-active={rest.some(item => item.to === pathname) || undefined} onClick={onOpenMenu} className="tab-bar-item"><span className="tab-bar-icon"><Menu size={20} aria-hidden="true" /></span>Menu</button>
    </nav>
  );
}

export function MobileMenu({ items, user, onLogout, onClose }) {
  const { pathname } = useLocation();
  const sheetRef = useRef(null);
  const { rest } = splitMobile(items);
  useDialog(sheetRef, { onClose });
  return (
    <div className="fixed inset-0 z-[80] flex items-end lg:hidden">
      <button type="button" tabIndex={-1} aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-marca-950/60" />
      <section ref={sheetRef} role="dialog" aria-modal="true" aria-label="Menu" className="mobile-menu relative max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl px-3 pt-3 outline-none">
        <div className="flex items-center justify-between pl-3">
          <h2 className="app-page-title text-lg">Menu</h2>
          <button type="button" onClick={onClose} aria-label="Fechar menu" className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-600"><X size={22} aria-hidden="true" /></button>
        </div>
        {groupItems(rest.filter(item => !item.account)).map(group => (
          <section key={group.label} aria-label={group.label} className="pt-2">
            <p className="px-3 pb-1 text-[13px] text-gray-600">{group.label}</p>
            <div className="grid grid-cols-2 gap-1">
              {group.items.map(({ to, label, menuLabel, icon }) => {
                const Icon = icon;
                return <Link key={to} to={to} aria-current={to === pathname ? 'page' : undefined} className="flex min-h-12 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-gray-900 active:bg-gray-100 aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary"><Icon size={19} aria-hidden="true" className="shrink-0 text-primary" /><span className="min-w-0">{menuLabel || label}</span></Link>;
              })}
            </div>
          </section>
        ))}
        <div className="mt-3 border-t border-gray-200 pt-2"><AccountPanel user={user} items={rest.filter(item => item.account)} onLogout={onLogout} /></div>
      </section>
    </div>
  );
}
