'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  FlaskConical,
  Calendar,
  Plus,
  Clock,
  CheckCircle2,
  Search,
  Filter,
  Eye,
  ChevronLeft,
  ChevronRight,
  Phone,
  Mail,
  MapPin,
  Printer,
  ShieldCheck,
  AlertTriangle,
  FileText,
  Pencil,
  X,
  Check,
  Send,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import LabPageShell from '../../../components/lab/LabPageShell';
import LabStatCard from '../../../components/lab/LabStatCard';
import LabReportModal from '../../../components/doctor/LabReportModal';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  fetchLabOrders,
  recordLabResult,
  updateLabResult,
  verifyLabResult,
  updateLabOrder,
} from '@/lib/api/clinical';
import {
  calculateAge,
  formatGender,
  formatLabDateTime,
  getOrderPrimaryTest,
  getOrderDepartment,
  getErrorMessage,
} from '../../../components/lab/labHelpers';
import type { LabOrderDTO, LabResultDTO } from '@mcms/contracts';

interface LiveResultRow {
  rowKey: string;
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  resultId: string | null;
  displayResultId: string;
  sampleId: string;
  patientId: string;
  patientName: string;
  patientPid: string;
  patientAge: number | null;
  patientGender: string;
  patientPhone: string | null;
  patientEmail: string | null;
  patientLocation: string;
  branchName: string | null;
  orderingDoctorName: string | null;
  testName: string;
  department: string;
  resultValue: string;
  rawValue: string;
  unit: string;
  referenceRange: string;
  isAbnormal: boolean;
  status: 'Verified' | 'Resulted' | 'Abnormal' | 'Pending';
  performedAt: string | null;
  performedByName: string | null;
  collectedAt: string | null;
  verifiedAt: string | null;
  verifiedByName: string | null;
  notes: string;
  rawOrder: LabOrderDTO;
  rawResult: LabResultDTO | null;
}

export default function LabTestResultsPage() {
  const { accessToken, user } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedRowKey, setSelectedRowKey] = useState<string>('');
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 10;

  // Modals & Actions
  const [isResultModalOpen, setIsResultModalOpen] = useState(false);
  const [editingResultId, setEditingResultId] = useState<string | null>(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Form states for Enter / Edit Result modal
  const [formOrderId, setFormOrderId] = useState<string>('');
  const [formParamName, setFormParamName] = useState('');
  const [formCategory, setFormCategory] = useState('Hematology');
  const [formValue, setFormValue] = useState('');
  const [formUnit, setFormUnit] = useState('');
  const [formRefRange, setFormRefRange] = useState('');
  const [formIsAbnormal, setFormIsAbnormal] = useState(false);
  const [formNotes, setFormNotes] = useState('');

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
      setLoadError(getErrorMessage(err, 'Failed to load laboratory test results.'));
    } finally {
      setIsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  // Flatten live backend orders into result rows (zero mock fallback)
  const resultRows: LiveResultRow[] = useMemo(() => {
    const items: LiveResultRow[] = [];

    orders.forEach((ord) => {
      if (ord.status === 'CANCELLED') return;
      const sampleId = ord.samples?.[0]?.sampleId || 'No Sample';
      const collectedAt = ord.samples?.[0]?.collectedAt ?? null;
      const age = calculateAge(ord.patientDateOfBirth);
      const gender = formatGender(ord.patientGender);
      const location =
        [ord.patientAddress, ord.patientCity].filter(Boolean).join(', ') ||
        ord.branchName ||
        'Clinic Outpatient';

      if (ord.results && ord.results.length > 0) {
        ord.results.forEach((res) => {
          const isVerified = Boolean(res.verifiedAt);
          const status: LiveResultRow['status'] = isVerified
            ? 'Verified'
            : res.isAbnormal
            ? 'Abnormal'
            : 'Resulted';

          items.push({
            rowKey: `res-${res.id}`,
            orderId: ord.id,
            orderNumber: ord.orderNumber,
            orderStatus: ord.status,
            resultId: res.id,
            displayResultId: `RES-${res.id.slice(0, 6).toUpperCase()}`,
            sampleId,
            patientId: ord.patientId,
            patientName: ord.patientName,
            patientPid: ord.patientPid,
            patientAge: age,
            patientGender: gender,
            patientPhone: ord.patientPhone ?? null,
            patientEmail: ord.patientEmail ?? null,
            patientLocation: location,
            branchName: ord.branchName ?? null,
            orderingDoctorName: ord.orderingDoctorName ?? null,
            testName: res.testName,
            department: res.testCategory || getOrderDepartment(ord),
            resultValue: `${res.value} ${res.unit || ''}`.trim(),
            rawValue: res.value,
            unit: res.unit || '',
            referenceRange: res.referenceRange || '',
            isAbnormal: res.isAbnormal,
            status,
            performedAt: res.performedAt,
            performedByName: res.performedByName ?? null,
            collectedAt,
            verifiedAt: res.verifiedAt ?? null,
            verifiedByName: res.verifiedByName ?? null,
            notes: res.notes || 'No technologist notes recorded.',
            rawOrder: ord,
            rawResult: res,
          });
        });
      } else {
        items.push({
          rowKey: `ord-${ord.id}`,
          orderId: ord.id,
          orderNumber: ord.orderNumber,
          orderStatus: ord.status,
          resultId: null,
          displayResultId: ord.orderNumber,
          sampleId,
          patientId: ord.patientId,
          patientName: ord.patientName,
          patientPid: ord.patientPid,
          patientAge: age,
          patientGender: gender,
          patientPhone: ord.patientPhone ?? null,
          patientEmail: ord.patientEmail ?? null,
          patientLocation: location,
          branchName: ord.branchName ?? null,
          orderingDoctorName: ord.orderingDoctorName ?? null,
          testName: getOrderPrimaryTest(ord),
          department: getOrderDepartment(ord),
          resultValue: 'Awaiting entry',
          rawValue: '',
          unit: '',
          referenceRange: '',
          isAbnormal: false,
          status: 'Pending',
          performedAt: null,
          performedByName: null,
          collectedAt,
          verifiedAt: null,
          verifiedByName: null,
          notes: ord.clinicalNotes || 'Specimen awaiting diagnostic measurement.',
          rawOrder: ord,
          rawResult: null,
        });
      }
    });

    return items;
  }, [orders]);

  // Honor ?orderId= query parameter or select first row
  useEffect(() => {
    if (resultRows.length === 0) return;
    if (typeof window !== 'undefined') {
      const qOrderId = new URLSearchParams(window.location.search).get('orderId');
      if (qOrderId) {
        const match = resultRows.find((r) => r.orderId === qOrderId);
        if (match && selectedRowKey !== match.rowKey) {
          setSelectedRowKey(match.rowKey);
          return;
        }
      }
    }
    if (!selectedRowKey || !resultRows.some((r) => r.rowKey === selectedRowKey)) {
      setSelectedRowKey(resultRows[0]!.rowKey);
    }
  }, [resultRows, selectedRowKey]);

  const selectedRow = useMemo(
    () => resultRows.find((r) => r.rowKey === selectedRowKey) ?? null,
    [resultRows, selectedRowKey],
  );

  // Orders eligible for new finding entry
  const enterableOrders = useMemo(
    () => orders.filter((o) => o.status !== 'CANCELLED' && o.status !== 'VERIFIED'),
    [orders],
  );

  // KPI stats
  const kpiStats = useMemo(() => {
    const total = resultRows.length;
    const resulted = resultRows.filter((r) => r.status === 'Resulted').length;
    const pending = resultRows.filter((r) => r.status === 'Pending').length;
    const abnormal = resultRows.filter((r) => r.isAbnormal).length;
    const verified = resultRows.filter((r) => r.status === 'Verified').length;
    return { total, resulted, pending, abnormal, verified };
  }, [resultRows]);

  // Status Distribution chart
  const statusDistribution = useMemo(() => {
    const total = resultRows.length || 1;
    return [
      {
        name: 'Verified & Released',
        value: kpiStats.verified,
        percentage: `${Math.round((kpiStats.verified / total) * 100)}%`,
        color: '#10b981',
      },
      {
        name: 'Resulted (Awaiting Verify)',
        value: kpiStats.resulted,
        percentage: `${Math.round((kpiStats.resulted / total) * 100)}%`,
        color: '#0ea5e9',
      },
      {
        name: 'Abnormal Flagged',
        value: resultRows.filter((r) => r.status === 'Abnormal').length,
        percentage: `${Math.round((resultRows.filter((r) => r.status === 'Abnormal').length / total) * 100)}%`,
        color: '#ef4444',
      },
      {
        name: 'Pending Entry',
        value: kpiStats.pending,
        percentage: `${Math.round((kpiStats.pending / total) * 100)}%`,
        color: '#f59e0b',
      },
    ].filter((d) => d.value > 0);
  }, [resultRows, kpiStats]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    resultRows.forEach((r) => set.add(r.department));
    return ['All', ...Array.from(set)];
  }, [resultRows]);

  const filteredResults = useMemo(() => {
    return resultRows.filter((res) => {
      if (selectedDepartment !== 'All' && res.department !== selectedDepartment) return false;
      if (selectedStatus !== 'All') {
        if (selectedStatus === 'Abnormal' && !res.isAbnormal) return false;
        if (selectedStatus !== 'Abnormal' && res.status !== selectedStatus) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          res.patientName.toLowerCase().includes(q) ||
          res.patientPid.toLowerCase().includes(q) ||
          res.sampleId.toLowerCase().includes(q) ||
          res.orderNumber.toLowerCase().includes(q) ||
          res.displayResultId.toLowerCase().includes(q) ||
          res.testName.toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [resultRows, selectedDepartment, selectedStatus, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredResults.length / rowsPerPage));
  const paginatedResults = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredResults.slice(start, start + rowsPerPage);
  }, [filteredResults, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedDepartment, selectedStatus, searchQuery]);

  // Open Enter New Finding Modal
  const openEnterModal = (row?: LiveResultRow | null) => {
    setModalError(null);
    setEditingResultId(null);
    const targetOrder =
      (row && row.orderStatus !== 'VERIFIED' ? row.rawOrder : null) ??
      enterableOrders[0] ??
      null;
    setFormOrderId(targetOrder?.id || '');
    const reqTest = targetOrder?.requestedTests?.find(
      (req) =>
        !targetOrder.results?.some(
          (r) => r.testName.trim().toLowerCase() === req.testName.trim().toLowerCase(),
        ),
    );
    setFormParamName(reqTest?.testName || targetOrder?.requestedTests?.[0]?.testName || '');
    setFormCategory(
      reqTest?.testCategory || (targetOrder ? getOrderDepartment(targetOrder) : 'Hematology'),
    );
    setFormValue('');
    setFormUnit('');
    setFormRefRange('');
    setFormIsAbnormal(false);
    setFormNotes('');
    setIsResultModalOpen(true);
  };

  // Open Edit Existing Unverified Finding Modal
  const openEditModal = (row: LiveResultRow) => {
    if (!row.resultId || !row.rawResult) {
      openEnterModal(row);
      return;
    }
    if (row.verifiedAt || row.orderStatus === 'VERIFIED') {
      showToast('Verified results are locked and cannot be edited.', 'error');
      return;
    }
    setModalError(null);
    setEditingResultId(row.resultId);
    setFormOrderId(row.orderId);
    setFormParamName(row.rawResult.testName);
    setFormCategory(row.rawResult.testCategory || 'Hematology');
    setFormValue(row.rawResult.value);
    setFormUnit(row.rawResult.unit || '');
    setFormRefRange(row.rawResult.referenceRange || '');
    setFormIsAbnormal(row.rawResult.isAbnormal);
    setFormNotes(row.rawResult.notes || '');
    setIsResultModalOpen(true);
  };

  // Submit Create or Update Finding
  const handleSubmitResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setModalError(null);

    if (!formOrderId) {
      setModalError('Please select an active order.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingResultId) {
        await updateLabResult(
          formOrderId,
          editingResultId,
          {
            testName: formParamName.trim(),
            ...(formCategory.trim() ? { testCategory: formCategory.trim() } : {}),
            value: formValue.trim(),
            ...(formUnit.trim() ? { unit: formUnit.trim() } : { unit: '' }),
            ...(formRefRange.trim()
              ? { referenceRange: formRefRange.trim() }
              : { referenceRange: '' }),
            isAbnormal: formIsAbnormal,
            ...(formNotes.trim() ? { notes: formNotes.trim() } : { notes: '' }),
          },
          accessToken,
        );
        showToast(`Updated laboratory finding for ${formParamName}.`);
      } else {
        await recordLabResult(
          formOrderId,
          {
            testName: formParamName.trim(),
            ...(formCategory.trim() ? { testCategory: formCategory.trim() } : {}),
            value: formValue.trim(),
            ...(formUnit.trim() ? { unit: formUnit.trim() } : {}),
            ...(formRefRange.trim() ? { referenceRange: formRefRange.trim() } : {}),
            isAbnormal: formIsAbnormal,
            ...(formNotes.trim() ? { notes: formNotes.trim() } : {}),
          },
          accessToken,
        );
        showToast(`Recorded finding for ${formParamName}.`);
      }
      setIsResultModalOpen(false);
      await loadOrders();
    } catch (err) {
      setModalError(getErrorMessage(err, 'Failed to save laboratory finding.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Verify & Release to Doctor
  const handleReleaseResult = async (row: LiveResultRow) => {
    if (!accessToken || !row.resultId) {
      showToast('Enter a finding before verifying.', 'error');
      return;
    }
    if (row.verifiedAt) {
      showToast('This finding has already been verified.', 'error');
      return;
    }
    setIsSubmitting(true);
    try {
      await verifyLabResult(row.orderId, row.resultId, accessToken);
      showToast(
        `Result verified and released to ${row.orderingDoctorName || 'requesting doctor'}!`,
      );
      await loadOrders();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to verify laboratory finding.'), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Flag for Technologist Review (persisted in order clinicalNotes)
  const handleFlagReview = async (row: LiveResultRow) => {
    if (!accessToken) return;
    if (row.orderStatus === 'VERIFIED') {
      showToast('Verified orders cannot be flagged back.', 'error');
      return;
    }
    setIsSubmitting(true);
    try {
      const existing = row.rawOrder.clinicalNotes ? `${row.rawOrder.clinicalNotes}\n` : '';
      const flagNote = `[Lab Review Flagged by ${user?.displayName || 'Lab Tech'} on ${new Date().toLocaleDateString()}]: Specimen/finding requires verification check.`;
      await updateLabOrder(
        row.orderId,
        { clinicalNotes: `${existing}${flagNote}` },
        accessToken,
      );
      showToast(`Review note saved on order ${row.orderNumber}.`);
      await loadOrders();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to flag order for review.'), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStatusBadge = (status: LiveResultRow['status']) => {
    switch (status) {
      case 'Verified':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
            Verified
          </span>
        );
      case 'Resulted':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200/80">
            Resulted
          </span>
        );
      case 'Abnormal':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200/80">
            Abnormal
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
            Pending
          </span>
        );
    }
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
              Test Results &amp; Verification
            </h1>
            <button
              onClick={() => void loadOrders()}
              disabled={isLoading}
              title="Refresh results"
              className="p-1.5 rounded-lg hover:bg-slate-200/60 text-slate-400 hover:text-blue-600 transition cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
            </button>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Enter test measurements, review abnormal flags, and verify results for doctor review.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 self-start md:self-auto flex-wrap">
        <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
          <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
          <div className="text-left">
            <div className="text-xs font-bold text-slate-800 leading-none">{todayDisplay}</div>
            <div className="text-[10px] text-slate-400 font-medium mt-0.5 leading-none">{dayName}</div>
          </div>
        </div>

        <button
          onClick={() => openEnterModal(selectedRow)}
          disabled={enterableOrders.length === 0}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-blue-500/25 transition cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Enter Test Result</span>
        </button>
      </div>
    </div>
  );

  const kpiContent = (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5 xl:gap-3">
      <LabStatCard
        title="Total Entries"
        value={isLoading ? '—' : kpiStats.total}
        color="cyan"
        change={{ value: kpiStats.total, change: 'All', trend: 'up', label: 'records' }}
      />
      <LabStatCard
        title="Pending Entry"
        value={isLoading ? '—' : kpiStats.pending}
        color="amber"
        change={{ value: kpiStats.pending, change: kpiStats.pending > 0 ? 'Queue' : 'Clear', trend: kpiStats.pending > 0 ? 'down' : 'up', label: 'awaiting findings' }}
      />
      <LabStatCard
        title="Awaiting Verify"
        value={isLoading ? '—' : kpiStats.resulted}
        color="blue"
        change={{ value: kpiStats.resulted, change: 'Review', trend: 'up', label: 'unverified' }}
      />
      <LabStatCard
        title="Abnormal Flagged"
        value={isLoading ? '—' : kpiStats.abnormal}
        color="rose"
        change={{ value: kpiStats.abnormal, change: kpiStats.abnormal > 0 ? 'Critical' : '0', trend: kpiStats.abnormal > 0 ? 'down' : 'up', label: 'flagged' }}
      />
      <LabStatCard
        title="Verified & Released"
        value={isLoading ? '—' : kpiStats.verified}
        color="emerald"
        change={{ value: kpiStats.verified, change: 'Released', trend: 'up', label: 'to doctor' }}
      />
    </div>
  );

  const rightPanelContent = selectedRow ? (
    <div className="space-y-4">
      {/* Patient Information */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5">
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <span>Patient Information</span>
          </div>
          <Link
            href={`/lab/patients?patientId=${encodeURIComponent(selectedRow.patientId)}`}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            View Full Chart
          </Link>
        </div>

        <div className="pt-4 flex items-start gap-3.5">
          <img
            src={`https://ui-avatars.com/api/?name=${encodeURIComponent(selectedRow.patientName)}&background=dbeafe&color=1e40af&bold=true`}
            alt={selectedRow.patientName}
            className="w-12 h-12 rounded-full object-cover ring-2 ring-blue-500/20 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="font-extrabold text-slate-800 text-base leading-tight truncate">
              {selectedRow.patientName}
            </div>
            <div className="text-[11px] text-slate-500 font-medium mt-0.5">
              {selectedRow.patientPid} •{' '}
              {selectedRow.patientAge !== null ? `${selectedRow.patientAge} yrs` : 'Age N/A'} •{' '}
              {selectedRow.patientGender}
            </div>
            {selectedRow.branchName && (
              <div className="mt-1">
                <span className="inline-block px-2 py-0.5 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200/60 rounded-md">
                  {selectedRow.branchName}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 pt-3.5 border-t border-slate-100 space-y-2 text-xs">
          <div className="flex items-center gap-2.5 text-slate-600">
            <Phone className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span className="font-medium">{selectedRow.patientPhone || 'No phone on file'}</span>
          </div>
          <div className="flex items-center gap-2.5 text-slate-600">
            <Mail className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span className="font-medium truncate">{selectedRow.patientEmail || 'No email on file'}</span>
          </div>
          <div className="flex items-center gap-2.5 text-slate-600">
            <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span className="font-medium">{selectedRow.patientLocation}</span>
          </div>
        </div>
      </div>

      {/* Test Result Details */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5">
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
            <FlaskConical className="w-4 h-4 text-blue-600" />
            <span>Result Metadata</span>
          </div>
          <button
            onClick={() => setIsReportModalOpen(true)}
            className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Report</span>
          </button>
        </div>

        <div className="pt-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between py-0.5">
            <span className="text-slate-400 font-medium">Order / Result</span>
            <span className="font-mono font-bold text-slate-800">
              {selectedRow.orderNumber} / {selectedRow.displayResultId}
            </span>
          </div>
          <div className="flex items-center justify-between py-0.5">
            <span className="text-slate-400 font-medium">Sample Barcode</span>
            <span className="font-mono font-semibold text-slate-700">{selectedRow.sampleId}</span>
          </div>
          <div className="flex items-center justify-between py-0.5">
            <span className="text-slate-400 font-medium">Test Name</span>
            <span className="font-semibold text-slate-800 text-right">{selectedRow.testName}</span>
          </div>
          <div className="flex items-center justify-between py-0.5">
            <span className="text-slate-400 font-medium">Ordering Doctor</span>
            <span className="font-semibold text-slate-700">
              {selectedRow.orderingDoctorName || 'Attending'}
            </span>
          </div>
          <div className="flex items-center justify-between py-0.5">
            <span className="text-slate-400 font-medium">Collected</span>
            <span className="font-semibold text-slate-700">
              {formatLabDateTime(selectedRow.collectedAt)}
            </span>
          </div>
          <div className="flex items-center justify-between py-0.5">
            <span className="text-slate-400 font-medium">Performed</span>
            <span className="font-semibold text-slate-700">
              {selectedRow.performedAt
                ? `${formatLabDateTime(selectedRow.performedAt)}${selectedRow.performedByName ? ` (${selectedRow.performedByName})` : ''}`
                : 'Not yet entered'}
            </span>
          </div>
          <div className="flex items-center justify-between py-0.5">
            <span className="text-slate-400 font-medium">Status</span>
            {renderStatusBadge(selectedRow.status)}
          </div>
        </div>
      </div>

      {/* Parameters Table for Order */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5">
        <div className="flex items-center gap-2 pb-3.5 border-b border-slate-100 text-slate-800 font-bold text-sm">
          <FlaskConical className="w-4 h-4 text-blue-600" />
          <span>Order Findings ({selectedRow.rawOrder.results.length})</span>
        </div>

        <div className="pt-3 overflow-x-auto">
          {selectedRow.rawOrder.results.length === 0 ? (
            <div className="py-4 text-center text-slate-400 text-xs">
              No parameter findings recorded yet. Click &quot;Enter Finding&quot; below to record measurements.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[10px] uppercase font-bold text-slate-400">
                  <th className="pb-2 font-bold">Parameter</th>
                  <th className="pb-2 font-bold">Value</th>
                  <th className="pb-2 font-bold">Reference</th>
                  <th className="pb-2 font-bold text-right">Flag</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedRow.rawOrder.results.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 font-bold text-slate-800">{r.testName}</td>
                    <td
                      className={`py-2.5 font-mono font-bold ${
                        r.isAbnormal ? 'text-rose-600' : 'text-slate-700'
                      }`}
                    >
                      {r.value} {r.unit || ''}
                    </td>
                    <td className="py-2.5 text-slate-500">{r.referenceRange || '—'}</td>
                    <td className="py-2.5 text-right">
                      {r.isAbnormal ? (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200/80">
                          Abnormal
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                          Normal
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Notes & Verification Signoff */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5">
        <div className="flex items-center gap-2 pb-3.5 border-b border-slate-100 text-slate-800 font-bold text-sm">
          <FileText className="w-4 h-4 text-blue-600" />
          <span>Observations &amp; Verification</span>
        </div>

        <div className="mt-3.5 p-3 rounded-xl bg-slate-50 border border-slate-200/70">
          <p className="text-xs text-slate-700 font-medium leading-relaxed">
            {selectedRow.notes}
          </p>
          <div className="mt-2 text-[11px] text-blue-600 font-medium flex items-center gap-1.5 flex-wrap">
            <span>
              {selectedRow.verifiedAt
                ? `Verified by: ${selectedRow.verifiedByName || 'Technologist'}`
                : 'Awaiting Technologist Verification'}
            </span>
            {selectedRow.verifiedAt && (
              <>
                <span className="text-slate-300">|</span>
                <span className="text-slate-500">{formatLabDateTime(selectedRow.verifiedAt)}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Action Buttons */}
      <div className="grid grid-cols-3 gap-2.5 pt-1">
        <button
          onClick={() =>
            selectedRow.resultId ? openEditModal(selectedRow) : openEnterModal(selectedRow)
          }
          disabled={selectedRow.status === 'Verified'}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs shadow-2xs transition cursor-pointer disabled:opacity-50"
        >
          <Pencil className="w-3.5 h-3.5 text-slate-500" />
          <span>{selectedRow.resultId ? 'Edit Finding' : 'Enter Finding'}</span>
        </button>

        <button
          onClick={() => void handleReleaseResult(selectedRow)}
          disabled={isSubmitting || !selectedRow.resultId || selectedRow.status === 'Verified'}
          className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-white font-semibold text-xs shadow-sm transition ${
            !selectedRow.resultId || selectedRow.status === 'Verified'
              ? 'bg-slate-400 cursor-not-allowed opacity-70'
              : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20 cursor-pointer'
          }`}
        >
          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>{selectedRow.status === 'Verified' ? 'Verified' : 'Verify & Release'}</span>
        </button>

        <button
          onClick={() => void handleFlagReview(selectedRow)}
          disabled={isSubmitting || selectedRow.status === 'Verified'}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 font-semibold text-xs shadow-2xs transition cursor-pointer disabled:opacity-50"
        >
          <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
          <span>Flag Review</span>
        </button>
      </div>
    </div>
  ) : (
    <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs text-center text-xs text-slate-400">
      Select a row to view patient information, findings, and verification actions.
    </div>
  );

  return (
    <>
      <LabPageShell
        header={headerContent}
        kpis={kpiContent}
        rightPanel={rightPanelContent}
        rightPanelWidth="lg:w-[350px] xl:w-[380px] 2xl:w-[410px]"
      >
        <div className="space-y-4">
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

          {/* Search & Filters */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row items-center gap-3">
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by patient name, PID, sample ID, order #, or test..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm bg-slate-50/70 border border-slate-200/80 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
              />
            </div>

            <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap sm:flex-nowrap">
              <select
                value={selectedDepartment}
                onChange={(e) => setSelectedDepartment(e.target.value)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50/70 border border-slate-200/80 rounded-xl focus:outline-none cursor-pointer"
              >
                {departmentOptions.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All' ? 'All Categories' : d}
                  </option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50/70 border border-slate-200/80 rounded-xl focus:outline-none cursor-pointer"
              >
                <option value="All">All Statuses</option>
                <option value="Pending">Pending Entry</option>
                <option value="Resulted">Resulted (Unverified)</option>
                <option value="Abnormal">Abnormal Flagged</option>
                <option value="Verified">Verified &amp; Released</option>
              </select>

              <button
                onClick={() => {
                  setSelectedDepartment('All');
                  setSelectedStatus('All');
                  setSearchQuery('');
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-50/70 hover:bg-slate-100 border border-slate-200/80 rounded-xl transition cursor-pointer"
              >
                <Filter className="w-3.5 h-3.5 text-slate-500" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Results Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-800">Test Results List</h2>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-bold text-slate-500">
                    <th className="py-3 px-4">Order / Result</th>
                    <th className="py-3 px-3">Patient</th>
                    <th className="py-3 px-3">Test Name</th>
                    <th className="py-3 px-3">Sample ID</th>
                    <th className="py-3 px-3">Measured Value</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Performed</th>
                    <th className="py-3 px-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {isLoading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600 mb-2" />
                        Loading diagnostic findings...
                      </td>
                    </tr>
                  ) : paginatedResults.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        No laboratory results match the selected criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedResults.map((item) => {
                      const isSelected = selectedRow?.rowKey === item.rowKey;

                      return (
                        <tr
                          key={item.rowKey}
                          onClick={() => setSelectedRowKey(item.rowKey)}
                          className={`transition-colors cursor-pointer ${
                            isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono font-bold text-blue-600">
                              {item.displayResultId}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400">
                              {item.orderNumber}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-bold text-slate-800">{item.patientName}</div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {item.patientPid}
                            </div>
                          </td>
                          <td className="py-3 px-3 font-semibold text-slate-700 max-w-[180px] truncate">
                            {item.testName}
                          </td>
                          <td className="py-3 px-3 text-slate-600 whitespace-nowrap font-mono text-[11px]">
                            {item.sampleId}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {item.isAbnormal ? (
                              <span className="inline-flex px-2 py-0.5 rounded text-xs font-bold bg-rose-50 text-rose-600 border border-rose-200/60">
                                {item.resultValue}
                              </span>
                            ) : (
                              <span className="text-slate-800 font-semibold">{item.resultValue}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {renderStatusBadge(item.status)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap text-slate-500">
                            {item.performedAt ? formatLabDateTime(item.performedAt) : 'Pending'}
                          </td>
                          <td
                            className="py-3 px-3 text-center whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => {
                                  setSelectedRowKey(item.rowKey);
                                  setIsReportModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition shadow-2xs cursor-pointer"
                                title="View Diagnostic Report"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {item.status !== 'Verified' && (
                                <button
                                  onClick={() => {
                                    setSelectedRowKey(item.rowKey);
                                    if (item.resultId) {
                                      openEditModal(item);
                                    } else {
                                      openEnterModal(item);
                                    }
                                  }}
                                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition shadow-2xs cursor-pointer"
                                  title={item.resultId ? 'Edit Finding' : 'Enter Finding'}
                                >
                                  {item.resultId ? (
                                    <Pencil className="w-3.5 h-3.5" />
                                  ) : (
                                    <Plus className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                              {item.resultId && item.status !== 'Verified' && (
                                <button
                                  onClick={() => void handleReleaseResult(item)}
                                  disabled={isSubmitting}
                                  className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border border-emerald-200 transition shadow-2xs cursor-pointer"
                                  title="Verify & Release to Doctor"
                                >
                                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
              <div>
                Showing <span className="font-semibold text-slate-700">{paginatedResults.length}</span> of{' '}
                <span className="font-semibold text-slate-700">{filteredResults.length}</span> results
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold text-xs">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages}
                  className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Bottom 4 Dashboard Cards (100% live data) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Recent Results */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 text-slate-800 font-bold text-xs sm:text-sm">
                    <FlaskConical className="w-4 h-4 text-blue-600" />
                    <span>Recent Entries</span>
                  </div>
                  <button
                    onClick={() => setSelectedStatus('All')}
                    className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    View All
                  </button>
                </div>

                {resultRows.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">No entries yet.</div>
                ) : (
                  <div className="pt-3 space-y-2.5">
                    {resultRows.slice(0, 4).map((item) => (
                      <div
                        key={item.rowKey}
                        onClick={() => setSelectedRowKey(item.rowKey)}
                        className="flex items-center justify-between p-1.5 rounded-xl hover:bg-slate-50 cursor-pointer transition text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-blue-600">
                              {item.displayResultId}
                            </span>
                            <span className="font-semibold text-slate-800 truncate">
                              {item.testName}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">{item.patientName}</div>
                        </div>
                        <div className="shrink-0">{renderStatusBadge(item.status)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 2. Result Status Distribution */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-slate-800 font-bold text-xs sm:text-sm">
                  <FlaskConical className="w-4 h-4 text-blue-600" />
                  <span>Status Distribution</span>
                </div>

                {statusDistribution.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No distribution data yet.
                  </div>
                ) : (
                  <>
                    <div className="pt-2 flex items-center justify-center">
                      <div className="relative w-32 h-32">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={statusDistribution}
                              cx="50%"
                              cy="50%"
                              innerRadius={36}
                              outerRadius={52}
                              paddingAngle={3}
                              dataKey="value"
                            >
                              {statusDistribution.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip
                              formatter={(val: any, name: any) => [`${val} results`, name]}
                              contentStyle={{ borderRadius: '12px', fontSize: '11px', fontWeight: 'bold' }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                          <span className="text-sm font-black text-slate-800 leading-none">
                            {resultRows.length}
                          </span>
                          <span className="text-[9px] text-slate-400 font-medium leading-none mt-0.5">
                            Total
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 space-y-1">
                      {statusDistribution.map((item) => (
                        <div key={item.name} className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="text-slate-600 font-medium text-[11px] truncate">
                              {item.name}
                            </span>
                          </div>
                          <span className="text-slate-800 font-bold text-[11px]">
                            {item.value} ({item.percentage})
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* 3. Quick Actions */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-slate-800 font-bold text-xs sm:text-sm">
                  <FlaskConical className="w-4 h-4 text-blue-600" />
                  <span>Quick Actions</span>
                </div>

                <div className="pt-3 space-y-1.5 text-xs font-semibold">
                  <button
                    onClick={() => openEnterModal(selectedRow)}
                    disabled={enterableOrders.length === 0}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 hover:bg-blue-50/70 hover:text-blue-700 transition cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4 text-blue-600" />
                    <span>Enter New Test Result</span>
                  </button>

                  <button
                    onClick={() => selectedRow && setIsReportModalOpen(true)}
                    disabled={!selectedRow}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 hover:bg-blue-50/70 hover:text-blue-700 transition cursor-pointer disabled:opacity-50"
                  >
                    <Printer className="w-4 h-4 text-blue-600" />
                    <span>View / Print Diagnostic Report</span>
                  </button>

                  <button
                    onClick={() => selectedRow && void handleReleaseResult(selectedRow)}
                    disabled={!selectedRow || !selectedRow.resultId || selectedRow.status === 'Verified'}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 hover:bg-blue-50/70 hover:text-blue-700 transition cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-4 h-4 text-blue-600" />
                    <span>Verify &amp; Release Selected</span>
                  </button>

                  <Link
                    href={
                      selectedRow
                        ? `/lab/patients?patientId=${encodeURIComponent(selectedRow.patientId)}`
                        : '/lab/patients'
                    }
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 hover:bg-blue-50/70 hover:text-blue-700 transition"
                  >
                    <Clock className="w-4 h-4 text-blue-600" />
                    <span>View Patient Lab History</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* 4. Abnormal Results Alerts */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 text-slate-800 font-bold text-xs sm:text-sm">
                    <AlertTriangle className="w-4 h-4 text-rose-500" />
                    <span>Abnormal Findings</span>
                  </div>
                  <button
                    onClick={() => setSelectedStatus('Abnormal')}
                    className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Filter
                  </button>
                </div>

                <div className="pt-3 space-y-2.5">
                  {resultRows.filter((r) => r.isAbnormal).length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      No abnormal findings flagged.
                    </div>
                  ) : (
                    resultRows
                      .filter((r) => r.isAbnormal)
                      .slice(0, 4)
                      .map((ab) => (
                        <div
                          key={ab.rowKey}
                          onClick={() => setSelectedRowKey(ab.rowKey)}
                          className="flex items-start gap-2.5 text-xs p-1.5 rounded-xl hover:bg-rose-50/60 cursor-pointer transition"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 truncate">
                              {ab.testName}: {ab.resultValue}
                            </div>
                            <div className="text-[10px] text-slate-400 font-medium truncate">
                              {ab.patientName} ({ab.patientPid})
                            </div>
                          </div>
                        </div>
                      ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </LabPageShell>

      {/* Enter / Edit Test Finding Modal */}
      {isResultModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-5 h-5" />
                <div>
                  <h3 className="font-extrabold text-sm">
                    {editingResultId ? 'Edit Laboratory Finding' : 'Enter Laboratory Finding'}
                  </h3>
                  <p className="text-[11px] text-blue-100">
                    {enterableOrders.find((o) => o.id === formOrderId)?.patientName || 'Select Order'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsResultModalOpen(false)}
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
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

              {!editingResultId && (
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Test Order *</label>
                  <select
                    required
                    value={formOrderId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setFormOrderId(nextId);
                      const ord = enterableOrders.find((o) => o.id === nextId);
                      if (ord?.requestedTests?.length) {
                        const unentered = ord.requestedTests.find(
                          (req) =>
                            !ord.results?.some(
                              (r) =>
                                r.testName.trim().toLowerCase() ===
                                req.testName.trim().toLowerCase(),
                            ),
                        );
                        setFormParamName(
                          unentered?.testName || ord.requestedTests[0]!.testName,
                        );
                        if (unentered?.testCategory) setFormCategory(unentered.testCategory);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold focus:outline-none"
                  >
                    {enterableOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderNumber} • {o.patientName} ({o.patientPid}) • {o.status}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-slate-700 font-bold mb-1">Test / Parameter Name *</label>
                <input
                  type="text"
                  required
                  value={formParamName}
                  onChange={(e) => setFormParamName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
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
                    placeholder="e.g. 13.8 or Negative"
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Unit</label>
                  <input
                    type="text"
                    placeholder="e.g. g/dL, mg/dL"
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Reference Range</label>
                  <input
                    type="text"
                    placeholder="e.g. 12.0 - 16.0"
                    value={formRefRange}
                    onChange={(e) => setFormRefRange(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="checkbox"
                  id="resIsAbnormal"
                  checked={formIsAbnormal}
                  onChange={(e) => setFormIsAbnormal(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600 focus:ring-rose-500 w-4 h-4 cursor-pointer"
                />
                <label htmlFor="resIsAbnormal" className="text-xs font-bold text-slate-800 cursor-pointer">
                  Flag as Abnormal / Critical Finding
                </label>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Technologist Notes</label>
                <textarea
                  rows={3}
                  placeholder="Method, specimen check, clinical observations..."
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 font-medium focus:bg-white focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsResultModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-500/20 transition disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 stroke-[2.5]" />
                      <span>{editingResultId ? 'Update Finding' : 'Save Finding'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <LabReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        order={selectedRow?.rawOrder ?? null}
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
