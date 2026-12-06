import { useAppController } from './controllers/useAppController';
import { AppLayout } from './views/AppLayout';
import { AdminView } from './views/pages/AdminView';
import { AuthView } from './views/pages/AuthView';
import { CompteView } from './views/pages/CompteView';
import { DashboardView } from './views/pages/DashboardView';
import { MatiereView } from './views/pages/MatiereView';
import { MotivationView } from './views/pages/MotivationView';
import { SoutenanceView } from './views/pages/SoutenanceView';

export function App() {
  const {
    booting,
    installed,
    user,
    activeView,
    selectedMatiereId,
    toast,
    setToast,
    notify,
    completeSession,
    openMatiere,
    navigate,
    logout,
  } = useAppController();

  if (booting) {
    return (
      <div className="min-h-screen grid place-items-center bg-[var(--paper)] text-[var(--ink)]">
        <div className="flex flex-col items-center gap-3">
          <div className="grid place-items-center h-12 w-12 rounded-xl bg-[var(--brand)] text-white font-display font-extrabold text-lg">
            L3
          </div>
          <p className="text-sm font-medium text-[var(--ink-soft)]">Chargement de GLAR Portal…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthView installed={installed} onSessionReady={completeSession} />;
  }

  return (
    <AppLayout
      user={user}
      activeView={activeView}
      onNavigate={navigate}
      onLogout={logout}
      toast={toast}
      onDismissToast={() => setToast(null)}
    >
      {activeView === 'programme' && (
        <DashboardView user={user} onOpenMatiere={openMatiere} notify={notify} />
      )}
      {activeView === 'matiere' && selectedMatiereId !== null && (
        <MatiereView
          matiereId={selectedMatiereId}
          onBack={() => navigate('programme')}
          notify={notify}
        />
      )}
      {activeView === 'motivation' && <MotivationView notify={notify} />}
      {activeView === 'soutenance' && <SoutenanceView notify={notify} />}
      {activeView === 'compte' && <CompteView user={user} notify={notify} />}
      {activeView === 'admin' && user.role === 'admin' && (
        <AdminView currentUser={user} notify={notify} />
      )}
    </AppLayout>
  );
}

export default App;
