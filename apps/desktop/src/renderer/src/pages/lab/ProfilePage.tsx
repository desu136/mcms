import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  UserCheck,
  Mail,
  Phone,
  Building2,
  ShieldCheck,
  Clock,
  FlaskConical,
  CheckCircle2,
  Bell,
  Save,
  RefreshCw,
} from 'lucide-react';
import type { LabOrderDTO } from '@mcms/contracts';
import { useAuth } from '../../auth/AuthContext';
import { fetchLabOrders } from '../../api/clinical';
import { getInitials, formatLabDateTime } from '../../components/lab/labHelpers';

type TabKey = 'profile' | 'permissions' | 'preferences' | 'activity';

interface LocalPrefs {
  shiftWindow: string;
  benchAssignment: string;
  notifyAbnormal: boolean;
  notifyStatOrders: boolean;
}

const PREFS_KEY = 'mcms_desktop_lab_profile_prefs';

export function ProfilePage() {
  const { user, accessToken } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('profile');
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<LocalPrefs>(() => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) return JSON.parse(raw) as LocalPrefs;
    } catch {
      // ignore
    }
    return {
      shiftWindow: '08:00 AM – 05:00 PM',
      benchAssignment: 'Clinical Chemistry & Hematology Bench',
      notifyAbnormal: true,
      notifyStatOrders: true,
    };
  });

  const loadActivity = useCallback(async () => {
    if (!accessToken) return;
    setLoadingActivity(true);
    try {
      const data = await fetchLabOrders(accessToken);
      setOrders(Array.isArray(data) ? data : []);
    } catch {
      // non-fatal
    } finally {
      setLoadingActivity(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  const displayName = user?.displayName || user?.email || 'Lab Technician';
  const initials = getInitials(displayName);
  const primaryBranch =
    user?.branches?.find((b) => b.id === user.activeBranchId) ||
    user?.branches?.find((b) => b.isPrimary) ||
    user?.branches?.[0];

  const myActivity = useMemo(() => {
    const events: Array<{ id: string; title: string; detail: string; time: string; rawTime: number }> = [];
    for (const o of orders) {
      for (const r of o.results) {
        if (!user?.displayName || r.performedByName === user.displayName) {
          events.push({
            id: `perf-${r.id}`,
            title: `Recorded ${r.testName} (${o.orderNumber})`,
            detail: `${o.patientName} • Result: ${r.value} ${r.unit || ''}`.trim(),
            time: formatLabDateTime(r.performedAt),
            rawTime: new Date(r.performedAt).getTime(),
          });
        }
        if (r.verifiedAt && (!user?.displayName || r.verifiedByName === user.displayName)) {
          events.push({
            id: `ver-${r.id}`,
            title: `Verified ${r.testName} (${o.orderNumber})`,
            detail: `${o.patientName} • Released to ordering doctor`,
            time: formatLabDateTime(r.verifiedAt),
            rawTime: new Date(r.verifiedAt).getTime(),
          });
        }
      }
    }
    return events.sort((a, b) => b.rawTime - a.rawTime).slice(0, 20);
  }, [orders, user?.displayName]);

  const handleSavePrefs = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    setSavedBanner('Workstation shift & alert preferences saved locally.');
    setTimeout(() => setSavedBanner(null), 3000);
  };

  return (
    <div className="min-h-full w-full max-w-[1920px] mx-auto p-3 sm:p-5 lg:p-6 flex flex-col gap-5 bg-[#F4F7FB]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
            <UserCheck className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
              Technologist Profile & Access
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Authenticated staff identity, assigned clinic branches, RBAC permissions, and audit log.
            </p>
          </div>
        </div>
        <button
          onClick={() => void loadActivity()}
          disabled={loadingActivity}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-2xs transition cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingActivity ? 'animate-spin' : ''}`} />
          Refresh Activity
        </button>
      </div>

      {savedBanner && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
          {savedBanner}
        </div>
      )}

      {/* Identity Hero Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 to-cyan-500 text-white font-black text-xl flex items-center justify-center shrink-0 shadow-md">
            {initials}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-extrabold text-slate-900">{displayName}</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold">
                {user?.role || 'LAB_TECHNICIAN'}
              </span>
            </div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">
              {user?.staffProfile?.jobTitle || 'Clinical Laboratory Technologist'} •{' '}
              {user?.staffProfile?.department || 'Pathology & Diagnostics'}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 mt-2">
              <span className="flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                {user?.email || '—'}
              </span>
              {user?.staffProfile?.phoneNumber && (
                <span className="flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  {user.staffProfile.phoneNumber}
                </span>
              )}
              {primaryBranch && (
                <span className="flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  {primaryBranch.name} ({primaryBranch.code})
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-center shrink-0">
          <div className="px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-lg font-black text-slate-900">{orders.length}</div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Clinic Orders</div>
          </div>
          <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
            <div className="text-lg font-black text-emerald-700">{myActivity.length}</div>
            <div className="text-[10px] font-bold uppercase text-emerald-600">Logged Actions</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap gap-2">
          {(
            [
              ['profile', 'Account & Facility'],
              ['permissions', 'RBAC Permissions'],
              ['preferences', 'Local Shift Preferences'],
              ['activity', 'Recent Lab Activity'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === key ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Organization & Tenant</div>
                <div className="font-bold text-slate-900 text-sm">{user?.tenant?.name || 'MCMS Clinic'}</div>
                <div className="text-slate-600">Tenant Code: {user?.tenant?.code || '—'}</div>
                <div className="text-slate-600">Employee #: {user?.staffProfile?.employeeNumber || '—'}</div>
                <div className="text-slate-600">License #: {user?.staffProfile?.licenseNumber || '—'}</div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Assigned Branches</div>
                {user?.branches && user.branches.length > 0 ? (
                  user.branches.map((b) => (
                    <div key={b.id} className="flex items-center justify-between py-1 border-b border-slate-200/60 last:border-none">
                      <span className="font-bold text-slate-800">{b.name}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {b.code} {b.isPrimary ? '• Primary' : ''}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="text-slate-500">All tenant branches</div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'permissions' && (
            <div className="space-y-3">
              <div className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Active Roles: {(user?.roles && user.roles.length > 0 ? user.roles : [user?.role || 'LAB_TECHNICIAN']).join(', ')}
              </div>
              <div className="flex flex-wrap gap-2">
                {(user?.permissions || []).length === 0 ? (
                  <span className="text-xs text-slate-400">Role-based defaults active.</span>
                ) : (
                  (user?.permissions || []).map((perm) => (
                    <span
                      key={perm}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono text-[11px] font-semibold text-slate-700"
                    >
                      {perm}
                    </span>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'preferences' && (
            <form onSubmit={handleSavePrefs} className="max-w-lg space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Bench / Section Assignment</label>
                <input
                  type="text"
                  value={prefs.benchAssignment}
                  onChange={(e) => setPrefs((p) => ({ ...p, benchAssignment: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Shift Schedule</label>
                <input
                  type="text"
                  value={prefs.shiftWindow}
                  onChange={(e) => setPrefs((p) => ({ ...p, shiftWindow: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                />
              </div>
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.notifyAbnormal}
                    onChange={(e) => setPrefs((p) => ({ ...p, notifyAbnormal: e.target.checked }))}
                  />
                  <Bell className="w-3.5 h-3.5 text-rose-500" /> Highlight abnormal values in header alerts
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.notifyStatOrders}
                    onChange={(e) => setPrefs((p) => ({ ...p, notifyStatOrders: e.target.checked }))}
                  />
                  <Clock className="w-3.5 h-3.5 text-amber-500" /> Prioritize STAT / Urgent requisitions
                </label>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Save Local Preferences
              </button>
            </form>
          )}

          {activeTab === 'activity' && (
            <div className="space-y-2">
              {myActivity.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">No laboratory actions recorded yet.</div>
              ) : (
                myActivity.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {ev.id.startsWith('ver-') ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <FlaskConical className="w-4 h-4 text-blue-600 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{ev.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">{ev.detail}</div>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">{ev.time}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ProfilePage;
