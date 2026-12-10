import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { Users, Plus, Edit2, Trash2, Shield, ShieldOff, AlertCircle, CheckCircle } from 'lucide-react';
import ModernInput from '../components/ModernInput';
import UserModal from '../components/UserModal';
import ConfirmModal from '../components/ConfirmModal';
import LoadingAnimation from '../components/LoadingAnimation';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusBadge from '../components/ui/StatusBadge';

import { API_BASE_URL } from '../config/api';

const UserManagement = ({ embedded = false }) => {
    const { user: currentUser, isAdmin } = useAuth();
    const [users, setUsers] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterRole, setFilterRole] = useState('ALL');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedUser, setSelectedUser] = useState(null);
    const [confirmModal, setConfirmModal] = useState({ isOpen: false, user: null, action: null });
    const [notification, setNotification] = useState(null);

    const admin = currentUser?.role === 'ADM';

    const showNotification = useCallback((message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 4000);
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
        return <StatusBadge status={label} />;
    };

    const getStatusBadge = isActive => <StatusBadge status={isActive ? 'Ativo' : 'Inativo'} />;

    if (!isAdmin()) {
        return null;
    }

    if (isLoading) {
        return <LoadingAnimation fullScreen={!embedded} size={embedded ? 'md' : 'lg'} message="Carregando usuários..." />;
    }

    return (
        <div className={embedded ? 'space-y-5 sm:space-y-6' : 'space-y-5 p-3 sm:space-y-6 sm:p-6'}>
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

            {/* Header */}
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    {embedded ? (
                        <h2 className="app-page-title text-lg">Gerenciamento de Usuários</h2>
                    ) : (
                        <h1 className="app-page-title text-2xl">Gerenciamento de Usuários</h1>
                    )}
                    <p className="app-page-description mt-1">Gerencie usuários e permissões do sistema</p>
                </div>
                <button
                    onClick={handleCreateUser}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary to-secondary px-4 py-2.5 text-white transition-all duration-200 hover:shadow-lg sm:w-auto"
                >
                    <Plus size={18} />
                    Novo Usuário
                </button>
            </div>

            {/* Filtros */}
            <div className="app-card rounded-2xl border bg-white p-4">
                <div className="flex flex-col md:flex-row gap-4">
                    <div className="flex-1">
                        <ModernInput
                            placeholder="Buscar por nome ou email..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            icon={Users}
                        />
                    </div>
                    <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1 md:pb-0">
                        {['ALL', 'ADM', 'CORRETOR', 'ASSISTENTE'].map((role) => (
                            <button
                                key={role}
                                onClick={() => setFilterRole(role)}
                                className={`shrink-0 rounded-xl px-4 py-2 font-medium transition-all duration-200 ${
                                    filterRole === role
                                        ? 'bg-primary text-white shadow-md'
                                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                            >
                                {role === 'ALL' ? 'Todos' : role === 'ADM' ? 'Admins' : role === 'ASSISTENTE' ? 'Assistentes' : 'Corretores'}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Lista de Usuários */}
            {isLoading ? (
                <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-8 h-8 text-primary animate-spin" />
                </div>
            ) : filteredUsers.length === 0 ? (
                <div className="app-card rounded-2xl border bg-white p-12 text-center">
                    <Users size={48} className="mx-auto text-gray-300 mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">Nenhum usuário encontrado</h3>
                    <p className="text-gray-500">
                        {searchTerm || filterRole !== 'ALL'
                            ? 'Tente ajustar os filtros'
                            : 'Comece criando um novo usuário'}
                    </p>
                </div>
            ) : (
                <>
                    <div className="space-y-3 lg:hidden" aria-label="Lista de usuários">
                        {filteredUsers.map((user) => (
                            <article key={user.id} className="app-card rounded-2xl border bg-white p-4">
                                <div className="flex min-w-0 items-start gap-3">
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-secondary font-medium text-white">
                                        {user.nome?.charAt(0)?.toUpperCase() || '?'}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <h2 className="truncate font-semibold text-gray-900">{user.nome}</h2>
                                        <p className="break-all text-sm text-gray-500">{user.email}</p>
                                    </div>
                                </div>
                                <div className="mt-4 grid grid-cols-2 gap-3 border-y border-gray-100 py-3">
                                    <div>
                                        <p className="mb-1 text-xs font-medium text-gray-400">Função</p>
                                        {getRoleBadge(user.role)}
                                    </div>
                                    <div>
                                        <p className="mb-1 text-xs font-medium text-gray-400">Status</p>
                                        {getStatusBadge(user.isActive)}
                                    </div>
                                    <div className="col-span-2">
                                        <p className="text-xs font-medium text-gray-400">Último login</p>
                                        <p className="mt-1 text-sm text-gray-700">{user.lastLogin ? new Date(user.lastLogin).toLocaleDateString('pt-BR') : 'Nunca'}</p>
                                    </div>
                                </div>
                                <div className="mt-3 grid grid-cols-3 gap-2">
                                    <button type="button" aria-label={user.isActive ? `Desativar ${user.nome}` : `Ativar ${user.nome}`} onClick={() => handleToggleActive(user)} disabled={user.id === currentUser.id} className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium ${user.id === currentUser.id ? 'cursor-not-allowed border-gray-100 text-gray-300' : user.isActive ? 'border-orange-100 text-orange-700 hover:bg-orange-50' : 'border-green-100 text-green-700 hover:bg-green-50'}`}>
                                        {user.isActive ? <ShieldOff size={17} /> : <Shield size={17} />}<span className="sr-only sm:not-sr-only">{user.isActive ? 'Desativar' : 'Ativar'}</span>
                                    </button>
                                    <button type="button" aria-label={`Editar ${user.nome}`} onClick={() => handleEditUser(user)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-100 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50">
                                        <Edit2 size={17} /><span>Editar</span>
                                    </button>
                                    <button type="button" aria-label={`Excluir ${user.nome}`} onClick={() => handleDeleteUser(user)} disabled={user.id === currentUser.id} className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium ${user.id === currentUser.id ? 'cursor-not-allowed border-gray-100 text-gray-300' : 'border-red-100 text-red-700 hover:bg-red-50'}`}>
                                        <Trash2 size={17} /><span>Excluir</span>
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>

                    <div className="app-card hidden overflow-hidden rounded-2xl border bg-white lg:block">
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-gray-50 border-b border-gray-100">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Usuário
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Função
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Status
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Último Login
                                    </th>
                                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Ações
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {filteredUsers.map((user) => (
                                    <tr key={user.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-6 py-4">
                                            <div className="flex items-center">
                                                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white font-medium">
                                                    {user.nome?.charAt(0)?.toUpperCase() || '?'}
                                                </div>
                                                <div className="ml-3">
                                                    <div className="font-medium text-gray-900">{user.nome}</div>
                                                    <div className="text-sm text-gray-500">{user.email}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            {getRoleBadge(user.role)}
                                        </td>
                                        <td className="px-6 py-4">
                                            {getStatusBadge(user.isActive)}
                                        </td>
                                        <td className="px-6 py-4 text-sm text-gray-500">
                                            {user.lastLogin
                                                ? new Date(user.lastLogin).toLocaleDateString('pt-BR')
                                                : 'Nunca'}
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center justify-end gap-2">
                                                <button
                                                    onClick={() => handleToggleActive(user)}
                                                    disabled={user.id === currentUser.id}
                                                    className={`p-2 rounded-lg transition-colors ${
                                                        user.id === currentUser.id
                                                            ? 'text-gray-300 cursor-not-allowed'
                                                            : user.isActive
                                                            ? 'text-orange-600 hover:bg-orange-50'
                                                            : 'text-green-600 hover:bg-green-50'
                                                    }`}
                                                    title={user.isActive ? 'Desativar' : 'Ativar'}
                                                >
                                                    {user.isActive ? <ShieldOff size={18} /> : <Shield size={18} />}
                                                </button>
                                                <button
                                                    onClick={() => handleEditUser(user)}
                                                    className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                    title="Editar"
                                                >
                                                    <Edit2 size={18} />
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteUser(user)}
                                                    disabled={user.id === currentUser.id}
                                                    className={`p-2 rounded-lg transition-colors ${
                                                        user.id === currentUser.id
                                                            ? 'text-gray-300 cursor-not-allowed'
                                                            : 'text-red-600 hover:bg-red-50'
                                                    }`}
                                                    title="Deletar"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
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
