import { lazy, Suspense } from 'react';
import { createBrowserRouter, createRoutesFromElements, RouterProvider, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import './toasts.css';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';

import PrivateRoute from './components/PrivateRoute';
import LoadingAnimation from './components/LoadingAnimation';
import useMobileLayout from './hooks/useMobileLayout';
import NoteSyncBoundary from './components/notes/NoteSyncBoundary';
import { NOTES_ENABLED } from './config/features';

const AppLayout = lazy(() => import('./components/AppLayout'));
const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Clients = lazy(() => import('./pages/Clients'));
const Leads = lazy(() => import('./pages/Leads'));
const PdfEditor = lazy(() => import('./pages/PdfEditor'));
const ReceiptGenerator = lazy(() => import('./pages/ReceiptGenerator'));
const MatriculaSearch = lazy(() => import('./pages/MatriculaSearch'));
const Settings = lazy(() => import('./pages/Settings'));
const HousingSimulator = lazy(() => import('./pages/HousingSimulator'));
const Contracts = lazy(() => import('./pages/Contracts'));
const PostCovers = lazy(() => import('./pages/PostCovers'));
const PhotoEditor = lazy(() => import('./pages/PhotoEditor'));
const PropertiesWorkspace = lazy(() => import('./pages/PropertiesWorkspace'));
const Tasks = lazy(() => import('./pages/Tasks'));
const CalendarPage = lazy(() => import('./pages/Calendar'));
const Notes = lazy(() => import('./pages/Notes'));

// Tela inicial por perfil: o administrador abre no Dashboard (só ele tem acesso), o assistente em Clientes
// e o corretor no Simulador. Um perfil sem tela definida abre no Editor de PDF.
const HOME_BY_ROLE = { ADM: '/dashboard', ASSISTENTE: '/clients', CORRETOR: '/simulador' };

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={HOME_BY_ROLE[user?.role] ?? '/pdf-editor'} replace />;
}

function EngineeringRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  params.set('tab', 'engineerings');
  return <Navigate to={`/properties-map?${params}`} replace />;
}

// A data router lets the note editor protect pending changes on links and browser Back.
const router = createBrowserRouter(createRoutesFromElements(
  <>
    <Route path="/login" element={<Login />} />
    <Route path="/" element={<PrivateRoute><AppLayout /></PrivateRoute>}>
      <Route index element={<HomeRedirect />} />
      <Route path="dashboard" element={<PrivateRoute requiredRole="ADM"><Dashboard /></PrivateRoute>} />
      <Route path="clients" element={<PrivateRoute requiredRole={['ADM', 'ASSISTENTE']}><Clients /></PrivateRoute>} />
      <Route path="interessados" element={<Leads />} />
      <Route path="engineerings" element={<PrivateRoute requiredRole={['ADM', 'ASSISTENTE', 'CORRETOR']}><EngineeringRedirect /></PrivateRoute>} />
      <Route path="pdf-editor" element={<PdfEditor />} />
      <Route path="receipt-generator" element={<ReceiptGenerator />} />
      <Route path="contract-generator" element={<Contracts />} />
      <Route path="capa-post" element={<PostCovers />} />
      <Route path="editor-fotos" element={<PhotoEditor />} />
      <Route path="properties-map" element={<PropertiesWorkspace />} />
      <Route path="simulador" element={<HousingSimulator />} />
      <Route path="matriculas" element={<MatriculaSearch />} />
      <Route path="tasks" element={<Tasks />} />
      <Route path="notes" element={NOTES_ENABLED ? <Notes /> : <Navigate to="/" replace />} />
      <Route path="agenda" element={<PrivateRoute requiredRole={['ADM', 'ASSISTENTE']}><CalendarPage /></PrivateRoute>} />
      <Route path="settings" element={<Settings />} />
      <Route path="users" element={<PrivateRoute requiredRole="ADM"><Navigate to="/settings?tab=users" replace /></PrivateRoute>} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </>
));

function AppContent() {
  const mobile = useMobileLayout();
  const { resolvedTheme } = useTheme();

  return (
    <AuthProvider>
        <Toaster 
          position={mobile ? 'top-center' : 'bottom-center'}
          theme={resolvedTheme}
          expand={true}
          closeButton
          duration={3500}
          toastOptions={{ closeButtonAriaLabel: 'Fechar aviso' }}
        />
        <Suspense fallback={<LoadingAnimation fullScreen message="Carregando página..." />}>
          <NoteSyncBoundary><RouterProvider router={router} /></NoteSyncBoundary>
        </Suspense>
    </AuthProvider>
  );
}

function App() {
  return <ThemeProvider><AppContent /></ThemeProvider>;
}

export default App;
