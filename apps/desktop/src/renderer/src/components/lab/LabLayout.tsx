import React, { useState, useCallback, useEffect } from 'react';
import { LabSidebar, LabTab } from './LabSidebar';
import { LabHeader } from './LabHeader';
import { LabSearchModal } from './LabSearchModal';
import { DashboardPage } from '../../pages/lab/DashboardPage';
import { TestsPage } from '../../pages/lab/TestsPage';
import { SamplesPage } from '../../pages/lab/SamplesPage';
import { ResultsPage } from '../../pages/lab/ResultsPage';
import { PatientsPage } from '../../pages/lab/PatientsPage';
import { InventoryPage } from '../../pages/lab/InventoryPage';
import { ReportsPage } from '../../pages/lab/ReportsPage';
import { MessagesPage } from '../../pages/lab/MessagesPage';
import { ProfilePage } from '../../pages/lab/ProfilePage';
import { SettingsPage } from '../../pages/lab/SettingsPage';
import { useAuth } from '../../auth/AuthContext';
import { useSync } from '../../context/SyncContext';

export interface LabLayoutProps {
  onSwitchWorkstation?: ((w: 'admin' | 'doctor' | 'nurse' | 'receptionist' | 'lab') => void) | undefined;
}

export interface LabNavOpts {
  orderId?: string | undefined;
  patientId?: string | undefined;
}

export function LabLayout({ onSwitchWorkstation }: LabLayoutProps) {
  const { logout } = useAuth();
  const { syncStatus, isOnline, isSyncing, triggerSync } = useSync();
  const [currentTab, setCurrentTab] = useState<LabTab>('dashboard');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | undefined>(undefined);
  const [selectedPatientId, setSelectedPatientId] = useState<string | undefined>(undefined);

  const navigateLab = useCallback((tab: string, opts?: LabNavOpts) => {
    setCurrentTab(tab as LabTab);
    if (opts?.orderId !== undefined) setSelectedOrderId(opts.orderId);
    if (opts?.patientId !== undefined) setSelectedPatientId(opts.patientId);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="h-screen h-[100dvh] w-full flex overflow-hidden bg-[#F4F7FC] text-slate-800 font-sans antialiased selection:bg-blue-600 selection:text-white print:h-auto print:overflow-visible">
      {/* ── Fixed Dark Navy Sidebar (matching Web) ── */}
      <div className="print:hidden">
        <LabSidebar
          currentTab={currentTab}
          onSelectTab={(tab) => setCurrentTab(tab)}
          onLogout={logout}
          isCollapsed={isCollapsed}
          onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
          pendingSyncOps={syncStatus?.pendingOperations || 0}
          isOnline={isOnline}
        />
      </div>

      {/* ── Right-hand shell: header + viewport content ── */}
      <div
        className={`flex flex-col flex-1 min-w-0 min-h-0 transition-all duration-300 ease-in-out print:ml-0 ${
          isCollapsed ? 'ml-20' : 'ml-64'
        }`}
      >
        {/* Top Header — sticky, fixed height */}
        <LabHeader
          onOpenSearch={() => setSearchOpen(true)}
          onNavigateTab={navigateLab}
          onLogout={logout}
          syncReady={syncStatus?.ready ?? true}
          isOnline={isOnline}
          isSyncing={isSyncing}
          pendingSyncOps={syncStatus?.pendingOperations || 0}
          onTriggerSync={triggerSync}
          currentWorkstation="lab"
          onSwitchWorkstation={onSwitchWorkstation}
        />

        {/* Viewport content shell with smooth vertical scrolling */}
        <main className="flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto print:overflow-visible">
          {currentTab === 'dashboard' && (
            <DashboardPage
              onNavigateTab={navigateLab}
              onOpenNewOrder={() => navigateLab('tests')}
              onOpenCollectSample={() => navigateLab('samples')}
              onOpenEnterResult={() => navigateLab('results')}
            />
          )}
          {currentTab === 'tests' && (
            <TestsPage
              initialOrderId={selectedOrderId}
              onNavigateTab={navigateLab}
            />
          )}
          {currentTab === 'samples' && (
            <SamplesPage
              initialOrderId={selectedOrderId}
              onNavigateTab={navigateLab}
            />
          )}
          {currentTab === 'results' && (
            <ResultsPage
              initialOrderId={selectedOrderId}
              onNavigateTab={navigateLab}
            />
          )}
          {currentTab === 'patients' && (
            <PatientsPage
              initialPatientId={selectedPatientId}
              onNavigateTab={navigateLab}
            />
          )}
          {currentTab === 'inventory' && <InventoryPage />}
          {currentTab === 'reports' && <ReportsPage />}
          {currentTab === 'messages' && <MessagesPage onNavigateTab={navigateLab} />}
          {currentTab === 'profile' && <ProfilePage />}
          {currentTab === 'settings' && <SettingsPage />}
        </main>
      </div>

      {/* Global Quick Search (Ctrl + K) */}
      <LabSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigateTab={navigateLab}
      />
    </div>
  );
}

export default LabLayout;
