import { useState, useEffect, useRef } from 'react';
import { X, Mail, User, Lock, Shield, Eye, EyeOff } from 'lucide-react';
import ModernInput from './ModernInput';
import FancySelect from './FancySelect';
import useDialog from './ui/useDialog';
import { useToast } from '../hooks/useToast';

const UserModal = ({ user, onClose, onSave }) => {
    const [formData, setFormData] = useState({
        nome: '',
        email: '',
        password: '',
        role: 'CORRETOR',
        isActive: true,
    });
    const [showPassword, setShowPassword] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const notify = useToast();
    const dialogRef = useRef(null);
    useDialog(dialogRef, { onClose, escape: 'pristine', busy: isSaving });

    useEffect(() => {
        if (user) {
            setFormData({
                nome: user.nome || '',
                email: user.email || '',
                password: '', // Não mostra senha existente
                role: user.role || 'CORRETOR',
                isActive: user.isActive ?? true,
            });
        }
    }, [user]);

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleRoleChange = (value) => {
        setFormData(prev => ({ ...prev, role: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsSaving(true);

        try {
            const dataToSend = { ...formData };
            
            // Se está editando e a senha está vazia, não envia password
            if (user && !dataToSend.password) {
                delete dataToSend.password;
            }

            await onSave(dataToSend);
            
            // Mostrar mensagem de sucesso
            if (user) {
                notify.success(`Usuário ${formData.nome} atualizado com sucesso! ✅`);
            } else {
                notify.success(`Usuário ${formData.nome} criado com sucesso! 🎉`);
            }
            
            onClose();
        } catch (error) {
            console.error('Erro ao salvar usuário:', error);
            notify.error(`Erro ao salvar usuário: ${error.message || 'Tente novamente'}`);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="mobile-safe-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in">
            <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="user-modal-title" className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-xl animate-fade-in">
                {/* Header */}
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 p-4 sm:p-6">
                    <h3 id="user-modal-title" className="text-xl font-bold text-gray-900">
                        {user ? 'Editar Usuário' : 'Novo Usuário'}
                    </h3>
                    <button
                        type="button"
                        aria-label="Fechar"
                        onClick={onClose}
                        className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-4 sm:p-6">
                    {/* Nome */}
                    <ModernInput
                        label="Nome Completo"
                        name="nome"
                        value={formData.nome}
                        onChange={handleInputChange}
                        placeholder="Digite o nome completo"
                        icon={User}
                        required
                    />

                    {/* Email */}
                    <ModernInput
                        label="Email"
                        type="email"
                        name="email"
                        value={formData.email}
                        onChange={handleInputChange}
                        placeholder="usuario@email.com"
                        icon={Mail}
                        required
                    />

                    {/* Senha */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Senha {user && <span className="text-gray-400 font-normal">(deixe em branco para manter)</span>}
                        </label>
                        <div className="relative">
                            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                                <Lock size={18} />
                            </div>
                            <input
                                type={showPassword ? 'text' : 'password'}
                                name="password"
                                value={formData.password}
                                onChange={handleInputChange}
                                required={!user} // Obrigatório apenas na criação
                                className="w-full pl-10 pr-12 py-2.5 border border-gray-200 rounded-xl
                                         focus:ring-2 focus:ring-primary/20 focus:border-primary
                                         transition-all duration-200 outline-none"
                                placeholder={user ? 'Nova senha (opcional)' : 'Digite a senha'}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    {/* Função */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Função
                        </label>
                        <FancySelect
                            value={formData.role}
                            onChange={handleRoleChange}
                            options={[
                                { value: 'CORRETOR', label: 'Corretor' },
                                { value: 'ASSISTENTE', label: 'Assistente' },
                                { value: 'ADM', label: 'Administrador' }
                            ]}
                            placeholder="Selecione a função..."
                        />
                    </div>

                    <p className="rounded-xl bg-primary/5 p-3 text-sm text-gray-700">{formData.role === 'ADM' ? 'Acesso completo às tarefas de toda a equipe.' : 'Acesso apenas às próprias tarefas e às recebidas, com permissão para editar, alterar prazo, concluir e excluir.'}</p>
                    {/* Status (apenas na edição) */}
                    {user && (
                        <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                            <input
                                type="checkbox"
                                id="isActive"
                                checked={formData.isActive}
                                onChange={(e) => setFormData(prev => ({ ...prev, isActive: e.target.checked }))}
                                className="w-4 h-4 text-primary rounded focus:ring-2 focus:ring-primary/20"
                            />
                            <label htmlFor="isActive" className="text-sm font-medium text-gray-700 cursor-pointer">
                                Usuário ativo
                            </label>
                        </div>
                    )}

                    {/* Botões */}
                    <div className="flex gap-3 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 px-4 py-2.5 bg-gray-100 text-gray-700 font-medium rounded-xl
                                     hover:bg-gray-200 transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={isSaving}
                            className="flex-1 px-4 py-2.5 bg-gradient-to-r from-primary to-secondary text-white
                                     font-medium rounded-xl hover:shadow-lg disabled:opacity-60 
                                     disabled:cursor-not-allowed transition-all duration-200"
                        >
                            {isSaving ? 'Salvando...' : user ? 'Atualizar' : 'Criar Usuário'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default UserModal;
