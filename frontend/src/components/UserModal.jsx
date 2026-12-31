import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Mail, User, Lock, Shield, Eye, EyeOff } from 'lucide-react';
import ModernInput from './ModernInput';
import FancySelect from './FancySelect';
import Button from './ui/Button';
import useDialog from './ui/useDialog';
import { useToast } from '../hooks/useToast';
import { controlClass, formLabelClass } from './ui/styles';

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

    // Renderiza no <body>: dentro de Configurações um ancestral animado com transform
    // vira o bloco de contenção do "fixed" e o modal ficava preso/cortado no card.
    // z-[90] fica acima do cabeçalho (z-[70]) e do menu móvel (z-[80]).
    // A animação de entrada vem da regra global de [role="dialog"] (animations.css);
    // a classe animate-fade-in aqui deixava o modal com opacidade 0 ao terminar.
    return createPortal(
        <div className="mobile-safe-overlay fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4">
            <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="user-modal-title" className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
                {/* Header */}
                <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-5 sm:px-6">
                    <h3 id="user-modal-title" className="text-lg font-semibold text-slate-900 font-wide">
                        {user ? 'Editar Usuário' : 'Novo Usuário'}
                    </h3>
                    <button
                        type="button"
                        aria-label="Fechar"
                        onClick={onClose}
                        className="-mr-2 rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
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
                        <label htmlFor="user-modal-password" className={formLabelClass}>
                            Senha{!user && ' *'} {user && <span className="font-normal text-slate-500">(deixe em branco para manter)</span>}
                        </label>
                        <div className="relative">
                            <Lock size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                            <input
                                id="user-modal-password"
                                type={showPassword ? 'text' : 'password'}
                                name="password"
                                value={formData.password}
                                onChange={handleInputChange}
                                required={!user} // Obrigatório apenas na criação
                                autoComplete="new-password"
                                className={`${controlClass} pl-10 pr-12`}
                                placeholder={user ? 'Nova senha (opcional)' : 'Digite a senha'}
                            />
                            <button
                                type="button"
                                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-2.5 text-slate-500 transition-colors hover:text-slate-800"
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    {/* Função */}
                    <div>
                        <div className={formLabelClass}>Função</div>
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

                    <p className="text-sm leading-6 text-slate-600">{formData.role === 'ADM' ? 'Acesso completo às tarefas de toda a equipe.' : 'Acesso apenas às próprias tarefas e às recebidas, com permissão para editar, alterar prazo, concluir e excluir.'}</p>
                    {/* Status (apenas na edição) */}
                    {user && (
                        <div className="flex min-h-10 items-center gap-3">
                            <input
                                type="checkbox"
                                id="isActive"
                                checked={formData.isActive}
                                onChange={(e) => setFormData(prev => ({ ...prev, isActive: e.target.checked }))}
                                className="h-4 w-4 accent-primary"
                            />
                            <label htmlFor="isActive" className="text-sm font-medium text-gray-700 cursor-pointer">
                                Usuário ativo
                            </label>
                        </div>
                    )}

                    {/* Botões */}
                    <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                        <Button variant="ghost" onClick={onClose}>Cancelar</Button>
                        <Button type="submit" loading={isSaving} loadingLabel="Salvando...">{user ? 'Atualizar' : 'Criar Usuário'}</Button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};

export default UserModal;
