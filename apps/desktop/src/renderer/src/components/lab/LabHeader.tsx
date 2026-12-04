import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  Bell,
  ChevronDown,
  LogOut,
  AlertTriangle,
  Clock,
  Database,
  RefreshCw,
  User,
  Settings,
  CheckCircle2,
} from 'lucide-react';
import type { LabOrderDTO } from '@mcms/contracts';
import { useAuth } from '../../auth/AuthContext';
import { fetchLabOrders } from '../../api/clinical';
import { getInitials, getOrderPrimaryTest, formatLabDateTime } from './labHelpers';

export interface LabHeaderProps {
  onOpenSearch?: (() => void) | undefined;
  onNavigateTab?: ((tab: string, opts?: { orderId?: string; patientId?: string }) => void) | undefined;
  onLogout?: (() => void) | undefined;
  syncReady?: boolean | undefined;
  isOnline?: boolean | undefined;
  isSyncing?: boolean | undefined;
  pendingSyncOps?: number | undefined;
  onTriggerSync?: (() => void) | undefined;
  currentWorkstation?: ('admin' | 'receptionist' | 'doctor' | 'nurse' | 'lab') | undefined;
  onSwitchWorkstation?: ((w: 'admin' | 'receptionist' | 'doctor' | 'nurse' | 'lab') => void) | undefined;
}

interface LiveLabAlert {
  id: string;
  orderId: string;
  targetTab: 'results' | 'tests' | 'samples';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
}

export function LabHeader({
  onOpenSearch,
  onNavigateTab,
  onLogout,
  syncReady = true,
  isOnline = true,
  isSyncing = false,
  pendingSyncOps = 0,
  onTriggerSync,
  currentWorkstation = 'lab',
  onSwitchWorkstation,
}: LabHeaderProps) {
  const { user, accessToken } = useAuth();
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const loadAlerts = useCallback(async () => {
    if (!accessToken) return;
    try {
      const data = await fetchLabOrders(accessToken);
      setOrders(Array.isArray(data) ? data : []);
    } catch {
      // keep existing alerts without crashing header
    }
  }, [accessToken]);

  useEffect(() => {
    void loadAlerts();
    const timer = setInterval(() => void loadAlerts(), 45000);
    return () => clearInterval(timer);
  }, [loadAlerts]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const alerts = useMemo<LiveLabAlert[]>(() => {
    const list: LiveLabAlert[] = [];

    for (const o of orders) {
      const abnormal = o.results.filter((r) => r.isAbnormal);
      if (abnormal.length > 0 && o.status !== 'VERIFIED' && o.status !== 'CANCELLED') {
        list.push({
          id: `abn-${o.id}`,
          orderId: o.id,
          targetTab: 'results',
          severity: 'critical',
          title: `Abnormal Result: ${o.patientName}`,
          description: `${abnormal[0]!.testName}: ${abnormal[0]!.value} ${abnormal[0]!.unit || ''}`.trim(),
        });
      }
    }

    for (const o of orders) {
      if (
        (o.priority === 'STAT' || o.priority === 'URGENT' || o.priority === 'HIGH') &&
        o.status !== 'VERIFIED' &&
        o.status !== 'COMPLETED' &&
        o.status !== 'CANCELLED'
      ) {
        list.push({
          id: `urg-${o.id}`,
          orderId: o.id,
          targetTab: o.status === 'PENDING' ? 'samples' : 'tests',
          severity: 'warning',
          title: `${o.priority} Order (${o.orderNumber})`,
          description: `${o.patientName} • ${getOrderPrimaryTest(o)}`,
        });
      }
    }

    for (const o of orders) {
      const unverified = o.results.filter((r) => !r.verifiedAt);
      if (unverified.length > 0 && o.status === 'RESULTED') {
        list.push({
          id: `ver-${o.id}`,
          orderId: o.id,
          targetTab: 'results',
          severity: 'info',
          title: `Awaiting Verification: ${o.orderNumber}`,
          description: `${o.patientName} • ${unverified.length} parameter(s) • ${formatLabDateTime(o.orderedAt)}`,
        });
      }
    }

    return list.slice(0, 10);
  }, [orders]);

  const displayName = user?.displayName || user?.email || 'Lab Technician';
  const roleLabel =
    user?.staffProfile?.jobTitle ||
    (user?.role?.toUpperCase().includes('LAB') ? 'Lab Technician' : user?.role || 'Laboratory Staff');
  const initials = getInitials(displayName);

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shadow-2xs select-none print:hidden">
      {/* Left: Global Search Bar */}
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <div
          onClick={onOpenSearch}
          className="flex-1 flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 text-slate-400 hover:text-slate-600 cursor-pointer transition-all shadow-2xs group"
        >
          <Search className="w-4 h-4 text-slate-400 group-hover:text-blue-500 transition-colors shrink-0" />
          <span className="text-xs sm:text-sm text-slate-400 group-hover:text-slate-600 truncate flex-1 font-normal">
            Search test orders, patients, or sample IDs...
          </span>
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-semibold text-slate-400 bg-white border border-slate-200 rounded-md shadow-2xs">
            Ctrl + K
          </kbd>
        </div>
      </div>

      {/* Right: Desktop Controls, Workstation Switcher, Notifications & User profile pill */}
      <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
        {/* Offline SQLite Status Pill */}
        <div
          onClick={onTriggerSync}
          title={isOnline ? 'Local SQLite sync cache active' : 'Offline mode — changes queued locally'}
          className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 text-slate-600 border border-slate-200/80 text-xs font-semibold cursor-pointer hover:bg-slate-100 transition-colors"
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
            }`}
          />
          <span className="hidden sm:inline">
            {!isOnline ? 'Offline Mode' : syncReady ? 'SQLite Active' : 'Connecting...'}
          </span>
          <Database className="w-3.5 h-3.5 text-emerald-600 sm:hidden" />
          {pendingSyncOps > 0 && (
            <span className="ml-1 px-1.5 py-0.2 bg-blue-100 text-blue-700 text-[10px] rounded-full font-bold">
              {pendingSyncOps}
            </span>
          )}
          {onTriggerSync && (
            <RefreshCw
              className={`w-3 h-3 text-slate-400 hover:text-slate-700 ml-0.5 ${
                isSyncing ? 'animate-spin text-blue-600' : ''
              }`}
            />
          )}
        </div>

        {/* Workstation Switcher */}
        {onSwitchWorkstation && (
          <div className="hidden lg:flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 text-[11px] font-bold">
            {(['admin', 'receptionist', 'doctor', 'nurse', 'lab'] as const).map((ws) => (
              <button
                key={ws}
                onClick={() => onSwitchWorkstation(ws)}
                type="button"
                className={`px-2 py-1 rounded-lg transition-all cursor-pointer capitalize ${
                  currentWorkstation === ws
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ws === 'receptionist' ? 'Reception' : ws}
              </button>
            ))}
          </div>
        )}

        {/* Notification Bell */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => {
              const next = !notificationsOpen;
              setNotificationsOpen(next);
              if (next) void loadAlerts();
            }}
            className="relative p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            title="Laboratory Alerts"
          >
            <Bell className="w-5 h-5" />
            {alerts.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white">
                {alerts.length}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Laboratory Alerts
                </span>
                <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                  {alerts.length} Live
                </span>
              </div>
              <div className="py-1 divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {alerts.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400 flex flex-col items-center gap-1.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    <span>All abnormal and urgent orders reviewed</span>
                  </div>
                ) : (
                  alerts.map((alert) => (
                    <div
                      key={alert.id}
                      onClick={() => {
                        setNotificationsOpen(false);
                        onNavigateTab?.(alert.targetTab, { orderId: alert.orderId });
                      }}
                      className="p-2.5 hover:bg-slate-50 rounded-xl transition flex gap-3 cursor-pointer"
                    >
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          alert.severity === 'critical'
                            ? 'bg-rose-50 text-rose-500'
                            : alert.severity === 'warning'
                            ? 'bg-amber-50 text-amber-500'
                            : 'bg-blue-50 text-blue-500'
                        }`}
                      >
                        {alert.severity === 'critical' ? (
                          <AlertTriangle className="w-4 h-4" />
                        ) : (
                          <Clock className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-800 truncate">{alert.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">{alert.description}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Pill Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
            className="flex items-center gap-3 p-1 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-slate-100/80 transition-colors cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-blue-600 to-cyan-500 text-white font-extrabold text-xs flex items-center justify-center ring-2 ring-blue-500/20 shrink-0">
              {initials}
            </div>
            <div className="hidden sm:block text-left">
              <div className="text-xs font-bold text-slate-800 leading-tight tracking-tight max-w-[140px] truncate">
                {displayName}
              </div>
              <div className="text-[10px] text-slate-400 font-medium leading-tight max-w-[140px] truncate">
                {roleLabel}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {profileDropdownOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="px-3 py-2 border-b border-slate-100">
                <div className="text-xs font-bold text-slate-800 truncate">{displayName}</div>
                <div className="text-[11px] text-slate-400 truncate">{user?.email || roleLabel}</div>
              </div>
              <div className="py-1">
                <button
                  onClick={() => {
                    setProfileDropdownOpen(false);
                    onNavigateTab?.('profile');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-xl transition cursor-pointer"
                >
                  <User className="w-4 h-4 text-slate-400" />
                  My Profile
                </button>
                <button
                  onClick={() => {
                    setProfileDropdownOpen(false);
                    onNavigateTab?.('settings');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-xl transition cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-slate-400" />
                  Settings & QC
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  onClick={() => {
                    setProfileDropdownOpen(false);
                    onLogout?.();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-rose-500" />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default LabHeader;
