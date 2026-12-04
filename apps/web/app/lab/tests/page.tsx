'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  FlaskConical,
  Calendar,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Hourglass,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  Phone,
  Mail,
  MapPin,
  Printer,
  RefreshCw,
  SlidersHorizontal,
  Check,
  Activity,
  Barcode,
  X,
  Loader2,
  FileText,
  Stethoscope,
  ShieldCheck,
  Ban,
  Droplets,
  AlertCircle,
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import LabPageShell from '../../../components/lab/LabPageShell';
import LabStatCard from '../../../components/lab/LabStatCard';
import LabReportModal from '../../../components/doctor/LabReportModal';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  fetchLabOrders,
  collectLabSample,
  receiveLabSample,
  recordLabResult,
  verifyAllLabResults,
  updateLabOrder,
  createLabOrder,
} from '@/lib/api/clinical';
import { fetchPatients } from '@/lib/api/patients';
import {
  calculateAge,
  formatGender,
  formatLabDateTime,
  getOrderPrimaryTest,
  getOrderDepartment,
  getErrorMessage,
} from '../../../components/lab/labHelpers';
import type { LabOrderDTO, PatientDTO } from '@mcms/contracts';

type FilterTab = 'all' | 'pending' | 'in_lab' | 'resulted' | 'verified' | 'abnormal';

export default function LabTestsPage() {
  const { accessToken, user } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters & Pagination
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [selectedPriority, setSelectedPriority] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 10;

  // Selection & Modals
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [isEnterResultModalOpen, setIsEnterResultModalOpen] = useState(false);
  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
  const [isBarcodeModalOpen, setIsBarcodeModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Enter Result form state
  const [resultParamName, setResultParamName] = useState('');
  const [resultCategory, setResultCategory] = useState('Hematology');
  const [resultValue, setResultValue] = useState('');
  const [resultUnit, setResultUnit] = useState('');
  const [resultRefRange, setResultRefRange] = useState('');
  const [resultIsAbnormal, setResultIsAbnormal] = useState(false);
  const [resultNotes, setResultNotes] = useState('');

  // Optional New Order Modal (for users with lab:orders:create)
  const canCreateOrder = Boolean(user?.permissions?.includes('lab:orders:create'));
  const [patientOptions, setPatientOptions] = useState<PatientDTO[]>([]);
  const [newOrderPatientId, setNewOrderPatientId] = useState('');
  const [newOrderTestName, setNewOrderTestName] = useState('Complete Blood Count (CBC)');
  const [newOrderCategory, setNewOrderCategory] = useState('Hematology');
  const [newOrderSampleType, setNewOrderSampleType] = useState('Blood');
  const [newOrderTubeType, setNewOrderTubeType] = useState('Lavender Top (EDTA)');
  const [newOrderPriority, setNewOrderPriority] = useState('ROUTINE');
  const [newOrderNotes, setNewOrderNotes] = useState('');

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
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
      setLoadError(getErrorMessage(err, 'Failed to load laboratory orders.'));
    } finally {
      setIsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  // Honor ?orderId= query parameter
  useEffect(() => {
    if (typeof window === 'undefined' || orders.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const qOrderId = params.get('orderId');
    if (qOrderId && orders.some((o) => o.id === qOrderId)) {
      setSelectedOrderId(qOrderId);
    } else if (!selectedOrderId || !orders.some((o) => o.id === selectedOrderId)) {
      setSelectedOrderId(orders[0]!.id);
    }
  }, [orders, selectedOrderId]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );

  // Derived KPI stats
  const kpiStats = useMemo(() => {
    const total = orders.length;
    const pending = orders.filter((o) => o.status === 'ORDERED').length;
    const inLab = orders.filter(
      (o) => o.status === 'SAMPLE_COLLECTED' || o.status === 'IN_LAB',
    ).length;
    const resulted = orders.filter((o) => o.status === 'RESULTED').length;
    const verified = orders.filter((o) => o.status === 'VERIFIED').length;
    const abnormal = orders.filter((o) => o.results?.some((r) => r.isAbnormal)).length;

    return { total, pending, inLab, resulted, verified, abnormal };
  }, [orders]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>(['Hematology', 'Biochemistry', 'Microbiology', 'Immunology']);
    orders.forEach((o) => set.add(getOrderDepartment(o)));
    return ['All', ...Array.from(set)];
  }, [orders]);

  // Filtered orders
  const filteredOrders = useMemo(() => {
    return orders.filter((ord) => {
      if (activeTab === 'pending' && ord.status !== 'ORDERED') return false;
      if (
        activeTab === 'in_lab' &&
        ord.status !== 'SAMPLE_COLLECTED' &&
        ord.status !== 'IN_LAB'
      ) {
        return false;
      }
      if (activeTab === 'resulted' && ord.status !== 'RESULTED') return false;
      if (activeTab === 'verified' && ord.status !== 'VERIFIED') return false;
      if (activeTab === 'abnormal' && !ord.results?.some((r) => r.isAbnormal)) return false;

      if (selectedDepartment !== 'All' && getOrderDepartment(ord) !== selectedDepartment) {
        return false;
      }
      if (selectedPriority !== 'All' && ord.priority !== selectedPriority) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const testText = getOrderPrimaryTest(ord).toLowerCase();
        const sampleText = (ord.samples?.map((s) => s.sampleId).join(' ') ?? '').toLowerCase();
        const match =
          ord.patientName.toLowerCase().includes(q) ||
          ord.patientPid.toLowerCase().includes(q) ||
          ord.orderNumber.toLowerCase().includes(q) ||
          testText.includes(q) ||
          sampleText.includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [orders, activeTab, selectedDepartment, selectedPriority, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / rowsPerPage));
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredOrders.slice(start, start + rowsPerPage);
  }, [filteredOrders, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, selectedDepartment, selectedPriority, searchQuery]);

  // Category distribution chart data
  const categoryDistribution = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      const dept = getOrderDepartment(o);
      counts[dept] = (counts[dept] || 0) + 1;
    });
    const palette = ['#2563EB', '#06B6D4', '#8B5CF6', '#F59E0B', '#10B981', '#EF4444'];
    const total = orders.length || 1;
    return Object.entries(counts).map(([name, value], i) => ({
      name,
      value,
      percentage: `${Math.round((value / total) * 100)}%`,
      color: palette[i % palette.length] || '#64748B',
    }));
  }, [orders]);

  // Live laboratory alerts
  const liveAlerts = useMemo(() => {
    const list: { id: string; orderId: string; title: string; description: string; severity: 'critical' | 'warning' | 'info' }[] = [];
    orders.forEach((o) => {
      if (o.results?.some((r) => r.isAbnormal && !r.verifiedAt)) {
        const ab = o.results.find((r) => r.isAbnormal && !r.verifiedAt)!;
        list.push({
          id: `ab-${o.id}`,
          orderId: o.id,
          title: `Abnormal: ${ab.testName} (${ab.value})`,
          description: `${o.patientName} • ${o.orderNumber} awaiting verification`,
          severity: 'critical',
        });
      } else if ((o.priority === 'STAT' || o.priority === 'URGENT') && o.status !== 'VERIFIED' && o.status !== 'CANCELLED') {
        list.push({
          id: `st-${o.id}`,
          orderId: o.id,
          title: `${o.priority} Requisition: ${o.orderNumber}`,
          description: `${o.patientName} • ${getOrderPrimaryTest(o)}`,
          severity: o.priority === 'STAT' ? 'critical' : 'warning',
        });
      }
    });
    return list.slice(0, 5);
  }, [orders]);

  // Actions
  const handleCollectSpecimen = async (ord: LabOrderDTO) => {
    if (!accessToken) return;
    const sample = ord.samples?.find((s) => s.status === 'PENDING') ?? ord.samples?.[0];
    if (!sample) {
      showToast('No pending specimen found on this order.', 'error');
      return;
    }
    setIsSubmitting(true);
    try {
      await collectLabSample(
        ord.id,
        sample.id,
        {
          sampleId: sample.sampleId,
          sampleType: sample.sampleType,
          ...(sample.tubeType ? { tubeType: sample.tubeType } : {}),
        },
        accessToken,
      );
      showToast(`Specimen ${sample.sampleId} marked as COLLECTED.`);
      await loadOrders();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to collect specimen.'), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReceiveSpecimen = async (ord: LabOrderDTO) => {
    if (!accessToken) return;
    const sample =
      ord.samples?.find((s) => s.status === 'COLLECTED' || s.status === 'PENDING') ??
      ord.samples?.[0];
    if (!sample) {
      showToast('No specimen available to receive in lab.', 'error');
      return;
    }
    setIsSubmitting(true);
    try {
      await receiveLabSample(ord.id, sample.id, {}, accessToken);
      showToast(`Specimen ${sample.sampleId} received at laboratory bench (IN_LAB).`);
      await loadOrders();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to receive specimen into lab.'), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyAll = async (ord: LabOrderDTO) => {
    if (!accessToken) return;
    setIsSubmitting(true);
    try {
      await verifyAllLabResults(ord.id, accessToken);
      showToast(`Order ${ord.orderNumber} verified and released to ${ord.orderingDoctorName || 'doctor'}.`);
      await loadOrders();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to verify laboratory results.'), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelOrder = async (ord: LabOrderDTO) => {
    if (!accessToken) return;
    setIsSubmitting(true);
    try {
      await updateLabOrder(ord.id, { status: 'CANCELLED' }, accessToken);
      showToast(`Order ${ord.orderNumber} cancelled.`);
      await loadOrders();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to cancel laboratory order.'), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEnterResultModal = (ord: LabOrderDTO) => {
    setSelectedOrderId(ord.id);
    setModalError(null);
    const unenteredReq = ord.requestedTests?.find(
      (req) =>
        !ord.results?.some(
          (r) => r.testName.trim().toLowerCase() === req.testName.trim().toLowerCase(),
        ),
    );
    setResultParamName(
      unenteredReq?.testName || ord.requestedTests?.[0]?.testName || '',
    );
    setResultCategory(
      unenteredReq?.testCategory || getOrderDepartment(ord) || 'Hematology',
    );
    setResultValue('');
    setResultUnit('');
    setResultRefRange('');
    setResultIsAbnormal(false);
    setResultNotes('');
    setIsEnterResultModalOpen(true);
  };

  const handleSubmitResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !selectedOrder) return;
    setModalError(null);
    setIsSubmitting(true);
    try {
      await recordLabResult(
        selectedOrder.id,
        {
          testName: resultParamName.trim(),
          ...(resultCategory.trim() ? { testCategory: resultCategory.trim() } : {}),
          value: resultValue.trim(),
          ...(resultUnit.trim() ? { unit: resultUnit.trim() } : {}),
          ...(resultRefRange.trim() ? { referenceRange: resultRefRange.trim() } : {}),
          isAbnormal: resultIsAbnormal,
          ...(resultNotes.trim() ? { notes: resultNotes.trim() } : {}),
        },
        accessToken,
      );
      showToast(`Finding recorded for ${selectedOrder.orderNumber}: ${resultParamName} = ${resultValue}`);
      setIsEnterResultModalOpen(false);
      await loadOrders();
    } catch (err) {
      setModalError(getErrorMessage(err, 'Failed to record laboratory result.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const openNewOrderModal = async () => {
    setModalError(null);
    setIsNewOrderModalOpen(true);
    if (accessToken && patientOptions.length === 0) {
      try {
        const res = await fetchPatients(accessToken, { limit: 100 });
        setPatientOptions(res.data);
        if (res.data.length > 0) {
          setNewOrderPatientId(res.data[0]!.id);
        }
      } catch {
        // handled cleanly in modal
      }
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !newOrderPatientId) return;
    setModalError(null);
    setIsSubmitting(true);
    try {
      await createLabOrder(
        {
          patientId: newOrderPatientId,
          priority: newOrderPriority,
          ...(newOrderNotes.trim() ? { clinicalNotes: newOrderNotes.trim() } : {}),
          tests: [
            {
              testName: newOrderTestName.trim(),
              testCategory: newOrderCategory,
              sampleType: newOrderSampleType,
              tubeType: newOrderTubeType,
            },
          ],
        },
        accessToken,
      );
      showToast(`New lab order created for ${newOrderTestName}.`);
      setIsNewOrderModalOpen(false);
      setNewOrderNotes('');
      await loadOrders();
    } catch (err) {
      setModalError(getErrorMessage(err, 'Failed to create laboratory order.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderOrderStatusBadge = (ord: LabOrderDTO) => {
    const hasAbnormal = ord.results?.some((r) => r.isAbnormal);
    if (ord.status === 'CANCELLED') {
      return (
        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-slate-100 text-slate-500">
          Cancelled
        </span>
      );
    }
    if (ord.status === 'VERIFIED') {
      return (
        <span
          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
            hasAbnormal ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
          }`}
        >
          {hasAbnormal ? 'Verified (Abnormal)' : 'Verified'}
        </span>
      );
    }
    if (ord.status === 'RESULTED') {
      return (
        <span
          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
            hasAbnormal ? 'bg-rose-50 text-rose-600' : 'bg-purple-50 text-purple-700'
          }`}
        >
          {hasAbnormal ? 'Abnormal (Unverified)' : 'Resulted'}
        </span>
      );
    }
    if (ord.status === 'IN_LAB') {
      return (
        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-50 text-blue-600">
          In Lab
        </span>
      );
    }
    if (ord.status === 'SAMPLE_COLLECTED') {
      return (
        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-cyan-50 text-cyan-700">
          Collected
        </span>
      );
    }
    return (
      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-50 text-amber-700">
        Ordered
      </span>
    );
  };

  const renderPriorityBadge = (priority: string) => {
    if (priority === 'STAT' || priority === 'HIGH') {
      return (
        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-600 border border-rose-200/60">
          {priority}
        </span>
      );
    }
    if (priority === 'URGENT') {
      return (
        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-600 border border-amber-200/60">
          URGENT
        </span>
      );
    }
    return (
      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-600 border border-teal-200/60">
        {priority}
      </span>
    );
  };

  const headerContent = (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
          <FlaskConical className="w-6 h-6 stroke-[2]" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
              Lab Request Queue &amp; Tests
            </h1>
            <button
              onClick={() => void loadOrders()}
              disabled={isLoading}
              title="Refresh orders"
              className="p-1.5 rounded-lg hover:bg-slate-200/60 text-slate-400 hover:text-blue-600 transition cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
            </button>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Receive physician lab requisitions, accession specimens, record results, and verify findings.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 self-start md:self-auto flex-wrap">
        <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
          <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
          <div className="text-left">
            <div className="text-xs font-bold text-slate-800 tracking-tight leading-none">
              {todayDisplay}
            </div>
            <div className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">
              {dayName}
            </div>
          </div>
        </div>

        {canCreateOrder && (
          <button
            onClick={() => void openNewOrderModal()}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-bold text-xs sm:text-sm shadow-md shadow-blue-500/25 flex items-center gap-2 transition cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>New Test Order</span>
          </button>
        )}
      </div>
    </div>
  );

  const kpisContent = (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5 xl:gap-3">
      <LabStatCard
        title="Total Orders"
        value={isLoading ? '—' : kpiStats.total}
        color="blue"
        change={{ value: kpiStats.total, change: 'All', trend: 'up', label: 'work orders' }}
      />
      <LabStatCard
        title="Awaiting Draw"
        value={isLoading ? '—' : kpiStats.pending}
        color="purple"
        change={{ value: kpiStats.pending, change: kpiStats.pending > 0 ? 'Queue' : 'Clear', trend: kpiStats.pending > 0 ? 'down' : 'up', label: 'ordered' }}
      />
      <LabStatCard
        title="In Processing"
        value={isLoading ? '—' : kpiStats.inLab}
        color="amber"
        change={{ value: kpiStats.inLab, change: 'Bench', trend: 'up', label: 'collected / in lab' }}
      />
      <LabStatCard
        title="Verified Ready"
        value={isLoading ? '—' : kpiStats.verified}
        color="emerald"
        change={{ value: kpiStats.verified, change: 'Released', trend: 'up', label: 'to doctor' }}
      />
      <LabStatCard
        title="Abnormal"
        value={isLoading ? '—' : kpiStats.abnormal}
        color="rose"
        change={{ value: kpiStats.abnormal, change: kpiStats.abnormal > 0 ? 'Flagged' : '0', trend: kpiStats.abnormal > 0 ? 'down' : 'up', label: 'critical flags' }}
      />
    </div>
  );

  const selectedSample = selectedOrder?.samples?.[0];
  const selectedAge = calculateAge(selectedOrder?.patientDateOfBirth);
  const canCollect =
    Boolean(selectedOrder) &&
    selectedOrder!.status !== 'CANCELLED' &&
    selectedOrder!.status !== 'VERIFIED' &&
    selectedOrder!.status !== 'RESULTED' &&
    selectedOrder!.samples?.some((s) => s.status === 'PENDING');

  const canReceive =
    Boolean(selectedOrder) &&
    selectedOrder!.status !== 'CANCELLED' &&
    selectedOrder!.status !== 'VERIFIED' &&
    selectedOrder!.status !== 'RESULTED' &&
    selectedOrder!.samples?.some((s) => s.status === 'COLLECTED' || s.status === 'PENDING') &&
    selectedOrder!.status !== 'IN_LAB';

  const canEnterResult =
    Boolean(selectedOrder) &&
    selectedOrder!.status !== 'CANCELLED' &&
    selectedOrder!.status !== 'VERIFIED';

  const hasUnverifiedResults =
    Boolean(selectedOrder?.results?.some((r) => !r.verifiedAt)) &&
    selectedOrder?.status !== 'CANCELLED';

  const canCancel =
    Boolean(selectedOrder) &&
    (selectedOrder!.status === 'ORDERED' ||
      selectedOrder!.status === 'SAMPLE_COLLECTED' ||
      selectedOrder!.status === 'IN_LAB');

  const rightPanelContent = selectedOrder ? (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-1">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm font-extrabold text-slate-800 tracking-tight">
            Selected Request Details
          </h2>
        </div>
        <Link
          href={`/lab/patients?patientId=${encodeURIComponent(selectedOrder.patientId)}`}
          className="text-xs font-bold text-blue-600 hover:text-blue-800 transition"
        >
          Patient Chart
        </Link>
      </div>

      {/* Patient Card */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs">
        <div className="flex items-start gap-3.5">
          <img
            src={`https://ui-avatars.com/api/?name=${encodeURIComponent(selectedOrder.patientName)}&background=dbeafe&color=1e40af&bold=true`}
            alt={selectedOrder.patientName}
            className="w-12 h-12 rounded-full object-cover ring-2 ring-blue-500/20 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <h3 className="text-base font-extrabold text-slate-800 truncate">
                {selectedOrder.patientName}
              </h3>
              {renderPriorityBadge(selectedOrder.priority)}
            </div>

            <div className="text-xs text-slate-500 font-medium flex items-center gap-2 flex-wrap mt-0.5">
              <span className="font-mono font-bold text-slate-700">{selectedOrder.patientPid}</span>
              <span>•</span>
              <span>{selectedAge !== null ? `${selectedAge} yrs` : 'Age N/A'}</span>
              <span>•</span>
              <span>{formatGender(selectedOrder.patientGender)}</span>
            </div>
            {selectedOrder.branchName && (
              <div className="text-xs font-semibold text-blue-600 mt-0.5">
                {selectedOrder.branchName}
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 pt-3.5 border-t border-slate-100 space-y-2 text-xs text-slate-600">
          <div className="flex items-center gap-2.5">
            <Phone className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span className="font-medium text-slate-700">{selectedOrder.patientPhone || 'No phone on file'}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Mail className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span className="font-medium text-slate-700 truncate">{selectedOrder.patientEmail || 'No email on file'}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span className="font-medium text-slate-700">
              {[selectedOrder.patientAddress, selectedOrder.patientCity].filter(Boolean).join(', ') || 'No address on file'}
            </span>
          </div>
          {(selectedOrder.patientBloodType || selectedOrder.patientAllergies) && (
            <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
              {selectedOrder.patientBloodType && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 font-bold text-[11px] border border-rose-200/70">
                  <Droplets className="w-3 h-3" />
                  Blood: {selectedOrder.patientBloodType}
                </span>
              )}
              {selectedOrder.patientAllergies && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 font-semibold text-[11px] border border-amber-200/70">
                  Allergies: {selectedOrder.patientAllergies}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Order & Clinical Context Card */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
              Requisition Details
            </h3>
          </div>
          {renderOrderStatusBadge(selectedOrder)}
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">Order #</span>
            <span className="font-mono font-bold text-slate-800">{selectedOrder.orderNumber}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">Ordering Doctor</span>
            <span className="font-bold text-slate-800 flex items-center gap-1">
              <Stethoscope className="w-3.5 h-3.5 text-blue-600" />
              {selectedOrder.orderingDoctorName || 'Attending Physician'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">Sample Barcode</span>
            <span className="font-mono font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
              {selectedSample?.sampleId || '—'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">Specimen / Tube</span>
            <span className="font-semibold text-slate-700">
              {selectedSample ? `${selectedSample.sampleType}${selectedSample.tubeType ? ` (${selectedSample.tubeType})` : ''}` : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">Ordered At</span>
            <span className="font-medium text-slate-700">{formatLabDateTime(selectedOrder.orderedAt)}</span>
          </div>
        </div>

        {selectedOrder.requestedTests && selectedOrder.requestedTests.length > 0 && (
          <div className="pt-2 border-t border-slate-100">
            <div className="text-[10px] font-bold uppercase text-slate-400 mb-1.5">
              Requested Panels
            </div>
            <div className="flex flex-wrap gap-1.5">
              {selectedOrder.requestedTests.map((t, i) => {
                const isDone = selectedOrder.results?.some(
                  (r) => r.testName.trim().toLowerCase() === t.testName.trim().toLowerCase(),
                );
                return (
                  <span
                    key={i}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                      isDone
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {isDone && <Check className="w-3 h-3" />}
                    <span>{t.testName}</span>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {selectedOrder.clinicalNotes && (
          <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70 text-xs">
            <div className="text-[10px] font-bold uppercase text-amber-800 mb-0.5">
              Clinical Indication / Notes
            </div>
            <p className="text-amber-950 font-medium leading-relaxed">
              {selectedOrder.clinicalNotes}
            </p>
          </div>
        )}
      </div>

      {/* Recorded Findings Summary */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
              Recorded Findings ({selectedOrder.results?.length || 0})
            </h3>
          </div>
          {selectedOrder.results && selectedOrder.results.length > 0 && (
            <button
              onClick={() => setIsReportModalOpen(true)}
              className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
            >
              Report
            </button>
          )}
        </div>

        {!selectedOrder.results || selectedOrder.results.length === 0 ? (
          <div className="text-xs text-slate-400 py-2 text-center">
            No findings entered yet for this requisition.
          </div>
        ) : (
          <div className="space-y-2">
            {selectedOrder.results.map((r) => (
              <div
                key={r.id}
                className={`p-2.5 rounded-xl border text-xs ${
                  r.isAbnormal
                    ? 'bg-rose-50/50 border-rose-200'
                    : 'bg-slate-50 border-slate-200/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">{r.testName}</span>
                  <span
                    className={`font-mono font-extrabold ${
                      r.isAbnormal ? 'text-rose-600' : 'text-slate-900'
                    }`}
                  >
                    {r.value} {r.unit || ''}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1">
                  <span>Ref: {r.referenceRange || 'Standard'}</span>
                  <span className={r.verifiedAt ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                    {r.verifiedAt ? `Verified (${r.verifiedByName || 'Tech'})` : 'Pending Verification'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Processing Workflow Stepper */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5 mb-3.5">
          <Activity className="w-4 h-4 text-blue-600" />
          <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
            Workflow Stage
          </h3>
        </div>

        {(() => {
          const isCollected = selectedOrder.status !== 'ORDERED' && selectedOrder.status !== 'CANCELLED';
          const isInLab =
            selectedOrder.status === 'IN_LAB' ||
            selectedOrder.status === 'RESULTED' ||
            selectedOrder.status === 'VERIFIED';
          const isResulted =
            selectedOrder.status === 'RESULTED' || selectedOrder.status === 'VERIFIED';
          const isVerified = selectedOrder.status === 'VERIFIED';

          const steps = [
            { name: 'Order Placed', done: true, active: false, meta: formatLabDateTime(selectedOrder.orderedAt) },
            {
              name: 'Specimen Collected',
              done: isCollected,
              active: selectedOrder.status === 'ORDERED',
              meta: selectedSample?.collectedAt ? formatLabDateTime(selectedSample.collectedAt) : 'Pending draw',
            },
            {
              name: 'Received in Lab Bench',
              done: isInLab,
              active: selectedOrder.status === 'SAMPLE_COLLECTED',
              meta: selectedSample?.receivedAt ? formatLabDateTime(selectedSample.receivedAt) : 'Awaiting bench',
            },
            {
              name: 'Analysis & Results Entered',
              done: isResulted,
              active: selectedOrder.status === 'IN_LAB',
              meta: isResulted ? `${selectedOrder.results.length} finding(s)` : 'In progress',
            },
            {
              name: 'Verified & Released to Doctor',
              done: isVerified,
              active: selectedOrder.status === 'RESULTED',
              meta: isVerified ? 'Available to MD' : 'Pending verify',
            },
          ];

          return (
            <div className="relative pl-6 space-y-3.5">
              <div className="absolute left-2.5 top-2 bottom-2 w-0.5 bg-slate-200" />
              {steps.map((s, idx) => (
                <div key={idx} className="relative flex items-center justify-between text-xs gap-2">
                  <div
                    className={`absolute -left-6 w-5 h-5 rounded-full flex items-center justify-center ring-4 ring-white ${
                      s.done
                        ? 'bg-emerald-500 text-white'
                        : s.active
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-200 text-slate-400'
                    }`}
                  >
                    {s.done ? (
                      <Check className="w-3 h-3 stroke-[3]" />
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                    )}
                  </div>
                  <span
                    className={`font-bold ${
                      s.active ? 'text-blue-600' : s.done ? 'text-slate-800' : 'text-slate-400'
                    }`}
                  >
                    {s.name}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium text-right shrink-0">
                    {s.meta}
                  </span>
                </div>
              ))}
            </div>
          );
        })()}
      </div>

      {/* Quick Workflow Actions */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs">
        <div className="flex items-center gap-2 mb-3">
          <Activity className="w-4 h-4 text-blue-600" />
          <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
            Workflow Actions
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {canCollect && (
            <button
              onClick={() => void handleCollectSpecimen(selectedOrder)}
              disabled={isSubmitting}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition shadow-2xs cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Collect Sample</span>
            </button>
          )}

          {canReceive && (
            <button
              onClick={() => void handleReceiveSpecimen(selectedOrder)}
              disabled={isSubmitting}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-2xs cursor-pointer disabled:opacity-50"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Receive in Lab</span>
            </button>
          )}

          {canEnterResult && (
            <button
              onClick={() => openEnterResultModal(selectedOrder)}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition shadow-2xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-blue-600" />
              <span>Enter Result</span>
            </button>
          )}

          {hasUnverifiedResults && (
            <button
              onClick={() => void handleVerifyAll(selectedOrder)}
              disabled={isSubmitting}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-2xs cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Verify &amp; Release</span>
            </button>
          )}

          <button
            onClick={() => setIsBarcodeModalOpen(true)}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition shadow-2xs cursor-pointer"
          >
            <Barcode className="w-3.5 h-3.5 text-blue-600" />
            <span>Print Label</span>
          </button>

          <Link
            href={`/lab/results?orderId=${encodeURIComponent(selectedOrder.id)}`}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition shadow-2xs"
          >
            <FileText className="w-3.5 h-3.5 text-blue-600" />
            <span>Open Results</span>
          </Link>

          {canCancel && (
            <button
              onClick={() => void handleCancelOrder(selectedOrder)}
              disabled={isSubmitting}
              className="col-span-2 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-rose-200 bg-rose-50/60 hover:bg-rose-100 text-rose-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Cancel Requisition</span>
            </button>
          )}
        </div>
      </div>
    </div>
  ) : (
    <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs text-center text-xs text-slate-400">
      Select a laboratory order from the queue to view patient context, specimens, and actions.
    </div>
  );

  return (
    <>
      <LabPageShell
        header={headerContent}
        kpis={kpisContent}
        rightPanel={rightPanelContent}
      >
        {loadError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              onClick={() => void loadOrders()}
              className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700"
            >
              Retry
            </button>
          </div>
        )}

        {/* Filter Tabs Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {(
            [
              { id: 'all', label: `All Orders (${kpiStats.total})`, icon: Activity },
              { id: 'pending', label: `Ordered (${kpiStats.pending})`, icon: Hourglass },
              { id: 'in_lab', label: `In Lab (${kpiStats.inLab})`, icon: Clock },
              { id: 'resulted', label: `Resulted (${kpiStats.resulted})`, icon: FileText },
              { id: 'verified', label: `Verified (${kpiStats.verified})`, icon: CheckCircle2 },
              { id: 'abnormal', label: `Abnormal (${kpiStats.abnormal})`, icon: AlertTriangle },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25'
                    : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/90'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Search & Filter Row */}
        <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by patient name, PID, order #, test name, or barcode..."
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50/70 border border-slate-200 text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
            />
          </div>

          <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap sm:flex-nowrap">
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50/70 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none"
            >
              {departmentOptions.map((d) => (
                <option key={d} value={d}>
                  {d === 'All' ? 'All Categories' : d}
                </option>
              ))}
            </select>

            <select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50/70 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="All">All Priorities</option>
              <option value="STAT">STAT</option>
              <option value="URGENT">URGENT</option>
              <option value="ROUTINE">ROUTINE</option>
            </select>

            <button
              onClick={() => {
                setSelectedDepartment('All');
                setSelectedPriority('All');
                setSearchQuery('');
                setActiveTab('all');
              }}
              className="px-3 py-2 rounded-xl bg-slate-50/70 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Main Orders Table */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-3.5">Order #</th>
                  <th className="py-3 px-3">Patient</th>
                  <th className="py-3 px-3">Requested Tests</th>
                  <th className="py-3 px-3">Sample Barcode</th>
                  <th className="py-3 px-3">Doctor</th>
                  <th className="py-3 px-3 text-center">Priority</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3">Ordered At</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {isLoading ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600 mb-2" />
                      Loading live laboratory workorders...
                    </td>
                  </tr>
                ) : paginatedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      No laboratory orders match the current filters.
                    </td>
                  </tr>
                ) : (
                  paginatedOrders.map((ord) => {
                    const isSelected = selectedOrder?.id === ord.id;
                    const firstSample = ord.samples?.[0];

                    return (
                      <tr
                        key={ord.id}
                        onClick={() => setSelectedOrderId(ord.id)}
                        className={`transition-colors cursor-pointer ${
                          isSelected ? 'bg-blue-50/60 font-medium' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3.5 px-3.5 font-mono font-bold text-blue-600 whitespace-nowrap">
                          {ord.orderNumber}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="font-bold text-slate-800 leading-tight">
                            {ord.patientName}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono font-medium">
                            {ord.patientPid}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 font-bold text-slate-800 max-w-[200px] truncate">
                          {getOrderPrimaryTest(ord)}
                        </td>

                        <td className="py-3.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {firstSample?.sampleId || '—'}
                        </td>

                        <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap">
                          {ord.orderingDoctorName || 'Attending'}
                        </td>

                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          {renderPriorityBadge(ord.priority)}
                        </td>

                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          {renderOrderStatusBadge(ord)}
                        </td>

                        <td className="py-3.5 px-3 text-slate-500 whitespace-nowrap">
                          {formatLabDateTime(ord.orderedAt)}
                        </td>

                        <td
                          className="py-3.5 px-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            {ord.status === 'ORDERED' && firstSample?.status === 'PENDING' && (
                              <button
                                onClick={() => void handleCollectSpecimen(ord)}
                                className="px-2 py-1 rounded-lg bg-cyan-50 text-cyan-700 border border-cyan-200 hover:bg-cyan-100 text-[11px] font-bold transition cursor-pointer"
                                title="Mark Specimen Collected"
                              >
                                Collect
                              </button>
                            )}
                            {ord.status === 'SAMPLE_COLLECTED' && (
                              <button
                                onClick={() => void handleReceiveSpecimen(ord)}
                                className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-[11px] font-bold transition cursor-pointer"
                                title="Receive in Lab Bench"
                              >
                                Receive
                              </button>
                            )}
                            {ord.status !== 'VERIFIED' && ord.status !== 'CANCELLED' && (
                              <button
                                onClick={() => openEnterResultModal(ord)}
                                className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100 transition shadow-2xs cursor-pointer"
                                title="Enter Result"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {ord.status === 'RESULTED' && (
                              <button
                                onClick={() => void handleVerifyAll(ord)}
                                className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200 hover:bg-emerald-100 transition shadow-2xs cursor-pointer"
                                title="Verify & Release to Doctor"
                              >
                                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setSelectedOrderId(ord.id);
                                setIsBarcodeModalOpen(true);
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-blue-600 hover:bg-slate-50 transition shadow-2xs cursor-pointer"
                              title="Print Barcode Sticker"
                            >
                              <Barcode className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 text-xs text-slate-500 font-medium">
            <div>
              Showing <span className="font-bold text-slate-800">{paginatedOrders.length}</span> of{' '}
              <span className="font-bold text-slate-800">{filteredOrders.length}</span> matching orders
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold text-xs">
                {currentPage} / {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Live Analytics & Alerts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* 1. Recent Test Orders */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                  Recent Lab Requisitions
                </h3>
              </div>
              <button
                onClick={() => setActiveTab('all')}
                className="text-xs font-bold text-blue-600 hover:text-blue-800 transition cursor-pointer"
              >
                View All
              </button>
            </div>

            {orders.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No requisitions recorded yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {orders.slice(0, 5).map((ord) => (
                  <div
                    key={ord.id}
                    onClick={() => setSelectedOrderId(ord.id)}
                    className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 cursor-pointer transition text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-blue-600">{ord.orderNumber}</span>
                        <span className="font-bold text-slate-800 truncate">{getOrderPrimaryTest(ord)}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{ord.patientName}</div>
                    </div>
                    <div className="shrink-0">{renderOrderStatusBadge(ord)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. Category Distribution */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Activity className="w-4 h-4 text-blue-600" />
              <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                Category Distribution
              </h3>
            </div>

            {categoryDistribution.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No data to chart yet.
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4 py-2">
                <div className="relative w-36 h-36 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryDistribution}
                        cx="50%"
                        cy="50%"
                        innerRadius={42}
                        outerRadius={62}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {categoryDistribution.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any, name: any) => [`${val} orders`, name]}
                        contentStyle={{ borderRadius: '12px', fontSize: '11px', fontWeight: 'bold' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-base font-black text-slate-800 leading-none">
                      {orders.length}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">
                      Total
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 flex-1 min-w-0 text-xs">
                  {categoryDistribution.map((item) => (
                    <div key={item.name} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-slate-600 truncate font-medium">{item.name}</span>
                      </div>
                      <span className="font-bold text-slate-800 text-[11px] shrink-0">
                        {item.value} ({item.percentage})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 3. Live Laboratory Alerts */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                  Priority &amp; Abnormal Alerts
                </h3>
              </div>
              <button
                onClick={() => setActiveTab('abnormal')}
                className="text-xs font-bold text-blue-600 hover:text-blue-800 transition cursor-pointer"
              >
                Filter Abnormal
              </button>
            </div>

            {liveAlerts.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No urgent STAT orders or unverified abnormal values.
              </div>
            ) : (
              <div className="space-y-2.5">
                {liveAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    onClick={() => setSelectedOrderId(alert.orderId)}
                    className="flex items-start gap-3 p-2 rounded-xl hover:bg-slate-50 transition cursor-pointer"
                  >
                    <div
                      className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                        alert.severity === 'critical'
                          ? 'bg-rose-50 text-rose-600'
                          : 'bg-amber-50 text-amber-600'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-800 truncate">{alert.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">{alert.description}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </LabPageShell>

      {/* Enter Test Finding Modal */}
      {isEnterResultModalOpen && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FlaskConical className="w-5 h-5" />
                <div>
                  <h3 className="font-extrabold text-sm">Record Laboratory Finding</h3>
                  <p className="text-[11px] text-blue-100">
                    {selectedOrder.orderNumber} • {selectedOrder.patientName} ({selectedOrder.patientPid})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsEnterResultModalOpen(false)}
                className="p-1 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitResult} className="p-6 space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {modalError}
                </div>
              )}

              <div>
                <label className="block text-slate-700 font-bold mb-1">Parameter / Test Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Complete Blood Count (CBC) / Hemoglobin"
                  value={resultParamName}
                  onChange={(e) => setResultParamName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Category</label>
                  <select
                    value={resultCategory}
                    onChange={(e) => setResultCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold focus:outline-none"
                  >
                    <option value="Hematology">Hematology</option>
                    <option value="Biochemistry">Biochemistry</option>
                    <option value="Microbiology">Microbiology</option>
                    <option value="Immunology">Immunology</option>
                    <option value="Cardiac Markers">Cardiac Markers</option>
                    <option value="Renal Panel">Renal Panel</option>
                    <option value="Endocrinology">Endocrinology</option>
                    <option value="Serology">Serology</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Measured Value *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 14.2 or Negative"
                    value={resultValue}
                    onChange={(e) => setResultValue(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-bold text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Unit</label>
                  <input
                    type="text"
                    placeholder="e.g. g/dL, mg/dL, /uL"
                    value={resultUnit}
                    onChange={(e) => setResultUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Reference Range</label>
                  <input
                    type="text"
                    placeholder="e.g. 12.0 - 16.0"
                    value={resultRefRange}
                    onChange={(e) => setResultRefRange(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="checkbox"
                  id="paramIsAbnormal"
                  checked={resultIsAbnormal}
                  onChange={(e) => setResultIsAbnormal(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600 focus:ring-rose-500 w-4 h-4 cursor-pointer"
                />
                <label htmlFor="paramIsAbnormal" className="text-xs font-bold text-slate-800 cursor-pointer">
                  Flag as Abnormal / Critical Finding
                </label>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Technologist Notes / Observations</label>
                <textarea
                  rows={2}
                  placeholder="Method, specimen integrity, QC notes..."
                  value={resultNotes}
                  onChange={(e) => setResultNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none font-medium"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsEnterResultModalOpen(false)}
                  className="px-4 py-2 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-md shadow-blue-500/20 transition disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 stroke-[2.5]" />
                      <span>Save Finding</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Lab Order Modal (visible when permitted) */}
      {isNewOrderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Plus className="w-5 h-5" />
                <div>
                  <h3 className="font-extrabold text-sm">Create New Lab Order</h3>
                  <p className="text-[11px] text-blue-100">Issue diagnostic requisition</p>
                </div>
              </div>
              <button
                onClick={() => setIsNewOrderModalOpen(false)}
                className="p-1 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="p-6 space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {modalError}
                </div>
              )}

              <div>
                <label className="block text-slate-700 font-bold mb-1">Select Patient *</label>
                <select
                  required
                  value={newOrderPatientId}
                  onChange={(e) => setNewOrderPatientId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold focus:outline-none"
                >
                  {patientOptions.length === 0 ? (
                    <option value="">Loading patients...</option>
                  ) : (
                    patientOptions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} ({p.pid})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Diagnostic Test Name *</label>
                <input
                  type="text"
                  required
                  value={newOrderTestName}
                  onChange={(e) => setNewOrderTestName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Category</label>
                  <select
                    value={newOrderCategory}
                    onChange={(e) => setNewOrderCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                  >
                    <option value="Hematology">Hematology</option>
                    <option value="Biochemistry">Biochemistry</option>
                    <option value="Microbiology">Microbiology</option>
                    <option value="Immunology">Immunology</option>
                    <option value="Serology">Serology</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Priority</label>
                  <select
                    value={newOrderPriority}
                    onChange={(e) => setNewOrderPriority(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                  >
                    <option value="ROUTINE">ROUTINE</option>
                    <option value="URGENT">URGENT</option>
                    <option value="STAT">STAT</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Sample Type</label>
                  <input
                    type="text"
                    value={newOrderSampleType}
                    onChange={(e) => setNewOrderSampleType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Tube / Container</label>
                  <input
                    type="text"
                    value={newOrderTubeType}
                    onChange={(e) => setNewOrderTubeType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Clinical Indication</label>
                <textarea
                  rows={2}
                  value={newOrderNotes}
                  onChange={(e) => setNewOrderNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-medium"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsNewOrderModalOpen(false)}
                  className="px-4 py-2 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !newOrderPatientId}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-md shadow-blue-500/20 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Create Order</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Barcode Label Modal */}
      {isBarcodeModalOpen && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Barcode className="w-4 h-4 text-emerald-400" />
                <span className="font-bold text-xs">Specimen Tube Barcode Label</span>
              </div>
              <button
                onClick={() => setIsBarcodeModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 text-center">
              <div className="border-2 border-dashed border-slate-300 rounded-2xl p-4 bg-slate-50">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                  MCMS DIAGNOSTICS LAB
                </div>
                <div className="text-base font-extrabold text-slate-900 mt-1">
                  {selectedOrder.patientName}
                </div>
                <div className="text-xs text-slate-500 font-medium">
                  {selectedOrder.patientPid} • {selectedOrder.orderNumber}
                </div>

                <div className="my-3 flex flex-col items-center justify-center">
                  <div className="font-mono text-3xl tracking-widest text-slate-800 font-black">
                    ||| | |||| | ||| ||
                  </div>
                  <div className="font-mono text-xs font-bold text-blue-600 mt-1">
                    *{selectedSample?.sampleId || selectedOrder.orderNumber}*
                  </div>
                </div>

                <div className="text-[11px] text-slate-600 font-semibold">
                  Test: {getOrderPrimaryTest(selectedOrder)}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  Ordered: {formatLabDateTime(selectedOrder.orderedAt)}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  onClick={() => {
                    window.print();
                    showToast('Sent barcode sticker to print dialog.');
                    setIsBarcodeModalOpen(false);
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Sticker</span>
                </button>
                <button
                  onClick={() => setIsBarcodeModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <LabReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        order={selectedOrder}
      />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 animate-in slide-in-from-bottom-3 duration-200 ${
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
    </>
  );
}
