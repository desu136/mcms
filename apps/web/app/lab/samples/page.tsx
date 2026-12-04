'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  FlaskConical,
  TestTube2,
  Calendar,
  Plus,
  Clock,
  CheckCircle2,
  Search,
  Filter,
  Eye,
  Phone,
  Mail,
  MapPin,
  Printer,
  RefreshCw,
  QrCode,
  User,
  ShieldCheck,
  Check,
  X,
  Activity,
  Layers,
  Loader2,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import LabPageShell from '../../../components/lab/LabPageShell';
import LabStatCard from '../../../components/lab/LabStatCard';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  fetchLabOrders,
  collectLabSample,
  receiveLabSample,
} from '../../../lib/api/clinical';
import {
  calculateAge,
  formatGender,
  formatLabDateTime,
  getOrderPrimaryTest,
  getOrderDepartment,
  getErrorMessage,
} from '../../../components/lab/labHelpers';
import type { LabOrderDTO } from '@mcms/contracts';

type FilterTab = 'all' | 'pending' | 'collected' | 'in_lab' | 'completed';

interface LiveSampleRow {
  id: string;
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  priority: string;
  rawSampleId: string;
  sampleId: string;
  sampleType: string;
  tubeType: string | null;
  status: 'Pending' | 'Collected' | 'In Lab' | 'Completed';
  rawStatus: string;
  collectedAt: string | null;
  collectedByName: string | null;
  receivedAt: string | null;
  receivedByName: string | null;
  patientId: string;
  patientName: string;
  patientPid: string;
  patientAge: number | null;
  patientGender: string;
  patientPhone: string | null;
  patientEmail: string | null;
  patientLocation: string;
  branchName: string | null;
  testName: string;
  department: string;
  orderedAt: string;
}

export default function LabSampleManagementPage() {
  const { accessToken } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [selectedSampleType, setSelectedSampleType] = useState('All');
  const [selectedSampleId, setSelectedSampleId] = useState<string>('');
  const [isActionRunning, setIsActionRunning] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [barcodeModalSample, setBarcodeModalSample] = useState<LiveSampleRow | null>(null);

  const now = new Date();
  const calendarDate = now.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const dayName = now.toLocaleDateString('en-US', { weekday: 'long' });

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const loadOrders = useCallback(async () => {
    if (!accessToken) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchLabOrders(accessToken);
      setOrders(data);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Failed to load laboratory specimens.'));
    } finally {
      setIsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  // Flatten live orders into specimen rows (no mock fallback)
  const liveSamples: LiveSampleRow[] = useMemo(() => {
    const list: LiveSampleRow[] = [];

    orders.forEach((order) => {
      if (order.status === 'CANCELLED') return;
      const testName = getOrderPrimaryTest(order);
      const department = getOrderDepartment(order);
      const age = calculateAge(order.patientDateOfBirth);
      const gender = formatGender(order.patientGender);
      const location =
        [order.patientAddress, order.patientCity].filter(Boolean).join(', ') ||
        order.branchName ||
        'Clinic Outpatient';

      (order.samples ?? []).forEach((s) => {
        let mappedStatus: LiveSampleRow['status'] = 'Pending';
        if (s.status === 'COMPLETED' || order.status === 'VERIFIED') {
          mappedStatus = 'Completed';
        } else if (s.status === 'IN_LAB' || order.status === 'IN_LAB' || order.status === 'RESULTED') {
          mappedStatus = 'In Lab';
        } else if (s.status === 'COLLECTED' || order.status === 'SAMPLE_COLLECTED') {
          mappedStatus = 'Collected';
        }

        list.push({
          id: s.id,
          orderId: order.id,
          orderNumber: order.orderNumber,
          orderStatus: order.status,
          priority: order.priority,
          rawSampleId: s.id,
          sampleId: s.sampleId,
          sampleType: s.sampleType || 'Blood',
          tubeType: s.tubeType ?? null,
          status: mappedStatus,
          rawStatus: s.status,
          collectedAt: s.collectedAt ?? null,
          collectedByName: s.collectedByName ?? null,
          receivedAt: s.receivedAt ?? null,
          receivedByName: s.receivedByName ?? null,
          patientId: order.patientId,
          patientName: order.patientName,
          patientPid: order.patientPid,
          patientAge: age,
          patientGender: gender,
          patientPhone: order.patientPhone ?? null,
          patientEmail: order.patientEmail ?? null,
          patientLocation: location,
          branchName: order.branchName ?? null,
          testName,
          department,
          orderedAt: order.orderedAt,
        });
      });
    });

    return list;
  }, [orders]);

  useEffect(() => {
    if (liveSamples.length > 0 && (!selectedSampleId || !liveSamples.some((s) => s.id === selectedSampleId))) {
      setSelectedSampleId(liveSamples[0]!.id);
    }
  }, [liveSamples, selectedSampleId]);

  const selectedSample = useMemo(
    () => liveSamples.find((s) => s.id === selectedSampleId) ?? null,
    [liveSamples, selectedSampleId],
  );

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    liveSamples.forEach((s) => set.add(s.department));
    return ['All', ...Array.from(set)];
  }, [liveSamples]);

  const sampleTypeOptions = useMemo(() => {
    const set = new Set<string>();
    liveSamples.forEach((s) => set.add(s.sampleType));
    return ['All', ...Array.from(set)];
  }, [liveSamples]);

  const filteredSamples = useMemo(() => {
    return liveSamples.filter((smp) => {
      if (activeTab === 'pending' && smp.status !== 'Pending') return false;
      if (activeTab === 'collected' && smp.status !== 'Collected') return false;
      if (activeTab === 'in_lab' && smp.status !== 'In Lab') return false;
      if (activeTab === 'completed' && smp.status !== 'Completed') return false;

      if (selectedDepartment !== 'All' && smp.department !== selectedDepartment) return false;
      if (selectedSampleType !== 'All' && smp.sampleType !== selectedSampleType) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          smp.patientName.toLowerCase().includes(q) ||
          smp.sampleId.toLowerCase().includes(q) ||
          smp.orderNumber.toLowerCase().includes(q) ||
          smp.testName.toLowerCase().includes(q) ||
          smp.patientPid.toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [liveSamples, activeTab, selectedDepartment, selectedSampleType, searchQuery]);

  // Action: Collect Specimen
  const handleCollectSample = async (smp: LiveSampleRow) => {
    if (!accessToken) return;
    setIsActionRunning(smp.id);
    try {
      await collectLabSample(
        smp.orderId,
        smp.rawSampleId,
        {
          sampleId: smp.sampleId,
          sampleType: smp.sampleType,
          ...(smp.tubeType ? { tubeType: smp.tubeType } : {}),
        },
        accessToken,
      );
      showToast(`Specimen ${smp.sampleId} marked as COLLECTED.`);
      await loadOrders();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to record sample collection.'), 'error');
    } finally {
      setIsActionRunning(null);
    }
  };

  // Action: Receive Specimen in Laboratory Bench (IN_LAB)
  const handleReceiveSample = async (smp: LiveSampleRow) => {
    if (!accessToken) return;
    setIsActionRunning(smp.id);
    try {
      await receiveLabSample(smp.orderId, smp.rawSampleId, {}, accessToken);
      showToast(`Specimen ${smp.sampleId} received at laboratory bench (IN_LAB).`);
      await loadOrders();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to receive specimen at lab bench.'), 'error');
    } finally {
      setIsActionRunning(null);
    }
  };

  // Live KPI Stats
  const kpiStats = useMemo(() => {
    const total = liveSamples.length;
    const pending = liveSamples.filter((s) => s.status === 'Pending').length;
    const collected = liveSamples.filter((s) => s.status === 'Collected').length;
    const inLab = liveSamples.filter((s) => s.status === 'In Lab').length;
    const completed = liveSamples.filter((s) => s.status === 'Completed').length;

    return { total, pending, collected, inLab, completed };
  }, [liveSamples]);

  const statusDistributionData = useMemo(() => {
    const total = liveSamples.length || 1;
    return [
      {
        name: 'Pending Draw',
        value: kpiStats.pending,
        percentage: `${Math.round((kpiStats.pending / total) * 100)}%`,
        color: '#f59e0b',
      },
      {
        name: 'Collected',
        value: kpiStats.collected,
        percentage: `${Math.round((kpiStats.collected / total) * 100)}%`,
        color: '#06b6d4',
      },
      {
        name: 'In Lab Bench',
        value: kpiStats.inLab,
        percentage: `${Math.round((kpiStats.inLab / total) * 100)}%`,
        color: '#3b82f6',
      },
      {
        name: 'Completed',
        value: kpiStats.completed,
        percentage: `${Math.round((kpiStats.completed / total) * 100)}%`,
        color: '#10b981',
      },
    ].filter((d) => d.value > 0);
  }, [liveSamples.length, kpiStats]);

  const headerContent = (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
          <FlaskConical className="w-6 h-6 stroke-[2]" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
              Sample Management &amp; Accessioning
            </h1>
            <button
              onClick={() => void loadOrders()}
              disabled={isLoading}
              title="Refresh samples"
              className="p-1.5 rounded-lg hover:bg-slate-200/60 text-slate-400 hover:text-blue-600 transition cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
            </button>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Track specimen collection, receive tubes at the lab bench, print barcodes, and transition into testing.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 self-start md:self-auto flex-wrap">
        <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
          <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
          <div className="text-left">
            <div className="text-xs font-bold text-slate-800 tracking-tight leading-none">
              {calendarDate}
            </div>
            <div className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">
              {dayName}
            </div>
          </div>
        </div>

        <Link
          href="/lab/tests"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-blue-500/25 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Lab Request Queue</span>
        </Link>
      </div>
    </div>
  );

  const kpiContent = (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-3.5">
      <LabStatCard
        title="Total Specimens"
        value={isLoading ? '—' : kpiStats.total}
        change={{ value: kpiStats.total, change: 'All', trend: 'up', label: 'tracked' }}
        icon={TestTube2}
        color="cyan"
      />
      <LabStatCard
        title="Pending Draw"
        value={isLoading ? '—' : kpiStats.pending}
        change={{ value: kpiStats.pending, change: kpiStats.pending > 0 ? 'Action Req' : 'Clear', trend: kpiStats.pending > 0 ? 'down' : 'up', label: 'awaiting draw' }}
        icon={Activity}
        color="amber"
      />
      <LabStatCard
        title="Collected"
        value={isLoading ? '—' : kpiStats.collected}
        change={{ value: kpiStats.collected, change: 'Ready', trend: 'up', label: 'to receive in lab' }}
        icon={CheckCircle2}
        color="emerald"
      />
      <LabStatCard
        title="In Lab Bench"
        value={isLoading ? '—' : kpiStats.inLab}
        change={{ value: kpiStats.inLab, change: 'Active', trend: 'up', label: 'processing' }}
        icon={Clock}
        color="blue"
      />
      <LabStatCard
        title="Completed"
        value={isLoading ? '—' : kpiStats.completed}
        change={{ value: kpiStats.completed, change: 'Verified', trend: 'up', label: 'closed' }}
        icon={ShieldCheck}
        color="purple"
      />
    </div>
  );

  const rightPanelContent = selectedSample ? (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs space-y-3.5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
              Patient Details
            </h3>
          </div>
          <Link
            href={`/lab/patients?patientId=${encodeURIComponent(selectedSample.patientId)}`}
            className="text-[11px] font-bold text-blue-600 hover:text-blue-800"
          >
            View Chart
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <img
            src={`https://ui-avatars.com/api/?name=${encodeURIComponent(selectedSample.patientName)}&background=dbeafe&color=1e40af&bold=true`}
            alt={selectedSample.patientName}
            className="w-12 h-12 rounded-full object-cover ring-2 ring-blue-100 shrink-0"
          />
          <div className="min-w-0">
            <div className="font-extrabold text-slate-800 text-sm truncate">
              {selectedSample.patientName}
            </div>
            <div className="text-[11px] text-slate-500 font-medium">
              {selectedSample.patientPid} •{' '}
              {selectedSample.patientAge !== null ? `${selectedSample.patientAge}y` : 'Age N/A'} •{' '}
              {selectedSample.patientGender}
            </div>
            {selectedSample.branchName && (
              <div className="text-[10px] text-blue-600 font-semibold mt-0.5">
                {selectedSample.branchName}
              </div>
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
          <div className="flex items-center gap-2.5">
            <Phone className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span className="font-medium text-slate-700">{selectedSample.patientPhone || 'No phone on file'}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Mail className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span className="font-medium text-slate-700 truncate">{selectedSample.patientEmail || 'No email on file'}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span className="font-medium text-slate-700">{selectedSample.patientLocation}</span>
          </div>
        </div>
      </div>

      {/* Specimen Chain of Custody */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <TestTube2 className="w-4 h-4 text-blue-600" />
          <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
            Specimen Custody &amp; Status
          </h3>
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">Sample ID</span>
            <span className="font-bold text-slate-800 font-mono bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
              {selectedSample.sampleId}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">Order Number</span>
            <Link
              href={`/lab/tests?orderId=${encodeURIComponent(selectedSample.orderId)}`}
              className="font-bold text-blue-700 font-mono hover:underline"
            >
              {selectedSample.orderNumber}
            </Link>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400 font-medium shrink-0">Test(s)</span>
            <span className="font-bold text-slate-800 text-right truncate">
              {selectedSample.testName}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">Specimen / Tube</span>
            <span className="font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
              {selectedSample.tubeType || selectedSample.sampleType}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">Collected</span>
            <span className="font-medium text-slate-700 text-right">
              {selectedSample.collectedAt
                ? `${formatLabDateTime(selectedSample.collectedAt)}${selectedSample.collectedByName ? ` (${selectedSample.collectedByName})` : ''}`
                : 'Not yet collected'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">Received in Lab</span>
            <span className="font-medium text-slate-700 text-right">
              {selectedSample.receivedAt
                ? `${formatLabDateTime(selectedSample.receivedAt)}${selectedSample.receivedByName ? ` (${selectedSample.receivedByName})` : ''}`
                : 'Awaiting lab bench'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">Status</span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                selectedSample.status === 'Collected'
                  ? 'bg-cyan-50 text-cyan-700 border border-cyan-200/60'
                  : selectedSample.status === 'In Lab'
                  ? 'bg-blue-50 text-blue-600 border border-blue-200/60'
                  : selectedSample.status === 'Completed'
                  ? 'bg-emerald-50 text-emerald-600 border border-emerald-200/60'
                  : 'bg-amber-50 text-amber-600 border border-amber-200/60'
              }`}
            >
              {selectedSample.status}
            </span>
          </div>

          <div className="pt-2 space-y-2">
            {selectedSample.status === 'Pending' && (
              <button
                onClick={() => void handleCollectSample(selectedSample)}
                disabled={isActionRunning === selectedSample.id}
                className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs shadow-md shadow-cyan-500/20 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isActionRunning === selectedSample.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>Mark Sample Collected</span>
              </button>
            )}

            {(selectedSample.status === 'Collected' || selectedSample.status === 'Pending') && (
              <button
                onClick={() => void handleReceiveSample(selectedSample)}
                disabled={isActionRunning === selectedSample.id}
                className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isActionRunning === selectedSample.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FlaskConical className="w-3.5 h-3.5" />
                )}
                <span>Receive in Lab Bench (IN_LAB)</span>
              </button>
            )}

            {selectedSample.status === 'In Lab' && (
              <Link
                href={`/lab/tests?orderId=${encodeURIComponent(selectedSample.orderId)}`}
                className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-500/20 flex items-center justify-center gap-1.5"
              >
                <span>Proceed to Result Entry</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Barcode & Label Card */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
              Accession Barcode Label
            </h3>
          </div>
          <button
            onClick={() => setBarcodeModalSample(selectedSample)}
            className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
          >
            Full Preview
          </button>
        </div>

        <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/80 space-y-2">
          <div className="flex justify-between items-center text-[10px] font-bold text-slate-500">
            <span>{selectedSample.patientName}</span>
            <span>{selectedSample.patientPid}</span>
          </div>
          <div className="font-mono text-center text-xs font-bold text-slate-800 tracking-wider">
            {selectedSample.sampleId}
          </div>
          <button
            onClick={() => setBarcodeModalSample(selectedSample)}
            className="w-full py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Printer className="w-3 h-3 text-slate-500" />
            <span>Print Specimen Label</span>
          </button>
        </div>
      </div>
    </div>
  ) : (
    <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs text-center text-xs text-slate-400">
      Select a specimen from the table to inspect custody and log intake.
    </div>
  );

  return (
    <LabPageShell
      header={headerContent}
      kpis={kpiContent}
      rightPanel={rightPanelContent}
      rightPanelWidth="lg:w-[320px] xl:w-[340px] 2xl:w-[360px]"
    >
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-3 ${
            toast.type === 'error' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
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
          <span>{loadError}</span>
          <button
            onClick={() => void loadOrders()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'all', label: `All Samples (${kpiStats.total})`, icon: Layers },
            { id: 'pending', label: `Pending Draw (${kpiStats.pending})`, icon: Clock },
            { id: 'collected', label: `Collected (${kpiStats.collected})`, icon: TestTube2 },
            { id: 'in_lab', label: `In Lab Bench (${kpiStats.inLab})`, icon: FlaskConical },
            { id: 'completed', label: `Completed (${kpiStats.completed})`, icon: CheckCircle2 },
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

      {/* Search & Dropdowns */}
      <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by sample ID, order #, patient name, PID, or test..."
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50/70 border border-slate-200 text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
          />
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap sm:flex-nowrap">
          <select
            value={selectedDepartment}
            onChange={(e) => setSelectedDepartment(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50/70 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
          >
            {departmentOptions.map((d) => (
              <option key={d} value={d}>
                {d === 'All' ? 'All Categories' : d}
              </option>
            ))}
          </select>

          <select
            value={selectedSampleType}
            onChange={(e) => setSelectedSampleType(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50/70 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
          >
            {sampleTypeOptions.map((t) => (
              <option key={t} value={t}>
                {t === 'All' ? 'All Sample Types' : t}
              </option>
            ))}
          </select>

          <button
            onClick={() => {
              setSelectedDepartment('All');
              setSelectedSampleType('All');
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

      {/* Main Samples Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-3.5">Sample ID</th>
                <th className="py-3 px-3">Order #</th>
                <th className="py-3 px-3">Patient</th>
                <th className="py-3 px-3">Requested Tests</th>
                <th className="py-3 px-3">Specimen / Tube</th>
                <th className="py-3 px-3">Collected / Received</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600 mb-2" />
                    Loading specimen tracking queue...
                  </td>
                </tr>
              ) : filteredSamples.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No specimens found matching active filters.
                  </td>
                </tr>
              ) : (
                filteredSamples.map((smp) => {
                  const isSelected = selectedSample?.id === smp.id;

                  return (
                    <tr
                      key={smp.id}
                      onClick={() => setSelectedSampleId(smp.id)}
                      className={`hover:bg-blue-50/30 cursor-pointer transition ${
                        isSelected ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      <td className="py-3.5 px-3.5 font-mono font-bold text-blue-600 whitespace-nowrap">
                        {smp.sampleId}
                      </td>

                      <td className="py-3.5 px-3 font-mono font-bold text-slate-700 whitespace-nowrap">
                        {smp.orderNumber}
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="font-bold text-slate-900 leading-tight">
                          {smp.patientName}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono font-medium">
                          {smp.patientPid}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 font-bold text-slate-800 max-w-[180px] truncate">
                        {smp.testName}
                      </td>

                      <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-100 text-[11px]">
                          {smp.tubeType || smp.sampleType}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-slate-500 whitespace-nowrap font-medium">
                        {smp.receivedAt
                          ? `In lab: ${formatLabDateTime(smp.receivedAt)}`
                          : smp.collectedAt
                          ? `Drawn: ${formatLabDateTime(smp.collectedAt)}`
                          : 'Awaiting draw'}
                      </td>

                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                            smp.status === 'Collected'
                              ? 'bg-cyan-50 text-cyan-700 border border-cyan-200/60'
                              : smp.status === 'In Lab'
                              ? 'bg-blue-50 text-blue-600 border border-blue-200/60'
                              : smp.status === 'Completed'
                              ? 'bg-emerald-50 text-emerald-600 border border-emerald-200/60'
                              : 'bg-amber-50 text-amber-600 border border-amber-200/60'
                          }`}
                        >
                          {smp.status}
                        </span>
                      </td>

                      <td
                        className="py-3.5 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          {smp.status === 'Pending' && (
                            <button
                              onClick={() => void handleCollectSample(smp)}
                              disabled={isActionRunning === smp.id}
                              className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-[11px] shadow-2xs flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                              title="Mark as Collected"
                            >
                              {isActionRunning === smp.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Check className="w-3 h-3" />
                              )}
                              <span>Collect</span>
                            </button>
                          )}
                          {(smp.status === 'Collected' || smp.status === 'Pending') && (
                            <button
                              onClick={() => void handleReceiveSample(smp)}
                              disabled={isActionRunning === smp.id}
                              className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] shadow-2xs flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                              title="Receive in Lab Bench"
                            >
                              <FlaskConical className="w-3 h-3" />
                              <span>Receive</span>
                            </button>
                          )}
                          <button
                            onClick={() => setBarcodeModalSample(smp)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:bg-slate-50 transition shadow-2xs cursor-pointer"
                            title="Print Barcode Label"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setSelectedSampleId(smp.id)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:bg-slate-50 transition shadow-2xs cursor-pointer"
                            title="View Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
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
            Showing <span className="font-bold text-slate-800">{filteredSamples.length}</span> of{' '}
            <span className="font-bold text-slate-800">{liveSamples.length}</span> specimens
          </div>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" />
              <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                Recent Specimen Custody Updates
              </h3>
            </div>
            <Link
              href="/lab/tests"
              className="text-xs font-bold text-blue-600 hover:text-blue-800 transition"
            >
              View Workorders
            </Link>
          </div>

          {liveSamples.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No specimens tracked yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 pb-2">
                    <th className="pb-2.5 font-bold">Sample ID</th>
                    <th className="pb-2.5 font-bold">Patient</th>
                    <th className="pb-2.5 font-bold text-center">Status</th>
                    <th className="pb-2.5 font-bold text-right">Specimen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {liveSamples.slice(0, 5).map((act) => (
                    <tr
                      key={act.id}
                      onClick={() => setSelectedSampleId(act.id)}
                      className="hover:bg-slate-50 transition cursor-pointer"
                    >
                      <td className="py-2.5 font-mono font-bold text-blue-600 whitespace-nowrap">
                        {act.sampleId}
                      </td>
                      <td className="py-2.5 font-medium text-slate-800 whitespace-nowrap">
                        {act.patientName}
                      </td>
                      <td className="py-2.5 text-center whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 text-blue-700">
                          {act.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right text-slate-600 whitespace-nowrap font-medium">
                        {act.tubeType || act.sampleType}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
              Specimen Pipeline Distribution
            </h3>
          </div>

          {statusDistributionData.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No pipeline metrics available yet.
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4 py-2">
              <div className="relative w-36 h-36 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusDistributionData}
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={62}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {statusDistributionData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any, name: any) => [`${val} samples`, name]}
                      contentStyle={{ borderRadius: '12px', fontSize: '11px', fontWeight: 'bold' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-base font-black text-slate-800 leading-none">
                    {liveSamples.length}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">
                    Total
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 flex-1 min-w-0 text-xs">
                {statusDistributionData.map((item) => (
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
      </div>

      {/* Barcode Printable Modal */}
      {barcodeModalSample && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-800">
                <QrCode className="w-5 h-5 text-blue-600" />
                <span>Specimen Barcode Label</span>
              </div>
              <button
                onClick={() => setBarcodeModalSample(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 border-2 border-slate-800 rounded-2xl bg-white space-y-2 text-center text-slate-900">
              <div className="flex justify-between items-center text-xs font-black">
                <span>{barcodeModalSample.patientName}</span>
                <span className="font-mono">{barcodeModalSample.patientPid}</span>
              </div>
              <div className="text-[11px] text-slate-500 font-semibold text-left">
                Test: <span className="text-slate-800 font-bold">{barcodeModalSample.testName}</span>
              </div>
              <div className="text-[11px] text-slate-500 font-semibold text-left">
                Tube:{' '}
                <span className="text-purple-700 font-bold">
                  {barcodeModalSample.tubeType || barcodeModalSample.sampleType}
                </span>
              </div>

              <div className="py-2 flex flex-col items-center justify-center">
                <div className="font-mono text-3xl tracking-widest text-slate-900 font-black">
                  ||| | |||| | ||| ||
                </div>
                <span className="font-mono font-black text-sm tracking-widest mt-1">
                  {barcodeModalSample.sampleId}
                </span>
              </div>

              <div className="flex justify-between items-center text-[9px] font-bold text-slate-400 border-t border-slate-100 pt-1.5">
                <span>ORDER: {barcodeModalSample.orderNumber}</span>
                <span>{new Date().toLocaleDateString('en-US')}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setBarcodeModalSample(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Sticker</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </LabPageShell>
  );
}
