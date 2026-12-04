'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  BarChart2,
  Calendar,
  Clock,
  CheckCircle2,
  Eye,
  Printer,
  AlertTriangle,
  FileText,
  Download,
  TestTube2,
  Users,
  LineChart,
  Sparkles,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import LabStatCard from '../../../components/lab/LabStatCard';
import LabReportModal from '../../../components/doctor/LabReportModal';
import { useAuth } from '../../../lib/auth/auth-context';
import { fetchLabOrders } from '@/lib/api/clinical';
import {
  formatLabDateTime,
  getOrderPrimaryTest,
  getOrderDepartment,
  getErrorMessage,
} from '../../../components/lab/labHelpers';
import type { LabOrderDTO } from '@mcms/contracts';

export default function LabReportsPage() {
  const { accessToken } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [viewingOrder, setViewingOrder] = useState<LabOrderDTO | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const todayDisplay = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const dayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });

  const loadOrders = useCallback(async () => {
    if (!accessToken) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchLabOrders(accessToken);
      setOrders(data);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Failed to load laboratory analytics.'));
    } finally {
      setIsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const filteredOrders = useMemo(() => {
    if (departmentFilter === 'All') return orders;
    return orders.filter((o) => getOrderDepartment(o) === departmentFilter);
  }, [orders, departmentFilter]);

  // Live KPI metrics
  const kpiMetrics = useMemo(() => {
    const totalTests = filteredOrders.reduce(
      (sum, o) => sum + Math.max(o.results?.length || 0, o.requestedTests?.length || 0, 1),
      0,
    );
    const totalSamples = filteredOrders.reduce((sum, o) => sum + (o.samples?.length || 0), 0);
    const abnormalCount = filteredOrders.reduce(
      (sum, o) => sum + (o.results?.filter((r) => r.isAbnormal).length || 0),
      0,
    );
    const verifiedOrders = filteredOrders.filter((o) => o.status === 'VERIFIED').length;
    const releaseRate =
      filteredOrders.length > 0
        ? Math.round((verifiedOrders / filteredOrders.length) * 100)
        : 0;

    // Average turnaround time (orderedAt -> verifiedAt or performedAt)
    const durationsMin: number[] = [];
    filteredOrders.forEach((o) => {
      const start = new Date(o.orderedAt).getTime();
      const endIso = o.results?.[0]?.verifiedAt || o.results?.[0]?.performedAt;
      if (endIso && !Number.isNaN(start)) {
        const end = new Date(endIso).getTime();
        if (!Number.isNaN(end) && end >= start) {
          durationsMin.push((end - start) / 60000);
        }
      }
    });
    const avgMin =
      durationsMin.length > 0
        ? Math.round(durationsMin.reduce((a, b) => a + b, 0) / durationsMin.length)
        : 0;
    const avgTatLabel =
      durationsMin.length === 0
        ? '—'
        : avgMin >= 60
        ? `${(avgMin / 60).toFixed(1)}h`
        : `${avgMin}m`;

    return { totalTests, totalSamples, abnormalCount, releaseRate, avgTatLabel, verifiedOrders };
  }, [filteredOrders]);

  // 7-day volume trend
  const volumeTrendData = useMemo(() => {
    const buckets: {
      key: string;
      day: string;
      pending: number;
      inLab: number;
      completed: number;
      total: number;
    }[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      buckets.push({
        key: d.toISOString().split('T')[0]!,
        day: i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' }),
        pending: 0,
        inLab: 0,
        completed: 0,
        total: 0,
      });
    }

    filteredOrders.forEach((o) => {
      const key = o.orderedAt.split('T')[0];
      const b = buckets.find((x) => x.key === key);
      if (!b) return;
      b.total += 1;
      if (o.status === 'VERIFIED' || o.status === 'RESULTED') b.completed += 1;
      else if (o.status === 'IN_LAB' || o.status === 'SAMPLE_COLLECTED') b.inLab += 1;
      else if (o.status === 'ORDERED') b.pending += 1;
    });

    return buckets;
  }, [filteredOrders]);

  // Category distribution
  const categoryDist = useMemo(() => {
    const map: Record<string, number> = {};
    filteredOrders.forEach((o) => {
      const dept = getOrderDepartment(o);
      map[dept] = (map[dept] || 0) + 1;
    });
    const palette = ['#2563EB', '#06B6D4', '#8B5CF6', '#F59E0B', '#10B981'];
    const total = filteredOrders.length || 1;
    return Object.entries(map).map(([name, value], i) => ({
      name,
      value,
      percentage: `${Math.round((value / total) * 100)}%`,
      color: palette[i % palette.length] || '#64748B',
    }));
  }, [filteredOrders]);

  // Technologist throughput computed from real performedBy / verifiedBy
  const staffThroughput = useMemo(() => {
    const counts: Record<string, { name: string; entered: number; verified: number; abnormal: number }> = {};
    filteredOrders.forEach((o) => {
      (o.results ?? []).forEach((r) => {
        const perfName = r.performedByName || 'Laboratory Staff';
        if (!counts[perfName]) {
          counts[perfName] = { name: perfName, entered: 0, verified: 0, abnormal: 0 };
        }
        counts[perfName]!.entered += 1;
        if (r.isAbnormal) counts[perfName]!.abnormal += 1;
        if (r.verifiedAt) {
          const verName = r.verifiedByName || perfName;
          if (!counts[verName]) {
            counts[verName] = { name: verName, entered: 0, verified: 0, abnormal: 0 };
          }
          counts[verName]!.verified += 1;
        }
      });
    });
    return Object.values(counts);
  }, [filteredOrders]);

  const resultedOrders = useMemo(
    () => filteredOrders.filter((o) => o.results && o.results.length > 0),
    [filteredOrders],
  );

  const handleExportCsv = () => {
    const header = [
      'Order Number',
      'Patient Name',
      'PID',
      'Category',
      'Status',
      'Priority',
      'Ordering Doctor',
      'Ordered At',
      'Findings',
    ];
    const rows = filteredOrders.map((o) => [
      o.orderNumber,
      o.patientName,
      o.patientPid,
      getOrderDepartment(o),
      o.status,
      o.priority,
      o.orderingDoctorName || '',
      o.orderedAt,
      (o.results ?? [])
        .map((r) => `${r.testName}: ${r.value} ${r.unit || ''}`.trim())
        .join(' | '),
    ]);

    const csv = [header, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mcms-lab-report-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported laboratory report CSV.');
  };

  return (
    <div className="min-h-screen w-full max-w-[1920px] mx-auto p-3 sm:p-5 lg:p-6 flex flex-col gap-4 bg-[#F4F7FB]">
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
            <BarChart2 className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
                Laboratory Analytics &amp; Reports
              </h1>
              <button
                onClick={() => void loadOrders()}
                disabled={isLoading}
                className="p-1.5 rounded-lg hover:bg-slate-200/60 text-slate-400 hover:text-blue-600 transition cursor-pointer"
                title="Refresh metrics"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Live laboratory turnaround metrics, specimen volume, and printable diagnostic reports.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-start md:self-auto flex-wrap">
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200/90 text-xs font-semibold text-slate-700"
          >
            <option value="All">All Categories</option>
            {Array.from(new Set(orders.map(getOrderDepartment))).map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
            <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="text-left">
              <div className="text-xs font-bold text-slate-800 leading-none">{todayDisplay}</div>
              <div className="text-[10px] text-slate-400 font-medium mt-0.5 leading-none">{dayName}</div>
            </div>
          </div>

          <button
            onClick={handleExportCsv}
            disabled={filteredOrders.length === 0}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-blue-500/25 transition cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            onClick={() => void loadOrders()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5 xl:gap-3">
        <LabStatCard
          title="Total Test Requests"
          value={isLoading ? '—' : kpiMetrics.totalTests}
          color="cyan"
          change={{ value: kpiMetrics.totalTests, change: 'Live', trend: 'up', label: 'requested/resulted' }}
        />
        <LabStatCard
          title="Avg Turnaround"
          value={isLoading ? '—' : kpiMetrics.avgTatLabel}
          color="amber"
          change={{ value: 0, change: 'TAT', trend: 'up', label: 'order to result' }}
        />
        <LabStatCard
          title="Abnormal Findings"
          value={isLoading ? '—' : kpiMetrics.abnormalCount}
          color="rose"
          change={{ value: kpiMetrics.abnormalCount, change: kpiMetrics.abnormalCount > 0 ? 'Flagged' : '0', trend: kpiMetrics.abnormalCount > 0 ? 'down' : 'up', label: 'critical results' }}
        />
        <LabStatCard
          title="Specimens Tracked"
          value={isLoading ? '—' : kpiMetrics.totalSamples}
          color="blue"
          change={{ value: kpiMetrics.totalSamples, change: 'Samples', trend: 'up', label: 'accessioned' }}
        />
        <LabStatCard
          title="Verification Rate"
          value={isLoading ? '—' : `${kpiMetrics.releaseRate}%`}
          color="emerald"
          change={{ value: kpiMetrics.verifiedOrders, change: `${kpiMetrics.verifiedOrders} orders`, trend: 'up', label: 'verified & released' }}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-xs sm:text-sm">
              <LineChart className="w-4 h-4 text-blue-600" />
              <span>7-Day Order &amp; Processing Volume</span>
            </div>
          </div>

          <div className="h-56 w-full mt-3">
            {isLoading ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin mr-2 text-blue-600" />
                Calculating telemetry...
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={volumeTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="completed" name="Resulted / Verified" fill="#10B981" radius={[3, 3, 0, 0]} barSize={12} />
                  <Bar dataKey="inLab" name="In Lab / Collected" fill="#2563EB" radius={[3, 3, 0, 0]} barSize={12} />
                  <Bar dataKey="pending" name="Ordered" fill="#F59E0B" radius={[3, 3, 0, 0]} barSize={12} />
                  <Line type="monotone" dataKey="total" name="Total Orders" stroke="#06B6D4" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 flex flex-col justify-between">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-slate-800 font-bold text-xs sm:text-sm">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <span>Category Distribution</span>
          </div>

          {categoryDist.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No category metrics recorded yet.
            </div>
          ) : (
            <>
              <div className="relative h-40 w-full mt-2 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryDist}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={65}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {categoryDist.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-base font-extrabold text-slate-800 leading-tight">
                    {filteredOrders.length}
                  </span>
                  <span className="text-[9px] font-bold text-slate-400">Orders</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px]">
                {categoryDist.map((item) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="text-slate-600 font-medium truncate">{item.name}</span>
                    </div>
                    <span className="font-bold text-slate-800 text-[10px]">
                      {item.percentage} ({item.value})
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Reports & Staff Performance Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-xs sm:text-sm">
              <FileText className="w-4 h-4 text-blue-600" />
              <span>Diagnostic Test Reports ({resultedOrders.length})</span>
            </div>
            <Link href="/lab/results" className="text-[11px] font-semibold text-blue-600 hover:underline">
              Open Results Workbench
            </Link>
          </div>

          <div className="pt-2 overflow-x-auto">
            {resultedOrders.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No completed or resulted laboratory reports yet.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] uppercase font-bold text-slate-400">
                    <th className="py-2.5">Order #</th>
                    <th className="py-2.5">Patient</th>
                    <th className="py-2.5">Tests</th>
                    <th className="py-2.5">Status</th>
                    <th className="py-2.5">Ordered</th>
                    <th className="py-2.5 text-center">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {resultedOrders.slice(0, 10).map((ord) => {
                    const hasAbnormal = ord.results?.some((r) => r.isAbnormal);
                    return (
                      <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 font-mono font-bold text-blue-600 whitespace-nowrap text-[11px]">
                          {ord.orderNumber}
                        </td>
                        <td className="py-2.5 font-bold text-slate-800 whitespace-nowrap text-[11px]">
                          {ord.patientName}
                        </td>
                        <td className="py-2.5 text-slate-600 max-w-[160px] truncate text-[11px]">
                          {getOrderPrimaryTest(ord)}
                        </td>
                        <td className="py-2.5 whitespace-nowrap">
                          {hasAbnormal ? (
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200/80">
                              Abnormal
                            </span>
                          ) : ord.status === 'VERIFIED' ? (
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                              Verified
                            </span>
                          ) : (
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200/80">
                              Resulted
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 whitespace-nowrap text-[10px] text-slate-500">
                          {formatLabDateTime(ord.orderedAt)}
                        </td>
                        <td className="py-2.5 text-center whitespace-nowrap">
                          <button
                            onClick={() => setViewingOrder(ord)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-blue-600 bg-blue-50/80 hover:bg-blue-100 border border-blue-200/60 transition cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View / Print</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Technologist Activity Summary */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-xs sm:text-sm">
              <Users className="w-4 h-4 text-blue-600" />
              <span>Technologist Throughput</span>
            </div>
          </div>

          <div className="pt-2 overflow-x-auto">
            {staffThroughput.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No technologist result activity recorded yet.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] uppercase font-bold text-slate-400">
                    <th className="py-2.5">Technologist</th>
                    <th className="py-2.5 text-center">Entered</th>
                    <th className="py-2.5 text-center">Verified</th>
                    <th className="py-2.5 text-center">Abnormal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staffThroughput.map((row) => (
                    <tr key={row.name}>
                      <td className="py-2.5 font-bold text-slate-800">{row.name}</td>
                      <td className="py-2.5 text-center font-semibold text-blue-600">{row.entered}</td>
                      <td className="py-2.5 text-center font-semibold text-emerald-600">{row.verified}</td>
                      <td className="py-2.5 text-center font-semibold text-rose-600">{row.abnormal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <LabReportModal
        isOpen={Boolean(viewingOrder)}
        onClose={() => setViewingOrder(null)}
        order={viewingOrder}
      />
    </div>
  );
}
