import { useState } from 'react';
import { useAppController } from './controllers/useAppController';
import type { Portail } from './models/types';
import { AppLayout } from './views/AppLayout';
import { PortailModal } from './views/components/PortailModal';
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
    setUser,
    portails,
    activePortail,
    activeView,
    selectedMatiereId,
    toast,
    setToast,
    notify,
    completeSession,
    switchPortail,
    createPortail,
    updatePortail,
    deletePortail,
    openMatiere,
    navigate,
    logout,
  } = useAppController();

  const [portailModalOpen, setPortailModalOpen] = useState(false);
  const [editingPortail, setEditingPortail] = useState<Portail | null>(null);

  const openCreatePortail = () => {
    setEditingPortail(null);
    setPortailModalOpen(true);
  };

  const openEditPortail = (portail: Portail) => {
    setEditingPortail(portail);
    setPortailModalOpen(true);
  };

  if (booting) {
    return (
      <div className="min-h-screen grid place-items-center bg-[var(--paper)] text-[var(--ink)]">
        <div className="flex flex-col items-center gap-3">
          <div className="grid place-items-center h-12 w-12 rounded-xl bg-[var(--brand)] text-white font-display font-extrabold text-lg">
            L3
          </div>
          <p className="text-sm font-medium text-[var(--ink-soft)]">Chargement de GLAR Portail…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthView installed={installed} onSessionReady={completeSession} />;
  }

  const portailKey = activePortail?.id ?? 0;

  return (
    <>
      <AppLayout
        user={user}
        portails={portails}
        activePortail={activePortail}
        onSwitchPortail={switchPortail}
        onOpenCreatePortail={openCreatePortail}
        onEditPortail={openEditPortail}
        activeView={activeView}
        onNavigate={navigate}
        onLogout={logout}
        toast={toast}
        onDismissToast={() => setToast(null)}
      >
        {activeView === 'programme' && (
          <DashboardView
            key={`programme-${portailKey}`}
            user={user}
            activePortail={activePortail}
            onOpenMatiere={openMatiere}
            onOpenCreatePortail={openCreatePortail}
            onEditActivePortail={() => {
              if (activePortail) openEditPortail(activePortail);
            }}
            notify={notify}
          />
        )}
        {activeView === 'matiere' && selectedMatiereId !== null && (
          <MatiereView
            key={`matiere-${selectedMatiereId}-${portailKey}`}
            matiereId={selectedMatiereId}
            onBack={() => navigate('programme')}
            notify={notify}
          />
        )}
        {activeView === 'motivation' && (
          <MotivationView key={`motivation-${portailKey}`} notify={notify} />
        )}
        {activeView === 'soutenance' && (
          <SoutenanceView key={`soutenance-${portailKey}`} notify={notify} />
        )}
        {activeView === 'compte' && (
          <CompteView
            user={user}
            portails={portails}
            activePortail={activePortail}
            onUserUpdated={setUser}
            onSwitchPortail={(id) => {
              switchPortail(id);
              navigate('programme');
            }}
            onOpenCreatePortail={openCreatePortail}
            onEditPortail={openEditPortail}
            onDeletePortail={deletePortail}
            notify={notify}
          />
        )}
        {activeView === 'admin' && user.role === 'admin' && (
          <AdminView currentUser={user} notify={notify} />
        )}
      </AppLayout>

      <PortailModal
        open={portailModalOpen}
        editingPortail={editingPortail}
        onClose={() => {
          setPortailModalOpen(false);
          setEditingPortail(null);
        }}
        onSave={async (payload) => {
          if (editingPortail) {
            await updatePortail(editingPortail.id, {
              nom: payload.nom,
              sous_titre: payload.sous_titre,
              code_badge: payload.code_badge,
              theme_couleur: payload.theme_couleur,
            });
          } else {
            await createPortail(payload);
            navigate('programme');
          }
        }}
      />
    </>
  );
}

export default App;
