import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { Users, Plus, Edit2, Search, Trash2, Shield, ShieldOff } from 'lucide-react';
import { toast } from 'sonner';
import UserModal from '../components/UserModal';
import ConfirmModal from '../components/ConfirmModal';
import LoadingAnimation from '../components/LoadingAnimation';
import Button from '../components/ui/Button';
import { EmptyState } from '../components/ui/FeedbackState';
import { compactControlClass } from '../components/ui/styles';
import StatusBadge from '../components/ui/StatusBadge';

import { API_BASE_URL } from '../config/api';

const ROLE_FILTERS = [['ALL', 'Todos'], ['ADM', 'Admins'], ['CORRETOR', 'Corretores'], ['ASSISTENTE', 'Assistentes']];
const lastLogin = user => (user.lastLogin ? new Date(user.lastLogin).toLocaleDateString('pt-BR') : 'Nunca');

function UserInitial({ user }) {
    return <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-sm font-semibold text-primary">{user.nome?.charAt(0)?.toUpperCase() || '?'}</span>;
}

const UserManagement = ({ embedded = false }) => {
    const { user: currentUser, isAdmin } = useAuth();
    const [users, setUsers] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterRole, setFilterRole] = useState('ALL');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedUser, setSelectedUser] = useState(null);
    const [confirmModal, setConfirmModal] = useState({ isOpen: false, user: null, action: null });

    const admin = currentUser?.role === 'ADM';

    const showNotification = useCallback((message, type = 'success') => {
        toast[type](message, { duration: 4000 });
    }, []);

    // Recargas após salvar/ativar são silenciosas: sem isso a lista inteira some
    // e dá lugar à animação de carregamento a cada alteração.
    const fetchUsers = useCallback(async ({ silent = false } = {}) => {
        try {
            if (!silent) setIsLoading(true);
            const response = await fetch(`${API_BASE_URL}/api/users`, {
                credentials: 'include',
            });

            if (response.ok) {
                const data = await response.json();
                setUsers(data);
            } else {
                showNotification('Erro ao carregar usuários', 'error');
            }
        } catch (error) {
            console.error('Erro ao buscar usuários:', error);
            showNotification('Erro ao conectar com o servidor', 'error');
        } finally {
            setIsLoading(false);
        }
    }, [showNotification]);

    useEffect(() => {
        if (admin) fetchUsers();
    }, [admin, fetchUsers]);

    const handleCreateUser = () => {
        setSelectedUser(null);
        setIsModalOpen(true);
    };

    const handleEditUser = (user) => {
        setSelectedUser(user);
        setIsModalOpen(true);
    };

    const handleDeleteUser = (user) => {
        setConfirmModal({
            isOpen: true,
            user,
            action: 'delete',
            title: 'Deletar Usuário',
            message: `Tem certeza que deseja deletar o usuário "${user.nome}"? Esta ação não pode ser desfeita.`,
        });
    };

    const handleToggleActive = (user) => {
        setConfirmModal({
            isOpen: true,
            user,
            action: 'toggle',
            title: user.isActive ? 'Desativar Usuário' : 'Ativar Usuário',
            message: `Deseja ${user.isActive ? 'desativar' : 'ativar'} o usuário "${user.nome}"?`,
        });
    };

    const confirmAction = async () => {
        const { user, action } = confirmModal;

        try {
            if (action === 'delete') {
                await deleteUser(user.id);
            } else if (action === 'toggle') {
                await toggleUserActive(user.id, !user.isActive);
            }
        } finally {
            setConfirmModal({ isOpen: false, user: null, action: null });
        }
    };

    const deleteUser = async (userId) => {
        try {
            console.log('Tentando deletar usuário:', userId);
            const response = await fetch(`${API_BASE_URL}/api/users/${userId}`, {
                method: 'DELETE',
                credentials: 'include',
            });

            console.log('Resposta da exclusão:', response.status, response.ok);

            if (response.ok) {
                showNotification('Usuário deletado com sucesso', 'success');
                await fetchUsers({ silent: true });
            } else {
                let errorMessage = 'Erro ao deletar usuário';
                try {
                    const error = await response.json();
                    errorMessage = error.error || errorMessage;
                } catch (e) {
                    console.error('Erro ao parsear resposta:', e);
                }
                showNotification(errorMessage, 'error');
            }
        } catch (error) {
            console.error('Erro ao deletar usuário:', error);
            showNotification('Erro ao deletar usuário', 'error');
        }
    };

    const toggleUserActive = async (userId, isActive) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/users/${userId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ isActive }),
            });

            if (response.ok) {
                showNotification(
                    `Usuário ${isActive ? 'ativado' : 'desativado'} com sucesso`,
                    'success'
                );
                fetchUsers({ silent: true });
            } else {
                showNotification('Erro ao atualizar usuário', 'error');
            }
        } catch (error) {
            console.error('Erro ao atualizar usuário:', error);
            showNotification('Erro ao atualizar usuário', 'error');
        }
    };

    // O UserModal mostra o aviso de sucesso/erro e só fecha quando esta função
    // termina sem erro; por isso as falhas são lançadas em vez de engolidas.
    const handleSaveUser = async (userData) => {
        const url = selectedUser
            ? `${API_BASE_URL}/api/users/${selectedUser.id}`
            : `${API_BASE_URL}/api/users`;

        const method = selectedUser ? 'PUT' : 'POST';

        let response;
        try {
            response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(userData),
            });
        } catch {
            throw new Error('Não foi possível conectar com o servidor');
        }

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.error || 'Tente novamente');
        }

        fetchUsers({ silent: true });
    };

    const filteredUsers = users.filter((user) => {
        const matchesSearch = user.nome?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            user.email?.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesRole = filterRole === 'ALL' || user.role === filterRole;
        return matchesSearch && matchesRole;
    });

    const getRoleBadge = (role) => {
        const label = role === 'ADM' ? 'Administrador' : role === 'ASSISTENTE' ? 'Assistente' : 'Corretor';
        return <StatusBadge status={label} tone="gray" />;
    };

    const getStatusBadge = isActive => <StatusBadge status={isActive ? 'Ativo' : 'Inativo'} />;

    if (!isAdmin()) {
        return null;
    }

    if (isLoading) {
        return <LoadingAnimation fullScreen={!embedded} size={embedded ? 'md' : 'lg'} message="Carregando usuários..." />;
    }

    return (
        <div className={embedded ? '' : 'mx-auto max-w-[1600px] px-3 py-3 lg:px-7'}>
            <div className="flex flex-col items-start gap-3 px-4 pt-5 sm:flex-row sm:items-start sm:justify-between sm:px-6">
                <div>
                    {embedded ? (
                        <h2 className="text-lg font-semibold text-slate-900 font-wide">Gerenciamento de Usuários</h2>
                    ) : (
                        <h1 className="text-lg font-semibold text-slate-900 font-wide">Gerenciamento de Usuários</h1>
                    )}
                    <p className="mt-0.5 text-sm text-slate-500">Gerencie usuários e permissões do sistema</p>
                </div>
                <Button onClick={handleCreateUser} className="w-full sm:w-auto"><Plus size={18} aria-hidden="true" />Novo Usuário</Button>
            </div>

            {/* Filtros */}
            <div className="flex flex-col gap-3 px-4 py-4 sm:px-6 md:flex-row md:items-center">
                <label className="relative block min-w-0 flex-1 md:max-w-md">
                    <span className="sr-only">Buscar por nome ou email</span>
                    <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Buscar por nome ou email..." className={`${compactControlClass} pl-10`} />
                </label>
                <div role="group" aria-label="Filtrar por função" className="no-scrollbar flex gap-1 overflow-x-auto">
                    {ROLE_FILTERS.map(([role, label]) => (
                        <button
                            key={role}
                            type="button"
                            aria-pressed={filterRole === role}
                            onClick={() => setFilterRole(role)}
                            className={`min-h-10 shrink-0 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${filterRole === role ? 'bg-primary/10 font-semibold text-primary' : 'text-slate-600 hover:bg-slate-100'}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Lista de Usuários */}
            {filteredUsers.length === 0 ? (
                <EmptyState icon={Users} title="Nenhum usuário encontrado" description={searchTerm || filterRole !== 'ALL' ? 'Tente ajustar os filtros' : 'Comece criando um novo usuário'} />
            ) : (
                <>
                    <div className="divide-y divide-slate-100 border-t border-slate-100 lg:hidden" aria-label="Lista de usuários">
                        {filteredUsers.map((user) => {
                            const self = user.id === currentUser.id;
                            return (
                                <article key={user.id} className="px-4 py-4 sm:px-6">
                                    <div className="flex min-w-0 items-start gap-3">
                                        <UserInitial user={user} />
                                        <div className="min-w-0 flex-1">
                                            <h3 className="truncate text-sm font-semibold text-slate-900">{user.nome}</h3>
                                            <p className="break-all text-sm text-slate-500">{user.email}</p>
                                            <div className="mt-2 flex flex-wrap items-center gap-2">{getRoleBadge(user.role)}{getStatusBadge(user.isActive)}</div>
                                            <p className="mt-2 text-xs text-slate-500">Último login: {lastLogin(user)}</p>
                                        </div>
                                    </div>
                                    <div className="mt-3 grid grid-cols-3 gap-2 [&_svg]:shrink-0">
                                        <Button variant="secondary" className="gap-1.5 px-1 max-sm:text-[13px]" aria-label={user.isActive ? `Desativar ${user.nome}` : `Ativar ${user.nome}`} onClick={() => handleToggleActive(user)} disabled={self}>
                                            {user.isActive ? <ShieldOff size={16} aria-hidden="true" /> : <Shield size={16} aria-hidden="true" />}{user.isActive ? 'Desativar' : 'Ativar'}
                                        </Button>
                                        <Button variant="secondary" className="gap-1.5 px-1 max-sm:text-[13px]" aria-label={`Editar ${user.nome}`} onClick={() => handleEditUser(user)}><Edit2 size={16} aria-hidden="true" />Editar</Button>
                                        <Button variant="dangerSoft" className="gap-1.5 px-1 max-sm:text-[13px]" aria-label={`Excluir ${user.nome}`} onClick={() => handleDeleteUser(user)} disabled={self}><Trash2 size={16} aria-hidden="true" />Excluir</Button>
                                    </div>
                                </article>
                            );
                        })}
                    </div>

                    <div className="hidden overflow-x-auto lg:block">
                        <table className="w-full text-sm">
                            <thead className="border-y border-slate-100 text-xs text-slate-500">
                                <tr>
                                    <th scope="col" className="px-6 py-2.5 text-left font-medium">Usuário</th>
                                    <th scope="col" className="px-6 py-2.5 text-left font-medium">Função</th>
                                    <th scope="col" className="px-6 py-2.5 text-left font-medium">Status</th>
                                    <th scope="col" className="px-6 py-2.5 text-left font-medium">Último Login</th>
                                    <th scope="col" className="px-6 py-2.5 text-right font-medium">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredUsers.map((user) => {
                                    const self = user.id === currentUser.id;
                                    const action = 'rounded-lg p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-40';
                                    return (
                                        <tr key={user.id} className="transition-colors hover:bg-slate-50">
                                            <td className="px-6 py-3">
                                                <div className="flex items-center gap-3">
                                                    <UserInitial user={user} />
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-slate-900">{user.nome}</div>
                                                        <div className="text-slate-500">{user.email}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-3">{getRoleBadge(user.role)}</td>
                                            <td className="px-6 py-3">{getStatusBadge(user.isActive)}</td>
                                            <td className="px-6 py-3 tabular-nums text-slate-600">{lastLogin(user)}</td>
                                            <td className="px-6 py-3">
                                                <div className="flex items-center justify-end gap-1">
                                                    <button type="button" onClick={() => handleToggleActive(user)} disabled={self} title={user.isActive ? 'Desativar' : 'Ativar'} aria-label={`${user.isActive ? 'Desativar' : 'Ativar'} ${user.nome}`} className={`${action} text-slate-600 enabled:hover:bg-slate-100 enabled:hover:text-slate-900`}>
                                                        {user.isActive ? <ShieldOff size={18} /> : <Shield size={18} />}
                                                    </button>
                                                    <button type="button" onClick={() => handleEditUser(user)} title="Editar" aria-label={`Editar ${user.nome}`} className={`${action} text-slate-600 hover:bg-slate-100 hover:text-slate-900`}>
                                                        <Edit2 size={18} />
                                                    </button>
                                                    <button type="button" onClick={() => handleDeleteUser(user)} disabled={self} title="Deletar" aria-label={`Deletar ${user.nome}`} className={`${action} text-red-600 enabled:hover:bg-red-50`}>
                                                        <Trash2 size={18} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            {/* Modal de Usuário */}
            {isModalOpen && (
                <UserModal
                    user={selectedUser}
                    onClose={() => setIsModalOpen(false)}
                    onSave={handleSaveUser}
                />
            )}

            {/* Modal de Confirmação */}
            {confirmModal.isOpen && (
                <ConfirmModal
                    isOpen={confirmModal.isOpen}
                    title={confirmModal.title}
                    message={confirmModal.message}
                    onConfirm={confirmAction}
                    onCancel={() => setConfirmModal({ isOpen: false, user: null, action: null })}
                    confirmText="Confirmar"
                    cancelText="Cancelar"
                    confirmColor={confirmModal.action === 'delete' ? 'red' : 'blue'}
                />
            )}
        </div>
    );
};

export default UserManagement;
