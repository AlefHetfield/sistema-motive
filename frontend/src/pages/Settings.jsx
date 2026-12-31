import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { User, Mail, Lock, Eye, EyeOff, Send, Download, CalendarDays, ExternalLink, Sun, Moon, Monitor, Rows2, Rows4 } from 'lucide-react';
import { toast } from 'sonner';
import ModernInput from '../components/ModernInput';
import LoadingSpinner from '../components/LoadingSpinner';
import { downloadPropertiesBackup, fetchCalendarStatus } from '../services/api';

import { API_BASE_URL } from '../config/api';
import { useTheme } from '../context/ThemeContext';
import { useInterfaceSize } from '../utils/interfaceSize';
import Band, { BandTabs } from '../components/ui/Band';
import Button from '../components/ui/Button';
import FormSection from '../components/ui/FormSection';
import { controlClass, formLabelClass, optionClass } from '../components/ui/styles';

const UserManagement = lazy(() => import('./UserManagement'));

function ChoiceCards({ label, name, choices, value, onChange }) {
    return <div role="radiogroup" aria-label={label} className="grid gap-3 sm:grid-cols-3">
            {choices.map(choice => {
                const Icon = choice.icon;
                const selected = value === choice.value;
                return <label key={choice.value} className={`flex cursor-pointer flex-col gap-3 p-4 focus-within:ring-2 focus-within:ring-primary/30 ${optionClass(selected)}`}>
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
    return <>
        <FormSection wide columns={1} title="Aparência" description="Escolha como prefere visualizar o sistema. A preferência fica salva neste navegador.">
            <div className="max-w-3xl">
                <ChoiceCards label="Tema de aparência" name="appearance-theme" choices={choices} value={theme} onChange={setTheme} />
                {theme === 'system' && <p role="status" className="mt-3 text-xs text-slate-500">O dispositivo está usando o tema {resolvedTheme === 'dark' ? 'escuro' : 'claro'}.</p>}
            </div>
        </FormSection>
        <FormSection wide columns={1} title="Tamanho da interface" description="Vale só neste computador. No celular o tamanho não muda." className="max-lg:hidden">
            <div className="max-w-3xl">
                <ChoiceCards label="Tamanho da interface" name="interface-size" choices={sizes} value={size} onChange={setSize} />
                {size === 'auto' && <p role="status" className="mt-3 text-xs text-slate-500">Nesta tela, o sistema está usando o tamanho {compact ? 'compacto' : 'confortável'}.</p>}
            </div>
        </FormSection>
    </>;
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
        toast[type](message, { duration: 4000 });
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
        { value: 'profile', label: 'Perfil' },
        { value: 'appearance', label: 'Aparência' },
        { value: 'security', label: 'Segurança' },
        ...(user?.role === 'ADM' ? [
            { value: 'users', label: 'Usuários' },
            { value: 'integrations', label: 'Integrações' },
            { value: 'reports', label: 'Relatórios' },
        ] : []),
    ];

    return (
        <>
            <Band tabs={<BandTabs label="Configurações" tabs={tabs} value={activeTab} onChange={setActiveTab} />} />
            <div className="mx-auto max-w-[1600px] px-3 pb-6 pt-3 lg:px-7 lg:pb-7 lg:pt-4 compact:px-4 compact:pt-3">
            <div className="overflow-hidden rounded-xl bg-white">
                {activeTab === 'appearance' && <AppearanceSettings />}
                {activeTab === 'users' && user?.role === 'ADM' && (
                    <Suspense fallback={<div className="flex items-center justify-center gap-3 py-8" role="status"><LoadingSpinner />Carregando usuários...</div>}>
                        <UserManagement embedded />
                    </Suspense>
                )}
                {activeTab === 'profile' && (
                    <FormSection
                        wide
                        columns={1}
                        title="Informações do Perfil"
                        description={`Você está logado como ${user?.role === 'ADM' ? 'Administrador' : user?.role === 'ASSISTENTE' ? 'Assistente' : 'Corretor'}. ${user?.role === 'ADM'
                            ? 'Você tem acesso total ao sistema.'
                            : user?.role === 'ASSISTENTE'
                                ? 'Você tem acesso às funcionalidades de assistente.'
                                : 'Você tem acesso às funcionalidades de corretor.'}`}
                    >
                        <form onSubmit={handleProfileUpdate} className="max-w-xl space-y-4">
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

                            <Button type="submit" loading={isLoading} loadingLabel="Salvando...">Salvar Alterações</Button>
                        </form>
                    </FormSection>
                )}

                {activeTab === 'security' && (
                    <FormSection wide columns={1} title="Alterar Senha" description="Use no mínimo 6 caracteres.">
                        <form onSubmit={handlePasswordChange} className="max-w-xl space-y-4">
                            <div>
                                <label htmlFor="settings-new-password" className={formLabelClass}>Nova Senha</label>
                                <div className="relative">
                                    <Lock size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                                    <input
                                        id="settings-new-password"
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
                                        aria-label={showPasswords.new ? 'Ocultar senha' : 'Mostrar senha'}
                                        onClick={() => setShowPasswords({ ...showPasswords, new: !showPasswords.new })}
                                        className="absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-2.5 text-slate-500 transition-colors hover:text-slate-800"
                                    >
                                        {showPasswords.new ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label htmlFor="settings-confirm-password" className={formLabelClass}>Confirmar Nova Senha</label>
                                <div className="relative">
                                    <Lock size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                                    <input
                                        id="settings-confirm-password"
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
                                        aria-label={showPasswords.confirm ? 'Ocultar senha' : 'Mostrar senha'}
                                        onClick={() => setShowPasswords({ ...showPasswords, confirm: !showPasswords.confirm })}
                                        className="absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-2.5 text-slate-500 transition-colors hover:text-slate-800"
                                    >
                                        {showPasswords.confirm ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>
                            <Button type="submit" loading={isLoading} loadingLabel="Alterando...">Alterar Senha</Button>
                        </form>
                    </FormSection>
                )}

                {activeTab === 'reports' && (
                    <>
                        <FormSection wide columns={1} title="Relatórios Automáticos Configurados" description="Enviados por email, sem precisar pedir.">
                            <ul className="space-y-1 text-sm leading-6 text-slate-700">
                                <li>Relatório Mensal: Todo dia 1 às 09:00</li>
                                <li>Relatório Semanal: Todas as segundas às 09:05</li>
                            </ul>
                        </FormSection>
                        <FormSection wide columns={1} title="Enviar Relatório Manualmente" description="Envie um relatório semanal imediatamente com os dados atuais do sistema. O relatório será enviado por email com um arquivo Excel anexado.">
                            <div className="space-y-4">
                                <Button onClick={handleSendBackup} loading={sendingBackup} loadingLabel="Enviando relatório..."><Send size={18} aria-hidden="true" />Enviar Relatório Agora</Button>
                                <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-slate-600">
                                    <li>O relatório inclui todos os clientes ativos dos últimos 7 dias</li>
                                    <li>Formato: Excel (.xlsx) com métricas detalhadas</li>
                                    <li>Destinatários configurados nas variáveis de ambiente</li>
                                    <li>O envio pode levar alguns segundos para processar</li>
                                </ul>
                            </div>
                        </FormSection>
                        <FormSection wide columns={1} title="Backup do Mapa de Imóveis" description="Baixe uma cópia completa dos imóveis cadastrados em um arquivo JSON para guardar com segurança.">
                            <div><Button variant="secondary" onClick={handleMapBackup} loading={downloadingMapBackup} loadingLabel="Preparando backup..."><Download size={18} aria-hidden="true" />Baixar backup dos imóveis</Button></div>
                        </FormSection>
                    </>
                )}

                {activeTab === 'integrations' && (
                    <FormSection wide columns={1} title="Google Agenda" description="Agenda compartilhada para visitas e compromissos da equipe.">
                        <div className="max-w-3xl">
                            <p role="status" className={`inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-xs font-semibold ${calendarStatus === null ? 'bg-slate-100 text-slate-600' : calendarStatus.configured ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{calendarStatus === null ? 'Verificando...' : calendarStatus.configured ? 'Configurada' : 'Configuração pendente'}</p>
                            <h3 className="mt-5 text-sm font-semibold text-slate-900">Como concluir a conexão</h3>
                            <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700 marker:font-semibold marker:text-primary">
                                <li>Ative a Google Calendar API no mesmo projeto da conta de serviço.</li>
                                <li>No Google Agenda, compartilhe a agenda “Motive Imóveis” com o e-mail da conta de serviço e permita alterar eventos.</li>
                                <li>Copie o ID em “Integrar agenda” e salve como <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">GOOGLE_CALENDAR_ID</code> nas variáveis do servidor.</li>
                                <li>Faça um novo deploy do servidor.</li>
                            </ol>
                            <div className="mt-5 flex flex-wrap gap-2">
                                <Link to="/agenda" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"><CalendarDays className="h-4 w-4" aria-hidden="true" />Abrir agenda</Link>
                                <a href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50">Abrir Google Cloud <ExternalLink className="h-4 w-4" aria-hidden="true" /></a>
                            </div>
                        </div>
                    </FormSection>
                )}
            </div>
            </div>
        </>
    );
};

export default Settings;
