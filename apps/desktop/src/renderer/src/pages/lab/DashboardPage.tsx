import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FlaskConical,
  TestTube2,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Search,
  ChevronRight,
  ScanLine,
  FileCheck,
  Users,
  Package,
  RefreshCw,
  ArrowUpRight,
  Loader2,
  AlertCircle,
  X,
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
import { fetchLabOrders, receiveLabSample, recordLabResult } from '../../api/clinical';
import { LabPageShell } from '../../components/lab/LabPageShell';
import { LabStatCard } from '../../components/lab/LabStatCard';
import {
  getOrderPrimaryTest,
  getOrderDepartment,
  formatLabDateTime,
  getErrorMessage,
} from '../../components/lab/labHelpers';

export interface DashboardPageProps {
  onNavigateTab?: (tab: string, opts?: { orderId?: string; patientId?: string }) => void;
  onOpenNewOrder?: () => void;
  onOpenCollectSample?: () => void;
  onOpenEnterResult?: () => void;
}

const CHART_COLORS = ['#2563EB', '#06B6D4', '#8B5CF6', '#10B981', '#F59E0B', '#EC4899'];

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'VERIFIED':
    case 'COMPLETED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'RESULTED':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'IN_LAB':
    case 'IN_PROGRESS':
    case 'PROCESSING':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'COLLECTED':
      return 'bg-cyan-50 text-cyan-700 border-cyan-200';
    case 'CANCELLED':
      return 'bg-slate-100 text-slate-500 border-slate-200';
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200';
  }
}

export function DashboardPage({
  onNavigateTab,
  onOpenNewOrder,
  onOpenCollectSample,
}: DashboardPageProps) {
  const { accessToken, user } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'IN_LAB' | 'RESULTED' | 'ABNORMAL'>('ALL');

  // Quick Scanner / Receive Modal
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannedCode, setScannedCode] = useState('');
  const [scanBusy, setScanBusy] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Quick Result Modal
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [resultTestName, setResultTestName] = useState('');
  const [resultCategory, setResultCategory] = useState('Hematology');
  const [resultValue, setResultValue] = useState('');
  const [resultUnit, setResultUnit] = useState('');
  const [resultRef, setResultRef] = useState('');
  const [resultAbnormal, setResultAbnormal] = useState(false);
  const [resultNotes, setResultNotes] = useState('');
  const [submittingResult, setSubmittingResult] = useState(false);
  const [resultError, setResultError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLabOrders(accessToken);
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load laboratory dashboard metrics.'));
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const metrics = useMemo(() => {
    const active = orders.filter((o) => o.status !== 'CANCELLED');
    const pending = active.filter((o) => o.status === 'PENDING' || o.status === 'COLLECTED').length;
    const inLab = active.filter(
      (o) => o.status === 'IN_LAB' || o.status === 'IN_PROGRESS' || o.status === 'PROCESSING',
    ).length;
    const resulted = active.filter((o) => o.status === 'RESULTED').length;
    const verified = active.filter((o) => o.status === 'VERIFIED' || o.status === 'COMPLETED').length;
    const abnormal = active.filter((o) => o.results.some((r) => r.isAbnormal)).length;
    return { total: orders.length, pending, inLab, resulted, verified, abnormal };
  }, [orders]);

  // 7-day volume series computed dynamically from orders
  const weeklyChartData = useMemo(() => {
    const days: Array<{ key: string; day: string; ordered: number; verified: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      days.push({
        key,
        day: d.toLocaleDateString([], { weekday: 'short' }),
        ordered: 0,
        verified: 0,
      });
    }
    for (const o of orders) {
      const key = (o.orderedAt || '').slice(0, 10);
      const slot = days.find((d) => d.key === key);
      if (slot) {
        slot.ordered += 1;
        if (o.status === 'VERIFIED' || o.status === 'COMPLETED') {
          slot.verified += 1;
        }
      }
    }
    return days;
  }, [orders]);

  // Department distribution pie data
  const departmentDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of orders) {
      if (o.status === 'CANCELLED') continue;
      const dept = getOrderDepartment(o);
      counts.set(dept, (counts.get(dept) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, value], idx) => ({
        name,
        value,
        color: CHART_COLORS[idx % CHART_COLORS.length]!,
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [orders]);

  const workorders = useMemo(() => {
    return orders
      .filter((o) => {
        if (statusFilter === 'PENDING') return o.status === 'PENDING' || o.status === 'COLLECTED';
        if (statusFilter === 'IN_LAB') {
          return o.status === 'IN_LAB' || o.status === 'IN_PROGRESS' || o.status === 'PROCESSING';
        }
        if (statusFilter === 'RESULTED') return o.status === 'RESULTED';
        if (statusFilter === 'ABNORMAL') return o.results.some((r) => r.isAbnormal);
        return o.status !== 'CANCELLED';
      })
      .slice(0, 8);
  }, [orders, statusFilter]);

  const abnormalAlerts = useMemo(() => {
    const items: Array<{ order: LabOrderDTO; testName: string; value: string; unit: string }> = [];
    for (const o of orders) {
      for (const r of o.results) {
        if (r.isAbnormal) {
          items.push({ order: o, testName: r.testName, value: r.value, unit: r.unit || '' });
        }
      }
    }
    return items.slice(0, 5);
  }, [orders]);

  const actionableForResult = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'COLLECTED' ||
          o.status === 'IN_LAB' ||
          o.status === 'IN_PROGRESS' ||
          o.status === 'PROCESSING' ||
          o.status === 'RESULTED',
      ),
    [orders],
  );

  const openQuickResultModal = () => {
    const first = actionableForResult[0];
    setSelectedOrderId(first?.id || '');
    setResultTestName(first?.requestedTests?.[0]?.testName || first?.samples[0]?.sampleType || '');
    setResultCategory(first?.requestedTests?.[0]?.testCategory || 'Hematology');
    setResultValue('');
    setResultUnit('');
    setResultRef('');
    setResultAbnormal(false);
    setResultNotes('');
    setResultError(null);
    setResultModalOpen(true);
  };

  const handleBarcodeLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = scannedCode.trim().toLowerCase();
    if (!code || !accessToken) return;
    setScanBusy(true);
    setScanFeedback(null);
    try {
      const match = orders.find(
        (o) =>
          o.orderNumber.toLowerCase() === code ||
          o.samples.some((s) => s.sampleId.toLowerCase() === code),
      );
      if (!match) {
        setScanFeedback({ type: 'err', text: `No active requisition or sample found matching "${scannedCode.trim()}".` });
        return;
      }
      const sample = match.samples.find((s) => s.sampleId.toLowerCase() === code) || match.samples[0];
      if (sample && sample.status === 'COLLECTED') {
        await receiveLabSample(match.id, sample.id, { notes: 'Received via Quick Accession Scanner' }, accessToken);
        await loadOrders();
        setScanFeedback({
          type: 'ok',
          text: `Specimen ${sample.sampleId} (${match.patientName}) received into Lab Bench (IN_LAB).`,
        });
      } else {
        setScannerOpen(false);
        onNavigateTab?.(match.status === 'PENDING' ? 'samples' : match.status === 'RESULTED' ? 'results' : 'tests', {
          orderId: match.id,
        });
      }
    } catch (err) {
      setScanFeedback({ type: 'err', text: getErrorMessage(err, 'Barcode receive failed') });
    } finally {
      setScanBusy(false);
    }
  };

  const handleSubmitQuickResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !selectedOrderId || !resultTestName.trim() || !resultValue.trim()) {
      setResultError('Select an order and enter both parameter name and result value.');
      return;
    }
    setSubmittingResult(true);
    setResultError(null);
    try {
      await recordLabResult(
        selectedOrderId,
        {
          testName: resultTestName.trim(),
          testCategory: resultCategory.trim() || 'General Lab',
          value: resultValue.trim(),
          ...(resultUnit.trim() ? { unit: resultUnit.trim() } : {}),
          ...(resultRef.trim() ? { referenceRange: resultRef.trim() } : {}),
          isAbnormal: resultAbnormal,
          ...(resultNotes.trim() ? { notes: resultNotes.trim() } : {}),
        },
        accessToken,
      );
      setResultModalOpen(false);
      await loadOrders();
    } catch (err) {
      setResultError(getErrorMessage(err, 'Failed to record result'));
    } finally {
      setSubmittingResult(false);
    }
  };

  const todayLabel = new Date().toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const canCreateOrder =
    user?.permissions?.includes('lab:orders:create') ||
    ['DOCTOR', 'CLINIC_ADMIN', 'SUPER_ADMIN'].includes((user?.role || '').toUpperCase());

  const headerContent = (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-cyan-500 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
          <FlaskConical className="w-6 h-6 stroke-[2.2]" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
            Laboratory Overview
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            {todayLabel} • Live requisition queue, bench accessioning, and analytical verification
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
          onClick={() => {
            setScannedCode('');
            setScanFeedback(null);
            setScannerOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition cursor-pointer"
        >
          <ScanLine className="w-4 h-4 text-cyan-400" />
          Scan / Receive Sample
        </button>
        <button
          onClick={openQuickResultModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Quick Enter Result
        </button>
      </div>
    </div>
  );

  const kpisContent = (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
      <LabStatCard
        title="Total Requisitions"
        value={loading ? '—' : metrics.total}
        icon={FlaskConical}
        color="blue"
        change={{ value: 'Live', trend: 'neutral', label: 'all clinic orders' }}
      />
      <LabStatCard
        title="Pending / Draw"
        value={loading ? '—' : metrics.pending}
        icon={Clock}
        color="amber"
        change={{ value: String(metrics.pending), trend: 'neutral', label: 'awaiting bench' }}
      />
      <LabStatCard
        title="In Lab Bench"
        value={loading ? '—' : metrics.inLab}
        icon={TestTube2}
        color="cyan"
        change={{ value: String(metrics.resulted), trend: 'up', label: 'awaiting verify' }}
      />
      <LabStatCard
        title="Verified & Released"
        value={loading ? '—' : metrics.verified}
        icon={CheckCircle2}
        color="emerald"
        change={{ value: `${metrics.verified}`, trend: 'up', label: 'doctor visible' }}
      />
      <LabStatCard
        title="Abnormal Findings"
        value={loading ? '—' : metrics.abnormal}
        icon={AlertTriangle}
        color="rose"
        change={{ value: `${metrics.abnormal}`, trend: metrics.abnormal > 0 ? 'down' : 'neutral', label: 'flagged alerts' }}
      />
    </div>
  );

  const rightPanelContent = (
    <>
      {/* Quick Workbench Actions */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-2.5">
        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-1">
          Quick Bench Navigation
        </div>
        <button
          onClick={() => onNavigateTab?.('samples')}
          className="w-full flex items-center justify-between p-3 rounded-xl bg-blue-50/70 hover:bg-blue-100/70 border border-blue-100 text-left transition cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <TestTube2 className="w-4 h-4 text-blue-600" />
            <div>
              <div className="text-xs font-bold text-slate-800">Specimen Collection & Receipt</div>
              <div className="text-[10px] text-slate-500">{metrics.pending} pending / collected</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-blue-500" />
        </button>

        <button
          onClick={() => onNavigateTab?.('results')}
          className="w-full flex items-center justify-between p-3 rounded-xl bg-purple-50/70 hover:bg-purple-100/70 border border-purple-100 text-left transition cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <FileCheck className="w-4 h-4 text-purple-600" />
            <div>
              <div className="text-xs font-bold text-slate-800">Result Verification Queue</div>
              <div className="text-[10px] text-slate-500">{metrics.resulted} awaiting release</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-purple-500" />
        </button>

        <button
          onClick={() => onNavigateTab?.('patients')}
          className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-left transition cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-slate-600" />
            <div>
              <div className="text-xs font-bold text-slate-800">Patient Lab Lookup</div>
              <div className="text-[10px] text-slate-500">Clinical history & allergies</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onNavigateTab?.('inventory')}
          className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-left transition cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Package className="w-4 h-4 text-slate-600" />
            <div>
              <div className="text-xs font-bold text-slate-800">Reagent & Consumables Log</div>
              <div className="text-[10px] text-slate-500">Bench stock & lot expiry</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        {canCreateOrder && onOpenNewOrder && (
          <button
            onClick={onOpenNewOrder}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
          >
            + Open Test Requisitions
          </button>
        )}
      </div>

      {/* Category Distribution */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Test Volume by Category
          </h3>
          <button
            onClick={() => onNavigateTab?.('reports')}
            className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
          >
            Analytics <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>

        {departmentDistribution.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">No active category data yet</div>
        ) : (
          <div className="grid grid-cols-2 items-center gap-2">
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={departmentDistribution}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={38}
                    outerRadius={60}
                    paddingAngle={3}
                  >
                    {departmentDistribution.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5">
              {departmentDistribution.map((d) => (
                <div key={d.name} className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                    <span className="text-slate-600 font-semibold truncate">{d.name}</span>
                  </div>
                  <span className="font-bold text-slate-800 ml-2">{d.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Live Abnormal Findings Alerts */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Flagged Abnormal Alerts
          </h3>
          <button
            onClick={() => onNavigateTab?.('results')}
            className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
          >
            Review All
          </button>
        </div>

        {abnormalAlerts.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            No abnormal laboratory values flagged
          </div>
        ) : (
          <div className="space-y-2">
            {abnormalAlerts.map((item, idx) => (
              <div
                key={`${item.order.id}-${idx}`}
                onClick={() => onNavigateTab?.('results', { orderId: item.order.id })}
                className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-100 hover:border-rose-200 cursor-pointer transition flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{item.order.patientName}</div>
                  <div className="text-[11px] text-rose-700 font-semibold truncate">
                    {item.testName}: {item.value} {item.unit}
                  </div>
                </div>
                <span className="text-[10px] font-mono font-bold text-rose-600 shrink-0">
                  {item.order.orderNumber}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );

  return (
    <>
      <LabPageShell header={headerContent} kpis={kpisContent} rightPanel={rightPanelContent}>
        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              onClick={() => void loadOrders()}
              className="px-3 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-bold hover:bg-rose-100 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* 7-Day Volume Chart */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-800">7-Day Laboratory Throughput</h2>
              <p className="text-[11px] text-slate-500">Orders received vs. verified reports released to physicians</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold">
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" /> Ordered
              </span>
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Verified
              </span>
            </div>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData}>
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="ordered" name="Ordered" fill="#2563EB" radius={[6, 6, 0, 0]} />
                <Bar dataKey="verified" name="Verified" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Active Workorders Table */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-800">Active Laboratory Workorders</h2>
              <p className="text-[11px] text-slate-500">Click any order to open in Tests, Samples, or Results</p>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {(['ALL', 'PENDING', 'IN_LAB', 'RESULTED', 'ABNORMAL'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer ${
                    statusFilter === tab
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tab === 'IN_LAB' ? 'In Lab' : tab === 'ALL' ? 'All Active' : tab.charAt(0) + tab.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                Loading live laboratory workorders...
              </div>
            ) : workorders.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No workorders match this status filter.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Order / Sample</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Requested Panel</th>
                    <th className="py-3 px-4">Ordered</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workorders.map((order) => {
                    const targetTab =
                      order.status === 'PENDING' || order.status === 'COLLECTED'
                        ? 'samples'
                        : order.status === 'RESULTED' || order.status === 'VERIFIED' || order.status === 'COMPLETED'
                        ? 'results'
                        : 'tests';

                    return (
                      <tr
                        key={order.id}
                        onClick={() => onNavigateTab?.(targetTab, { orderId: order.id })}
                        className="hover:bg-blue-50/40 cursor-pointer transition"
                      >
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-slate-900">{order.orderNumber}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {order.samples[0]?.sampleId || 'No sample drawn'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-800">{order.patientName}</div>
                          <div className="text-[10px] text-slate-400">{order.patientPid}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-700">{getOrderPrimaryTest(order)}</div>
                          <div className="text-[10px] text-slate-400">{getOrderDepartment(order)}</div>
                        </td>
                        <td className="py-3 px-4 text-slate-500">{formatLabDateTime(order.orderedAt)}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadgeClass(
                              order.status,
                            )}`}
                          >
                            {order.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onNavigateTab?.(targetTab, { orderId: order.id });
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 font-bold text-[11px] transition cursor-pointer"
                          >
                            Open
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">
              Showing {workorders.length} of {orders.length} total orders
            </span>
            <button
              onClick={() => onNavigateTab?.('tests')}
              className="text-blue-600 font-bold hover:underline cursor-pointer"
            >
              View Full Requisition Queue →
            </button>
          </div>
        </div>
      </LabPageShell>

      {/* Barcode / Accession Lookup Modal */}
      {scannerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ScanLine className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-extrabold text-slate-900">Quick Accession & Sample Receipt</h3>
              </div>
              <button
                onClick={() => setScannerOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleBarcodeLookup(e)} className="p-5 space-y-4">
              <p className="text-xs text-slate-500">
                Enter or scan a specimen barcode (<span className="font-mono">SMP-...</span>) or order number (
                <span className="font-mono">LAB-...</span>) to receive collected samples directly into the lab bench.
              </p>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={scannedCode}
                  onChange={(e) => setScannedCode(e.target.value)}
                  placeholder="e.g., LAB-10042 or SMP-..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  autoFocus
                />
              </div>
              {scanFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold ${
                    scanFeedback.type === 'ok'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {scanFeedback.text}
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setScannerOpen(false);
                    onOpenCollectSample?.();
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Go to Sample Queue
                </button>
                <button
                  type="submit"
                  disabled={scanBusy || !scannedCode.trim()}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {scanBusy ? 'Processing...' : 'Lookup / Receive'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Enter Result Modal */}
      {resultModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Record Laboratory Finding</h3>
              <button
                onClick={() => setResultModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSubmitQuickResult(e)} className="p-5 space-y-3.5 text-xs">
              {actionableForResult.length === 0 ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                  No collected or in-lab orders are ready for result entry. Collect and receive a specimen first.
                </div>
              ) : (
                <>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Active Requisition</label>
                    <select
                      value={selectedOrderId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setSelectedOrderId(id);
                        const ord = actionableForResult.find((o) => o.id === id);
                        if (ord) {
                          setResultTestName(ord.requestedTests?.[0]?.testName || ord.samples[0]?.sampleType || '');
                          setResultCategory(ord.requestedTests?.[0]?.testCategory || 'Hematology');
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
                    >
                      {actionableForResult.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.orderNumber} — {o.patientName} ({o.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Test Parameter *</label>
                      <input
                        type="text"
                        value={resultTestName}
                        onChange={(e) => setResultTestName(e.target.value)}
                        placeholder="e.g. Hemoglobin"
                        required
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Category</label>
                      <input
                        type="text"
                        value={resultCategory}
                        onChange={(e) => setResultCategory(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Result Value *</label>
                      <input
                        type="text"
                        value={resultValue}
                        onChange={(e) => setResultValue(e.target.value)}
                        placeholder="e.g. 13.8"
                        required
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Unit</label>
                      <input
                        type="text"
                        value={resultUnit}
                        onChange={(e) => setResultUnit(e.target.value)}
                        placeholder="g/dL"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Ref. Range</label>
                      <input
                        type="text"
                        value={resultRef}
                        onChange={(e) => setResultRef(e.target.value)}
                        placeholder="12.0 - 16.0"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 font-semibold text-rose-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={resultAbnormal}
                      onChange={(e) => setResultAbnormal(e.target.checked)}
                      className="rounded border-slate-300 text-rose-600"
                    />
                    Flag as Abnormal / Critical Finding
                  </label>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Bench Observation / Notes</label>
                    <textarea
                      rows={2}
                      value={resultNotes}
                      onChange={(e) => setResultNotes(e.target.value)}
                      placeholder="Optional quality control or morphological observations..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </>
              )}

              {resultError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {resultError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResultModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                {actionableForResult.length > 0 && (
                  <button
                    type="submit"
                    disabled={submittingResult}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold cursor-pointer"
                  >
                    {submittingResult ? 'Saving...' : 'Save Result'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export default DashboardPage;
