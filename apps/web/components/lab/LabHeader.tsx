'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Search,
  Bell,
  ChevronDown,
  Menu,
  LogOut,
  User,
  Settings,
  AlertTriangle,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../lib/auth/auth-context';
import { fetchLabOrders } from '../../lib/api/clinical';
import type { LabOrderDTO } from '@mcms/contracts';

interface LabHeaderProps {
  onOpenSearch: () => void;
  onOpenMobileSidebar: () => void;
}

interface LiveAlert {
  id: string;
  title: string;
  description: string;
  severity: 'critical' | 'warning' | 'info';
  href: string;
}

export default function LabHeader({ onOpenSearch, onOpenMobileSidebar }: LabHeaderProps) {
  const { user, accessToken, logout } = useAuth();
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    fetchLabOrders(accessToken)
      .then((data) => {
        if (active) setOrders(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [accessToken]);

  const liveAlerts: LiveAlert[] = useMemo(() => {
    const alerts: LiveAlert[] = [];

    for (const o of orders) {
      const abnormal = o.results?.find((r) => r.isAbnormal && !r.verifiedAt);
      if (abnormal) {
        alerts.push({
          id: `ab-${o.id}`,
          title: `Abnormal: ${abnormal.testName} (${abnormal.value})`,
          description: `${o.patientName} • Order ${o.orderNumber}`,
          severity: 'critical',
          href: `/lab/results?orderId=${encodeURIComponent(o.id)}`,
        });
      }
    }

    for (const o of orders) {
      if (
        (o.priority === 'STAT' || o.priority === 'URGENT') &&
        o.status !== 'VERIFIED' &&
        o.status !== 'CANCELLED'
      ) {
        alerts.push({
          id: `prio-${o.id}`,
          title: `${o.priority} Lab Request (${o.orderNumber})`,
          description: `${o.patientName} • ${o.requestedTests?.[0]?.testName || o.samples?.[0]?.sampleType || 'Diagnostic Panel'}`,
          severity: o.priority === 'STAT' ? 'critical' : 'warning',
          href: `/lab/tests?orderId=${encodeURIComponent(o.id)}`,
        });
      }
    }

    for (const o of orders) {
      if (o.status === 'SAMPLE_COLLECTED') {
        alerts.push({
          id: `col-${o.id}`,
          title: `Specimen Ready for Lab Bench`,
          description: `${o.patientName} • ${o.samples?.[0]?.sampleId || o.orderNumber}`,
          severity: 'info',
          href: `/lab/samples`,
        });
      }
    }

    return alerts.slice(0, 6);
  }, [orders]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // ignore
    }
    window.location.href = '/login';
  };

  const techName = user?.displayName || user?.email || 'Lab Technician';
  const techRole = user?.staffProfile?.jobTitle || 'Laboratory Technologist';
  const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(techName)}&background=dbeafe&color=1e40af&bold=true`;

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shadow-2xs">
      {/* Left: Mobile hamburger & Search bar */}
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          onClick={onOpenMobileSidebar}
          className="lg:hidden p-2 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          title="Open Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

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

      {/* Right: Notifications & User profile pill */}
      <div className="flex items-center gap-3 sm:gap-4 shrink-0">
        {/* Notification Bell */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            className="relative p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            title="Notifications"
          >
            <Bell className="w-5 h-5" />
            {liveAlerts.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white">
                {liveAlerts.length}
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
                  {liveAlerts.length} Active
                </span>
              </div>
              <div className="py-1 divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {liveAlerts.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400 flex flex-col items-center gap-1.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    <span>No urgent laboratory alerts right now.</span>
                  </div>
                ) : (
                  liveAlerts.map((alert) => (
                    <Link
                      key={alert.id}
                      href={alert.href}
                      onClick={() => setNotificationsOpen(false)}
                      className="p-2.5 hover:bg-slate-50 rounded-xl transition flex gap-3"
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
                    </Link>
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
            className="flex items-center gap-3 p-1 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-slate-100/80 transition-colors"
          >
            <img
              src={avatarUrl}
              alt={techName}
              className="w-9 h-9 rounded-full object-cover ring-2 ring-blue-500/20"
            />
            <div className="hidden sm:block text-left">
              <div className="text-xs font-bold text-slate-800 leading-tight tracking-tight">
                {techName}
              </div>
              <div className="text-[10px] text-slate-400 font-medium leading-tight">
                {techRole}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {profileDropdownOpen && (
            <div className="absolute right-0 mt-2 w-52 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="px-3 py-2 border-b border-slate-100">
                <div className="text-xs font-bold text-slate-800">{techName}</div>
                <div className="text-[11px] text-slate-400">{techRole}</div>
              </div>
              <div className="py-1 space-y-0.5">
                <Link
                  href="/lab/profile"
                  onClick={() => setProfileDropdownOpen(false)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-xl transition"
                >
                  <User className="w-4 h-4 text-slate-500" />
                  My Profile
                </Link>
                <Link
                  href="/lab/profile"
                  onClick={() => setProfileDropdownOpen(false)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-xl transition"
                >
                  <Settings className="w-4 h-4 text-slate-500" />
                  Settings
                </Link>
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition"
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
