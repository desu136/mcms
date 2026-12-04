import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  FlaskConical,
  Plus,
  Clock,
  CheckCircle2,
  Search,
  Printer,
  ShieldCheck,
  AlertTriangle,
  Pencil,
  X,
  RefreshCw,
  Loader2,
  AlertCircle,
  User,
  FileText,
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import type { LabOrderDTO, LabResultDTO } from '@mcms/contracts';
import { useAuth } from '../../auth/AuthContext';
import {
  fetchLabOrders,
  recordLabResult,
  updateLabResult,
  verifyLabResult,
  verifyAllLabResults,
  updateLabOrder,
} from '../../api/clinical';
import LabPageShell from '../../components/lab/LabPageShell';
import LabStatCard from '../../components/lab/LabStatCard';
import { LabReportModal } from '../../components/lab/LabReportModal';
import {
  calculateAge,
  formatGender,
  formatLabDateTime,
  getOrderPrimaryTest,
  getOrderDepartment,
  getErrorMessage,
} from '../../components/lab/labHelpers';

export interface ResultsPageProps {
  initialOrderId?: string | undefined;
  onNavigateTab?: (tab: string, opts?: { orderId?: string; patientId?: string }) => void;
}

type FilterTab = 'all' | 'awaiting_entry' | 'resulted' | 'verified' | 'abnormal';

const CHART_COLORS: Record<string, string> = {
  'Awaiting Entry': '#F59E0B',
  'Pending Verify': '#8B5CF6',
  Verified: '#10B981',
  Abnormal: '#EF4444',
};

function orderStatusBadge(status: string): string {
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
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200';
  }
}

export function ResultsPage({ initialOrderId, onNavigateTab }: ResultsPageProps) {
  const { accessToken, user } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(initialOrderId || null);

  // Add / Edit Result Modal
  const [entryModalOrder, setEntryModalOrder] = useState<LabOrderDTO | null>(null);
  const [editingResult, setEditingResult] = useState<LabResultDTO | null>(null);
  const [formTestName, setFormTestName] = useState('');
  const [formCategory, setFormCategory] = useState('Hematology');
  const [formValue, setFormValue] = useState('');
  const [formUnit, setFormUnit] = useState('');
  const [formRef, setFormRef] = useState('');
  const [formAbnormal, setFormAbnormal] = useState(false);
  const [formNotes, setFormNotes] = useState('');
  const [savingResult, setSavingResult] = useState(false);

  // Order Notes Modal & Report Modal
  const [notesModalOrder, setNotesModalOrder] = useState<LabOrderDTO | null>(null);
  const [orderClinicalNotes, setOrderClinicalNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [reportOrder, setReportOrder] = useState<LabOrderDTO | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLabOrders(accessToken);
      const list = (Array.isArray(data) ? data : []).filter((o) => o.status !== 'CANCELLED');
      setOrders(list);
      setSelectedOrderId((prev) => {
        if (initialOrderId && list.some((o) => o.id === initialOrderId)) return initialOrderId;
        if (prev && list.some((o) => o.id === prev)) return prev;
        return list[0]?.id || null;
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load laboratory results.'));
    } finally {
      setLoading(false);
    }
  }, [accessToken, initialOrderId]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (initialOrderId) setSelectedOrderId(initialOrderId);
  }, [initialOrderId]);

  const departments = useMemo(() => {
    const s = new Set<string>();
    orders.forEach((o) => s.add(getOrderDepartment(o)));
    return ['All', ...Array.from(s)];
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (
        activeTab === 'awaiting_entry' &&
        !(
          ['COLLECTED', 'IN_LAB', 'IN_PROGRESS', 'PROCESSING'].includes(o.status) ||
          (o.results.length === 0 && o.status !== 'PENDING')
        )
      ) {
        return false;
      }
      if (activeTab === 'resulted' && !(o.status === 'RESULTED' || o.results.some((r) => !r.verifiedAt))) {
        return false;
      }
      if (activeTab === 'verified' && !(o.status === 'VERIFIED' || o.status === 'COMPLETED')) {
        return false;
      }
      if (activeTab === 'abnormal' && !o.results.some((r) => r.isAbnormal)) return false;

      if (selectedDepartment !== 'All' && getOrderDepartment(o) !== selectedDepartment) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const resultNames = o.results.map((r) => r.testName.toLowerCase()).join(' ');
        const match =
          o.patientName.toLowerCase().includes(q) ||
          o.patientPid.toLowerCase().includes(q) ||
          o.orderNumber.toLowerCase().includes(q) ||
          getOrderPrimaryTest(o).toLowerCase().includes(q) ||
          resultNames.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [orders, activeTab, selectedDepartment, searchQuery]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || filteredOrders[0] || null,
    [orders, selectedOrderId, filteredOrders],
  );

  const stats = useMemo(() => {
    const totalResults = orders.reduce((acc, o) => acc + o.results.length, 0);
    const awaitingEntry = orders.filter(
      (o) => ['COLLECTED', 'IN_LAB', 'IN_PROGRESS', 'PROCESSING'].includes(o.status) && o.results.length === 0,
    ).length;
    const unverifiedOrders = orders.filter((o) => o.results.some((r) => !r.verifiedAt)).length;
    const verifiedOrders = orders.filter((o) => o.status === 'VERIFIED' || o.status === 'COMPLETED').length;
    const abnormalCount = orders.reduce((acc, o) => acc + o.results.filter((r) => r.isAbnormal).length, 0);
    return { totalResults, awaitingEntry, unverifiedOrders, verifiedOrders, abnormalCount };
  }, [orders]);

  const statusChart = useMemo(() => {
    const rows = [
      { name: 'Awaiting Entry', value: stats.awaitingEntry },
      { name: 'Pending Verify', value: stats.unverifiedOrders },
      { name: 'Verified', value: stats.verifiedOrders },
      { name: 'Abnormal', value: stats.abnormalCount },
    ].filter((r) => r.value > 0);
    return rows.map((r) => ({ ...r, color: CHART_COLORS[r.name] || '#64748B' }));
  }, [stats]);

  const abnormalAlerts = useMemo(() => {
    const alerts: Array<{ order: LabOrderDTO; result: LabResultDTO }> = [];
    for (const o of orders) {
      for (const r of o.results) {
        if (r.isAbnormal) alerts.push({ order: o, result: r });
      }
    }
    return alerts.slice(0, 6);
  }, [orders]);

  const openAddResult = (order: LabOrderDTO) => {
    setEntryModalOrder(order);
    setEditingResult(null);
    const nextTest =
      order.requestedTests?.find((rt) => !order.results.some((r) => r.testName === rt.testName)) ||
      order.requestedTests?.[0];
    setFormTestName(nextTest?.testName || getOrderPrimaryTest(order));
    setFormCategory(nextTest?.testCategory || getOrderDepartment(order));
    setFormValue('');
    setFormUnit('');
    setFormRef('');
    setFormAbnormal(false);
    setFormNotes('');
  };

  const openEditResult = (order: LabOrderDTO, res: LabResultDTO) => {
    setEntryModalOrder(order);
    setEditingResult(res);
    setFormTestName(res.testName);
    setFormCategory(res.testCategory || 'Hematology');
    setFormValue(res.value);
    setFormUnit(res.unit || '');
    setFormRef(res.referenceRange || '');
    setFormAbnormal(Boolean(res.isAbnormal));
    setFormNotes(res.notes || '');
  };

  const handleSaveResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !entryModalOrder || !formTestName.trim() || !formValue.trim()) return;
    setSavingResult(true);
    setBanner(null);
    try {
      if (editingResult) {
        await updateLabResult(
          entryModalOrder.id,
          editingResult.id,
          {
            testName: formTestName.trim(),
            testCategory: formCategory.trim() || 'General Lab',
            value: formValue.trim(),
            ...(formUnit.trim() ? { unit: formUnit.trim() } : {}),
            ...(formRef.trim() ? { referenceRange: formRef.trim() } : {}),
            isAbnormal: formAbnormal,
            ...(formNotes.trim() ? { notes: formNotes.trim() } : {}),
          },
          accessToken,
        );
        setBanner({ type: 'ok', text: `Updated unverified finding for ${formTestName.trim()}.` });
      } else {
        await recordLabResult(
          entryModalOrder.id,
          {
            testName: formTestName.trim(),
            testCategory: formCategory.trim() || 'General Lab',
            value: formValue.trim(),
            ...(formUnit.trim() ? { unit: formUnit.trim() } : {}),
            ...(formRef.trim() ? { referenceRange: formRef.trim() } : {}),
            isAbnormal: formAbnormal,
            ...(formNotes.trim() ? { notes: formNotes.trim() } : {}),
          },
          accessToken,
        );
        setBanner({ type: 'ok', text: `Saved analytical result for ${entryModalOrder.orderNumber}.` });
      }
      setEntryModalOrder(null);
      setEditingResult(null);
      await loadOrders();
    } catch (err) {
      setBanner({ type: 'err', text: getErrorMessage(err, 'Failed to save laboratory finding') });
    } finally {
      setSavingResult(false);
    }
  };

  const handleVerifySingle = async (orderId: string, resultId: string) => {
    if (!accessToken) return;
    setVerifyingId(resultId);
    setBanner(null);
    try {
      await verifyLabResult(orderId, resultId, accessToken);
      setBanner({ type: 'ok', text: 'Parameter verified successfully.' });
      await loadOrders();
    } catch (err) {
      setBanner({ type: 'err', text: getErrorMessage(err, 'Verification failed') });
    } finally {
      setVerifyingId(null);
    }
  };

  const handleVerifyOrder = async (order: LabOrderDTO) => {
    if (!accessToken) return;
    setVerifyingId(order.id);
    setBanner(null);
    try {
      await verifyAllLabResults(order.id, accessToken);
      setBanner({
        type: 'ok',
        text: `All results for ${order.orderNumber} verified and released to requesting physician.`,
      });
      await loadOrders();
    } catch (err) {
      setBanner({ type: 'err', text: getErrorMessage(err, 'Order verification failed') });
    } finally {
      setVerifyingId(null);
    }
  };

  const handleSaveOrderNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !notesModalOrder) return;
    setSavingNotes(true);
    try {
      await updateLabOrder(notesModalOrder.id, { clinicalNotes: orderClinicalNotes.trim() }, accessToken);
      setNotesModalOrder(null);
      setBanner({ type: 'ok', text: `Updated order notes for ${notesModalOrder.orderNumber}.` });
      await loadOrders();
    } catch (err) {
      setBanner({ type: 'err', text: getErrorMessage(err, 'Failed to update notes') });
    } finally {
      setSavingNotes(false);
    }
  };

  const headerContent = (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-purple-500/25">
          <ShieldCheck className="w-6 h-6 stroke-[2]" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
            Result Entry & Verification
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Record findings, edit unverified measurements, verify quality control, and release reports to physicians.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          onClick={() => void loadOrders()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>
    </div>
  );

  const kpisContent = (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
      <LabStatCard title="Recorded Findings" value={loading ? '—' : stats.totalResults} icon={FlaskConical} color="blue" />
      <LabStatCard title="Awaiting Entry" value={loading ? '—' : stats.awaitingEntry} icon={Clock} color="amber" />
      <LabStatCard title="Pending Verify" value={loading ? '—' : stats.unverifiedOrders} icon={FileText} color="purple" />
      <LabStatCard title="Verified Orders" value={loading ? '—' : stats.verifiedOrders} icon={CheckCircle2} color="emerald" />
      <LabStatCard title="Abnormal Values" value={loading ? '—' : stats.abnormalCount} icon={AlertTriangle} color="rose" />
    </div>
  );

  const rightPanelContent = selectedOrder ? (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3.5">
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
          <div>
            <div className="text-xs font-mono font-extrabold text-blue-600">{selectedOrder.orderNumber}</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">{getOrderPrimaryTest(selectedOrder)}</div>
          </div>
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${orderStatusBadge(selectedOrder.status)}`}>
            {selectedOrder.status}
          </span>
        </div>

        {/* Patient Bar */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-blue-600" />
              {selectedOrder.patientName}
            </span>
            <button
              onClick={() => onNavigateTab?.('patients', { patientId: selectedOrder.patientId })}
              className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
            >
              Chart
            </button>
          </div>
          <div className="text-[11px] text-slate-500">
            PID: <span className="font-mono text-slate-800">{selectedOrder.patientPid}</span> •{' '}
            {calculateAge(selectedOrder.patientDateOfBirth) ?? 'N/A'} yrs • {formatGender(selectedOrder.patientGender)}
          </div>
          {selectedOrder.patientAllergies && (
            <div className="text-[11px] font-semibold text-rose-600">Allergies: {selectedOrder.patientAllergies}</div>
          )}
        </div>

        {/* Requested Tests Chips */}
        {selectedOrder.requestedTests && selectedOrder.requestedTests.length > 0 && (
          <div className="space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Requested Tests</div>
            <div className="flex flex-wrap gap-1.5">
              {selectedOrder.requestedTests.map((t, idx) => (
                <span
                  key={`${t.testName}-${idx}`}
                  className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold"
                >
                  {t.testName}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Parameters List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Analytical Parameters ({selectedOrder.results.length})
            </span>
            {['COLLECTED', 'IN_LAB', 'IN_PROGRESS', 'PROCESSING', 'RESULTED'].includes(selectedOrder.status) && (
              <button
                onClick={() => openAddResult(selectedOrder)}
                className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Add Parameter
              </button>
            )}
          </div>

          {selectedOrder.results.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
              {selectedOrder.status === 'PENDING'
                ? 'Collect & receive specimen in Samples tab before entering results.'
                : 'No parameters recorded yet. Click "Enter Result" below.'}
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
              {selectedOrder.results.map((r) => (
                <div
                  key={r.id}
                  className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                    r.isAbnormal ? 'bg-rose-50/70 border-rose-200' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{r.testName}</div>
                      <div className="text-[10px] text-slate-500">
                        Ref: {r.referenceRange || 'Not specified'} • {formatLabDateTime(r.performedAt)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-black text-sm text-slate-900">
                        {r.value} {r.unit || ''}
                      </div>
                      {r.isAbnormal && (
                        <span className="inline-block px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[9px]">
                          ABNORMAL
                        </span>
                      )}
                    </div>
                  </div>
                  {r.notes && <div className="text-[11px] text-slate-600 italic">Note: {r.notes}</div>}
                  <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                    {r.verifiedAt ? (
                      <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Verified by {r.verifiedByName || 'Lab Staff'}
                      </span>
                    ) : (
                      <>
                        <button
                          onClick={() => openEditResult(selectedOrder, r)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-blue-600 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> Edit
                        </button>
                        <button
                          onClick={() => void handleVerifySingle(selectedOrder.id, r.id)}
                          disabled={verifyingId === r.id}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {verifyingId === r.id ? 'Verifying...' : 'Verify Parameter'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Actions Footer */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          {['COLLECTED', 'IN_LAB', 'IN_PROGRESS', 'PROCESSING', 'RESULTED'].includes(selectedOrder.status) && (
            <button
              onClick={() => openAddResult(selectedOrder)}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Enter Test Result
            </button>
          )}

          {selectedOrder.results.some((r) => !r.verifiedAt) && (
            <button
              onClick={() => void handleVerifyOrder(selectedOrder)}
              disabled={verifyingId === selectedOrder.id}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {verifyingId === selectedOrder.id ? 'Verifying Order...' : 'Verify & Release to Doctor'}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setReportOrder(selectedOrder)}
              className="py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Official Report
            </button>
            <button
              onClick={() => {
                setNotesModalOrder(selectedOrder);
                setOrderClinicalNotes(selectedOrder.clinicalNotes || '');
              }}
              className="py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" /> Order Notes
            </button>
          </div>
        </div>
      </div>

      {/* Live Abnormal Findings Panel */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2.5">
          Abnormal Results Monitor
        </div>
        {abnormalAlerts.length === 0 ? (
          <div className="py-4 text-center text-xs text-slate-400">No abnormal findings detected</div>
        ) : (
          <div className="space-y-2">
            {abnormalAlerts.map(({ order, result }) => (
              <div
                key={result.id}
                onClick={() => setSelectedOrderId(order.id)}
                className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-100 hover:border-rose-300 cursor-pointer transition"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">{order.patientName}</span>
                  <span className="font-mono text-[10px] font-bold text-rose-700">{order.orderNumber}</span>
                </div>
                <div className="text-[11px] font-semibold text-rose-700 mt-0.5">
                  {result.testName}: {result.value} {result.unit || ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  ) : (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-xs text-slate-400">
      Select an order to enter, edit, verify, or print laboratory results.
    </div>
  );

  return (
    <>
      <LabPageShell header={headerContent} kpis={kpisContent} rightPanel={rightPanelContent}>
        {banner && (
          <div
            className={`p-3 rounded-2xl text-xs font-semibold flex items-center justify-between ${
              banner.type === 'ok'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border border-rose-200 text-rose-700'
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)} className="p-1 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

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

        {/* Orders & Results Queue */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'All Orders'],
                  ['awaiting_entry', 'Ready for Entry'],
                  ['resulted', 'Pending Verification'],
                  ['verified', 'Verified & Released'],
                  ['abnormal', 'Abnormal'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setActiveTab(key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    activeTab === key ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search patient, PID, order #, parameter..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>
              <select
                value={selectedDepartment}
                onChange={(e) => setSelectedDepartment(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 text-slate-700 bg-white focus:outline-none focus:border-blue-500"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All' ? 'All Categories' : d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                Loading laboratory results workbench...
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No requisitions match the active filter criteria.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Order #</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Panel / Findings</th>
                    <th className="py-3 px-4">Latest Value</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.map((order) => {
                    const isSelected = selectedOrder?.id === order.id;
                    const firstRes = order.results[0];
                    const hasUnverified = order.results.some((r) => !r.verifiedAt);
                    return (
                      <tr
                        key={order.id}
                        onClick={() => setSelectedOrderId(order.id)}
                        className={`cursor-pointer transition ${isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                      >
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{order.orderNumber}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-800">{order.patientName}</div>
                          <div className="text-[10px] text-slate-400">{order.patientPid}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-700">{getOrderPrimaryTest(order)}</div>
                          <div className="text-[10px] text-slate-400">
                            {order.results.length} parameter(s) recorded
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {firstRes ? (
                            <span className={firstRes.isAbnormal ? 'text-rose-600 font-bold' : 'text-slate-800 font-semibold'}>
                              {firstRes.value} {firstRes.unit || ''}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-sans">Awaiting entry</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${orderStatusBadge(order.status)}`}>
                            {order.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-1.5">
                          {['COLLECTED', 'IN_LAB', 'IN_PROGRESS', 'PROCESSING', 'RESULTED'].includes(order.status) && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openAddResult(order);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] cursor-pointer"
                            >
                              Enter
                            </button>
                          )}
                          {hasUnverified && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleVerifyOrder(order);
                              }}
                              disabled={verifyingId === order.id}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                            >
                              Verify
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Status Distribution Chart */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-3">
            Result Verification Pipeline
          </h3>
          {statusChart.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">No result workflow metrics yet</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusChart} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68}>
                      {statusChart.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {statusChart.map((item) => (
                  <div key={item.name} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="font-semibold text-slate-700">{item.name}</span>
                    </div>
                    <span className="font-extrabold text-slate-900">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </LabPageShell>

      {/* Add / Edit Result Modal */}
      {entryModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                {editingResult ? 'Edit Unverified Finding' : 'Record Analytical Result'} — {entryModalOrder.orderNumber}
              </h3>
              <button
                onClick={() => {
                  setEntryModalOrder(null);
                  setEditingResult(null);
                }}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveResult(e)} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Test Parameter *</label>
                  <input
                    type="text"
                    value={formTestName}
                    onChange={(e) => setFormTestName(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category</label>
                  <input
                    type="text"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Result Value *</label>
                  <input
                    type="text"
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Unit</label>
                  <input
                    type="text"
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ref. Range</label>
                  <input
                    type="text"
                    value={formRef}
                    onChange={(e) => setFormRef(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 font-semibold text-rose-700 cursor-pointer">
                <input type="checkbox" checked={formAbnormal} onChange={(e) => setFormAbnormal(e.target.checked)} />
                Flag as Abnormal / Out-of-Range
              </label>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Technical Notes</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEntryModalOrder(null);
                    setEditingResult(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingResult}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingResult ? 'Saving...' : editingResult ? 'Update Finding' : 'Save Result'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Order Notes Modal */}
      {notesModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Clinical Notes — {notesModalOrder.orderNumber}</h3>
              <button onClick={() => setNotesModalOrder(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveOrderNotes(e)} className="p-5 space-y-3 text-xs">
              <textarea
                rows={4}
                value={orderClinicalNotes}
                onChange={(e) => setOrderClinicalNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNotesModalOrder(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNotes}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingNotes ? 'Saving...' : 'Save Notes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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

export default ResultsPage;
