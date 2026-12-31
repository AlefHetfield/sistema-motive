import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import LoadingAnimation from './LoadingAnimation';
import { SLOW_CONNECTION_HINT } from '../config/api';

const PrivateRoute = ({ children, requiredRole }) => {
    const { isAuthenticated, isLoading, user, authError, checkAuth } = useAuth();
    const location = useLocation();

    // Mostra loading enquanto verifica autenticação
    if (isLoading) {
        return <LoadingAnimation fullScreen size="lg" message="Verificando permissões..." slowHint={SLOW_CONNECTION_HINT} />;
    }

    if (authError) {
        return <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
            <div className="app-card max-w-md rounded-2xl bg-white p-6 text-center" role="alert">
                <h1 className="text-lg font-semibold text-slate-900">Não foi possível abrir o sistema</h1>
                <p className="mt-3 text-sm text-slate-600">{authError}</p>
                <button className="mt-5 rounded-xl bg-primary px-4 py-2 text-white" onClick={checkAuth}>Tentar novamente</button>
            </div>
        </div>;
    }

    // Se não estiver autenticado, redireciona para login
    if (!isAuthenticated) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    // Se requer uma role específica e o usuário não tem, mostra acesso negado
    if (requiredRole && !(Array.isArray(requiredRole) ? requiredRole : [requiredRole]).includes(user?.role)) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
                <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center" role="alert">
                    <h2 className="text-xl font-semibold text-slate-900 font-wide">Acesso Negado</h2>
                    <p className="mb-6 mt-2 text-slate-600">
                        Você não tem permissão para acessar esta página.
                    </p>
                    <button
                        onClick={() => window.history.back()}
                        className="h-10 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
                    >
                        Voltar
                    </button>
                </div>
            </div>
        );
    }

    return children;
};

export default PrivateRoute;
