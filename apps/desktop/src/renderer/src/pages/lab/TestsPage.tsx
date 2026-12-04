import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  FlaskConical,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Search,
  Printer,
  RefreshCw,
  Phone,
  Mail,
  MapPin,
  X,
  Check,
  TestTube2,
  ShieldCheck,
  XCircle,
  Loader2,
  AlertCircle,
  User,
  FileText,
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import type { LabOrderDTO, PatientDTO } from '@mcms/contracts';
import { useAuth } from '../../auth/AuthContext';
import {
  fetchLabOrders,
  createLabOrder,
  collectLabSample,
  receiveLabSample,
  recordLabResult,
  verifyAllLabResults,
  updateLabOrder,
} from '../../api/clinical';
import { fetchPatients } from '../../api/patients';
import { LabPageShell } from '../../components/lab/LabPageShell';
import { LabStatCard } from '../../components/lab/LabStatCard';
import { LabReportModal } from '../../components/lab/LabReportModal';
import {
  calculateAge,
  formatGender,
  formatLabDateTime,
  getOrderPrimaryTest,
  getOrderDepartment,
  getErrorMessage,
} from '../../components/lab/labHelpers';

export interface TestsPageProps {
  initialOrderId?: string | undefined;
  onNavigateTab?: (tab: string, opts?: { orderId?: string; patientId?: string }) => void;
}

type FilterTab = 'all' | 'pending' | 'in_lab' | 'resulted' | 'verified' | 'abnormal';

const CHART_COLORS = ['#2563EB', '#06B6D4', '#8B5CF6', '#10B981', '#F59E0B', '#EC4899'];

function getStatusPill(status: string): string {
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

function getPriorityPill(priority: string): string {
  const p = priority.toUpperCase();
  if (p === 'STAT' || p === 'URGENT') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (p === 'HIGH') return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

export function TestsPage({ initialOrderId, onNavigateTab }: TestsPageProps) {
  const { accessToken, user } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(initialOrderId || null);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [selectedPriority, setSelectedPriority] = useState('All');

  // Action Modals
  const [reportOrder, setReportOrder] = useState<LabOrderDTO | null>(null);
  const [collectModalOrder, setCollectModalOrder] = useState<LabOrderDTO | null>(null);
  const [collectType, setCollectType] = useState('Blood');
  const [collectBarcode, setCollectBarcode] = useState('');
  const [collectNotes, setCollectNotes] = useState('');

  const [resultModalOrder, setResultModalOrder] = useState<LabOrderDTO | null>(null);
  const [resTestName, setResTestName] = useState('');
  const [resCategory, setResCategory] = useState('Hematology');
  const [resValue, setResValue] = useState('');
  const [resUnit, setResUnit] = useState('');
  const [resRef, setResRef] = useState('');
  const [resAbnormal, setResAbnormal] = useState(false);
  const [resNotes, setResNotes] = useState('');

  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // RBAC-gated New Order Modal (for doctors/admins)
  const [newOrderModalOpen, setNewOrderModalOpen] = useState(false);
  const [patients, setPatients] = useState<PatientDTO[]>([]);
  const [newPatientId, setNewPatientId] = useState('');
  const [newTestName, setNewTestName] = useState('Complete Blood Count (CBC)');
  const [newCategory, setNewCategory] = useState('Hematology');
  const [newSampleType, setNewSampleType] = useState('Blood');
  const [newPriority, setNewPriority] = useState<'ROUTINE' | 'URGENT' | 'STAT'>('ROUTINE');
  const [newNotes, setNewNotes] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);

  const canCreateOrder =
    Boolean(user?.permissions?.includes('lab:orders:create')) ||
    ['DOCTOR', 'CLINIC_ADMIN', 'SUPER_ADMIN'].includes((user?.role || '').toUpperCase());

  const loadOrders = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLabOrders(accessToken);
      const list = Array.isArray(data) ? data : [];
      setOrders(list);
      setSelectedOrderId((prev) => {
        if (initialOrderId && list.some((o) => o.id === initialOrderId)) return initialOrderId;
        if (prev && list.some((o) => o.id === prev)) return prev;
        return list[0]?.id || null;
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load laboratory requisitions.'));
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
    const set = new Set<string>();
    orders.forEach((o) => set.add(getOrderDepartment(o)));
    return ['All', ...Array.from(set)];
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (activeTab === 'pending' && o.status !== 'PENDING' && o.status !== 'COLLECTED') return false;
      if (
        activeTab === 'in_lab' &&
        o.status !== 'IN_LAB' &&
        o.status !== 'IN_PROGRESS' &&
        o.status !== 'PROCESSING'
      ) {
        return false;
      }
      if (activeTab === 'resulted' && o.status !== 'RESULTED') return false;
      if (activeTab === 'verified' && o.status !== 'VERIFIED' && o.status !== 'COMPLETED') return false;
      if (activeTab === 'abnormal' && !o.results.some((r) => r.isAbnormal)) return false;

      if (selectedDepartment !== 'All' && getOrderDepartment(o) !== selectedDepartment) return false;
      if (selectedPriority !== 'All' && o.priority.toUpperCase() !== selectedPriority) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const tests = (o.requestedTests || []).map((t) => t.testName.toLowerCase()).join(' ');
        const match =
          o.patientName.toLowerCase().includes(q) ||
          o.patientPid.toLowerCase().includes(q) ||
          o.orderNumber.toLowerCase().includes(q) ||
          getOrderPrimaryTest(o).toLowerCase().includes(q) ||
          tests.includes(q) ||
          (o.samples[0]?.sampleId || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [orders, activeTab, selectedDepartment, selectedPriority, searchQuery]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || filteredOrders[0] || null,
    [orders, selectedOrderId, filteredOrders],
  );

  const stats = useMemo(() => {
    const active = orders.filter((o) => o.status !== 'CANCELLED');
    return {
      total: active.length,
      pending: active.filter((o) => o.status === 'PENDING' || o.status === 'COLLECTED').length,
      inLab: active.filter((o) => o.status === 'IN_LAB' || o.status === 'IN_PROGRESS' || o.status === 'PROCESSING').length,
      verified: active.filter((o) => o.status === 'VERIFIED' || o.status === 'COMPLETED').length,
      abnormal: active.filter((o) => o.results.some((r) => r.isAbnormal)).length,
    };
  }, [orders]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    orders.forEach((o) => {
      if (o.status === 'CANCELLED') return;
      const d = getOrderDepartment(o);
      map.set(d, (map.get(d) ?? 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value], idx) => ({
      name,
      value,
      color: CHART_COLORS[idx % CHART_COLORS.length]!,
    }));
  }, [orders]);

  const openCollectModal = (order: LabOrderDTO) => {
    setCollectModalOrder(order);
    setCollectType(order.samples[0]?.sampleType || 'Blood');
    setCollectBarcode(order.samples[0]?.sampleId || `SMP-${Date.now().toString().slice(-6)}`);
    setCollectNotes('');
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !collectModalOrder) return;
    const sample = collectModalOrder.samples[0];
    if (!sample) {
      setActionBanner({ type: 'err', text: 'Order has no sample slot initialized.' });
      return;
    }
    setBusyOrderId(collectModalOrder.id);
    setActionBanner(null);
    try {
      await collectLabSample(
        collectModalOrder.id,
        sample.id,
        {
          sampleType: collectType.trim() || 'Blood',
          sampleId: collectBarcode.trim() || sample.sampleId,
          ...(collectNotes.trim() ? { tubeType: collectNotes.trim() } : {}),
        },
        accessToken,
      );
      setCollectModalOrder(null);
      setActionBanner({ type: 'ok', text: `Specimen collected for ${collectModalOrder.orderNumber}.` });
      await loadOrders();
    } catch (err) {
      setActionBanner({ type: 'err', text: getErrorMessage(err, 'Sample collection failed') });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleReceiveInLab = async (order: LabOrderDTO) => {
    if (!accessToken) return;
    const sample = order.samples[0];
    if (!sample) return;
    setBusyOrderId(order.id);
    setActionBanner(null);
    try {
      await receiveLabSample(order.id, sample.id, { notes: 'Verified specimen integrity on lab bench' }, accessToken);
      setActionBanner({ type: 'ok', text: `${order.orderNumber} received on Lab Bench (IN_LAB).` });
      await loadOrders();
    } catch (err) {
      setActionBanner({ type: 'err', text: getErrorMessage(err, 'Failed to receive sample in lab') });
    } finally {
      setBusyOrderId(null);
    }
  };

  const openResultModal = (order: LabOrderDTO) => {
    setResultModalOrder(order);
    const firstReq = order.requestedTests?.[0];
    setResTestName(firstReq?.testName || getOrderPrimaryTest(order));
    setResCategory(firstReq?.testCategory || getOrderDepartment(order));
    setResValue('');
    setResUnit('');
    setResRef('');
    setResAbnormal(false);
    setResNotes('');
  };

  const handleRecordResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !resultModalOrder || !resTestName.trim() || !resValue.trim()) return;
    setBusyOrderId(resultModalOrder.id);
    setActionBanner(null);
    try {
      await recordLabResult(
        resultModalOrder.id,
        {
          testName: resTestName.trim(),
          testCategory: resCategory.trim() || 'General Lab',
          value: resValue.trim(),
          ...(resUnit.trim() ? { unit: resUnit.trim() } : {}),
          ...(resRef.trim() ? { referenceRange: resRef.trim() } : {}),
          isAbnormal: resAbnormal,
          ...(resNotes.trim() ? { notes: resNotes.trim() } : {}),
        },
        accessToken,
      );
      setResultModalOrder(null);
      setActionBanner({ type: 'ok', text: `Recorded result for ${resultModalOrder.orderNumber}.` });
      await loadOrders();
    } catch (err) {
      setActionBanner({ type: 'err', text: getErrorMessage(err, 'Failed to save laboratory result') });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleVerifyOrder = async (order: LabOrderDTO) => {
    if (!accessToken) return;
    setBusyOrderId(order.id);
    setActionBanner(null);
    try {
      await verifyAllLabResults(order.id, accessToken);
      setActionBanner({ type: 'ok', text: `${order.orderNumber} verified and released to requesting physician.` });
      await loadOrders();
    } catch (err) {
      setActionBanner({ type: 'err', text: getErrorMessage(err, 'Verification failed') });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancelOrder = async (order: LabOrderDTO) => {
    if (!accessToken) return;
    setBusyOrderId(order.id);
    setActionBanner(null);
    try {
      await updateLabOrder(order.id, { status: 'CANCELLED' }, accessToken);
      setActionBanner({ type: 'ok', text: `Requisition ${order.orderNumber} cancelled.` });
      await loadOrders();
    } catch (err) {
      setActionBanner({ type: 'err', text: getErrorMessage(err, 'Failed to cancel requisition') });
    } finally {
      setBusyOrderId(null);
    }
  };

  const openNewOrderModal = async () => {
    setNewOrderModalOpen(true);
    if (accessToken && patients.length === 0) {
      try {
        const res = await fetchPatients(accessToken, { limit: 100 });
        setPatients(res.data || []);
        if (res.data?.[0]) setNewPatientId(res.data[0].id);
      } catch (err) {
        setActionBanner({ type: 'err', text: getErrorMessage(err, 'Failed to load patients') });
      }
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !newPatientId || !newTestName.trim()) return;
    setCreatingOrder(true);
    try {
      await createLabOrder(
        {
          patientId: newPatientId,
          priority: newPriority,
          ...(newNotes.trim() ? { clinicalNotes: newNotes.trim() } : {}),
          tests: [
            {
              testName: newTestName.trim(),
              testCategory: newCategory.trim() || 'Hematology',
              sampleType: newSampleType,
            },
          ],
        },
        accessToken,
      );
      setNewOrderModalOpen(false);
      setActionBanner({ type: 'ok', text: 'New laboratory requisition created.' });
      await loadOrders();
    } catch (err) {
      setActionBanner({ type: 'err', text: getErrorMessage(err, 'Failed to create requisition') });
    } finally {
      setCreatingOrder(false);
    }
  };

  const headerContent = (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
          <FlaskConical className="w-6 h-6 stroke-[2]" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
            Laboratory Requisition Queue
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Receive requests, manage specimen progression, enter analytical results, and release verified reports.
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
        {canCreateOrder && (
          <button
            onClick={() => void openNewOrderModal()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Test Order
          </button>
        )}
      </div>
    </div>
  );

  const kpisContent = (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
      <LabStatCard title="Active Orders" value={loading ? '—' : stats.total} icon={FlaskConical} color="blue" />
      <LabStatCard title="Pending / Collected" value={loading ? '—' : stats.pending} icon={Clock} color="amber" />
      <LabStatCard title="In Lab Bench" value={loading ? '—' : stats.inLab} icon={TestTube2} color="cyan" />
      <LabStatCard title="Verified Reports" value={loading ? '—' : stats.verified} icon={CheckCircle2} color="emerald" />
      <LabStatCard title="Abnormal Flagged" value={loading ? '—' : stats.abnormal} icon={AlertTriangle} color="rose" />
    </div>
  );

  const rightPanelContent = selectedOrder ? (
    <div className="space-y-4">
      {/* Patient Clinical Profile */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">Patient Clinical Profile</h3>
          </div>
          <button
            onClick={() => onNavigateTab?.('patients', { patientId: selectedOrder.patientId })}
            className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
          >
            Full Chart
          </button>
        </div>

        <div>
          <div className="text-sm font-extrabold text-slate-900">{selectedOrder.patientName}</div>
          <div className="text-xs text-slate-500 font-semibold mt-0.5">
            PID: <span className="font-mono text-slate-800">{selectedOrder.patientPid}</span> •{' '}
            {calculateAge(selectedOrder.patientDateOfBirth) !== null
              ? `${calculateAge(selectedOrder.patientDateOfBirth)} yrs`
              : 'Age N/A'}{' '}
            • {formatGender(selectedOrder.patientGender)}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-[10px] font-bold text-slate-400 uppercase">Blood Group</div>
            <div className="font-extrabold text-slate-800 mt-0.5">{selectedOrder.patientBloodType || 'Not recorded'}</div>
          </div>
          <div
            className={`p-2.5 rounded-xl border ${
              selectedOrder.patientAllergies
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-slate-50 border-slate-100 text-slate-700'
            }`}
          >
            <div className="text-[10px] font-bold uppercase opacity-75">Allergies</div>
            <div className="font-bold mt-0.5 truncate">{selectedOrder.patientAllergies || 'None recorded'}</div>
          </div>
        </div>

        <div className="space-y-1 text-[11px] text-slate-600">
          {selectedOrder.patientPhone && (
            <div className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-slate-400" />
              <span>{selectedOrder.patientPhone}</span>
            </div>
          )}
          {selectedOrder.patientEmail && (
            <div className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-slate-400" />
              <span className="truncate">{selectedOrder.patientEmail}</span>
            </div>
          )}
          {(selectedOrder.patientAddress || selectedOrder.patientCity) && (
            <div className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              <span className="truncate">
                {[selectedOrder.patientAddress, selectedOrder.patientCity].filter(Boolean).join(', ')}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Order Inspection, Requested Panels, Workflow Stepper & Actions */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
          <div>
            <div className="text-xs font-mono font-extrabold text-blue-600">{selectedOrder.orderNumber}</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">{getOrderPrimaryTest(selectedOrder)}</div>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusPill(selectedOrder.status)}`}
          >
            {selectedOrder.status}
          </span>
        </div>

        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400 font-semibold">Ordering Doctor:</span>
            <span className="font-bold text-slate-800">{selectedOrder.orderingDoctorName || 'Attending Physician'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400 font-semibold">Priority:</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getPriorityPill(selectedOrder.priority)}`}>
              {selectedOrder.priority}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400 font-semibold">Ordered At:</span>
            <span className="font-semibold text-slate-700">{formatLabDateTime(selectedOrder.orderedAt)}</span>
          </div>
          {selectedOrder.samples[0] && (
            <div className="flex justify-between">
              <span className="text-slate-400 font-semibold">Specimen ID:</span>
              <span className="font-mono font-bold text-slate-800">
                {selectedOrder.samples[0].sampleId} ({selectedOrder.samples[0].sampleType})
              </span>
            </div>
          )}
        </div>

        {selectedOrder.requestedTests && selectedOrder.requestedTests.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Requested Panels</div>
            <div className="flex flex-wrap gap-1.5">
              {selectedOrder.requestedTests.map((t, i) => (
                <span
                  key={`${t.testName}-${i}`}
                  className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700"
                >
                  {t.testName}
                </span>
              ))}
            </div>
          </div>
        )}

        {selectedOrder.clinicalNotes && (
          <div className="p-2.5 rounded-xl bg-blue-50/60 border border-blue-100 text-[11px] text-slate-700">
            <span className="font-bold text-blue-900">Clinical Notes:</span> {selectedOrder.clinicalNotes}
          </div>
        )}

        {/* Workflow Stepper */}
        <div className="space-y-2 pt-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Workflow Progression</div>
          {[
            { label: 'Ordered', done: true, time: formatLabDateTime(selectedOrder.orderedAt) },
            {
              label: 'Specimen Collected',
              done: Boolean(selectedOrder.samples[0]?.collectedAt),
              time: formatLabDateTime(selectedOrder.samples[0]?.collectedAt),
            },
            {
              label: 'Received in Lab Bench',
              done:
                Boolean(selectedOrder.samples[0]?.receivedAt) ||
                ['IN_LAB', 'IN_PROGRESS', 'PROCESSING', 'RESULTED', 'VERIFIED', 'COMPLETED'].includes(
                  selectedOrder.status,
                ),
              time: formatLabDateTime(selectedOrder.samples[0]?.receivedAt),
            },
            {
              label: 'Results Recorded',
              done: selectedOrder.results.length > 0,
              time: selectedOrder.results[0] ? formatLabDateTime(selectedOrder.results[0].performedAt) : '—',
            },
            {
              label: 'Verified & Released',
              done:
                selectedOrder.status === 'VERIFIED' ||
                selectedOrder.status === 'COMPLETED' ||
                (selectedOrder.results.length > 0 && selectedOrder.results.every((r) => Boolean(r.verifiedAt))),
              time: selectedOrder.results[0]?.verifiedAt ? formatLabDateTime(selectedOrder.results[0].verifiedAt) : '—',
            },
          ].map((step) => (
            <div key={step.label} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center ${
                    step.done ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-400'
                  }`}
                >
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
                <span className={step.done ? 'font-bold text-slate-800' : 'text-slate-400 font-medium'}>
                  {step.label}
                </span>
              </div>
              <span className="text-[10px] text-slate-400">{step.time}</span>
            </div>
          ))}
        </div>

        {/* Recorded Findings Summary */}
        {selectedOrder.results.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Recorded Findings ({selectedOrder.results.length})
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {selectedOrder.results.map((r) => (
                <div
                  key={r.id}
                  className={`p-2 rounded-xl border text-xs flex items-center justify-between ${
                    r.isAbnormal ? 'bg-rose-50/70 border-rose-200' : 'bg-slate-50 border-slate-200/80'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 truncate">{r.testName}</div>
                    <div className="text-[10px] text-slate-500">Ref: {r.referenceRange || 'N/A'}</div>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <div className="font-mono font-extrabold text-slate-900">
                      {r.value} {r.unit || ''}
                    </div>
                    <div className="text-[10px] font-bold text-emerald-700">
                      {r.verifiedAt ? 'Verified' : 'Unverified'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Contextual Action Controls */}
        <div className="pt-2 space-y-2 border-t border-slate-100">
          {selectedOrder.status === 'PENDING' && (
            <button
              onClick={() => openCollectModal(selectedOrder)}
              disabled={busyOrderId === selectedOrder.id}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <TestTube2 className="w-4 h-4" /> Collect Specimen
            </button>
          )}

          {selectedOrder.status === 'COLLECTED' && (
            <button
              onClick={() => void handleReceiveInLab(selectedOrder)}
              disabled={busyOrderId === selectedOrder.id}
              className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" /> Receive Sample into Lab Bench
            </button>
          )}

          {['COLLECTED', 'IN_LAB', 'IN_PROGRESS', 'PROCESSING', 'RESULTED'].includes(selectedOrder.status) && (
            <button
              onClick={() => openResultModal(selectedOrder)}
              disabled={busyOrderId === selectedOrder.id}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" /> Record / Add Test Result
            </button>
          )}

          {selectedOrder.results.some((r) => !r.verifiedAt) && selectedOrder.status !== 'CANCELLED' && (
            <button
              onClick={() => void handleVerifyOrder(selectedOrder)}
              disabled={busyOrderId === selectedOrder.id}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" /> Verify & Release All Findings
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setReportOrder(selectedOrder)}
              className="py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Report Preview
            </button>
            {selectedOrder.status === 'PENDING' && (
              <button
                onClick={() => void handleCancelOrder(selectedOrder)}
                disabled={busyOrderId === selectedOrder.id}
                className="py-2 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-600 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" /> Cancel Order
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  ) : (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-xs text-slate-400">
      Select a laboratory requisition from the queue to inspect patient & workflow details.
    </div>
  );

  return (
    <>
      <LabPageShell header={headerContent} kpis={kpisContent} rightPanel={rightPanelContent}>
        {actionBanner && (
          <div
            className={`p-3 rounded-2xl text-xs font-semibold flex items-center justify-between ${
              actionBanner.type === 'ok'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border border-rose-200 text-rose-700'
            }`}
          >
            <span>{actionBanner.text}</span>
            <button onClick={() => setActionBanner(null)} className="p-1 cursor-pointer">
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
            <button onClick={() => void loadOrders()} className="font-bold underline cursor-pointer">
              Retry
            </button>
          </div>
        )}

        {/* Queue Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                {(
                  [
                    ['all', 'All Orders'],
                    ['pending', 'Pending / Collected'],
                    ['in_lab', 'In Lab'],
                    ['resulted', 'Resulted'],
                    ['verified', 'Verified'],
                    ['abnormal', 'Abnormal'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setActiveTab(key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer ${
                      activeTab === key ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search patient, PID, order #, test..."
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
              <select
                value={selectedPriority}
                onChange={(e) => setSelectedPriority(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 text-slate-700 bg-white focus:outline-none focus:border-blue-500"
              >
                <option value="All">All Priorities</option>
                <option value="ROUTINE">Routine</option>
                <option value="URGENT">Urgent</option>
                <option value="STAT">STAT</option>
                <option value="HIGH">High</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                Loading laboratory requests...
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No laboratory requisitions match your current filters.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Order #</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Requested Test(s)</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Ordered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.map((order) => {
                    const isSelected = selectedOrder?.id === order.id;
                    return (
                      <tr
                        key={order.id}
                        onClick={() => setSelectedOrderId(order.id)}
                        className={`cursor-pointer transition ${
                          isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          {order.orderNumber}
                          <div className="text-[10px] text-slate-400 font-normal">
                            {order.samples[0]?.sampleId || 'Awaiting sample'}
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
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getPriorityPill(order.priority)}`}>
                            {order.priority}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusPill(order.status)}`}>
                            {order.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500">{formatLabDateTime(order.orderedAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Live Category Breakdown */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-3">
            Requisition Category Distribution
          </h3>
          {categoryBreakdown.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">No active requisitions</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categoryBreakdown} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68}>
                      {categoryBreakdown.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {categoryBreakdown.map((item) => (
                  <div key={item.name} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="truncate font-semibold text-slate-700">{item.name}</span>
                    </div>
                    <span className="font-extrabold text-slate-900 ml-2">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </LabPageShell>

      {/* Collect Specimen Modal */}
      {collectModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Collect Specimen — {collectModalOrder.orderNumber}</h3>
              <button onClick={() => setCollectModalOrder(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCollectSubmit(e)} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Specimen Type</label>
                <select
                  value={collectType}
                  onChange={(e) => setCollectType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                >
                  <option value="Blood">Blood (EDTA / SST)</option>
                  <option value="Urine">Urine</option>
                  <option value="Stool">Stool</option>
                  <option value="Swab">Swab</option>
                  <option value="Sputum">Sputum</option>
                  <option value="Serum">Serum</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Barcode / Specimen ID</label>
                <input
                  type="text"
                  value={collectBarcode}
                  onChange={(e) => setCollectBarcode(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Container / Tube Type</label>
                <input
                  type="text"
                  value={collectNotes}
                  onChange={(e) => setCollectNotes(e.target.value)}
                  placeholder="e.g. EDTA Purple Top, SST Gold Top, Sterile Cup"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCollectModalOrder(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyOrderId === collectModalOrder.id}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyOrderId === collectModalOrder.id ? 'Recording...' : 'Confirm Collection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Result Modal */}
      {resultModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Record Finding — {resultModalOrder.orderNumber}</h3>
              <button onClick={() => setResultModalOrder(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleRecordResult(e)} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Test Parameter *</label>
                  <input
                    type="text"
                    value={resTestName}
                    onChange={(e) => setResTestName(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category</label>
                  <input
                    type="text"
                    value={resCategory}
                    onChange={(e) => setResCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Result Value *</label>
                  <input
                    type="text"
                    value={resValue}
                    onChange={(e) => setResValue(e.target.value)}
                    required
                    placeholder="e.g. 14.2"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Unit</label>
                  <input
                    type="text"
                    value={resUnit}
                    onChange={(e) => setResUnit(e.target.value)}
                    placeholder="g/dL"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Reference Range</label>
                  <input
                    type="text"
                    value={resRef}
                    onChange={(e) => setResRef(e.target.value)}
                    placeholder="12.0 - 16.0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 font-semibold text-rose-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resAbnormal}
                  onChange={(e) => setResAbnormal(e.target.checked)}
                />
                Flag as Abnormal / Critical Value
              </label>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={resNotes}
                  onChange={(e) => setResNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResultModalOrder(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyOrderId === resultModalOrder.id}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyOrderId === resultModalOrder.id ? 'Saving...' : 'Save Result'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Order Modal (RBAC gated) */}
      {newOrderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Create Laboratory Requisition</h3>
              <button onClick={() => setNewOrderModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateOrder(e)} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Patient *</label>
                <select
                  value={newPatientId}
                  onChange={(e) => setNewPatientId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName || `${p.firstName} ${p.lastName}`} ({p.pid})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Test Name *</label>
                <input
                  type="text"
                  value={newTestName}
                  onChange={(e) => setNewTestName(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category</label>
                  <input
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Sample</label>
                  <select
                    value={newSampleType}
                    onChange={(e) => setNewSampleType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  >
                    <option value="Blood">Blood</option>
                    <option value="Urine">Urine</option>
                    <option value="Stool">Stool</option>
                    <option value="Swab">Swab</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as 'ROUTINE' | 'URGENT' | 'STAT')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  >
                    <option value="ROUTINE">Routine</option>
                    <option value="URGENT">Urgent</option>
                    <option value="STAT">STAT</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Clinical Notes</label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewOrderModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingOrder}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {creatingOrder ? 'Creating...' : 'Create Order'}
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

export default TestsPage;
