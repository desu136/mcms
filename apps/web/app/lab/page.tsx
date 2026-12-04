'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FlaskConical,
  TestTube2,
  Clock,
  Settings,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Scan,
  FileText,
  PlusCircle,
  Printer,
  History,
  Package,
  Activity,
  Layers,
  ClipboardList,
  ShieldAlert,
  X,
  RefreshCw,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import { useAuth } from '../../lib/auth/auth-context';
import {
  fetchLabOrders,
  recordLabResult,
  receiveLabSample,
} from '../../lib/api/clinical';
import {
  getOrderPrimaryTest,
  getOrderDepartment,
  getErrorMessage,
} from '../../components/lab/labHelpers';
import type { LabOrderDTO } from '@mcms/contracts';

function StatusPill({ status, variant }: { status: string; variant?: string }) {
  const norm =
    variant ||
    (status === 'VERIFIED' || status === 'COMPLETED'
      ? 'emerald'
      : status === 'RESULTED'
      ? 'purple'
      : status === 'ORDERED' || status === 'PENDING'
      ? 'amber'
      : status === 'SAMPLE_COLLECTED' || status === 'IN_LAB'
      ? 'blue'
      : status === 'ABNORMAL' || status === 'HIGH' || status === 'STAT'
      ? 'rose'
      : 'cyan');

  const styles: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-600 border border-blue-200/60',
    amber: 'bg-amber-50 text-amber-600 border border-amber-200/60',
    emerald: 'bg-emerald-50 text-emerald-600 border border-emerald-200/60',
    rose: 'bg-rose-50 text-rose-600 border border-rose-200/60',
    purple: 'bg-purple-50 text-purple-600 border border-purple-200/60',
    cyan: 'bg-cyan-50 text-cyan-700 border border-cyan-200/60',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
        styles[norm] || styles.blue
      }`}
    >
      {status}
    </span>
  );
}

export default function LabDashboardPage() {
  const router = useRouter();
  const { accessToken } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const now = new Date();
  const calendarDate = now.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const dayOfWeek = now.toLocaleDateString('en-US', { weekday: 'long' });

  // Modals & Forms
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannedCode, setScannedCode] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [matchedScanOrder, setMatchedScanOrder] = useState<LabOrderDTO | null>(null);
  const [isReceivingScan, setIsReceivingScan] = useState(false);

  const [enterResultModalOpen, setEnterResultModalOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [testParamName, setTestParamName] = useState('');
  const [testCategory, setTestCategory] = useState('Hematology');
  const [paramValue, setParamValue] = useState('');
  const [paramUnit, setParamUnit] = useState('');
  const [referenceRange, setReferenceRange] = useState('');
  const [isAbnormal, setIsAbnormal] = useState(false);
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [isSubmittingResult, setIsSubmittingResult] = useState(false);
  const [resultFormError, setResultFormError] = useState<string | null>(null);

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(
    null,
  );

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const activeOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.status !== 'CANCELLED' && o.status !== 'VERIFIED',
      ),
    [orders],
  );

  const loadOrders = useCallback(async () => {
    if (!accessToken) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchLabOrders(accessToken);
      setOrders(data);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Failed to load laboratory orders.'));
    } finally {
      setIsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (activeOrders.length > 0 && !activeOrders.some((o) => o.id === selectedOrderId)) {
      const first = activeOrders[0]!;
      setSelectedOrderId(first.id);
      if (first.requestedTests && first.requestedTests.length > 0) {
        setTestParamName(first.requestedTests[0]!.testName);
        if (first.requestedTests[0]!.testCategory) {
          setTestCategory(first.requestedTests[0]!.testCategory);
        }
      }
    }
  }, [activeOrders, selectedOrderId]);

  const handleSelectOrderInModal = (orderId: string) => {
    setSelectedOrderId(orderId);
    setResultFormError(null);
    const ord = activeOrders.find((o) => o.id === orderId);
    if (ord?.requestedTests && ord.requestedTests.length > 0) {
      const unentered =
        ord.requestedTests.find(
          (req) =>
            !ord.results?.some(
              (r) => r.testName.trim().toLowerCase() === req.testName.trim().toLowerCase(),
            ),
        ) ?? ord.requestedTests[0]!;
      setTestParamName(unentered.testName);
      if (unentered.testCategory) {
        setTestCategory(unentered.testCategory);
      }
    }
  };

  // Derived Metrics
  const totalSamples = useMemo(
    () => orders.reduce((sum, o) => sum + (o.samples?.length || 0), 0),
    [orders],
  );

  const pendingTests = useMemo(
    () => orders.filter((o) => o.status === 'ORDERED').length,
    [orders],
  );

  const inProcessing = useMemo(
    () =>
      orders.filter(
        (o) => o.status === 'SAMPLE_COLLECTED' || o.status === 'IN_LAB',
      ).length,
    [orders],
  );

  const completedTests = useMemo(
    () =>
      orders.filter(
        (o) => o.status === 'RESULTED' || o.status === 'VERIFIED',
      ).length,
    [orders],
  );

  const abnormalResultsCount = useMemo(
    () => orders.filter((o) => o.results?.some((r) => r.isAbnormal)).length,
    [orders],
  );

  const statCards = [
    {
      title: 'Total Samples',
      value: totalSamples,
      change: 'Tracked',
      trend: 'up',
      label: 'specimens',
      icon: TestTube2,
    },
    {
      title: 'Pending Intake',
      value: pendingTests,
      change: pendingTests > 0 ? 'Action Req' : 'Clear',
      trend: pendingTests > 0 ? 'down' : 'up',
      label: 'awaiting draw',
      icon: Clock,
    },
    {
      title: 'In Processing',
      value: inProcessing,
      change: 'Active',
      trend: 'up',
      label: 'in lab bench',
      icon: Settings,
    },
    {
      title: 'Resulted / Verified',
      value: completedTests,
      change: 'Ready',
      trend: 'up',
      label: 'with findings',
      icon: CheckCircle2,
    },
    {
      title: 'Abnormal Results',
      value: abnormalResultsCount,
      change: abnormalResultsCount > 0 ? 'Review' : 'None',
      trend: abnormalResultsCount > 0 ? 'down' : 'up',
      label: 'critical flags',
      icon: AlertTriangle,
    },
  ];

  // Today's summary pie chart (real counts only)
  const todaysSummaryData = useMemo(() => {
    return [
      { name: 'Resulted / Verified', value: completedTests, color: '#10b981' },
      { name: 'In Lab / Collected', value: inProcessing, color: '#3b82f6' },
      { name: 'Ordered / Pending', value: pendingTests, color: '#f59e0b' },
      { name: 'Abnormal Flagged', value: abnormalResultsCount, color: '#ef4444' },
    ].filter((d) => d.value > 0);
  }, [completedTests, inProcessing, pendingTests, abnormalResultsCount]);

  // 7-Day Processing Telemetry computed from real orders
  const processingOverviewData = useMemo(() => {
    const days: { key: string; date: string; completed: number; pending: number; inProcess: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0]!;
      const label =
        i === 0
          ? 'Today'
          : i === 1
          ? 'Yesterday'
          : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      days.push({ key, date: label, completed: 0, pending: 0, inProcess: 0 });
    }

    orders.forEach((o) => {
      const key = o.orderedAt.split('T')[0];
      const bucket = days.find((d) => d.key === key);
      if (!bucket) return;
      if (o.status === 'RESULTED' || o.status === 'VERIFIED') {
        bucket.completed += 1;
      } else if (o.status === 'SAMPLE_COLLECTED' || o.status === 'IN_LAB') {
        bucket.inProcess += 1;
      } else if (o.status === 'ORDERED') {
        bucket.pending += 1;
      }
    });

    return days;
  }, [orders]);

  // Test Category distribution from real orders
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      const cat = getOrderDepartment(o);
      counts[cat] = (counts[cat] || 0) + 1;
    });
    const palette = ['#3b82f6', '#06b6d4', '#a855f7', '#f59e0b', '#10b981', '#ec4899'];
    return Object.entries(counts).map(([name, val], idx) => ({
      name,
      value: val,
      color: palette[idx % palette.length] || '#64748b',
    }));
  }, [orders]);

  // Submit Quick Result
  const handleSaveResult = async (e: React.FormEvent) => {
    e.preventDefault();
    setResultFormError(null);
    if (!selectedOrderId || !testParamName.trim() || !paramValue.trim()) {
      setResultFormError('Please select an active order, parameter name, and measured value.');
      return;
    }
    setIsSubmittingResult(true);
    try {
      await recordLabResult(
        selectedOrderId,
        {
          testName: testParamName.trim(),
          ...(testCategory.trim() ? { testCategory: testCategory.trim() } : {}),
          value: paramValue.trim(),
          ...(paramUnit.trim() ? { unit: paramUnit.trim() } : {}),
          ...(referenceRange.trim() ? { referenceRange: referenceRange.trim() } : {}),
          isAbnormal,
          ...(clinicalNotes.trim() ? { notes: clinicalNotes.trim() } : {}),
        },
        accessToken,
      );
      showToast('Test result recorded and ready for verification.');
      setEnterResultModalOpen(false);
      setParamValue('');
      setClinicalNotes('');
      setIsAbnormal(false);
      await loadOrders();
    } catch (err) {
      setResultFormError(
        getErrorMessage(err, 'Failed to record laboratory result. Check order status or permissions.'),
      );
    } finally {
      setIsSubmittingResult(false);
    }
  };

  // Sample Barcode Lookup
  const handleVerifyBarcode = () => {
    setScanError(null);
    setMatchedScanOrder(null);
    const code = scannedCode.trim().toUpperCase();
    if (!code) {
      setScanError('Enter a sample barcode ID, order number, or patient PID.');
      return;
    }
    const found = orders.find(
      (o) =>
        o.orderNumber.toUpperCase() === code ||
        o.orderNumber.toUpperCase().includes(code) ||
        o.samples?.some((s) => s.sampleId.toUpperCase().includes(code)) ||
        o.patientPid.toUpperCase() === code,
    );
    if (found) {
      setMatchedScanOrder(found);
    } else {
      setScanError(`No laboratory order or specimen matching "${code}" was found in this branch.`);
    }
  };

  const handleReceiveMatchedSample = async () => {
    if (!matchedScanOrder || !accessToken) return;
    const targetSample =
      matchedScanOrder.samples?.find(
        (s) => s.status === 'COLLECTED' || s.status === 'PENDING',
      ) ?? matchedScanOrder.samples?.[0];
    if (!targetSample) {
      setScanError('No specimen record found on this order.');
      return;
    }
    setIsReceivingScan(true);
    setScanError(null);
    try {
      const updated = await receiveLabSample(
        matchedScanOrder.id,
        targetSample.id,
        {},
        accessToken,
      );
      setMatchedScanOrder(updated);
      showToast(`Specimen ${targetSample.sampleId} received at lab bench (IN_LAB).`);
      await loadOrders();
    } catch (err) {
      setScanError(getErrorMessage(err, 'Failed to receive specimen into laboratory.'));
    } finally {
      setIsReceivingScan(false);
    }
  };

  return (
    <div className="min-h-screen w-full max-w-[1920px] mx-auto p-3 sm:p-5 lg:p-6 bg-[#F4F7FB] space-y-4">
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-3 ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-slate-900 text-white'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {loadError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            onClick={() => void loadOrders()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700 transition"
          >
            Retry
          </button>
        </div>
      )}

      {/* Top Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 xl:col-span-8 2xl:col-span-9 flex flex-col justify-between space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/20">
                <FlaskConical className="w-6 h-6 stroke-[2]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Laboratory Workstation
                  </h1>
                  <button
                    onClick={() => void loadOrders()}
                    disabled={isLoading}
                    title="Refresh live orders"
                    className="p-1 rounded-lg hover:bg-slate-200/60 text-slate-400 hover:text-blue-600 transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
                  </button>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Sample accessioning, analyzer telemetry, diagnostic result entry, and technologist verification.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs self-start sm:self-auto">
              <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
              <div className="text-left">
                <div className="text-xs font-bold text-slate-800 tracking-tight leading-none">
                  {calendarDate}
                </div>
                <div className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">
                  {dayOfWeek}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5 xl:gap-3">
            {statCards.map((card, idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl p-2.5 sm:p-3 xl:p-3.5 border border-slate-200/80 shadow-2xs hover:shadow-xs hover:border-slate-300/90 transition-all duration-150 flex flex-col justify-between group min-w-0"
              >
                <div>
                  <div className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider truncate leading-tight">
                    {card.title}
                  </div>
                  <div className="text-xl sm:text-2xl xl:text-3xl font-black text-slate-900 tracking-tight leading-tight mt-1">
                    {isLoading ? '—' : card.value}
                  </div>
                </div>

                <div className="mt-2.5 flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold flex-nowrap truncate">
                  <span
                    className={`inline-flex items-center gap-0.5 font-bold shrink-0 ${
                      card.trend === 'up' ? 'text-emerald-600' : 'text-rose-500'
                    }`}
                  >
                    {card.change}
                  </span>
                  <span className="text-slate-400 font-medium text-[9px] sm:text-[10px] xl:text-[11px] truncate">
                    {card.label}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Status Summary Card */}
        <div className="lg:col-span-4 xl:col-span-4 2xl:col-span-3">
          <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-2xs h-full flex flex-col justify-between hover:shadow-xs transition">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
                Specimen &amp; Test Status
              </h3>
              <Link
                href="/lab/tests"
                className="text-xs font-bold text-blue-600 hover:text-blue-800 transition"
              >
                View Tests
              </Link>
            </div>

            {todaysSummaryData.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                {isLoading ? 'Loading status...' : 'No lab orders recorded yet.'}
              </div>
            ) : (
              <div className="flex items-center gap-4 py-1">
                <div className="relative w-28 h-28 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={todaysSummaryData}
                        cx="50%"
                        cy="50%"
                        innerRadius={35}
                        outerRadius={50}
                        paddingAngle={3}
                        dataKey="value"
                        strokeWidth={0}
                      >
                        {todaysSummaryData.map((entry, i) => (
                          <Cell key={i} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any, name: any) => [`${val}`, name]}
                        contentStyle={{
                          borderRadius: '12px',
                          fontSize: '11px',
                          fontWeight: 'bold',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-lg font-black text-slate-900 leading-none">
                      {orders.length}
                    </span>
                    <span className="text-[9px] text-slate-400 font-medium leading-none mt-0.5">
                      Orders
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 flex-1 min-w-0 text-xs">
                  {todaysSummaryData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-slate-600 font-medium truncate text-xs">
                          {item.name}
                        </span>
                      </div>
                      <span className="font-bold text-slate-900 shrink-0 text-xs">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 xl:col-span-8 2xl:col-span-9 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Sample Processing Telemetry */}
          <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-2xs hover:shadow-xs transition flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
                  7-Day Order Volume Telemetry
                </h3>
              </div>
              <span className="text-[11px] font-bold text-slate-500 bg-slate-50 px-2.5 py-0.5 rounded-lg border border-slate-200/80">
                Live DB
              </span>
            </div>

            <div className="w-full h-48 sm:h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={processingOverviewData}
                  margin={{ top: 10, right: 10, left: -22, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 500 }}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      fontSize: '11px',
                      fontWeight: 'bold',
                      border: '1px solid #e2e8f0',
                    }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    height={24}
                    iconType="circle"
                    iconSize={7}
                    wrapperStyle={{ fontSize: '11px', fontWeight: 600, color: '#64748b' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="completed"
                    name="Resulted/Verified"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#10b981' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="pending"
                    name="Pending Draw"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#f59e0b' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="inProcess"
                    name="In Lab"
                    stroke="#3b82f6"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#3b82f6' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Diagnostic Category Distribution */}
          <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-2xs hover:shadow-xs transition flex flex-col justify-between">
            <div className="flex items-center gap-2 mb-2">
              <Layers className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
                Diagnostic Category Distribution
              </h3>
            </div>

            {categoryCounts.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                {isLoading ? 'Loading categories...' : 'No diagnostic categories recorded yet.'}
              </div>
            ) : (
              <div className="flex items-center gap-4 py-2">
                <div className="relative w-36 h-36 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryCounts}
                        cx="50%"
                        cy="50%"
                        innerRadius={42}
                        outerRadius={60}
                        paddingAngle={3}
                        dataKey="value"
                        strokeWidth={0}
                      >
                        {categoryCounts.map((entry, i) => (
                          <Cell key={i} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any, name: any) => [`${val} orders`, name]}
                        contentStyle={{
                          borderRadius: '12px',
                          fontSize: '11px',
                          fontWeight: 'bold',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-xl font-black text-slate-900 leading-none">
                      {orders.length}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">
                      Orders
                    </span>
                  </div>
                </div>

                <div className="space-y-2 flex-1 min-w-0 text-xs">
                  {categoryCounts.map((item) => (
                    <div key={item.name} className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-slate-700 font-medium truncate text-xs">
                          {item.name}
                        </span>
                      </div>
                      <span className="font-bold text-slate-900 shrink-0 text-xs">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Recent Accessioned Samples */}
        <div className="lg:col-span-4 xl:col-span-4 2xl:col-span-3">
          <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-2xs h-full flex flex-col justify-between hover:shadow-xs transition">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
                  Recent Lab Samples
                </h3>
                <Link
                  href="/lab/samples"
                  className="text-xs font-bold text-blue-600 hover:text-blue-800 transition"
                >
                  View All
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      <th className="pb-2 font-bold">Sample / Order</th>
                      <th className="pb-2 font-bold">Patient</th>
                      <th className="pb-2 font-bold">Specimen</th>
                      <th className="pb-2 font-bold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {orders.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-400 text-xs">
                          {isLoading ? 'Loading samples...' : 'No lab orders recorded yet.'}
                        </td>
                      </tr>
                    ) : (
                      orders.slice(0, 5).map((order) => {
                        const sample = order.samples?.[0];
                        return (
                          <tr
                            key={order.id}
                            onClick={() => router.push(`/lab/tests?orderId=${encodeURIComponent(order.id)}`)}
                            className="hover:bg-slate-50/70 transition cursor-pointer"
                          >
                            <td className="py-2 font-mono font-medium text-blue-600 text-[11px] whitespace-nowrap">
                              {sample?.sampleId || order.orderNumber}
                            </td>
                            <td className="py-2 text-slate-800 font-semibold text-[11px] truncate max-w-[95px]">
                              {order.patientName}
                            </td>
                            <td className="py-2 text-slate-600 text-[11px] whitespace-nowrap">
                              {sample?.sampleType || '—'}
                            </td>
                            <td className="py-2 text-right whitespace-nowrap">
                              <StatusPill status={order.status} />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 xl:col-span-8 2xl:col-span-9 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Pending Diagnostic Workorders */}
          <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-2xs hover:shadow-xs transition flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
                    Active Diagnostic Workorders
                  </h3>
                </div>
                <Link
                  href="/lab/tests"
                  className="text-xs font-bold text-blue-600 hover:text-blue-800 transition"
                >
                  View All
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      <th className="pb-2 font-bold text-left">Priority</th>
                      <th className="pb-2 font-bold">Patient</th>
                      <th className="pb-2 font-bold">Test / Order</th>
                      <th className="pb-2 font-bold text-right">Doctor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {activeOrders.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-400 text-xs">
                          {isLoading ? 'Loading queue...' : 'All orders processed and verified!'}
                        </td>
                      </tr>
                    ) : (
                      activeOrders.slice(0, 5).map((o) => (
                        <tr
                          key={o.id}
                          onClick={() => router.push(`/lab/tests?orderId=${encodeURIComponent(o.id)}`)}
                          className="hover:bg-slate-50/70 transition cursor-pointer"
                        >
                          <td className="py-2 whitespace-nowrap">
                            <StatusPill status={o.priority} />
                          </td>
                          <td className="py-2 font-semibold text-slate-800 text-[11px] truncate max-w-[110px]">
                            {o.patientName}
                          </td>
                          <td className="py-2 text-slate-600 text-[11px] truncate max-w-[140px]">
                            <span className="font-mono text-blue-600 font-semibold mr-1">
                              {o.orderNumber}
                            </span>
                            {getOrderPrimaryTest(o)}
                          </td>
                          <td className="py-2 text-right text-slate-500 font-medium text-[11px] truncate max-w-[100px]">
                            {o.orderingDoctorName || 'Attending'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Abnormal Findings Alerts */}
          <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-2xs hover:shadow-xs transition flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-500" />
                  <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
                    Abnormal Findings Alerts
                  </h3>
                </div>
                <Link
                  href="/lab/results"
                  className="text-xs font-bold text-blue-600 hover:text-blue-800 transition"
                >
                  View All
                </Link>
              </div>

              <div className="space-y-2.5">
                {orders.filter((o) => o.results?.some((r) => r.isAbnormal)).length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                    No critical or abnormal findings flagged currently.
                  </div>
                ) : (
                  orders
                    .filter((o) => o.results?.some((r) => r.isAbnormal))
                    .slice(0, 4)
                    .map((o) => {
                      const ab = o.results?.find((r) => r.isAbnormal);
                      return (
                        <Link
                          key={o.id}
                          href={`/lab/results?orderId=${encodeURIComponent(o.id)}`}
                          className="flex items-start gap-3 p-2 rounded-xl border border-rose-100 bg-rose-50/40 hover:bg-rose-50 transition"
                        >
                          <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                            <AlertTriangle className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-rose-800 leading-tight">
                              {ab?.testName}: {ab?.value} {ab?.unit || ''} (Abnormal)
                            </div>
                            <div className="text-[11px] text-slate-600 font-medium mt-0.5 truncate">
                              {o.patientName} ({o.patientPid}) • Ref: {ab?.referenceRange || 'Standard'}
                            </div>
                          </div>
                        </Link>
                      );
                    })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="lg:col-span-4 xl:col-span-4 2xl:col-span-3">
          <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-2xs h-full flex flex-col justify-between hover:shadow-xs transition">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Activity className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
                  Quick Technologist Actions
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => {
                    setScanError(null);
                    setMatchedScanOrder(null);
                    setScannerOpen(true);
                  }}
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-blue-50/70 hover:border-blue-200 text-slate-700 hover:text-blue-700 text-xs font-bold transition shadow-2xs group text-left cursor-pointer"
                >
                  <Scan className="w-4 h-4 text-blue-600 shrink-0 group-hover:scale-110 transition-transform" />
                  <span className="leading-tight">Lookup Barcode</span>
                </button>

                <button
                  onClick={() => {
                    setResultFormError(null);
                    setEnterResultModalOpen(true);
                  }}
                  disabled={activeOrders.length === 0}
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-emerald-50/70 hover:border-emerald-200 text-slate-700 hover:text-emerald-700 text-xs font-bold transition shadow-2xs group text-left cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-4 h-4 text-emerald-600 shrink-0 group-hover:scale-110 transition-transform" />
                  <span className="leading-tight">Enter Test Result</span>
                </button>

                <Link
                  href="/lab/samples"
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-cyan-50/70 hover:border-cyan-200 text-slate-700 hover:text-cyan-700 text-xs font-bold transition shadow-2xs group text-left"
                >
                  <PlusCircle className="w-4 h-4 text-cyan-600 shrink-0 group-hover:scale-110 transition-transform" />
                  <span className="leading-tight">Sample Accession</span>
                </Link>

                <Link
                  href="/lab/results"
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-purple-50/70 hover:border-purple-200 text-slate-700 hover:text-purple-700 text-xs font-bold transition shadow-2xs group text-left"
                >
                  <Printer className="w-4 h-4 text-purple-600 shrink-0 group-hover:scale-110 transition-transform" />
                  <span className="leading-tight">Verify &amp; Print</span>
                </Link>

                <Link
                  href="/lab/patients"
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-amber-50/70 hover:border-amber-200 text-slate-700 hover:text-amber-700 text-xs font-bold transition shadow-2xs group text-left"
                >
                  <History className="w-4 h-4 text-amber-600 shrink-0 group-hover:scale-110 transition-transform" />
                  <span className="leading-tight">Patient Lookup</span>
                </Link>

                <Link
                  href="/lab/tests"
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50/70 hover:border-rose-200 text-slate-700 hover:text-rose-700 text-xs font-bold transition shadow-2xs group text-left"
                >
                  <Package className="w-4 h-4 text-rose-600 shrink-0 group-hover:scale-110 transition-transform" />
                  <span className="leading-tight">Lab Request Queue</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal 1: Barcode Sample Lookup & Receive */}
      {scannerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Scan className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm">Lookup Specimen Barcode</h3>
                  <p className="text-[11px] text-slate-400">Verify sample ID, order #, or patient PID</p>
                </div>
              </div>
              <button
                onClick={() => setScannerOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">Sample Barcode ID or Order #</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. SMP-2026-0018 or LAB-2026-0042"
                  value={scannedCode}
                  onChange={(e) => setScannedCode(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleVerifyBarcode()}
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                />
                <button
                  onClick={handleVerifyBarcode}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 cursor-pointer"
                >
                  Lookup
                </button>
              </div>
            </div>

            {scanError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {scanError}
              </div>
            )}

            {matchedScanOrder && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-blue-600">
                    {matchedScanOrder.orderNumber}
                  </span>
                  <StatusPill status={matchedScanOrder.status} />
                </div>
                <div>
                  <div className="font-bold text-slate-900">
                    {matchedScanOrder.patientName} ({matchedScanOrder.patientPid})
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {getOrderPrimaryTest(matchedScanOrder)}
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  {matchedScanOrder.samples?.some(
                    (s) => s.status === 'COLLECTED' || s.status === 'PENDING',
                  ) && (
                    <button
                      onClick={() => void handleReceiveMatchedSample()}
                      disabled={isReceivingScan}
                      className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isReceivingScan && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Receive in Lab</span>
                    </button>
                  )}
                  <Link
                    href={`/lab/tests?orderId=${encodeURIComponent(matchedScanOrder.id)}`}
                    onClick={() => setScannerOpen(false)}
                    className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-1.5"
                  >
                    <span>Open Order</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal 2: Enter Test Result */}
      {enterResultModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveResult}
            className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-2xl border border-slate-100 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm">Record Laboratory Finding</h3>
                  <p className="text-[11px] text-slate-400">Enter measured parameter and reference evaluation</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEnterResultModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resultFormError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {resultFormError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700">Select Active Test Order</label>
                <select
                  value={selectedOrderId}
                  onChange={(e) => handleSelectOrderInModal(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 font-medium bg-slate-50 text-slate-800 focus:outline-none cursor-pointer"
                >
                  {activeOrders.length === 0 ? (
                    <option value="">No active orders available</option>
                  ) : (
                    activeOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderNumber} • {o.patientName} ({o.patientPid}) • {o.status}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Test Parameter Name</label>
                  <input
                    type="text"
                    value={testParamName}
                    onChange={(e) => setTestParamName(e.target.value)}
                    placeholder="e.g. Hemoglobin / WBC"
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Category</label>
                  <input
                    type="text"
                    value={testCategory}
                    onChange={(e) => setTestCategory(e.target.value)}
                    placeholder="e.g. Hematology"
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-slate-700">Measured Value</label>
                  <input
                    type="text"
                    value={paramValue}
                    onChange={(e) => setParamValue(e.target.value)}
                    placeholder="e.g. 13.8"
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Unit</label>
                  <input
                    type="text"
                    value={paramUnit}
                    onChange={(e) => setParamUnit(e.target.value)}
                    placeholder="e.g. g/dL"
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Reference Range</label>
                  <input
                    type="text"
                    value={referenceRange}
                    onChange={(e) => setReferenceRange(e.target.value)}
                    placeholder="e.g. 12.0 - 16.0"
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="checkbox"
                  id="chk-abnormal"
                  checked={isAbnormal}
                  onChange={(e) => setIsAbnormal(e.target.checked)}
                  className="w-4 h-4 text-rose-600 rounded cursor-pointer"
                />
                <label htmlFor="chk-abnormal" className="font-bold text-slate-800 cursor-pointer">
                  Flag as Abnormal / Critical Value
                </label>
              </div>

              <div>
                <label className="font-bold text-slate-700">Technician Clinical Notes</label>
                <textarea
                  rows={2}
                  value={clinicalNotes}
                  onChange={(e) => setClinicalNotes(e.target.value)}
                  placeholder="Specimen condition, analyzer calibration notes, observations..."
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEnterResultModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingResult || !selectedOrderId}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md shadow-emerald-500/25 cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingResult ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Laboratory Result'
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
