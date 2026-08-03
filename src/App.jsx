import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Dashboard } from './components/Dashboard';
import { AdminPanel } from './components/AdminPanel';
import { SupabaseConfigModal } from './components/SupabaseConfigModal';
import { ApuCatalog } from './components/ApuCatalog';
import { MasterResourcesCatalog } from './components/MasterResourcesCatalog';
import { BudgetBuilder } from './components/BudgetBuilder';
import { LoginScreen } from './components/LoginScreen';
import { ProgressTracker } from './components/ProgressTracker';
import { Settings } from './components/Settings';

export function AppContent() {
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);

  // Navigation State - Persist in localStorage
  const [currentView, setCurrentView] = useState(() => {
    return localStorage.getItem('presupuestos_currentView') || 'dashboard';
  });
  
  const [selectedBudget, setSelectedBudget] = useState(() => {
    const saved = localStorage.getItem('presupuestos_selectedBudget');
    return saved ? JSON.parse(saved) : null;
  });
  
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && !user) {
      setCurrentView('dashboard');
    }
  }, [user, loading]);

  useEffect(() => {
    localStorage.setItem('presupuestos_currentView', currentView);
  }, [currentView]);

  useEffect(() => {
    if (selectedBudget) {
      localStorage.setItem('presupuestos_selectedBudget', JSON.stringify(selectedBudget));
    } else {
      localStorage.removeItem('presupuestos_selectedBudget');
    }
  }, [selectedBudget]);

  const openBudgetBuilder = (budget) => {
    setSelectedBudget(budget);
    setCurrentView('budget_builder');
  };

  const openProgressTracker = (budget) => {
    setSelectedBudget(budget);
    setCurrentView('progress_tracker');
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="spinner"></div>
      </div>
    );
  }

  return (
    <>
      {!user ? (
        <LoginScreen onOpenConfig={() => setIsConfigOpen(true)} />
      ) : (
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
          <Navbar 
            onOpenAdmin={() => setIsAdminOpen(true)}
            onOpenConfig={() => setIsConfigOpen(true)}
            currentView={currentView}
            onNavigate={setCurrentView}
          />

          {currentView === 'dashboard' && (
            <Dashboard 
              onOpenAdmin={() => setIsAdminOpen(true)}
              onOpenBudget={openBudgetBuilder}
              onOpenProgress={openProgressTracker}
            />
          )}

          {currentView === 'apu_catalog' && (
            <ApuCatalog />
          )}

          {currentView === 'master_resources' && (
            <MasterResourcesCatalog />
          )}

          {currentView === 'budget_builder' && selectedBudget && (
            <BudgetBuilder 
              budget={selectedBudget}
              onBack={() => setCurrentView('dashboard')}
              onOpenProgress={() => openProgressTracker(selectedBudget)}
            />
          )}

          {currentView === 'progress_tracker' && selectedBudget && (
            <ProgressTracker 
              budget={selectedBudget}
              onBack={() => setCurrentView('dashboard')}
            />
          )}
          
          {currentView === 'settings' && (
            <Settings onBack={() => setCurrentView('dashboard')} />
          )}
        </div>
      )}

      <AdminPanel 
        isOpen={isAdminOpen} 
        onClose={() => setIsAdminOpen(false)} 
      />

      <SupabaseConfigModal 
        isOpen={isConfigOpen} 
        onClose={() => setIsConfigOpen(false)} 
      />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
