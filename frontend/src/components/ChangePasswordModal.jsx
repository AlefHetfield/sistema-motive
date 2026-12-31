import { useRef, useState } from 'react';
import { Lock, Eye, EyeOff, AlertCircle } from 'lucide-react';

import { API_BASE_URL } from '../config/api';
import Button from './ui/Button';
import { controlClass, formLabelClass } from './ui/styles';
import useDialog from './ui/useDialog';

const ChangePasswordModal = ({ user, onSuccess }) => {
    const [formData, setFormData] = useState({
        newPassword: '',
        confirmPassword: '',
    });
    const [showPasswords, setShowPasswords] = useState({ new: false, confirm: false });
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const dialogRef = useRef(null);
    // Troca obrigatória: sem Esc, mas com foco preso e fundo travado.
    useDialog(dialogRef, { escape: false });

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        // Validações
        if (formData.newPassword.length < 6) {
            setError('A senha deve ter no mínimo 6 caracteres');
            return;
        }

        if (formData.newPassword !== formData.confirmPassword) {
            setError('As senhas não conferem');
            return;
        }

        setIsLoading(true);

        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/change-password`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ password: formData.newPassword }),
            });

            if (response.ok) {
                onSuccess();
            } else {
                const errorData = await response.json();
                setError(errorData.error || 'Erro ao alterar senha');
            }
        } catch (error) {
            console.error('Erro ao alterar senha:', error);
            setError('Erro ao conectar com o servidor');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="mobile-safe-overlay fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4">
            <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="change-password-title" className="max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl bg-white shadow-xl">
                <div className="px-5 pt-5 sm:px-6 sm:pt-6">
                    <h2 id="change-password-title" className="text-xl font-semibold text-slate-900 font-wide">Troca de Senha Obrigatória</h2>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                        Olá, {user.nome}! Esta é sua primeira vez no sistema. Por segurança, você precisa definir uma nova senha antes de continuar.
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
                    <div>
                        <label htmlFor="change-password-new" className={formLabelClass}>Nova Senha</label>
                        <div className="relative">
                            <Lock size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                            <input
                                id="change-password-new"
                                type={showPasswords.new ? 'text' : 'password'}
                                value={formData.newPassword}
                                onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })}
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
                        <label htmlFor="change-password-confirm" className={formLabelClass}>Confirmar Nova Senha</label>
                        <div className="relative">
                            <Lock size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                            <input
                                id="change-password-confirm"
                                type={showPasswords.confirm ? 'text' : 'password'}
                                value={formData.confirmPassword}
                                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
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

                    {error && (
                        <div role="alert" className="flex items-center gap-2 rounded-lg bg-red-50 px-3.5 py-3 text-sm text-red-700">
                            <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
                            <span>{error}</span>
                        </div>
                    )}

                    <div className="text-xs leading-5 text-slate-600">
                        <p className="font-medium text-slate-700">Dicas para uma senha forte:</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                            <li>Use no mínimo 6 caracteres</li>
                            <li>Combine letras, números e símbolos</li>
                            <li>Evite informações pessoais óbvias</li>
                        </ul>
                    </div>

                    <Button type="submit" size="lg" className="w-full" loading={isLoading} loadingLabel="Alterando senha...">Confirmar e Continuar</Button>
                </form>
            </div>
        </div>
    );
};

export default ChangePasswordModal;
