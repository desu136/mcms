import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Database,
  RefreshCw,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  Save,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useSync } from '../../context/SyncContext';
import LabStatCard from '../../components/lab/LabStatCard';

interface CalibrationLog {
  id: string;
  instrument: string;
  qcLot: string;
  calibratedAt: string;
  nextDueDate: string;
  status: 'Calibrated' | 'Due Soon' | 'Overdue';
}

interface LabStationConfig {
  autoPrintBarcode: boolean;
  printerModel: string;
  criticalAlertsEnabled: boolean;
  tatTargetMinutes: number;
}

const CALIBRATION_KEY = 'mcms_desktop_lab_calibrations';
const CONFIG_KEY = 'mcms_desktop_lab_station_config';

function computeCalStatus(nextDueDate: string): CalibrationLog['status'] {
  if (!nextDueDate) return 'Calibrated';
  const due = new Date(nextDueDate).getTime();
  if (Number.isNaN(due)) return 'Calibrated';
  const diffDays = (due - Date.now()) / (24 * 60 * 60 * 1000);
  if (diffDays < 0) return 'Overdue';
  if (diffDays <= 7) return 'Due Soon';
  return 'Calibrated';
}

export function SettingsPage() {
  const { syncStatus, isOnline, isSyncing, lastSyncedAt, lastSyncMessage, triggerSync } = useSync();

  const [config, setConfig] = useState<LabStationConfig>(() => {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      if (raw) return JSON.parse(raw) as LabStationConfig;
    } catch {
      // ignore
    }
    return {
      autoPrintBarcode: false,
      printerModel: 'Zebra ZD420 (Direct Thermal - 203 DPI)',
      criticalAlertsEnabled: true,
      tatTargetMinutes: 120,
    };
  });

  const [calibrations, setCalibrations] = useState<CalibrationLog[]>(() => {
    try {
      const raw = localStorage.getItem(CALIBRATION_KEY);
      if (raw) return JSON.parse(raw) as CalibrationLog[];
    } catch {
      // ignore
    }
    return [];
  });

  const [addCalOpen, setAddCalOpen] = useState(false);
  const [newInstrument, setNewInstrument] = useState('');
  const [newLot, setNewLot] = useState('');
  const [newNextDue, setNewNextDue] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem(CALIBRATION_KEY, JSON.stringify(calibrations));
  }, [calibrations]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    showToast('Workstation hardware and QC threshold settings saved locally.');
  };

  const handleAddCalibration = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInstrument.trim() || !newLot.trim() || !newNextDue) return;
    const item: CalibrationLog = {
      id: `cal-${Date.now()}`,
      instrument: newInstrument.trim(),
      qcLot: newLot.trim(),
      calibratedAt: new Date().toISOString().slice(0, 10),
      nextDueDate: newNextDue,
      status: computeCalStatus(newNextDue),
    };
    setCalibrations((prev) => [item, ...prev]);
    setNewInstrument('');
    setNewLot('');
    setNewNextDue('');
    setAddCalOpen(false);
    showToast(`Recorded QC calibration for ${item.instrument}.`);
  };

  const handleTriggerSync = async () => {
    const res = await triggerSync();
    showToast(res.message);
  };

  return (
    <div className="min-h-full w-full max-w-[1920px] mx-auto p-3 sm:p-5 lg:p-6 flex flex-col gap-5 bg-[#F4F7FB]">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
            <Sliders className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
              Bench Settings, QC & SQLite Sync
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              {new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })} •
              Local SQLite synchronization status, barcode hardware, and analyzer QC log
            </p>
          </div>
        </div>

        <button
          onClick={() => void handleTriggerSync()}
          disabled={isSyncing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition cursor-pointer self-start"
        >
          <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing ? 'Synchronizing...' : 'Sync Local SQLite Cache'}
        </button>
      </div>

      {toast && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center justify-between">
          <span>{toast}</span>
          <button onClick={() => setToast(null)} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sync & QC KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <LabStatCard
          title="Network Connectivity"
          value={isOnline ? 'Online' : 'Offline'}
          icon={isOnline ? Wifi : WifiOff}
          color={isOnline ? 'emerald' : 'amber'}
        />
        <LabStatCard
          title="SQLite Engine"
          value={syncStatus.ready ? 'Active' : 'Initializing'}
          icon={Database}
          color="blue"
        />
        <LabStatCard
          title="Pending Sync Ops"
          value={syncStatus.pendingOperations}
          icon={RefreshCw}
          color={syncStatus.pendingOperations > 0 ? 'amber' : 'emerald'}
        />
        <LabStatCard
          title="QC Logs Recorded"
          value={calibrations.length}
          icon={CheckCircle2}
          color="cyan"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Local Sync Diagnostics & Hardware Config */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-5">
          <div>
            <h2 className="text-sm font-extrabold text-slate-800">Local Desktop Storage & Sync</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Offline operation queue backed by Electron SQLite (`local_sync_queue`)
            </p>
            <div className="mt-3 p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Sync Cursor:</span>
                <span className="font-mono font-bold text-slate-800">{syncStatus.cursor || 'Initial'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Last Sync Check:</span>
                <span className="font-semibold text-slate-800">
                  {lastSyncedAt ? lastSyncedAt.toLocaleTimeString() : 'Not triggered this session'}
                </span>
              </div>
              {lastSyncMessage && (
                <div className="pt-1 border-t border-slate-200/70 text-[11px] text-slate-600">{lastSyncMessage}</div>
              )}
            </div>
          </div>

          <form onSubmit={handleSaveConfig} className="space-y-3.5 text-xs pt-2 border-t border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
              <Printer className="w-4 h-4 text-blue-600" />
              Label Printing & SLA Thresholds
            </h3>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Barcode Label Printer Profile</label>
              <input
                type="text"
                value={config.printerModel}
                onChange={(e) => setConfig((c) => ({ ...c, printerModel: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Target Turnaround Time (minutes)</label>
              <input
                type="number"
                min={15}
                max={1440}
                value={config.tatTargetMinutes}
                onChange={(e) => setConfig((c) => ({ ...c, tatTargetMinutes: Number(e.target.value) || 120 }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
              />
            </div>

            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.autoPrintBarcode}
                onChange={(e) => setConfig((c) => ({ ...c, autoPrintBarcode: e.target.checked }))}
              />
              Open barcode label preview immediately after specimen collection
            </label>

            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.criticalAlertsEnabled}
                onChange={(e) => setConfig((c) => ({ ...c, criticalAlertsEnabled: e.target.checked }))}
              />
              Display abnormal result badges in top header bar
            </label>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> Save Station Config
            </button>
          </form>
        </div>

        {/* Instrument QC Calibration Log */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-800">Analyzer QC & Calibration Log</h2>
              <p className="text-[11px] text-slate-500">Persisted locally for daily bench quality control records</p>
            </div>
            <button
              onClick={() => setAddCalOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Log Calibration
            </button>
          </div>

          {calibrations.length === 0 ? (
            <div className="py-14 px-4 text-center rounded-2xl border border-dashed border-slate-200 text-xs text-slate-400">
              No analyzer calibrations logged on this workstation yet. Click &ldquo;Log Calibration&rdquo; to record QC lot verification.
            </div>
          ) : (
            <div className="space-y-2.5">
              {calibrations.map((c) => {
                const liveStatus = computeCalStatus(c.nextDueDate);
                return (
                  <div
                    key={c.id}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{c.instrument}</div>
                      <div className="text-[11px] text-slate-500">
                        QC Lot: <span className="font-mono font-semibold">{c.qcLot}</span> • Calibrated {c.calibratedAt} •
                        Next Due {c.nextDueDate}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                          liveStatus === 'Calibrated'
                            ? 'bg-emerald-50 text-emerald-700'
                            : liveStatus === 'Due Soon'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {liveStatus !== 'Calibrated' && <AlertTriangle className="w-3 h-3" />}
                        {liveStatus}
                      </span>
                      <button
                        onClick={() => setCalibrations((prev) => prev.filter((item) => item.id !== c.id))}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Remove entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Log Calibration Modal */}
      {addCalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Record Analyzer QC Calibration</h3>
              <button onClick={() => setAddCalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddCalibration} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Analyzer / Instrument *</label>
                <input
                  type="text"
                  value={newInstrument}
                  onChange={(e) => setNewInstrument(e.target.value)}
                  placeholder="e.g. Hematology Analyzer BC-5000"
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">QC Control Lot # *</label>
                <input
                  type="text"
                  value={newLot}
                  onChange={(e) => setNewLot(e.target.value)}
                  placeholder="e.g. QC-HEM-2026"
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Next Calibration Due Date *</label>
                <input
                  type="date"
                  value={newNextDue}
                  onChange={(e) => setNewNextDue(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddCalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Save QC Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default SettingsPage;
