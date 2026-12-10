/* eslint-disable react-refresh/only-export-components */
import { createContext, useState, useContext, useEffect, useRef } from 'react';
import { API_BASE_URL, SERVER_WAKE_TIMEOUT_MS } from '../config/api';
import { clearNoteDrafts, prepareNoteDraftUser } from '../utils/noteDrafts';

const AuthContext = createContext(null);

const SESSION_CACHE_KEY = 'motive_session_cache';
const LOGOUT_FLAG_KEY = 'motive_logout_intent'; // Flag para logout intencional
const KEEP_ALIVE_INTERVAL = 10 * 60 * 1000; // 10 minutos - mantém servidor acordado

function clearCachedSession() {
  try {
    localStorage.removeItem(SESSION_CACHE_KEY);
  } catch {
    // O armazenamento pode estar indisponível em modo privado.
  }
}

function setLogoutIntent() {
  try {
    localStorage.setItem(LOGOUT_FLAG_KEY, Date.now().toString());
  } catch {
    // O armazenamento pode estar indisponível em modo privado.
  }
}

function getLogoutIntent() {
  try {
    const intent = localStorage.getItem(LOGOUT_FLAG_KEY);
    if (!intent) return null;
    // Limpa após 2 segundos
    const age = Date.now() - parseInt(intent);
    if (age > 2000) {
      localStorage.removeItem(LOGOUT_FLAG_KEY);
      return null;
    }
    return intent;
  } catch {
    return null;
  }
}

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [authError, setAuthError] = useState('');
    const logoutPending = useRef(false);

    // Verifica a sessão ao carregar a aplicação
    useEffect(() => {
        checkAuth();
    }, []);

    useEffect(() => {
        const handleUnauthorized = () => {
            window.dispatchEvent(new Event('motive:preserve-note-draft'));
            clearCachedSession();
            setUser(null);
            setIsAuthenticated(false);
            setAuthError('');
        };
        window.addEventListener('motive:unauthorized', handleUnauthorized);
        return () => window.removeEventListener('motive:unauthorized', handleUnauthorized);
    }, []);

    // Inicia keep-alive quando usuário está autenticado
    useEffect(() => {
        if (!isAuthenticated) return;
        const id = setInterval(() => {
            fetch(`${API_BASE_URL}/api/health`, {
                credentials: 'include',
                signal: AbortSignal.timeout(3000),
            }).catch(() => {});
        }, KEEP_ALIVE_INTERVAL);
        return () => clearInterval(id);
    }, [isAuthenticated]);

    const checkAuth = async () => {
        setIsLoading(true);
        setAuthError('');
        try {
            // Se foi deslogado intencionalmente, não tenta restaurar sessão
            if (getLogoutIntent()) {
                setUser(null);
                setIsAuthenticated(false);
                clearCachedSession();
                setIsLoading(false);
                return;
            }

            // A API é a fonte de verdade. O cache local nunca autentica sozinho.
            // Espera o servidor ligar (até ~1 min) em vez de dar erro; a tela de loading explica a demora.
            const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
                credentials: 'include',
                signal: AbortSignal.timeout(SERVER_WAKE_TIMEOUT_MS),
            });

            if (response.ok) {
                const userData = await response.json();
                prepareNoteDraftUser(userData.id);
                setUser(userData);
                setIsAuthenticated(true);
                clearCachedSession();
            } else if (response.status === 401 || response.status === 403) {
                setUser(null);
                setIsAuthenticated(false);
                clearCachedSession();
            } else {
                throw new Error('Serviço de autenticação indisponível.');
            }
        } catch (error) {
            console.error('Erro ao verificar autenticação:', error);
            setUser(null);
            setIsAuthenticated(false);
            clearCachedSession();
            setAuthError(error.name === 'TimeoutError'
                ? 'A verificação da sessão demorou demais. Tente novamente.'
                : 'Não foi possível verificar sua sessão. Verifique a conexão e tente novamente.');
        } finally {
            setIsLoading(false);
        }
    };

    const login = async (email, password) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({ email, password }),
            });

            if (response.ok) {
                const userData = await response.json();
                prepareNoteDraftUser(userData.id);
                setAuthError('');
                setUser(userData);
                setIsAuthenticated(true);
                clearCachedSession();
                try { sessionStorage.setItem('motive_just_logged_in', String(userData.id)); } catch { /* armazenamento indisponível */ }
                return { success: true, user: userData };
            } else {
                const error = await response.json();
                clearCachedSession();
                return { success: false, error: error.error || 'Credenciais inválidas' };
            }
        } catch (error) {
            console.error('Erro no login:', error);
            clearCachedSession();
            return { success: false, error: 'Erro ao conectar com o servidor' };
        }
    };

    const logout = async () => {
        if (logoutPending.current) return;
        logoutPending.current = true;
        const pending = [];
        window.dispatchEvent(new CustomEvent('motive:before-logout', {
            detail: { waitUntil: result => pending.push(Promise.resolve(result)) },
        }));
        try {
            if ((await Promise.all(pending)).some(result => !result)) {
                logoutPending.current = false;
                window.dispatchEvent(new Event('motive:logout-cancelled'));
                return;
            }
        } catch {
            logoutPending.current = false;
            window.dispatchEvent(new Event('motive:logout-cancelled'));
            return;
        }
        clearNoteDrafts();
        try {
            // Marca a intenção de logout ANTES de tudo
            setLogoutIntent();
            
            // Limpa o cache local
            clearCachedSession();
            
            // Faz a chamada ao servidor para limpar o cookie
            await fetch(`${API_BASE_URL}/api/auth/logout`, {
                method: 'POST',
                credentials: 'include',
            });
        } catch (error) {
            console.error('Erro ao fazer logout:', error);
        } finally {
            // Garante que o estado é limpo
            setUser(null);
            setIsAuthenticated(false);
            clearCachedSession();
            try { sessionStorage.removeItem('motive_just_logged_in'); } catch { /* armazenamento indisponível */ }
            
            // Redireciona para login
            window.location.href = '/login';
        }
    };

    const hasRole = (role) => {
        return user?.role === role;
    };

    const isAdmin = () => {
        return user?.role === 'ADM';
    };

    // Mesma regra da API (canAccessClients em api/clientCommission.js): corretores não acessam clientes.
    const canAccessClients = () => ['ADM', 'ASSISTENTE'].includes(user?.role);

    const value = {
        user,
        isAuthenticated,
        isLoading,
        authError,
        login,
        logout,
        checkAuth,
        hasRole,
        isAdmin,
        canAccessClients,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth deve ser usado dentro de um AuthProvider');
    }
    return context;
};
