'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  User,
  Calendar,
  Phone,
  Mail,
  Building2,
  ShieldCheck,
  FileText,
  Clock,
  CheckCircle2,
  FlaskConical,
  Briefcase,
  UserCheck,
  Award,
  Activity,
} from 'lucide-react';
import { useAuth } from '../../../lib/auth/auth-context';
import { fetchLabOrders } from '@/lib/api/clinical';
import { formatLabDateTime } from '../../../components/lab/labHelpers';
import type { LabOrderDTO } from '@mcms/contracts';

export default function LabProfileSettingsPage() {
  const { user, accessToken } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    fetchLabOrders(accessToken)
      .then((data) => {
        if (active) setOrders(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  const todayDisplay = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const dayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });

  const displayName = user?.displayName || user?.email || 'Lab Technician';
  const jobTitle = user?.staffProfile?.jobTitle || 'Medical Laboratory Technologist';
  const department = user?.staffProfile?.department || 'Diagnostic Pathology & Laboratory';
  const employeeId = user?.staffProfile?.employeeNumber || '—';
  const licenseNumber = user?.staffProfile?.licenseNumber || '—';
  const phone = user?.staffProfile?.phoneNumber || '—';
  const email = user?.email || '—';
  const tenantName = user?.tenant?.name || 'MCMS Clinic';
  const primaryBranch =
    user?.branches?.find((b) => b.isPrimary)?.name || user?.branches?.[0]?.name || 'Main Branch';

  const activityStats = useMemo(() => {
    let performedByMe = 0;
    let verifiedByMe = 0;
    const recentActions: { id: string; title: string; subtitle: string; time: string; type: 'verify' | 'enter' }[] = [];

    orders.forEach((o) => {
      (o.results ?? []).forEach((r) => {
        if (!user?.id || r.performedById === user.id) {
          if (r.performedById === user?.id) performedByMe += 1;
          recentActions.push({
            id: `perf-${r.id}`,
            title: `Recorded ${r.testName} (${r.value} ${r.unit || ''})`,
            subtitle: `${o.patientName} • ${o.orderNumber}`,
            time: r.performedAt,
            type: 'enter',
          });
        }
        if (r.verifiedAt && (!user?.id || r.verifiedById === user.id)) {
          if (r.verifiedById === user?.id) verifiedByMe += 1;
          recentActions.push({
            id: `ver-${r.id}`,
            title: `Verified & released ${r.testName}`,
            subtitle: `${o.patientName} • ${o.orderNumber}`,
            time: r.verifiedAt,
            type: 'verify',
          });
        }
      });
    });

    recentActions.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

    return {
      totalOrders: orders.length,
      performedByMe,
      verifiedByMe,
      pendingOrders: orders.filter(
        (o) => o.status !== 'VERIFIED' && o.status !== 'CANCELLED',
      ).length,
      recentActions: recentActions.slice(0, 8),
    };
  }, [orders, user?.id]);

  return (
    <div className="min-h-screen w-full max-w-[1920px] mx-auto p-3 sm:p-5 lg:p-6 flex flex-col gap-4 bg-[#F4F7FB]">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
            <UserCheck className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
              Technologist Profile &amp; Credentials
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Authenticated staff identity, assigned branches, RBAC permissions, and diagnostic audit summary.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 shadow-2xs self-start md:self-auto">
          <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
          <div className="text-left">
            <div className="text-xs font-bold text-slate-800 leading-none">{todayDisplay}</div>
            <div className="text-[10px] text-slate-400 font-medium mt-0.5 leading-none">{dayName}</div>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Profile Card */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 flex flex-col items-center text-center">
            <img
              src={`https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&size=256&background=dbeafe&color=1e40af&bold=true`}
              alt={displayName}
              className="w-24 h-24 rounded-full object-cover ring-4 ring-blue-500/20"
            />
            <h2 className="mt-4 text-lg font-extrabold text-slate-900">{displayName}</h2>
            <p className="text-xs font-bold text-blue-600 mt-0.5">{jobTitle}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">{department}</p>
            <span className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Active Session • {primaryBranch}
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-slate-800 font-bold text-sm">
              <Building2 className="w-4 h-4 text-blue-600" />
              <span>Staff Credentials</span>
            </div>
            <div className="flex items-start gap-3">
              <Briefcase className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] text-slate-400 font-medium">Organization / Branch</div>
                <div className="font-bold text-slate-800">
                  {tenantName} • {primaryBranch}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <FileText className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] text-slate-400 font-medium">Employee Number</div>
                <div className="font-mono font-bold text-slate-800">{employeeId}</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Award className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] text-slate-400 font-medium">License Number</div>
                <div className="font-mono font-bold text-slate-800">{licenseNumber}</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[10px] text-slate-400 font-medium">Email</div>
                <div className="font-bold text-slate-800 truncate">{email}</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] text-slate-400 font-medium">Phone</div>
                <div className="font-bold text-slate-800">{phone}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Activity & Permissions */}
        <div className="lg:col-span-8 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-400 uppercase">Branch Orders</div>
              <div className="text-2xl font-black text-slate-900 mt-1">
                {isLoading ? '—' : activityStats.totalOrders}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-400 uppercase">Active Queue</div>
              <div className="text-2xl font-black text-amber-600 mt-1">
                {isLoading ? '—' : activityStats.pendingOrders}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-400 uppercase">Entered By Me</div>
              <div className="text-2xl font-black text-blue-600 mt-1">
                {isLoading ? '—' : activityStats.performedByMe}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-400 uppercase">Verified By Me</div>
              <div className="text-2xl font-black text-emerald-600 mt-1">
                {isLoading ? '—' : activityStats.verifiedByMe}
              </div>
            </div>
          </div>

          {/* Assigned RBAC Roles & Permissions */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-3">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-slate-800 font-bold text-sm">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <span>Assigned Roles &amp; Clinical Permissions</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {(user?.roles ?? [user?.role || 'LAB_TECHNICIAN']).map((role) => (
                <span
                  key={role}
                  className="px-3 py-1 rounded-full text-xs font-extrabold bg-blue-600 text-white"
                >
                  {role}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {(user?.permissions ?? []).map((perm) => (
                <span
                  key={perm}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                >
                  {perm}
                </span>
              ))}
            </div>
          </div>

          {/* Live Diagnostic Activity Feed */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
                <Activity className="w-4 h-4 text-blue-600" />
                <span>Recent Laboratory Diagnostic Activity</span>
              </div>
              <Link href="/lab/results" className="text-xs font-bold text-blue-600 hover:underline">
                View Results
              </Link>
            </div>

            {activityStats.recentActions.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No recent result entry or verification activity recorded yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activityStats.recentActions.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-xs"
                  >
                    <div className="flex items-start gap-2.5">
                      {act.type === 'verify' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <FlaskConical className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-bold text-slate-800">{act.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{act.subtitle}</div>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatLabDateTime(act.time)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
