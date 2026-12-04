import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  TestTube2,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Printer,
  QrCode,
  ShieldCheck,
  Check,
  RefreshCw,
  Loader2,
  AlertCircle,
  X,
  ArrowRight,
  FlaskConical,
  User,
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import type { LabOrderDTO, LabSampleDTO } from '@mcms/contracts';
import { useAuth } from '../../auth/AuthContext';
import { fetchLabOrders, collectLabSample, receiveLabSample } from '../../api/clinical';
import { LabPageShell } from '../../components/lab/LabPageShell';
import { LabStatCard } from '../../components/lab/LabStatCard';
import {
  calculateAge,
  formatGender,
  formatLabDateTime,
  getOrderPrimaryTest,
  getOrderDepartment,
  getErrorMessage,
} from '../../components/lab/labHelpers';

export interface SamplesPageProps {
  initialOrderId?: string | undefined;
  onNavigateTab?: (tab: string, opts?: { orderId?: string; patientId?: string }) => void;
}

interface SampleRow {
  key: string;
  order: LabOrderDTO;
  sample: LabSampleDTO | null;
  status: 'PENDING' | 'COLLECTED' | 'IN_LAB' | 'COMPLETED' | 'REJECTED';
}

type FilterTab = 'all' | 'pending' | 'collected' | 'in_lab' | 'completed';

const STATUS_COLORS: Record<string, string> = {
  Pending: '#F59E0B',
  Collected: '#06B6D4',
  'In Lab Bench': '#2563EB',
  Completed: '#10B981',
  Rejected: '#EF4444',
};

function deriveSampleStatus(order: LabOrderDTO, sample: LabSampleDTO | null): SampleRow['status'] {
  if (order.status === 'CANCELLED' || sample?.status === 'REJECTED') return 'REJECTED';
  if (order.status === 'VERIFIED' || order.status === 'COMPLETED' || order.status === 'RESULTED') {
    return 'COMPLETED';
  }
  if (sample?.status === 'IN_LAB' || order.status === 'IN_LAB' || order.status === 'IN_PROGRESS' || order.status === 'PROCESSING') {
    return 'IN_LAB';
  }
  if (sample?.status === 'COLLECTED' || order.status === 'COLLECTED') return 'COLLECTED';
  return 'PENDING';
}

function badgeClass(status: SampleRow['status']): string {
  switch (status) {
    case 'COMPLETED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'IN_LAB':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'COLLECTED':
      return 'bg-cyan-50 text-cyan-700 border-cyan-200';
    case 'REJECTED':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200';
  }
}

export function SamplesPage({ initialOrderId, onNavigateTab }: SamplesPageProps) {
  const { accessToken } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('All');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  // Collection Modal
  const [collectRow, setCollectRow] = useState<SampleRow | null>(null);
  const [collectType, setCollectType] = useState('Blood');
  const [collectBarcode, setCollectBarcode] = useState('');
  const [collectNotes, setCollectNotes] = useState('');

  // Receive in Lab Modal
  const [receiveRow, setReceiveRow] = useState<SampleRow | null>(null);
  const [receiveNotes, setReceiveNotes] = useState('');

  // Label Print Preview Modal
  const [labelRow, setLabelRow] = useState<SampleRow | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLabOrders(accessToken);
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load specimens.'));
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const rows = useMemo<SampleRow[]>(() => {
    const list: SampleRow[] = [];
    for (const o of orders) {
      if (o.samples.length === 0) {
        list.push({
          key: `${o.id}-nosample`,
          order: o,
          sample: null,
          status: deriveSampleStatus(o, null),
        });
      } else {
        for (const s of o.samples) {
          list.push({
            key: `${o.id}-${s.id}`,
            order: o,
            sample: s,
            status: deriveSampleStatus(o, s),
          });
        }
      }
    }
    return list;
  }, [orders]);

  useEffect(() => {
    if (rows.length === 0) {
      setSelectedKey(null);
      return;
    }
    if (initialOrderId) {
      const match = rows.find((r) => r.order.id === initialOrderId);
      if (match) {
        setSelectedKey(match.key);
        return;
      }
    }
    setSelectedKey((prev) => (prev && rows.some((r) => r.key === prev) ? prev : rows[0]!.key));
  }, [rows, initialOrderId]);

  const sampleTypes = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => {
      if (r.sample?.sampleType) s.add(r.sample.sampleType);
    });
    return ['All', ...Array.from(s)];
  }, [rows]);

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (activeTab === 'pending' && r.status !== 'PENDING') return false;
      if (activeTab === 'collected' && r.status !== 'COLLECTED') return false;
      if (activeTab === 'in_lab' && r.status !== 'IN_LAB') return false;
      if (activeTab === 'completed' && r.status !== 'COMPLETED') return false;

      if (selectedType !== 'All' && (r.sample?.sampleType || 'Blood') !== selectedType) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          r.order.patientName.toLowerCase().includes(q) ||
          r.order.patientPid.toLowerCase().includes(q) ||
          r.order.orderNumber.toLowerCase().includes(q) ||
          (r.sample?.sampleId || '').toLowerCase().includes(q) ||
          getOrderPrimaryTest(r.order).toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [rows, activeTab, selectedType, searchQuery]);

  const selectedRow = useMemo(
    () => rows.find((r) => r.key === selectedKey) || filteredRows[0] || null,
    [rows, selectedKey, filteredRows],
  );

  const stats = useMemo(
    () => ({
      total: rows.length,
      pending: rows.filter((r) => r.status === 'PENDING').length,
      collected: rows.filter((r) => r.status === 'COLLECTED').length,
      inLab: rows.filter((r) => r.status === 'IN_LAB').length,
      completed: rows.filter((r) => r.status === 'COMPLETED').length,
    }),
    [rows],
  );

  const statusChart = useMemo(() => {
    const entries = [
      { name: 'Pending', value: stats.pending },
      { name: 'Collected', value: stats.collected },
      { name: 'In Lab Bench', value: stats.inLab },
      { name: 'Completed', value: stats.completed },
    ].filter((e) => e.value > 0);
    return entries.map((e) => ({ ...e, color: STATUS_COLORS[e.name] || '#64748B' }));
  }, [stats]);

  const openCollect = (row: SampleRow) => {
    setCollectRow(row);
    setCollectType(row.sample?.sampleType || 'Blood');
    setCollectBarcode(row.sample?.sampleId || `SMP-${Date.now().toString().slice(-6)}`);
    setCollectNotes('');
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !collectRow?.sample) return;
    setBusyKey(collectRow.key);
    setBanner(null);
    try {
      await collectLabSample(
        collectRow.order.id,
        collectRow.sample.id,
        {
          sampleType: collectType.trim() || 'Blood',
          sampleId: collectBarcode.trim() || collectRow.sample.sampleId,
          ...(collectNotes.trim() ? { tubeType: collectNotes.trim() } : {}),
        },
        accessToken,
      );
      setCollectRow(null);
      setBanner({ type: 'ok', text: `Specimen ${collectBarcode.trim()} collected and barcoded.` });
      await loadOrders();
    } catch (err) {
      setBanner({ type: 'err', text: getErrorMessage(err, 'Sample collection failed') });
    } finally {
      setBusyKey(null);
    }
  };

  const openReceive = (row: SampleRow) => {
    setReceiveRow(row);
    setReceiveNotes('Intact seal, adequate volume, accepted for analytical processing');
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !receiveRow?.sample) return;
    setBusyKey(receiveRow.key);
    setBanner(null);
    try {
      await receiveLabSample(
        receiveRow.order.id,
        receiveRow.sample.id,
        receiveNotes.trim() ? { notes: receiveNotes.trim() } : {},
        accessToken,
      );
      setReceiveRow(null);
      setBanner({
        type: 'ok',
        text: `Specimen ${receiveRow.sample.sampleId} accessioned on Lab Bench (IN_LAB).`,
      });
      await loadOrders();
    } catch (err) {
      setBanner({ type: 'err', text: getErrorMessage(err, 'Failed to receive specimen into lab') });
    } finally {
      setBusyKey(null);
    }
  };

  const headerContent = (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-cyan-500/25">
          <TestTube2 className="w-6 h-6 stroke-[2]" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
            Sample Collection & Accessioning
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Track specimen chain-of-custody from collection draw to bench receipt (IN_LAB).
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
      <LabStatCard title="Total Specimens" value={loading ? '—' : stats.total} icon={TestTube2} color="blue" />
      <LabStatCard title="Pending Draw" value={loading ? '—' : stats.pending} icon={Clock} color="amber" />
      <LabStatCard title="Collected" value={loading ? '—' : stats.collected} icon={QrCode} color="cyan" />
      <LabStatCard title="In Lab Bench" value={loading ? '—' : stats.inLab} icon={FlaskConical} color="purple" />
      <LabStatCard title="Processed" value={loading ? '—' : stats.completed} icon={CheckCircle2} color="emerald" />
    </div>
  );

  const rightPanelContent = selectedRow ? (
    <div className="space-y-4">
      {/* Specimen Summary Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
          <div>
            <div className="text-xs font-mono font-extrabold text-blue-600">
              {selectedRow.sample?.sampleId || selectedRow.order.orderNumber}
            </div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">
              {selectedRow.sample?.sampleType || 'Blood'} Specimen
            </div>
          </div>
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeClass(selectedRow.status)}`}>
            {selectedRow.status}
          </span>
        </div>

        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400 font-semibold">Requisition:</span>
            <span className="font-mono font-bold text-slate-800">{selectedRow.order.orderNumber}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400 font-semibold">Requested Panel:</span>
            <span className="font-bold text-slate-800 text-right">{getOrderPrimaryTest(selectedRow.order)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400 font-semibold">Department:</span>
            <span className="font-semibold text-slate-700">{getOrderDepartment(selectedRow.order)}</span>
          </div>
          {selectedRow.sample?.collectedByName && (
            <div className="flex justify-between">
              <span className="text-slate-400 font-semibold">Collected By:</span>
              <span className="font-semibold text-slate-700">{selectedRow.sample.collectedByName}</span>
            </div>
          )}
          {selectedRow.sample?.receivedByName && (
            <div className="flex justify-between">
              <span className="text-slate-400 font-semibold">Received By:</span>
              <span className="font-semibold text-slate-700">{selectedRow.sample.receivedByName}</span>
            </div>
          )}
        </div>

        {selectedRow.sample?.tubeType && (
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600">
            <span className="font-bold text-slate-800">Tube Type:</span> {selectedRow.sample.tubeType}
          </div>
        )}

        {/* Chain of Custody Stepper */}
        <div className="space-y-2 pt-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Chain of Custody</div>
          {[
            {
              label: 'Order Placed',
              done: true,
              time: formatLabDateTime(selectedRow.order.orderedAt),
            },
            {
              label: 'Specimen Collected',
              done: Boolean(selectedRow.sample?.collectedAt),
              time: formatLabDateTime(selectedRow.sample?.collectedAt),
            },
            {
              label: 'Accessioned in Lab (IN_LAB)',
              done: Boolean(selectedRow.sample?.receivedAt) || selectedRow.status === 'IN_LAB' || selectedRow.status === 'COMPLETED',
              time: formatLabDateTime(selectedRow.sample?.receivedAt),
            },
            {
              label: 'Analytical Processing / Completed',
              done: selectedRow.status === 'COMPLETED',
              time: selectedRow.order.results[0] ? formatLabDateTime(selectedRow.order.results[0].performedAt) : '—',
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

        {/* Actions */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          {selectedRow.status === 'PENDING' && selectedRow.sample && (
            <button
              onClick={() => openCollect(selectedRow)}
              disabled={busyKey === selectedRow.key}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <TestTube2 className="w-4 h-4" /> Record Specimen Collection
            </button>
          )}

          {selectedRow.status === 'COLLECTED' && selectedRow.sample && (
            <button
              onClick={() => openReceive(selectedRow)}
              disabled={busyKey === selectedRow.key}
              className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" /> Receive Sample at Lab Bench
            </button>
          )}

          {(selectedRow.status === 'IN_LAB' || selectedRow.status === 'COMPLETED') && (
            <button
              onClick={() => onNavigateTab?.('results', { orderId: selectedRow.order.id })}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Open in Result Workbench</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={() => setLabelRow(selectedRow)}
            className="w-full py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print Barcode Label
          </button>
        </div>
      </div>

      {/* Patient Quick Info */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-2">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-700">
            <User className="w-4 h-4 text-blue-600" /> Patient Context
          </div>
          <button
            onClick={() => onNavigateTab?.('patients', { patientId: selectedRow.order.patientId })}
            className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
          >
            Open Chart
          </button>
        </div>
        <div className="text-xs font-bold text-slate-900">{selectedRow.order.patientName}</div>
        <div className="text-[11px] text-slate-500">
          PID: <span className="font-mono text-slate-800">{selectedRow.order.patientPid}</span> •{' '}
          {calculateAge(selectedRow.order.patientDateOfBirth) ?? 'N/A'} yrs •{' '}
          {formatGender(selectedRow.order.patientGender)}
        </div>
        {selectedRow.order.patientAllergies && (
          <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
            Allergies: {selectedRow.order.patientAllergies}
          </div>
        )}
      </div>
    </div>
  ) : (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-xs text-slate-400">
      Select a specimen to inspect custody timeline and actions.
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

        {/* Specimen Table */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'All Specimens'],
                  ['pending', 'Pending Draw'],
                  ['collected', 'Collected'],
                  ['in_lab', 'In Lab Bench'],
                  ['completed', 'Completed'],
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
                  placeholder="Search sample barcode, order #, patient..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 text-slate-700 bg-white focus:outline-none focus:border-blue-500"
              >
                {sampleTypes.map((t) => (
                  <option key={t} value={t}>
                    {t === 'All' ? 'All Specimen Types' : t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                Loading specimen custody log...
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No specimens match the selected filters.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Sample Barcode</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Type & Panel</th>
                    <th className="py-3 px-4">Collected / Received</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Quick Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((row) => {
                    const isSelected = selectedRow?.key === row.key;
                    return (
                      <tr
                        key={row.key}
                        onClick={() => setSelectedKey(row.key)}
                        className={`cursor-pointer transition ${isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-slate-900">
                            {row.sample?.sampleId || 'Not assigned'}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">{row.order.orderNumber}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-800">{row.order.patientName}</div>
                          <div className="text-[10px] text-slate-400">{row.order.patientPid}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-700">{row.sample?.sampleType || 'Blood'}</div>
                          <div className="text-[10px] text-slate-400">{getOrderPrimaryTest(row.order)}</div>
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          <div>{row.sample?.collectedAt ? formatLabDateTime(row.sample.collectedAt) : 'Not collected'}</div>
                          {row.sample?.receivedAt && (
                            <div className="text-[10px] text-blue-600">
                              In Lab: {formatLabDateTime(row.sample.receivedAt)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeClass(row.status)}`}>
                            {row.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {row.status === 'PENDING' && row.sample && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openCollect(row);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] cursor-pointer"
                            >
                              Collect
                            </button>
                          )}
                          {row.status === 'COLLECTED' && row.sample && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openReceive(row);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-[11px] cursor-pointer"
                            >
                              Receive
                            </button>
                          )}
                          {row.status === 'IN_LAB' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onNavigateTab?.('results', { orderId: row.order.id });
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold text-[11px] cursor-pointer"
                            >
                              Enter Result
                            </button>
                          )}
                          {row.status === 'COMPLETED' && (
                            <span className="text-[11px] font-semibold text-emerald-600">Processed</span>
                          )}
                          {row.status === 'REJECTED' && (
                            <span className="text-[11px] font-semibold text-rose-500 flex items-center justify-end gap-1">
                              <XCircle className="w-3.5 h-3.5" /> Cancelled
                            </span>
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
            Specimen Pipeline Status
          </h3>
          {statusChart.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">No active specimens</div>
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

      {/* Collect Modal */}
      {collectRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Record Specimen Collection</h3>
              <button onClick={() => setCollectRow(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCollectSubmit(e)} className="p-5 space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-900">{collectRow.order.patientName}</div>
                <div className="text-[11px] text-slate-500">
                  {collectRow.order.orderNumber} • {getOrderPrimaryTest(collectRow.order)}
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Specimen Type</label>
                <select
                  value={collectType}
                  onChange={(e) => setCollectType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                >
                  <option value="Blood">Blood</option>
                  <option value="Urine">Urine</option>
                  <option value="Stool">Stool</option>
                  <option value="Swab">Swab</option>
                  <option value="Sputum">Sputum</option>
                  <option value="Serum">Serum</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Sample Barcode</label>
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
                  onClick={() => setCollectRow(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyKey === collectRow.key}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyKey === collectRow.key ? 'Saving...' : 'Confirm Collection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receive into Lab Bench Modal */}
      {receiveRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Receive Specimen on Lab Bench</h3>
              <button onClick={() => setReceiveRow(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleReceiveSubmit(e)} className="p-5 space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-cyan-50/70 border border-cyan-200">
                <div className="font-mono font-extrabold text-cyan-900">{receiveRow.sample?.sampleId}</div>
                <div className="font-bold text-slate-900 mt-0.5">{receiveRow.order.patientName}</div>
                <div className="text-[11px] text-slate-600">{getOrderPrimaryTest(receiveRow.order)}</div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Bench Inspection / Condition Notes</label>
                <textarea
                  rows={3}
                  value={receiveNotes}
                  onChange={(e) => setReceiveNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReceiveRow(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyKey === receiveRow.key}
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyKey === receiveRow.key ? 'Receiving...' : 'Mark Received (IN_LAB)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Barcode Print Preview Modal */}
      {labelRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between print:hidden">
              <span className="text-xs font-extrabold text-slate-800">Specimen Label Preview</span>
              <button onClick={() => setLabelRow(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-2 border-b border-slate-100">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
                MCMS Clinical Laboratory
              </div>
              <div className="text-base font-black text-slate-900">{labelRow.order.patientName}</div>
              <div className="text-xs font-mono text-slate-600">
                {labelRow.order.patientPid} • {labelRow.order.orderNumber}
              </div>
              <div className="my-3 py-2.5 px-4 rounded-xl border-2 border-dashed border-slate-800 font-mono text-lg font-black tracking-widest text-slate-900">
                {labelRow.sample?.sampleId || labelRow.order.orderNumber}
              </div>
              <div className="text-xs font-bold text-slate-700">
                {labelRow.sample?.sampleType || 'Blood'} — {getOrderPrimaryTest(labelRow.order)}
              </div>
              <div className="text-[10px] text-slate-500">Priority: {labelRow.order.priority}</div>
            </div>
            <div className="p-4 flex justify-end gap-2 print:hidden">
              <button
                onClick={() => setLabelRow(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Label
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default SamplesPage;
