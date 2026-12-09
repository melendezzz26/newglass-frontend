import { useCallback, useState } from 'react';
import {
  LoginForm,
  SessionBar,
  canManageOrders,
  canViewResults,
  canViewAdministration,
  canViewInventory,
  canViewDashboard,
  useSession,
} from './features/authentication';
import { InventoryPage } from './features/inventory/InventoryPage';
import { UsersPage } from './features/users';
import GestionPedidos from './features/orders/GestionPedidos';
import { OptimizationPage } from './features/optimization';
import { DashboardPage } from './features/dashboard';

import { NavigationContext } from './shared/components/NavigationContext';
import { ConnectionNotice, ErrorBoundary, FeedbackMessage } from './shared/components/feedback';
import './App.css';

function App({ optimizationMode = 'first-fit' }) {
  
  const { session, isChecking, checkError, notice, signIn, signOut, refresh, retryCheck } = useSession();
  const [view, setView] = useState('dashboard');
  const [originRunId, setOriginRunId] = useState(null);
  const handleSignOut = useCallback(message => {
    setOriginRunId(null);
    setView('dashboard');
    signOut(message);
  }, [signOut]);
  const handleNavigate = useCallback(next => {
    if (next === 'optimization') setOriginRunId(null);
    setView(next);
  }, []);

  async function handleSignIn(username, password) {
    await signIn(username, password);
    setView('dashboard');
  }
  
  if (isChecking) {
    return <p className="app-status" role="status">Comprobando la sesión…</p>;
  }

  if (!session && checkError) {
    return (
      <main className="ng-ui app-session-error">
        <ConnectionNotice />
        <FeedbackMessage variant="error" title="No se pudo comprobar tu sesión">
          <p>{checkError}</p>
        </FeedbackMessage>
        <div className="app-session-error__actions">
          <button type="button" className="ng-button ng-button--primary" onClick={retryCheck}>Reintentar</button>
          <button type="button" className="ng-button" onClick={() => signOut('Inicia sesión otra vez.')}>Iniciar sesión de nuevo</button>
        </div>
      </main>
    );
  }

  if (!session) {
    return <><ConnectionNotice /><LoginForm onSignIn={handleSignIn} notice={notice} /></>;
  }

  const showOrdersOption = canManageOrders(session.usuario);
  const showInventoryOption = canViewInventory(session.usuario);
  const showUsersOption = canViewAdministration(session.usuario);
  const allowedViews = [
    canViewDashboard(session.usuario) && 'dashboard',
    showOrdersOption && 'orders',
    canViewResults(session.usuario) && 'optimization',
    showInventoryOption && 'inventory',
    showUsersOption && 'users',
  ].filter(Boolean);
  const fallbackView = allowedViews[0];
  const currentView = allowedViews.includes(view) ? view : fallbackView;

  const toolbar = <SessionBar user={session.usuario} onSignOut={handleSignOut} />;

  if (!allowedViews.length) return <>{toolbar}<p role="alert">Tu rol no tiene módulos habilitados.</p></>;

  let page;
  if (currentView === 'dashboard') {
    page = <DashboardPage user={session.usuario} token={session.token || session.access_token} onSessionExpired={handleSignOut} toolbar={toolbar} />;
  } else if (currentView === 'users') {
    page = <UsersPage currentUser={session.usuario} onSessionExpired={handleSignOut} toolbar={toolbar} onPermissionsChanged={refresh} />;
  } else if (currentView === 'optimization') {
    page = <OptimizationPage initialMode={optimizationMode} initialRunId={originRunId} user={session.usuario} token={session.token || session.access_token} onSessionExpired={handleSignOut} toolbar={toolbar} />;
  } else if (currentView === 'inventory') {
    page = <InventoryPage onOpenCut={id => { setOriginRunId(id); setView('optimization'); }} onSessionExpired={handleSignOut} toolbar={toolbar} user={session.usuario} />;
  } else page = <GestionPedidos
    token={session.token || session.access_token}
    user={session.usuario}
    onSessionExpired={handleSignOut}
    toolbar={toolbar}
  />;

  return (
    <NavigationContext.Provider value={{ onNavigate: handleNavigate, availableViews: allowedViews }}>
      <ConnectionNotice />
      <ErrorBoundary resetKey={currentView} onHome={currentView === fallbackView ? undefined : () => handleNavigate(fallbackView)}>
        {page}
      </ErrorBoundary>
    </NavigationContext.Provider>
  );
}

export default App;
