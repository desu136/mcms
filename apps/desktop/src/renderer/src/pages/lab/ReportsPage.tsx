import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BarChart2,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FlaskConical,
  Download,
  Printer,
  RefreshCw,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import type { LabOrderDTO } from '@mcms/contracts';
import { useAuth } from '../../auth/AuthContext';
import { fetchLabOrders } from '../../api/clinical';
import LabStatCard from '../../components/lab/LabStatCard';
import { LabReportModal } from '../../components/lab/LabReportModal';
import {
  getOrderPrimaryTest,
  getOrderDepartment,
  formatLabDateTime,
  getErrorMessage,
} from '../../components/lab/labHelpers';

const CHART_COLORS = ['#2563EB', '#06B6D4', '#8B5CF6', '#10B981', '#F59E0B', '#EC4899'];

export function ReportsPage() {
  const { accessToken, user } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [reportOrder, setReportOrder] = useState<LabOrderDTO | null>(null);

  const loadOrders = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLabOrders(accessToken);
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load laboratory analytics.'));
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const departments = useMemo(() => {
    const s = new Set<string>();
    orders.forEach((o) => s.add(getOrderDepartment(o)));
    return ['All', ...Array.from(s)];
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (departmentFilter !== 'All' && getOrderDepartment(o) !== departmentFilter) return false;
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      return true;
    });
  }, [orders, departmentFilter, statusFilter]);

  const analytics = useMemo(() => {
    const total = filteredOrders.length;
    const verified = filteredOrders.filter((o) => o.status === 'VERIFIED' || o.status === 'COMPLETED');
    const abnormalCount = filteredOrders.filter((o) => o.results.some((r) => r.isAbnormal)).length;

    // Average Turnaround Time (minutes) from orderedAt to verifiedAt/performedAt
    let tatSumMin = 0;
    let tatCount = 0;
    for (const o of filteredOrders) {
      const start = new Date(o.orderedAt).getTime();
      const endIso = o.results.find((r) => r.verifiedAt)?.verifiedAt || o.results[0]?.performedAt;
      if (endIso && !Number.isNaN(start)) {
        const end = new Date(endIso).getTime();
        if (!Number.isNaN(end) && end >= start) {
          tatSumMin += (end - start) / 60000;
          tatCount++;
        }
      }
    }
    const avgTatLabel =
      tatCount === 0
        ? '—'
        : tatSumMin / tatCount >= 60
        ? `${(tatSumMin / tatCount / 60).toFixed(1)} hrs`
        : `${Math.round(tatSumMin / tatCount)} min`;

    return {
      total,
      verifiedCount: verified.length,
      completionRate: total > 0 ? `${Math.round((verified.length / total) * 100)}%` : '0%',
      abnormalCount,
      avgTatLabel,
    };
  }, [filteredOrders]);

  const weeklyVolume = useMemo(() => {
    const days: Array<{ key: string; day: string; total: number; verified: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      days.push({
        key: d.toISOString().slice(0, 10),
        day: d.toLocaleDateString([], { month: 'short', day: 'numeric' }),
        total: 0,
        verified: 0,
      });
    }
    for (const o of filteredOrders) {
      const k = (o.orderedAt || '').slice(0, 10);
      const slot = days.find((d) => d.key === k);
      if (slot) {
        slot.total += 1;
        if (o.status === 'VERIFIED' || o.status === 'COMPLETED') slot.verified += 1;
      }
    }
    return days;
  }, [filteredOrders]);

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    filteredOrders.forEach((o) => {
      const d = getOrderDepartment(o);
      counts.set(d, (counts.get(d) ?? 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, value], idx) => ({
      name,
      value,
      color: CHART_COLORS[idx % CHART_COLORS.length]!,
    }));
  }, [filteredOrders]);

  const staffMetrics = useMemo(() => {
    const map = new Map<string, { performed: number; verified: number }>();
    for (const o of filteredOrders) {
      for (const r of o.results) {
        if (r.performedByName) {
          const entry = map.get(r.performedByName) || { performed: 0, verified: 0 };
          entry.performed += 1;
          map.set(r.performedByName, entry);
        }
        if (r.verifiedByName) {
          const entry = map.get(r.verifiedByName) || { performed: 0, verified: 0 };
          entry.verified += 1;
          map.set(r.verifiedByName, entry);
        }
      }
    }
    return Array.from(map.entries()).map(([name, counts]) => ({ name, ...counts }));
  }, [filteredOrders]);

  const handleExportCsv = () => {
    const headers = [
      'Order Number',
      'Patient Name',
      'Patient PID',
      'Department',
      'Requested Tests',
      'Priority',
      'Status',
      'Ordered At',
      'Findings Summary',
    ];
    const csvRows = filteredOrders.map((o) => [
      o.orderNumber,
      o.patientName,
      o.patientPid,
      getOrderDepartment(o),
      getOrderPrimaryTest(o),
      o.priority,
      o.status,
      o.orderedAt,
      o.results.map((r) => `${r.testName}=${r.value}${r.unit ? ' ' + r.unit : ''}`).join('; '),
    ]);
    const csvContent =
      [headers, ...csvRows]
        .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
        .join('\n') + '\n';

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mcms-lab-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="min-h-full w-full max-w-[1920px] mx-auto p-3 sm:p-5 lg:p-6 flex flex-col gap-5 bg-[#F4F7FB]">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
              <BarChart2 className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
                Laboratory Analytics & Reports
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium">
                Live turnaround times, diagnostic throughput, CSV export, and printable clinical reports.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={() => void loadOrders()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={handleExportCsv}
              disabled={filteredOrders.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export CSV ({filteredOrders.length})
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
            <button onClick={() => void loadOrders()} className="underline font-bold cursor-pointer">
              Retry
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-2xs flex flex-wrap items-center gap-3 text-xs">
          <div className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">Filters:</div>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-slate-700 bg-white font-semibold"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                {d === 'All' ? 'All Categories' : d}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-slate-700 bg-white font-semibold"
          >
            <option value="All">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="COLLECTED">Collected</option>
            <option value="IN_LAB">In Lab</option>
            <option value="RESULTED">Resulted</option>
            <option value="VERIFIED">Verified</option>
          </select>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <LabStatCard title="Orders Analyzed" value={loading ? '—' : analytics.total} icon={FlaskConical} color="blue" />
          <LabStatCard
            title="Verified Rate"
            value={loading ? '—' : analytics.completionRate}
            icon={CheckCircle2}
            color="emerald"
            change={{ value: `${analytics.verifiedCount}`, trend: 'up', label: 'verified reports' }}
          />
          <LabStatCard title="Avg. Turnaround" value={loading ? '—' : analytics.avgTatLabel} icon={Clock} color="cyan" />
          <LabStatCard title="Abnormal Orders" value={loading ? '—' : analytics.abnormalCount} icon={AlertTriangle} color="rose" />
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
            <h3 className="text-sm font-extrabold text-slate-800 mb-3">7-Day Order & Verification Volume</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyVolume}>
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="total" name="Total Orders" fill="#2563EB" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="verified" name="Verified" fill="#10B981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
            <h3 className="text-sm font-extrabold text-slate-800 mb-3">Category Mix</h3>
            {categoryBreakdown.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-400">No data in range</div>
            ) : (
              <>
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={categoryBreakdown} dataKey="value" nameKey="name" innerRadius={40} outerRadius={66}>
                        {categoryBreakdown.map((item) => (
                          <Cell key={item.name} fill={item.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5 mt-2">
                  {categoryBreakdown.map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-slate-700 font-semibold">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                        {item.name}
                      </span>
                      <span className="font-bold text-slate-900">{item.value}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Technologist Activity & Printable Reports Table */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
            <h3 className="text-sm font-extrabold text-slate-800 mb-3">Staff Analytical Throughput</h3>
            {staffMetrics.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No performed or verified parameters recorded yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {staffMetrics.map((s) => (
                  <div key={s.name} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div className="font-bold text-slate-900">{s.name}</div>
                    <div className="flex items-center gap-4 text-[11px] text-slate-600 mt-1">
                      <span>
                        Entered: <strong className="text-blue-600">{s.performed}</strong>
                      </span>
                      <span>
                        Verified: <strong className="text-emerald-600">{s.verified}</strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-800">Printable Laboratory Reports</h3>
              <span className="text-xs font-semibold text-slate-500">{filteredOrders.length} requisitions</span>
            </div>
            <div className="overflow-x-auto">
              {loading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  Loading reports...
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">No laboratory reports match the selected filters.</div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Order #</th>
                      <th className="py-3 px-4">Patient</th>
                      <th className="py-3 px-4">Panel</th>
                      <th className="py-3 px-4">Ordered</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Print</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.slice(0, 20).map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{o.orderNumber}</td>
                        <td className="py-3 px-4 font-bold text-slate-800">{o.patientName}</td>
                        <td className="py-3 px-4 text-slate-600">{getOrderPrimaryTest(o)}</td>
                        <td className="py-3 px-4 text-slate-500">{formatLabDateTime(o.orderedAt)}</td>
                        <td className="py-3 px-4 font-bold text-slate-700">{o.status}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => setReportOrder(o)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 font-bold text-[11px] transition cursor-pointer"
                          >
                            <Printer className="w-3 h-3" /> Report
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>

      <LabReportModal
        isOpen={Boolean(reportOrder)}
        onClose={() => setReportOrder(null)}
        order={reportOrder}
        clinicName={user?.tenant?.name}
        clinicCode={user?.tenant?.code}
      />
    </>
  );
}

export default ReportsPage;
