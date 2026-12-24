import { useState, useEffect, useRef } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import useMobileLayout from '../hooks/useMobileLayout';
import { Outlet, Link, useLocation } from 'react-router-dom';
import NoteSyncStatus from './notes/NoteSyncStatus';
import { NOTES_ENABLED, SIMULATOR_BRADESCO_ENABLED } from '../config/features';
import { useAuth } from '../context/AuthContext';
import { LogOut, LayoutDashboard, Users, FileText, FileSignature, Receipt, CalendarDays, Landmark, MapPinned, ListTodo, StickyNote, FileSearch, ImagePlus, WandSparkles, Pin, PinOff, Settings as SettingsIcon } from 'lucide-react';
import logoLight from '../assets/logo-light.png';
import logoSymbol from '../assets/logo-symbol.png';
import ChangePasswordModal from './ChangePasswordModal';
import TaskNotifications from './TaskNotifications';
import ReleaseAnnouncementModal from './releases/ReleaseAnnouncementModal';
import useReleaseAnnouncements from '../hooks/useReleaseAnnouncements';
import { Suspense } from 'react';
import LoadingAnimation from './LoadingAnimation';
import { useTheme } from '../context/ThemeContext';
import { Sun, Moon, Monitor, Check, Rows2, Rows4 } from 'lucide-react';
import { useInterfaceSize } from '../utils/interfaceSize';

function ThemeMenu() {
    const { theme, setTheme } = useTheme();
    const { size, setSize } = useInterfaceSize();
    const menuRef = useRef(null);
    const triggerRef = useRef(null);
    const choices = [
        { value: 'light', label: 'Claro', icon: Sun },
        { value: 'dark', label: 'Escuro', icon: Moon },
        { value: 'system', label: 'Automático', icon: Monitor },
    ];
    const sizes = [
        { value: 'compact', label: 'Compacto', icon: Rows4 },
        { value: 'comfortable', label: 'Confortável', icon: Rows2 },
        { value: 'auto', label: 'Automático', icon: Monitor },
    ];
    const selected = choices.find(choice => choice.value === theme) || choices[2];
    const Icon = selected.icon;
    useEffect(() => {
        const outside = event => {
            if (!menuRef.current?.contains(event.target) && menuRef.current) menuRef.current.open = false;
        };
        const escape = event => {
            if (event.key === 'Escape' && menuRef.current?.open) {
                event.preventDefault();
                menuRef.current.open = false;
                triggerRef.current?.focus();
            }
        };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('keydown', escape);
        };
    }, []);
    return <details ref={menuRef} className="relative shrink-0">
        <summary ref={triggerRef} aria-label={`Aparência: ${selected.label}`} title={`Aparência: ${selected.label}`} className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-xl text-slate-500 outline-none transition hover:bg-slate-100 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/30 [&::-webkit-details-marker]:hidden"><Icon size={19} aria-hidden="true" /></summary>
        <div role="group" aria-label="Tema de aparência" className="absolute right-0 top-full z-[75] mt-2 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
            <p className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500">Aparência</p>
            {choices.map(choice => {
                const ChoiceIcon = choice.icon;
                return <button key={choice.value} type="button" aria-pressed={theme === choice.value} onClick={() => { setTheme(choice.value); menuRef.current.open = false; triggerRef.current?.focus(); }} className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-primary/30 ${theme === choice.value ? 'bg-primary/10 font-semibold text-primary' : 'text-slate-600 hover:bg-slate-50'}`}><ChoiceIcon size={16} aria-hidden="true" /><span className="flex-1">{choice.label}</span>{theme === choice.value && <Check size={15} aria-hidden="true" />}</button>;
            })}
            <div role="group" aria-label="Tamanho da interface" className="mt-1.5 hidden border-t border-slate-200 pt-1.5 lg:block">
                <p className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500">Tamanho da interface</p>
                {sizes.map(choice => {
                    const ChoiceIcon = choice.icon;
                    return <button key={choice.value} type="button" aria-pressed={size === choice.value} onClick={() => { setSize(choice.value); menuRef.current.open = false; triggerRef.current?.focus(); }} className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-primary/30 ${size === choice.value ? 'bg-primary/10 font-semibold text-primary' : 'text-slate-600 hover:bg-slate-50'}`}><ChoiceIcon size={16} aria-hidden="true" /><span className="flex-1">{choice.label}</span>{size === choice.value && <Check size={15} aria-hidden="true" />}</button>;
                })}
            </div>
        </div>
    </details>;
}

// Páginas do sistema. `label` é o título no topo da página; `menuLabel`, quando existe, é o nome curto no menu
// (o grupo já diz do que se trata). `roles` limita a página a alguns perfis; sem ele, todos veem.
// Configurações fica no rodapé do menu, junto de Sair (`footer`).
const NAV_ITEMS = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Operação', roles: ['ADM'] },
    { to: '/clients', label: 'Clientes', icon: Users, group: 'Operação', roles: ['ADM', 'ASSISTENTE'] },
    { to: '/tasks', label: 'Tarefas', icon: ListTodo, group: 'Operação' },
    { to: '/notes', label: 'Notas', icon: StickyNote, group: 'Operação' },
    { to: '/agenda', label: 'Agenda', icon: CalendarDays, group: 'Operação', roles: ['ADM', 'ASSISTENTE'] },
    { to: '/properties-map', label: 'Imóveis', icon: MapPinned, group: 'Operação' },
    { to: '/simulador', label: 'Simulador Habitacional', menuLabel: 'Simulador', icon: Landmark, group: 'Ferramentas comerciais' },
    { to: '/receipt-generator', label: 'Gerador de Recibos', menuLabel: 'Recibos', icon: Receipt, group: 'Ferramentas comerciais' },
    { to: '/contract-generator', label: 'Gerador de Contratos', menuLabel: 'Contratos', icon: FileSignature, group: 'Ferramentas comerciais' },
    { to: '/capa-post', label: 'Capa de Post', menuLabel: 'Capas de post', icon: ImagePlus, group: 'Ferramentas comerciais' },
    { to: '/editor-fotos', label: 'Editor de Fotos', menuLabel: 'Editor de fotos', icon: WandSparkles, group: 'Ferramentas comerciais' },
    { to: '/pdf-editor', label: 'Editor de PDF', icon: FileText, group: 'Documentos' },
    { to: '/matriculas', label: 'Buscador de Matrículas', menuLabel: 'Matrículas', icon: FileSearch, group: 'Documentos' },
    { to: '/settings', label: 'Configurações', icon: SettingsIcon, group: 'Conta', footer: true },
];

const pageDescriptions = {
    '/dashboard': 'Acompanhe os principais indicadores e atividades da operação.',
    '/clients': 'Visualize e gerencie o progresso dos financiamentos em tempo real.',
    '/engineerings': 'Controle os imóveis exclusivos, pedidos de engenharia e avaliações.',
    '/tasks': 'Organize tarefas, responsáveis e pendências dos clientes.',
    '/notes': 'Guarde ideias, organize anotações e compartilhe com sua equipe.',
    '/agenda': 'Organize visitas e compromissos sincronizados com o Google Agenda.',
    '/properties-map': 'Consulte os imóveis e acompanhe captações e engenharias.',
    '/simulador': SIMULATOR_BRADESCO_ENABLED
        ? 'Compare condições de financiamento e gere propostas para seus clientes.'
        : 'Simule financiamentos da CAIXA e gere propostas para seus clientes.',
    '/receipt-generator': 'Calcule valores e gere recibos de pró-labore em PDF.',
    '/contract-generator': 'Preencha, revise e gere contratos de compra e venda em Word.',
    '/editor-fotos': 'Clareie, corrija a cor e endireite as fotos do imóvel para o anúncio.',
    '/pdf-editor': 'Edite e prepare documentos em PDF para os seus processos.',
    '/matriculas': 'Encontre matrículas por rua, número, bairro, lote e quadra.',
    '/settings': 'Ajuste as preferências e configurações do sistema.',
};
// O corretor não acessa a captação: a descrição de Imóveis fala só do que ele vê.
const brokerPageDescriptions = {
    '/properties-map': 'Consulte os imóveis e acompanhe as engenharias.',
};

// Tom cinza das páginas sem cor de grupo (Configurações e páginas fora do menu).
const NEUTRAL_TONE = {
    dot: 'bg-slate-400',
    navIcon: 'bg-slate-400/10 text-slate-300 group-hover:bg-slate-400/20 group-hover:text-slate-200',
    headerIcon: 'bg-slate-100 text-slate-700 ring-slate-200',
    headerLabel: 'bg-slate-100 text-slate-700 ring-slate-200',
};

const GROUP_TONES = {
    'Operação': {
        dot: 'bg-sky-400',
        navIcon: 'bg-sky-400/10 text-sky-300 group-hover:bg-sky-400/20 group-hover:text-sky-200',
        headerIcon: 'bg-sky-50 text-sky-700 ring-sky-100',
        headerLabel: 'bg-sky-50 text-sky-700 ring-sky-100',
    },
    'Ferramentas comerciais': {
        dot: 'bg-emerald-400',
        navIcon: 'bg-emerald-400/10 text-emerald-300 group-hover:bg-emerald-400/20 group-hover:text-emerald-200',
        headerIcon: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
        headerLabel: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
    },
    Documentos: {
        dot: 'bg-violet-400',
        navIcon: 'bg-violet-400/10 text-violet-300 group-hover:bg-violet-400/20 group-hover:text-violet-200',
        headerIcon: 'bg-violet-50 text-violet-700 ring-violet-100',
        headerLabel: 'bg-violet-50 text-violet-700 ring-violet-100',
    },
    Conta: NEUTRAL_TONE,
};

const NavLink = ({ to, icon, label, expanded, onNavigate, tone }) => {
    const location = useLocation();
    const isActive = location.pathname === to;
    const IconComponent = icon;

    // A página aberta tem fundo azul, texto em negrito e barra dourada; o mouse em cima só clareia um pouco,
    // para os dois não se confundirem.
    return (
        <Link
            to={to}
            onClick={onNavigate}
            aria-current={isActive ? 'page' : undefined}
            className={`group relative flex items-center overflow-hidden rounded-xl py-1.5 transition-colors duration-200 ${expanded ? 'px-3' : 'px-1'} ${
                isActive
                    ? 'bg-primary text-white shadow-[0_8px_22px_rgba(49,91,120,0.24)]'
                    : 'text-gray-300 hover:bg-white/[0.06] hover:text-white'
            }`}
            title={!expanded ? label : ''}
        >
            {/* Indicador lateral para item ativo */}
            {isActive && (
                <div className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-accent" />
            )}

            {/* Ícone com animação */}
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors duration-200 ${expanded ? 'mr-3' : 'mx-auto'} ${isActive ? 'bg-white/15 text-white' : tone.navIcon}`}>
                <IconComponent className="h-[18px] w-[18px]" />
            </span>

            {/* Label - aparece apenas quando expandido */}
            <span
                className={`whitespace-nowrap text-sm transition-all duration-200 ${isActive ? 'font-semibold' : 'font-medium'} ${
                    expanded ? 'opacity-100 w-auto' : 'opacity-0 w-0 overflow-hidden'
                }`}
            >
                {label}
            </span>
            
        </Link>
    );
};

const AppLayout = () => {
    const { logout, user, checkAuth, isAuthenticated } = useAuth();
    const location = useLocation();
    const mobile = useMobileLayout();
    const releases = useReleaseAnnouncements(user?.id, !user?.mustChangePassword);
    const [mobileMenu, setMobileMenu] = useState(false);
    const sidebarRef = useRef(null);
    const menuButtonRef = useRef(null);
    const mobileOpen = mobile && mobileMenu === location.key;
    useEffect(() => {
        const media = window.matchMedia('(max-width: 1023px)');
        const close = () => setMobileMenu(false);
        media.addEventListener('change', close);
        return () => media.removeEventListener('change', close);
    }, []);
    useEffect(() => {
        if (!mobileOpen) return;
        const trigger = menuButtonRef.current;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        sidebarRef.current?.querySelector('button')?.focus();
        const keyboard = event => {
            if (event.key === 'Escape') { event.preventDefault(); setMobileMenu(false); }
            if (event.key === 'Tab') {
                const nodes = sidebarRef.current?.querySelectorAll('a[href], button:not([disabled])');
                if (!nodes?.length) return;
                const first = nodes[0], last = nodes[nodes.length - 1];
                if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
                else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
            }
        };
        document.addEventListener('keydown', keyboard);
        return () => { document.body.style.overflow = previousOverflow; document.removeEventListener('keydown', keyboard); trigger?.focus(); };
    }, [mobileOpen]);
    const [sidebarHovered, setSidebarHovered] = useState(false);
    // O menu só abre se o mouse ficar um instante sobre ele: passar pela borda a caminho de um botão não cobre a tela.
    const hoverTimer = useRef(null);
    const openSidebarSoon = () => {
        if (mobile) return;
        clearTimeout(hoverTimer.current);
        hoverTimer.current = setTimeout(() => setSidebarHovered(true), 200);
    };
    const closeSidebar = () => {
        clearTimeout(hoverTimer.current);
        setSidebarHovered(false);
    };
    useEffect(() => {
        const timer = hoverTimer;
        return () => clearTimeout(timer.current);
    }, []);
    // Em telas baixas nem todos os itens cabem: um degradê com uma seta mostra que há mais itens abaixo (ou acima).
    const navRef = useRef(null);
    const navContentRef = useRef(null);
    const [navOverflow, setNavOverflow] = useState({ above: false, below: false });
    useEffect(() => {
        const nav = navRef.current;
        if (!nav) return undefined;
        const update = () => {
            const above = nav.scrollTop > 4;
            const below = nav.scrollTop + nav.clientHeight < nav.scrollHeight - 4;
            setNavOverflow(current => (current.above === above && current.below === below ? current : { above, below }));
        };
        const observer = new ResizeObserver(update);
        observer.observe(nav);
        if (navContentRef.current) observer.observe(navContentRef.current);
        nav.addEventListener('scroll', update, { passive: true });
        return () => {
            observer.disconnect();
            nav.removeEventListener('scroll', update);
        };
    }, []);
    const scrollNavDown = () => navRef.current?.scrollBy({ top: navRef.current.clientHeight * 0.7, behavior: 'smooth' });
    const [sidebarPinned, setSidebarPinned] = useState(() => {
        try {
            return window.localStorage.getItem('motive-sidebar-pinned') === 'true';
        } catch {
            return false;
        }
    });
    const sidebarExpanded = mobile || sidebarPinned || sidebarHovered;
    // A página aberta fica sempre visível no menu, mesmo quando o item está abaixo da parte que cabe na tela
    // (ao trocar de página e ao abrir o menu, quando os títulos dos grupos empurram os itens para baixo).
    useEffect(() => {
        const nav = navRef.current;
        const active = nav?.querySelector('a[aria-current="page"]');
        if (!active) return;
        const box = nav.getBoundingClientRect();
        const item = active.getBoundingClientRect();
        if (item.bottom > box.bottom - 40) nav.scrollTop += item.bottom - box.bottom + 48;
        else if (item.top < box.top) nav.scrollTop -= box.top - item.top + 8;
    }, [location.pathname, sidebarExpanded]);
    const showPasswordModal = Boolean(user?.mustChangePassword);
    const showReleaseModal = !showPasswordModal && !mobileOpen && releases.items.length > 0;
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
    
    const handlePasswordChanged = async () => {
        // Recarrega os dados do usuário para atualizar o estado
        await checkAuth();
    };
    
    // Páginas que o perfil do usuário vê. Notas pode estar desligada (config/features.js).
    const navItems = NAV_ITEMS.filter(item => (!item.roles || item.roles.includes(user?.role)) && (NOTES_ENABLED || item.to !== '/notes'));

    const currentPage = navItems.find(item => item.to === location.pathname);
    const currentTone = GROUP_TONES[currentPage?.group] || NEUTRAL_TONE;
    const footerItems = navItems.filter(item => item.footer);
    const navGroups = navItems.filter(item => !item.footer).reduce((groups, item) => {
        const group = groups.find(entry => entry.label === item.group);
        if (group) group.items.push(item);
        else groups.push({ label: item.group, items: [item] });
        return groups;
    }, []);

    const toggleSidebarPinned = () => {
        setSidebarPinned(current => {
            const next = !current;
            try {
                window.localStorage.setItem('motive-sidebar-pinned', String(next));
            } catch {
                // O menu continua funcionando mesmo quando o navegador bloqueia o armazenamento local.
            }
            return next;
        });
    };

    return (
        <div id="app-structure" className="flex h-dvh w-full min-w-0 overflow-hidden bg-[#EEF2F4]">
            {mobile && <button type="button" tabIndex={-1} aria-hidden={!mobileOpen} aria-label="Fechar menu" onClick={() => setMobileMenu(false)} className={`fixed inset-0 z-[79] bg-slate-950/50 transition-opacity duration-200 motion-reduce:transition-none ${mobileOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'}`} />}
            {/* Sidebar (Menu Lateral) - Overlay com expansão ao hover */}
            <aside 
                id="sidebar" 
                ref={sidebarRef}
                inert={mobile && !mobileOpen}
                aria-label="Menu principal"
                role={mobileOpen ? 'dialog' : undefined}
                aria-modal={mobileOpen || undefined}
                className={`fixed flex flex-col overflow-hidden bg-secondary text-white ${
                    mobile ? `left-0 top-0 z-[80] h-dvh w-[min(20rem,85vw)] transform-gpu shadow-2xl [backface-visibility:hidden] will-change-transform transition-transform duration-300 ease-out motion-reduce:transition-none ${mobileOpen ? 'translate-x-0' : '-translate-x-[105%]'}` : `bottom-3 left-3 top-3 z-[80] rounded-[22px] border border-white/10 shadow-[0_20px_50px_rgba(15,30,43,0.22)] transition-[width] duration-200 ${sidebarExpanded ? 'w-[244px] compact:w-[234px]' : 'w-16'}`
                }`}
                onMouseEnter={openSidebarSoon}
                onMouseLeave={closeSidebar}
            >
                {/* Gradiente decorativo no topo */}
                <div className="pointer-events-none absolute left-0 right-0 top-0 h-40 bg-gradient-to-b from-primary/30 via-primary/10 to-transparent" />
                
                {/* Logo */}
                <div className={`relative z-10 flex h-16 shrink-0 items-center border-b border-white/10 px-3 ${sidebarExpanded ? 'justify-between' : 'justify-center'}`}>
                    {sidebarExpanded ? (
                        <>
                            <img src={logoLight} alt="Logo Motive" className="h-9 max-w-[164px] object-contain transition-all duration-200" />
                            <button type="button" onClick={mobile ? () => setMobileMenu(false) : toggleSidebarPinned} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${sidebarPinned && !mobile ? 'bg-primary text-white' : 'text-gray-400 hover:bg-white/10 hover:text-white'}`} title={mobile ? 'Fechar menu' : sidebarPinned ? 'Soltar menu lateral' : 'Manter menu aberto'} aria-label={mobile ? 'Fechar menu' : sidebarPinned ? 'Soltar menu lateral' : 'Manter menu aberto'}>
                                {mobile ? <X size={22} /> : sidebarPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                            </button>
                        </>
                    ) : (
                        <img src={logoSymbol} alt="Motive" className="h-[22px] w-auto max-w-none shrink-0" />
                    )}
                </div>
                
                {/* Navegação */}
                <div className="relative z-10 flex min-h-0 flex-1 flex-col">
                    <nav ref={navRef} className="no-scrollbar min-h-0 flex-1 overflow-y-auto p-2.5">
                        <div ref={navContentRef}>
                            {navGroups.map((group, groupIndex) => (
                                <section key={group.label} className={groupIndex === 0 ? '' : 'mt-3'}>
                                    {sidebarExpanded ? (
                                        <p className="mb-1.5 flex items-center gap-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] compact:tracking-[0.06em] text-slate-400"><span className={`h-1.5 w-1.5 rounded-full ${GROUP_TONES[group.label]?.dot || 'bg-slate-400'}`} />{group.label}</p>
                                    ) : groupIndex > 0 ? (
                                        <div className="mx-2 mb-2 border-t border-white/10" />
                                    ) : null}
                                    <div className="space-y-1">
                                        {group.items.map(item => (
                                            <NavLink
                                                key={item.to}
                                                to={item.to}
                                                icon={item.icon}
                                                label={item.menuLabel || item.label}
                                                expanded={sidebarExpanded}
                                                tone={GROUP_TONES[group.label] || NEUTRAL_TONE}
                                                onNavigate={() => setMobileMenu(false)}
                                            />
                                        ))}
                                    </div>
                                </section>
                            ))}
                        </div>
                    </nav>
                    <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-secondary to-transparent transition-opacity duration-200 ${navOverflow.above ? 'opacity-100' : 'opacity-0'}`} />
                    <div aria-hidden="true" className={`absolute inset-x-0 bottom-0 flex h-14 items-end justify-center bg-gradient-to-t from-secondary via-secondary/85 to-transparent pb-1.5 transition-opacity duration-200 ${navOverflow.below ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
                        <button type="button" tabIndex={-1} onClick={scrollNavDown} title="Mais itens" className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-slate-300 transition-colors hover:bg-white/20 hover:text-white">
                            <ChevronDown className="h-4 w-4" />
                        </button>
                    </div>
                </div>
                
                {/* Rodapé: Configurações e Sair, alinhados com os itens do menu */}
                <div className="relative z-10 space-y-1 border-t border-white/10 p-2.5">
                    {mobile && <div className="mb-2 px-3 text-sm"><p className="truncate font-semibold text-white">{user?.nome}</p><p className="break-all text-xs text-gray-400">{user?.email}</p></div>}
                    {footerItems.map(item => (
                        <NavLink
                            key={item.to}
                            to={item.to}
                            icon={item.icon}
                            label={item.menuLabel || item.label}
                            expanded={sidebarExpanded}
                            tone={NEUTRAL_TONE}
                            onNavigate={() => setMobileMenu(false)}
                        />
                    ))}
                    <button
                        id="sidebar-logout"
                        type="button"
                        onClick={logout}
                        className={`group flex w-full items-center rounded-xl py-1.5 text-gray-300 transition-colors duration-200 hover:bg-red-600/90 hover:text-white ${sidebarExpanded ? 'px-3' : 'px-1'}`}
                        title={!sidebarExpanded ? 'Sair' : ''}
                    >
                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center ${sidebarExpanded ? 'mr-3' : 'mx-auto'}`}>
                            <LogOut className="h-[18px] w-[18px] transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110" />
                        </span>
                        <span className={`whitespace-nowrap text-sm font-medium transition-all duration-200 ${sidebarExpanded ? 'w-auto opacity-100' : 'w-0 overflow-hidden opacity-0'}`}>
                            Sair
                        </span>
                    </button>
                </div>
                
                {/* Decoração de fundo */}
                <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-black/10 to-transparent pointer-events-none" />
            </aside>
            
            {/* Conteúdo Principal - Agora com padding-left para compensar a sidebar */}
            <main inert={mobileOpen} className={`flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-background transition-[padding] duration-200 ${mobile ? 'pl-0' : sidebarPinned ? 'pl-[268px] compact:pl-[256px]' : 'pl-[88px] compact:pl-[78px]'}`}>
                <header className="workspace-topbar relative z-[70] flex h-16 shrink-0 items-center justify-between gap-2 px-3 lg:h-[76px] lg:px-7 compact:h-[52px]">
                    {mobile && <button ref={menuButtonRef} type="button" onClick={() => setMobileMenu(location.key)} aria-label="Abrir menu" aria-expanded={mobileOpen} aria-controls="sidebar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-primary hover:bg-gray-100"><Menu size={23} /></button>}
                    <div className="flex min-w-0 items-center gap-3">
                        {currentPage?.icon && (
                            <div className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 lg:flex ${currentTone.headerIcon}`}>
                                <currentPage.icon className="h-5 w-5" />
                            </div>
                        )}
                        <div className="min-w-0">
                            <div className="flex min-w-0 items-center gap-2">
                                <h1 id="page-title" className="app-page-title truncate text-lg leading-tight lg:text-xl">
                                    {currentPage?.label || 'Sistema Motive'}
                                </h1>
                                {currentPage?.group && (
                                    <span className={`hidden shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.1em] ring-1 lg:inline-flex ${currentTone.headerLabel}`}>
                                        {currentPage.group}
                                    </span>
                                )}
                            </div>
                            <p className="mt-1 hidden truncate text-xs text-gray-500 lg:block compact:hidden">
                                {(user?.role === 'CORRETOR' && brokerPageDescriptions[location.pathname]) || pageDescriptions[location.pathname] || 'Ferramentas para a operação da Motive.'}
                            </p>
                        </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 lg:gap-3">
                        <ThemeMenu />
                        {isAuthenticated && user?.id && <TaskNotifications key={user.id} userId={user.id} suppressPrompts={suppressTaskPrompts} />}
                        <div className="hidden border-l border-[#DDE4E8] pl-4 text-right lg:block">
                            <p className="font-semibold text-sm text-gray-800">{user?.nome || 'Usuário'}</p>
                            <p className="text-xs text-gray-500">
                                {user?.email || ''} 
                                {user?.role && (
                                    <span className="ml-2 px-2 py-0.5 bg-primary/10 text-primary rounded-md text-[10px] font-medium">
                                        {user.role === 'ADM' ? 'Admin' : user.role === 'ASSISTENTE' ? 'Assistente' : 'Corretor'}
                                    </span>
                                )}
                            </p>
                        </div>
                        <div className="hidden h-9 w-9 items-center justify-center rounded-xl bg-secondary shadow-sm lg:flex">
                            <span className="text-sm font-bold text-white">
                                {user?.nome?.charAt(0)?.toUpperCase() || 'U'}
                            </span>
                        </div>
                    </div>
                </header>
                
                <div className="workspace-canvas no-scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain">
                    {/* O conteúdo da página será renderizado aqui */}
                        <Suspense fallback={<LoadingAnimation message="Carregando página..." />}>
                            <NoteSyncStatus />
                            <Outlet />
                        </Suspense>
                </div>
            </main>

            {showReleaseModal && <ReleaseAnnouncementModal items={releases.items} busy={releases.busy} error={releases.error} onConfirm={releases.acknowledge} onClose={closeRelease} onDefer={releases.dismiss} />}
            {/* Modal de Troca de Senha Obrigatória */}
            {showPasswordModal && user && (
                <ChangePasswordModal
                    user={user}
                    onSuccess={handlePasswordChanged}
                />
            )}
        </div>
    );
};

export default AppLayout;
