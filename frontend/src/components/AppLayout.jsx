import { Suspense, useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import logoSymbol from '../assets/logo-symbol.png';
import { NOTES_ENABLED } from '../config/features';
import { useAuth } from '../context/AuthContext';
import useMobileLayout from '../hooks/useMobileLayout';
import useReleaseAnnouncements from '../hooks/useReleaseAnnouncements';
import { navItemsFor } from '../utils/navigation';
import ChangePasswordModal from './ChangePasswordModal';
import LoadingAnimation from './LoadingAnimation';
import { MobileMenu, MobileTabBar } from './navigation/MobileNav';
import TopNav from './navigation/TopNav';
import './navigation/navigation.css';
import NoteSyncStatus from './notes/NoteSyncStatus';
import ReleaseAnnouncementModal from './releases/ReleaseAnnouncementModal';
import TaskNotifications from './TaskNotifications';

const AppLayout = () => {
    const { logout, user, checkAuth, isAuthenticated } = useAuth();
    const location = useLocation();
    const mobile = useMobileLayout();
    const releases = useReleaseAnnouncements(user?.id, !user?.mustChangePassword);
    // O menu do celular vale só para a página em que foi aberto: trocar de página o fecha.
    const [menuOpenAt, setMenuOpenAt] = useState(null);
    const mobileMenuOpen = mobile && menuOpenAt === location.key;
    const showPasswordModal = Boolean(user?.mustChangePassword);
    const showReleaseModal = !showPasswordModal && !mobileMenuOpen && releases.items.length > 0;
    const suppressTaskPrompts = showPasswordModal || releases.checking || releases.items.length > 0;
    const closeRelease = () => {
        if (releases.error) releases.dismiss();
        else releases.acknowledge();
    };

    // Redireciona para login se deslogou
    useEffect(() => {
        if (!isAuthenticated) {
            window.location.href = '/login';
        }
    }, [isAuthenticated]);

    const navItems = navItemsFor(user?.role, { notes: NOTES_ENABLED });
    const currentPage = navItems.find(item => item.to === location.pathname);
    const title = currentPage?.label || 'Sistema Motive';
    // No computador o título fica no começo da página e rola com ela, exceto nas telas que trazem o próprio topo.
    const showHeading = !mobile && currentPage && !currentPage.ownHeader;
    const notifications = isAuthenticated && user?.id && <TaskNotifications key={user.id} userId={user.id} suppressPrompts={suppressTaskPrompts} />;

    return (
        <div id="app-structure" className="h-dvh w-full min-w-0 overflow-hidden bg-background">
            <main inert={mobileMenuOpen} className="flex h-full min-w-0 flex-col overflow-hidden">
                {mobile ? (
                    <header className="mobile-bar">
                        <Link to="/" aria-label="Motive, página inicial" className="shrink-0"><img src={logoSymbol} alt="" className="h-5 w-auto" /></Link>
                        <h1 id="page-title" className="app-page-title min-w-0 flex-1 truncate text-lg">{title}</h1>
                        {notifications}
                    </header>
                ) : (
                    <TopNav items={navItems} user={user} onLogout={logout}>{notifications}</TopNav>
                )}

                <div className="workspace-canvas no-scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain">
                    {showHeading ? (
                        <div className="mx-auto flex max-w-[1600px] flex-wrap items-baseline gap-x-4 gap-y-1 px-7 pb-2 pt-6 compact:px-4 compact:pt-4">
                            <h1 id="page-title" className="app-page-title text-[1.625rem] leading-8">{title}</h1>
                            <p className="app-page-description text-sm">{currentPage.description}</p>
                        </div>
                    ) : !mobile && <h1 id="page-title" className="sr-only">{title}</h1>}
                    <Suspense fallback={<LoadingAnimation message="Carregando página..." />}>
                        <NoteSyncStatus />
                        <Outlet />
                    </Suspense>
                </div>

                {mobile && <MobileTabBar items={navItems} menuOpen={mobileMenuOpen} onOpenMenu={() => setMenuOpenAt(location.key)} />}
            </main>

            {mobileMenuOpen && <MobileMenu items={navItems} user={user} onLogout={logout} onClose={() => setMenuOpenAt(null)} />}
            {showReleaseModal && <ReleaseAnnouncementModal items={releases.items} busy={releases.busy} error={releases.error} onConfirm={releases.acknowledge} onClose={closeRelease} onDefer={releases.dismiss} />}
            {/* Modal de Troca de Senha Obrigatória */}
            {showPasswordModal && user && (
                <ChangePasswordModal
                    user={user}
                    // Recarrega os dados do usuário para atualizar o estado.
                    onSuccess={checkAuth}
                />
            )}
        </div>
    );
};

export default AppLayout;
