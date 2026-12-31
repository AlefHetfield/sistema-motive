import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { User, UserCog, Mail, Lock, Shield, Eye, EyeOff, CheckCircle, AlertCircle, FileText, Send, Download, DatabaseBackup, CalendarDays, ExternalLink } from 'lucide-react';
import ModernInput from '../components/ModernInput';
import LoadingSpinner from '../components/LoadingSpinner';
import { downloadPropertiesBackup, fetchCalendarStatus } from '../services/api';

import { API_BASE_URL } from '../config/api';
import { useTheme } from '../context/ThemeContext';
import { Palette, Sun, Moon, Monitor, Rows2, Rows4 } from 'lucide-react';
import { useInterfaceSize } from '../utils/interfaceSize';
import { controlClass } from '../components/ui/styles';

const UserManagement = lazy(() => import('./UserManagement'));

function ChoiceCards({ label, name, choices, value, onChange }) {
    return <div role="radiogroup" aria-label={label} className="mt-5 grid gap-3 sm:grid-cols-3">
            {choices.map(choice => {
                const Icon = choice.icon;
                const selected = value === choice.value;
                return <label key={choice.value} className={`flex cursor-pointer flex-col gap-3 rounded-xl border p-4 transition hover:border-primary/40 ${selected ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : 'border-slate-200 bg-white'}`}>
                    <span className="flex items-center justify-between"><Icon size={22} aria-hidden="true" className={selected ? 'text-primary' : 'text-slate-500'} /><input type="radio" name={name} aria-label={choice.label} value={choice.value} checked={selected} onChange={() => onChange(choice.value)} className="h-4 w-4 accent-primary" /></span>
                    <span><span className="block text-sm font-semibold text-slate-800">{choice.label}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{choice.description}</span></span>
                </label>;
            })}
        </div>;
}

function AppearanceSettings() {
    const { theme, resolvedTheme, setTheme } = useTheme();
    const { size, compact, setSize } = useInterfaceSize();
    const sizes = [
        { value: 'compact', label: 'Compacto', description: 'Letras e botões menores: cabe mais na tela.', icon: Rows4 },
        { value: 'comfortable', label: 'Confortável', description: 'Tamanho normal, com mais espaço.', icon: Rows2 },
        { value: 'auto', label: 'Automático', description: 'Compacto em telas pequenas, normal nas grandes.', icon: Monitor },
    ];
    const choices = [
        { value: 'light', label: 'Claro', description: 'Fundos claros e contraste suave.', icon: Sun },
        { value: 'dark', label: 'Escuro', description: 'Fundos escuros para trabalhar com menos luminosidade.', icon: Moon },
        { value: 'system', label: 'Automático', description: 'Acompanha o tema definido no dispositivo.', icon: Monitor },
    ];
    return <section className="max-w-3xl">
        <h2 className="text-lg font-semibold text-gray-900">Aparência</h2>
        <p className="mt-1 text-sm leading-6 text-gray-500">Escolha como prefere visualizar o sistema. A preferência fica salva neste navegador.</p>
        <ChoiceCards label="Tema de aparência" name="appearance-theme" choices={choices} value={theme} onChange={setTheme} />
        {theme === 'system' && <p role="status" className="mt-4 text-xs text-gray-500">O dispositivo está usando o tema {resolvedTheme === 'dark' ? 'escuro' : 'claro'}.</p>}
        <div className="mt-8 hidden border-t border-slate-200 pt-6 lg:block">
            <h2 className="text-lg font-semibold text-gray-900">Tamanho da interface</h2>
            <p className="mt-1 text-sm leading-6 text-gray-500">Vale só neste computador. No celular o tamanho não muda.</p>
            <ChoiceCards label="Tamanho da interface" name="interface-size" choices={sizes} value={size} onChange={setSize} />
            {size === 'auto' && <p role="status" className="mt-4 text-xs text-gray-500">Nesta tela, o sistema está usando o tamanho {compact ? 'compacto' : 'confortável'}.</p>}
        </div>
    </section>;
}

const Settings = () => {
    const { user } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    const requestedTab = searchParams.get('tab');
    const allowedTabs = user?.role === 'ADM'
        ? ['profile', 'appearance', 'security', 'users', 'integrations', 'reports']
        : ['profile', 'appearance', 'security'];
    const activeTab = allowedTabs.includes(requestedTab) ? requestedTab : 'profile';
    const setActiveTab = (tab) => {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            next.set('tab', tab);
            return next;
        });
    };
    const [notification, setNotification] = useState(null);
    const [isLoading, setIsLoading] = useState(false);

    // Perfil
    const [profileData, setProfileData] = useState({
        nome: user?.nome || '',
        email: user?.email || '',
    });

    // Senha
    const [passwordData, setPasswordData] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    });
    const [showPasswords, setShowPasswords] = useState({
        current: false,
        new: false,
        confirm: false,
    });

    // Backup
    const [sendingBackup, setSendingBackup] = useState(false);
    const [downloadingMapBackup, setDownloadingMapBackup] = useState(false);
    const [calendarStatus, setCalendarStatus] = useState(null);

    useEffect(() => {
        if (activeTab !== 'integrations' || calendarStatus) return;
        fetchCalendarStatus()
            .then(setCalendarStatus)
            .catch(() => setCalendarStatus({ configured: false }));
    }, [activeTab, calendarStatus]);

    const showNotification = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 4000);
    };

    const handleProfileUpdate = async (e) => {
        e.preventDefault();
        setIsLoading(true);

        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/profile`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(profileData),
            });

            if (response.ok) {
                showNotification('Perfil atualizado com sucesso!', 'success');
                // Recarrega a página para atualizar o contexto
                setTimeout(() => window.location.reload(), 1500);
            } else {
                const error = await response.json();
                showNotification(error.error || 'Erro ao atualizar perfil', 'error');
            }
        } catch (error) {
            console.error('Erro ao atualizar perfil:', error);
            showNotification('Erro ao conectar com o servidor', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSendBackup = async () => {
        setSendingBackup(true);
        try {
            const response = await fetch(`${API_BASE_URL}/api/reports/weekly/run`, {
                method: 'GET',
                credentials: 'include',
            });

            if (response.ok) {
                showNotification('Relatório enviado com sucesso!', 'success');
            } else {
                const error = await response.json();
                showNotification(error.error || 'Erro ao enviar relatório', 'error');
            }
        } catch (error) {
            console.error('Erro ao enviar backup:', error);
            showNotification('Erro ao conectar com o servidor', 'error');
        } finally {
            setSendingBackup(false);
        }
    };

    const handleMapBackup = async () => {
        if (downloadingMapBackup) return;
        setDownloadingMapBackup(true);
        try {
            const backup = await downloadPropertiesBackup();
            const url = URL.createObjectURL(backup.blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = backup.fileName;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showNotification(`Backup de ${backup.count} imóvel(is) baixado.`, 'success');
        } catch (error) {
            showNotification(error.message || 'Erro ao baixar o backup dos imóveis', 'error');
        } finally {
            setDownloadingMapBackup(false);
        }
    };

    const handlePasswordChange = async (e) => {
        e.preventDefault();

        if (passwordData.newPassword !== passwordData.confirmPassword) {
            showNotification('As senhas não conferem', 'error');
            return;
        }

        if (passwordData.newPassword.length < 6) {
            showNotification('A nova senha deve ter no mínimo 6 caracteres', 'error');
            return;
        }

        setIsLoading(true);

        try {
            // Usa rota dedicada que não exige ADM
            const response = await fetch(`${API_BASE_URL}/api/auth/change-password`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ password: passwordData.newPassword }),
            });

            if (response.ok) {
                showNotification('Senha alterada com sucesso!', 'success');
                setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
            } else {
                const error = await response.json();
                showNotification(error.error || 'Erro ao alterar senha', 'error');
            }
        } catch (error) {
            console.error('Erro ao alterar senha:', error);
            showNotification('Erro ao conectar com o servidor', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const tabs = [
        { id: 'profile', label: 'Perfil', icon: User },
        { id: 'appearance', label: 'Aparência', icon: Palette },
        { id: 'security', label: 'Segurança', icon: Lock },
        ...(user?.role === 'ADM' ? [{ id: 'users', label: 'Usuários', icon: UserCog }] : []),
        ...(user?.role === 'ADM' ? [{ id: 'integrations', label: 'Integrações', icon: CalendarDays }] : []),
        ...(user?.role === 'ADM' ? [{ id: 'reports', label: 'Relatórios', icon: FileText }] : []),
    ];

    return (
        <div className="space-y-5 p-3 animate-fade-in sm:space-y-6 sm:p-6">
            {/* Notificação */}
            {notification && (
                <div
                    className={`fixed left-3 right-3 top-3 z-50 flex items-center gap-3 rounded-xl px-4 py-3 shadow-lg animate-fade-in sm:left-auto sm:right-4 sm:top-4 sm:max-w-md ${
                        notification.type === 'success'
                            ? 'bg-green-50 border border-green-200 text-green-700'
                            : 'bg-red-50 border border-red-200 text-red-700'
                    }`}
                >
                    {notification.type === 'success' ? (
                        <CheckCircle size={20} />
                    ) : (
                        <AlertCircle size={20} />
                    )}
                    <span className="font-medium">{notification.message}</span>
                </div>
            )}

            {/* Tabs (título e descrição já aparecem na barra superior) */}
            <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-gray-200 sm:gap-2">
                {tabs.map((tab) => {
                    const Icon = tab.icon;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            aria-pressed={activeTab === tab.id}
                            className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-all duration-200 sm:px-4 sm:text-base ${
                                activeTab === tab.id
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-gray-500 hover:text-gray-700'
                            }`}
                        >
                            <Icon size={18} />
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* Conteúdo */}
            <div className="app-card rounded-2xl border bg-white p-4 sm:p-6">
                {activeTab === 'appearance' && <AppearanceSettings />}
                {activeTab === 'users' && user?.role === 'ADM' && (
                    <Suspense fallback={<div className="flex items-center justify-center gap-3 py-8" role="status"><LoadingSpinner />Carregando usuários...</div>}>
                        <UserManagement embedded />
                    </Suspense>
                )}
                {activeTab === 'profile' && (
                    <div className="max-w-2xl">
                        <h2 className="text-lg font-semibold text-gray-900 mb-4">Informações do Perfil</h2>
                        
                        {/* Info Card */}
                        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-xl flex items-start gap-3">
                            <Shield className="text-blue-600 flex-shrink-0 mt-0.5" size={20} />
                            <div>
                                <p className="text-sm font-medium text-blue-900">
                                    Você está logado como {user?.role === 'ADM' ? 'Administrador' : user?.role === 'ASSISTENTE' ? 'Assistente' : 'Corretor'}
                                </p>
                                <p className="text-xs text-blue-700 mt-1">
                                    {user?.role === 'ADM' 
                                        ? 'Você tem acesso total ao sistema'
                                        : user?.role === 'ASSISTENTE'
                                        ? 'Você tem acesso às funcionalidades de assistente'
                                        : 'Você tem acesso às funcionalidades de corretor'}
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleProfileUpdate} className="space-y-4">
                            <ModernInput
                                label="Nome Completo"
                                value={profileData.nome}
                                onChange={(e) => setProfileData({ ...profileData, nome: e.target.value })}
                                placeholder="Seu nome completo"
                                icon={User}
                                required
                            />

                            <ModernInput
                                label="Email"
                                type="email"
                                value={profileData.email}
                                onChange={(e) => setProfileData({ ...profileData, email: e.target.value })}
                                placeholder="seu@email.com"
                                icon={Mail}
                                required
                            />

                            <div className="flex justify-end pt-4">
                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className="px-6 py-2.5 bg-gradient-to-r from-primary to-secondary text-white
                                             font-medium rounded-xl hover:shadow-lg disabled:opacity-60 
                                             disabled:cursor-not-allowed transition-all duration-200 flex items-center gap-2"
                                >
                                    {isLoading ? (
                                        <>
                                            <LoadingSpinner size={18} />
                                            Salvando...
                                        </>
                                    ) : (
                                        'Salvar Alterações'
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {activeTab === 'security' && (
                    <div className="max-w-2xl">
                        <h2 className="text-lg font-semibold text-gray-900 mb-4">Alterar Senha</h2>
                        
                        <form onSubmit={handlePasswordChange} className="space-y-4">
                            {/* Nova Senha */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Nova Senha
                                </label>
                                <div className="relative">
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                                        <Lock size={18} />
                                    </div>
                                    <input
                                        type={showPasswords.new ? 'text' : 'password'}
                                        value={passwordData.newPassword}
                                        onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                                        required
                                        minLength={6}
                                        className={`${controlClass} pl-10 pr-12`}
                                        placeholder="Mínimo 6 caracteres"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPasswords({ ...showPasswords, new: !showPasswords.new })}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                                    >
                                        {showPasswords.new ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>

                            {/* Confirmar Senha */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Confirmar Nova Senha
                                </label>
                                <div className="relative">
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                                        <Lock size={18} />
                                    </div>
                                    <input
                                        type={showPasswords.confirm ? 'text' : 'password'}
                                        value={passwordData.confirmPassword}
                                        onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                                        required
                                        minLength={6}
                                        className={`${controlClass} pl-10 pr-12`}
                                        placeholder="Digite novamente a senha"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPasswords({ ...showPasswords, confirm: !showPasswords.confirm })}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                                    >
                                        {showPasswords.confirm ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>

                            <div className="flex justify-end pt-4">
                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className="px-6 py-2.5 bg-gradient-to-r from-primary to-secondary text-white
                                             font-medium rounded-xl hover:shadow-lg disabled:opacity-60 
                                             disabled:cursor-not-allowed transition-all duration-200 flex items-center gap-2"
                                >
                                    {isLoading ? (
                                        <>
                                            <LoadingSpinner size={18} />
                                            Alterando...
                                        </>
                                    ) : (
                                        'Alterar Senha'
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {activeTab === 'reports' && (
                    <div className="max-w-2xl">
                        <h2 className="text-lg font-semibold text-gray-900 mb-4">Relatórios e Backup</h2>
                        
                        {/* Info sobre backup automático */}
                        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-xl flex items-start gap-3">
                            <Shield className="text-blue-600 flex-shrink-0 mt-0.5" size={20} />
                            <div>
                                <p className="text-sm font-medium text-blue-900">
                                    Relatórios Automáticos Configurados
                                </p>
                                <p className="text-xs text-blue-700 mt-1">
                                    • Relatório Mensal: Todo dia 1 às 09:00<br />
                                    • Relatório Semanal: Todas as segundas às 09:05
                                </p>
                            </div>
                        </div>

                        {/* Seção de envio manual */}
                        <div className="space-y-4">
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-6">
                                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                                        <DatabaseBackup size={24} />
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="text-lg font-semibold text-gray-900">Backup do Mapa de Imóveis</h3>
                                        <p className="mb-4 mt-1 text-sm leading-6 text-gray-600">
                                            Baixe uma cópia completa dos imóveis cadastrados em um arquivo JSON para guardar com segurança.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={handleMapBackup}
                                            disabled={downloadingMapBackup}
                                            className="flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                                        >
                                            {downloadingMapBackup ? <LoadingSpinner size={18} /> : <Download size={18} />}
                                            {downloadingMapBackup ? 'Preparando backup...' : 'Baixar backup dos imóveis'}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="p-6 bg-gradient-to-br from-primary/5 to-secondary/5 rounded-xl border border-primary/20">
                                <div className="flex items-start gap-4">
                                    <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center flex-shrink-0">
                                        <Send className="text-primary" size={24} />
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="text-lg font-semibold text-gray-900 mb-2">
                                            Enviar Relatório Manualmente
                                        </h3>
                                        <p className="text-sm text-gray-600 mb-4">
                                            Envie um relatório semanal imediatamente com os dados atuais do sistema.
                                            O relatório será enviado por email com um arquivo Excel anexado.
                                        </p>
                                        <button
                                            onClick={handleSendBackup}
                                            disabled={sendingBackup}
                                            className="px-6 py-2.5 bg-gradient-to-r from-primary to-secondary text-white
                                                     font-medium rounded-xl hover:shadow-lg disabled:opacity-60 
                                                     disabled:cursor-not-allowed transition-all duration-200 flex items-center gap-2"
                                        >
                                            {sendingBackup ? (
                                                <>
                                                    <LoadingSpinner size={18} />
                                                    Enviando relatório...
                                                </>
                                            ) : (
                                                <>
                                                    <Send size={18} />
                                                    Enviar Relatório Agora
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Info adicional */}
                            <div className="p-4 bg-gray-50 rounded-xl">
                                <h4 className="text-sm font-semibold text-gray-900 mb-2">ℹ️ Informações sobre o Relatório</h4>
                                <ul className="text-xs text-gray-600 space-y-1">
                                    <li>• O relatório inclui todos os clientes ativos dos últimos 7 dias</li>
                                    <li>• Formato: Excel (.xlsx) com métricas detalhadas</li>
                                    <li>• Destinatários configurados nas variáveis de ambiente</li>
                                    <li>• O envio pode levar alguns segundos para processar</li>
                                </ul>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'integrations' && (
                    <div className="max-w-3xl">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                            <div><h2 className="text-lg font-semibold text-gray-900">Google Agenda</h2><p className="mt-1 text-sm leading-6 text-gray-500">Agenda compartilhada para visitas e compromissos da equipe.</p></div>
                            <span className={`inline-flex w-fit items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ${calendarStatus?.configured ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}><span className={`h-2 w-2 rounded-full ${calendarStatus?.configured ? 'bg-emerald-500' : 'bg-amber-500'}`} />{calendarStatus === null ? 'Verificando...' : calendarStatus.configured ? 'Configurada' : 'Configuração pendente'}</span>
                        </div>
                        <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
                            <h3 className="font-bold text-slate-900">Como concluir a conexão</h3>
                            <ol className="mt-3 space-y-3 text-sm leading-6 text-slate-600">
                                <li><strong className="text-primary">1.</strong> Ative a Google Calendar API no mesmo projeto da conta de serviço.</li>
                                <li><strong className="text-primary">2.</strong> No Google Agenda, compartilhe a agenda “Motive Imóveis” com o e-mail da conta de serviço e permita alterar eventos.</li>
                                <li><strong className="text-primary">3.</strong> Copie o ID em “Integrar agenda” e salve como <code className="rounded bg-white px-1.5 py-0.5 font-bold text-slate-800">GOOGLE_CALENDAR_ID</code> nas variáveis do servidor.</li>
                                <li><strong className="text-primary">4.</strong> Faça um novo deploy do servidor.</li>
                            </ol>
                        </div>
                        <div className="mt-5 flex flex-wrap gap-2"><Link to="/agenda" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white hover:bg-primary-hover"><CalendarDays className="h-4 w-4" />Abrir agenda</Link><a href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50">Abrir Google Cloud <ExternalLink className="h-4 w-4" /></a></div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Settings;
