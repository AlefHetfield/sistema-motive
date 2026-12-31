import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Navigate } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, AlertCircle, CheckCircle2, TriangleAlert, Info } from 'lucide-react';
import ModernInput from '../components/ModernInput';
import LoadingAnimation from '../components/LoadingAnimation';
import LoadingSpinner from '../components/LoadingSpinner';
import LoginSteps from '../components/LoginSteps';
import { controlClass, formLabelClass } from '../components/ui/styles';
import { usePerformanceMonitor } from '../hooks/usePerformance';
import { useDelayedFlag } from '../hooks/useDelayedFlag';
import { SLOW_CONNECTION_HINT, SLOW_CONNECTION_HINT_DELAY_MS } from '../config/api';
import logoWordmarkDark from '../assets/logo-wordmark-dark.png';
import logoLight from '../assets/logo-light.png';

const Login = () => {
    const [email, setEmail] = useState(() => {
        try {
            return localStorage.getItem('motive:last-login-email') || '';
        } catch {
            return '';
        }
    });
    // Com o e-mail lembrado, o campo vira "Entrando como" e o cursor já começa na senha.
    const [useRememberedEmail, setUseRememberedEmail] = useState(() => Boolean(email));
    const [showResetHelp, setShowResetHelp] = useState(false);
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [passwordFocused, setPasswordFocused] = useState(false);
    const [capsLockOn, setCapsLockOn] = useState(false);
    const [emailError, setEmailError] = useState('');
    const [passwordError, setPasswordError] = useState('');
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [loginSucceeded, setLoginSucceeded] = useState(false);
    const [loginTransitionActive, setLoginTransitionActive] = useState(false);
    const cardRef = useRef(null);
    const passwordRef = useRef(null);
    // Os campos ficam desativados durante o envio e perdem o foco; depois de uma falha ele volta para a senha.
    // Um objeto novo a cada falha faz o efeito rodar de novo em erros seguidos.
    const [passwordRefocus, setPasswordRefocus] = useState(null);
    const { login, isAuthenticated, isLoading } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        if (!passwordRefocus) return;
        passwordRef.current?.focus();
        if (passwordRefocus.select) passwordRef.current?.select();
    }, [passwordRefocus]);

    // Com a internet lenta, o "Entrando..." pode demorar; depois de alguns segundos a tela explica.
    const slowSubmit = useDelayedFlag(isSubmitting && !loginSucceeded, SLOW_CONNECTION_HINT_DELAY_MS);

    // Monitora performance da página
    usePerformanceMonitor('LoginPage');

    const animateLoginError = () => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        cardRef.current?.animate([
            { transform: 'translateX(0)' },
            { transform: 'translateX(-7px)' },
            { transform: 'translateX(6px)' },
            { transform: 'translateX(-4px)' },
            { transform: 'translateX(3px)' },
            { transform: 'translateX(0)' },
        ], { duration: 360, easing: 'ease-out' });
    };

    const updateCapsLock = event => setCapsLockOn(event.getModifierState('CapsLock'));

    const changeEmail = event => {
        setEmail(event.target.value);
        setEmailError('');
        setError('');
    };

    // Volta para o campo de e-mail vazio (ele recebe o foco ao aparecer).
    const switchAccount = () => {
        setUseRememberedEmail(false);
        setEmail('');
        setEmailError('');
        setPasswordError('');
        setError('');
    };

    const changePassword = event => {
        setPassword(event.target.value);
        setPasswordError('');
        setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const normalizedEmail = email.trim();
        const nextEmailError = !normalizedEmail
            ? 'Informe seu e-mail.'
            : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
                ? 'Digite um e-mail válido.'
                : '';
        const nextPasswordError = password ? '' : 'Informe sua senha.';

        setEmailError(nextEmailError);
        setPasswordError(nextPasswordError);
        setError('');
        // Um e-mail lembrado inválido (ex.: armazenamento editado) precisa do campo visível para ser corrigido.
        if (nextEmailError) setUseRememberedEmail(false);
        if (nextEmailError || nextPasswordError) {
            animateLoginError();
            return;
        }

        setIsSubmitting(true);
        setLoginTransitionActive(true);

        try {
            const result = await login(normalizedEmail, password);
            
            if (result.success) {
                try {
                    localStorage.setItem('motive:last-login-email', normalizedEmail);
                } catch {
                    // O acesso continua normalmente caso o navegador bloqueie o armazenamento local.
                }
                setLoginSucceeded(true);
                // Sem espera para a animação da porta: ao entrar, o NoteSyncBoundary recria a árvore (key por usuário)
                // e esta tela é desmontada na hora, então a animação não chegava a aparecer. Uma espera aqui só
                // gerava uma segunda navegação para "/" depois, e o Dashboard carregava duas vezes.
                // A tela inicial depende do perfil (App.jsx): o Dashboard é só do administrador.
                navigate('/');
            } else {
                setLoginTransitionActive(false);
                const message = result.error || 'Credenciais inválidas. Tente novamente.';
                if (/servidor|conectar|conex[aã]o/i.test(message)) {
                    setError(message);
                    // Falha de conexão: a senha provavelmente está certa, basta apertar Enter de novo.
                    setPasswordRefocus({ select: false });
                } else {
                    setPasswordError('E-mail ou senha incorretos. Confira os dados e tente novamente.');
                    // Senha errada: já selecionada, para redigitar por cima.
                    setPasswordRefocus({ select: true });
                }
                animateLoginError();
            }
        } catch (err) {
            setLoginTransitionActive(false);
            setError('Ocorreu um erro ao tentar fazer login.');
            setPasswordRefocus({ select: false });
            animateLoginError();
            console.error('Erro no login:', err);
        } finally {
            setIsSubmitting(false);
        }
    };
    
    // Se já estiver autenticado, redireciona
    if (isAuthenticated && !loginTransitionActive) {
        return <Navigate to="/" replace />;
    }

    // Mostra loading inicial enquanto verifica autenticação
    if (isLoading) {
        return <LoadingAnimation fullScreen size="lg" message="Verificando autenticação..." slowHint={SLOW_CONNECTION_HINT} />;
    }

    // Quanto do painel já acendeu: e-mail, senha em digitação, envio e acesso liberado.
    const reached = loginSucceeded ? 5 : isSubmitting ? 4 : password || (passwordFocused && email.trim()) ? 3 : email.trim() ? 2 : 1;

    return (
        <main id="login-page" className="min-h-screen bg-surface lg:grid lg:grid-cols-[1.1fr_1fr]">
            <LoginSteps reached={reached} />
            <section className="flex items-start justify-center px-5 pb-10 pt-9 sm:px-8 lg:min-h-screen lg:items-center lg:py-10">
                <div className="w-full max-w-sm">
                  <div ref={cardRef}>
                    {/* Logo e Header */}
                    <div className="mb-8">
                        <img src={logoWordmarkDark} alt="Motive Soluções Imobiliárias" className="mb-9 h-auto w-44 dark:hidden lg:mb-12" />
                        <img src={logoLight} alt="Motive Soluções Imobiliárias" className="mb-9 hidden h-auto w-44 dark:block lg:mb-12" />
                        <h1 className="app-page-title text-3xl">
                            {useRememberedEmail ? 'Olá de novo' : 'Boas-vindas'}
                        </h1>
                    </div>

                    {/* Formulário */}
                    <form onSubmit={handleSubmit} noValidate className="space-y-5">
                        {/* E-mail */}
                        {useRememberedEmail ? (
                            <div>
                                <p className={formLabelClass}>Entrando como</p>
                                <div className="flex h-11 items-center gap-2.5 rounded-xl bg-gray-100 pl-2 pr-1.5">
                                    <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-marca-200 text-[13px] font-semibold uppercase text-marca-800">
                                        {email.charAt(0)}
                                    </span>
                                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-800">{email}</span>
                                    <button
                                        type="button"
                                        onClick={switchAccount}
                                        disabled={isSubmitting}
                                        aria-label="Trocar e-mail"
                                        className="h-8 shrink-0 rounded-lg px-2.5 text-[13px] font-semibold text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        Trocar
                                    </button>
                                </div>
                                {/* Gerenciadores de senha precisam do usuário no formulário, mesmo oculto. */}
                                <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
                            </div>
                        ) : (
                            <div>
                                {/* Só aparece sem e-mail lembrado ou depois de "Trocar": nos dois casos é o primeiro campo a preencher, daí o autoFocus. */}
                                <ModernInput
                                    id="login-email"
                                    name="email"
                                    label="E-mail"
                                    type="email"
                                    value={email}
                                    onChange={changeEmail}
                                    placeholder="seu@email.com"
                                    Icon={Mail}
                                    aria-required="true"
                                    disabled={isSubmitting}
                                    autoComplete="username"
                                    autoFocus
                                    aria-invalid={Boolean(emailError)}
                                    aria-describedby={emailError ? 'login-email-error' : undefined}
                                    inputClassName={emailError ? '!border-red-300 focus:!border-red-400 focus:!ring-red-100' : ''}
                                />
                                {emailError && <p id="login-email-error" className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-red-600"><AlertCircle size={13} />{emailError}</p>}
                            </div>
                        )}

                        {/* Senha */}
                        <div>
                            <label htmlFor="login-password" className={formLabelClass}>
                                Senha
                            </label>
                            <div className="group relative">
                                <div className="pointer-events-none absolute inset-y-0 left-3 z-10 flex items-center text-gray-400 transition-colors group-focus-within:text-primary">
                                    <Lock size={16} />
                                </div>
                                <input
                                    ref={passwordRef}
                                    id="login-password"
                                    name="password"
                                    autoFocus={useRememberedEmail}
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={changePassword}
                                    required
                                    disabled={isSubmitting}
                                    autoComplete="current-password"
                                    onFocus={() => setPasswordFocused(true)}
                                    onBlur={() => { setPasswordFocused(false); setCapsLockOn(false); }}
                                    onKeyDown={updateCapsLock}
                                    onKeyUp={updateCapsLock}
                                    aria-invalid={Boolean(passwordError)}
                                    aria-describedby={passwordError ? 'login-password-error' : capsLockOn ? 'login-caps-lock' : undefined}
                                    className={`${controlClass} pl-10 pr-12 ${passwordError ? '!border-red-300 focus:!border-red-400 focus:!ring-red-100' : ''}`}
                                    placeholder="Digite sua senha"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    disabled={isSubmitting}
                                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                    className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 active:scale-95 group-focus-within:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                            {passwordError && <p id="login-password-error" className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium leading-5 text-red-600"><AlertCircle size={13} className="mt-0.5 shrink-0" />{passwordError}</p>}
                            {capsLockOn && !passwordError && <p id="login-caps-lock" className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-amber-700"><TriangleAlert size={13} />Caps Lock está ativado.</p>}
                            <div className="mt-2 text-right">
                                <button
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={() => setShowResetHelp(open => !open)}
                                    aria-expanded={showResetHelp}
                                    aria-controls={showResetHelp ? 'login-reset-help' : undefined}
                                    className="text-[13px] font-medium text-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    Esqueci minha senha
                                </button>
                            </div>
                            {/* Fica na tela (antes era um aviso que sumia sozinho). Não há redefinição por e-mail: quem define a nova senha é o administrador, no cadastro de usuários. */}
                            {showResetHelp && (
                                <div id="login-reset-help" className="mt-2 flex gap-2.5 rounded-xl bg-gray-100 p-3 text-[13px] leading-5 text-gray-700">
                                    <Info size={15} className="mt-0.5 shrink-0 text-primary" />
                                    <p>Peça ao administrador do sistema para definir uma nova senha para você. Depois é só entrar com ela aqui.</p>
                                </div>
                            )}
                        </div>

                        {/* Mensagem de Erro */}
                        {error && (
                            <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                                <AlertCircle size={16} className="flex-shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}

                        {/* Botão de Login */}
                        <div>
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-4 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
                            >
                                <span className="inline-flex items-center justify-center gap-2 min-w-[170px] transition-opacity duration-200">
                                    {loginSucceeded ? (
                                        <>
                                            <CheckCircle2 size={18} />
                                            <span>Acesso autorizado</span>
                                        </>
                                    ) : isSubmitting ? (
                                        <>
                                            <LoadingSpinner size={18} />
                                            <span>Entrando...</span>
                                        </>
                                    ) : (
                                        'Entrar no sistema'
                                    )}
                                </span>
                            </button>
                            {/* A região existe desde o início (vazia, sem altura) para o leitor de tela anunciar o aviso. */}
                            <div aria-live="polite">
                                {slowSubmit && (
                                    <p className="mt-3 text-[13px] leading-5 text-gray-600">{SLOW_CONNECTION_HINT}</p>
                                )}
                            </div>
                        </div>
                    </form>
                  </div>
                </div>
            </section>
        </main>
    );
};

export default Login;
