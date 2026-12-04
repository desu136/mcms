import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  Search,
  Phone,
  Mail,
  MapPin,
  Printer,
  ShieldAlert,
  FlaskConical,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Clock,
  AlertTriangle,
  X,
  ArrowRight,
  UserCheck,
} from 'lucide-react';
import type { PatientDTO, LabOrderDTO } from '@mcms/contracts';
import { useAuth } from '../../auth/AuthContext';
import { fetchPatients } from '../../api/patients';
import { fetchLabOrders } from '../../api/clinical';
import { LabPageShell } from '../../components/lab/LabPageShell';
import { LabStatCard } from '../../components/lab/LabStatCard';
import { LabReportModal } from '../../components/lab/LabReportModal';
import {
  calculateAge,
  formatGender,
  formatLabDateTime,
  formatShortDate,
  getOrderPrimaryTest,
  getOrderDepartment,
  getErrorMessage,
} from '../../components/lab/labHelpers';

export interface PatientsPageProps {
  initialPatientId?: string | undefined;
  onNavigateTab?: (tab: string, opts?: { orderId?: string; patientId?: string }) => void;
}

export function PatientsPage({ initialPatientId, onNavigateTab }: PatientsPageProps) {
  const { accessToken, user } = useAuth();
  const [patients, setPatients] = useState<PatientDTO[]>([]);
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(initialPatientId || null);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [reportOrder, setReportOrder] = useState<LabOrderDTO | null>(null);

  const loadData = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const [patRes, ordRes] = await Promise.all([
        fetchPatients(accessToken, { limit: 100 }),
        fetchLabOrders(accessToken),
      ]);
      const pList = Array.isArray(patRes?.data) ? patRes.data : [];
      const oList = Array.isArray(ordRes) ? ordRes : [];
      setPatients(pList);
      setOrders(oList);
      setSelectedPatientId((prev) => {
        if (initialPatientId && pList.some((p) => p.id === initialPatientId)) return initialPatientId;
        if (prev && pList.some((p) => p.id === prev)) return prev;
        return pList[0]?.id || null;
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load patient laboratory directory.'));
    } finally {
      setLoading(false);
    }
  }, [accessToken, initialPatientId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (initialPatientId) setSelectedPatientId(initialPatientId);
  }, [initialPatientId]);

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => {
      const fullName = (p.fullName || `${p.firstName} ${p.lastName}`).toLowerCase();
      return (
        fullName.includes(q) ||
        p.pid.toLowerCase().includes(q) ||
        (p.phoneNumber || '').toLowerCase().includes(q)
      );
    });
  }, [patients, searchQuery]);

  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) || filteredPatients[0] || null,
    [patients, selectedPatientId, filteredPatients],
  );

  const patientOrders = useMemo(() => {
    if (!selectedPatient) return [];
    return orders.filter(
      (o) => o.patientId === selectedPatient.id || o.patientPid === selectedPatient.pid,
    );
  }, [orders, selectedPatient]);

  const patientMetrics = useMemo(() => {
    const active = patientOrders.filter((o) => o.status !== 'CANCELLED');
    const verified = active.filter((o) => o.status === 'VERIFIED' || o.status === 'COMPLETED').length;
    const pending = active.filter((o) => ['PENDING', 'COLLECTED', 'IN_LAB', 'IN_PROGRESS', 'PROCESSING', 'RESULTED'].includes(o.status)).length;
    const abnormal = active.filter((o) => o.results.some((r) => r.isAbnormal)).length;
    return { total: active.length, verified, pending, abnormal };
  }, [patientOrders]);

  const headerContent = (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
          <Users className="w-6 h-6 stroke-[2]" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
            Patient Laboratory Lookup
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Review patient demographics, blood type, allergy alerts, and complete diagnostic history.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
        <button
          onClick={() => setDirectoryOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition cursor-pointer"
        >
          <Search className="w-4 h-4" />
          Browse All ({patients.length})
        </button>
      </div>
    </div>
  );

  const kpisContent = (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <LabStatCard title="Patient Orders" value={loading ? '—' : patientMetrics.total} icon={FlaskConical} color="blue" />
      <LabStatCard title="In Progress / Pending" value={loading ? '—' : patientMetrics.pending} icon={Clock} color="amber" />
      <LabStatCard title="Verified Reports" value={loading ? '—' : patientMetrics.verified} icon={CheckCircle2} color="emerald" />
      <LabStatCard title="Abnormal Flags" value={loading ? '—' : patientMetrics.abnormal} icon={AlertTriangle} color="rose" />
    </div>
  );

  const rightPanelContent = (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
      <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">Patient Directory</span>
        <span className="text-[11px] font-bold text-blue-600">{filteredPatients.length} matching</span>
      </div>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter by name, PID, phone..."
          className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
        />
      </div>

      <div className="space-y-1.5 max-h-[480px] overflow-y-auto pr-0.5">
        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            Loading patients...
          </div>
        ) : filteredPatients.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">No matching patients found</div>
        ) : (
          filteredPatients.map((p) => {
            const pOrders = orders.filter((o) => o.patientId === p.id || o.patientPid === p.pid);
            const active = selectedPatient?.id === p.id;
            const fullName = p.fullName || `${p.firstName} ${p.lastName}`.trim();
            return (
              <button
                key={p.id}
                onClick={() => setSelectedPatientId(p.id)}
                className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                  active
                    ? 'bg-blue-50/80 border-blue-300 shadow-2xs'
                    : 'bg-white border-slate-100 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 truncate">{fullName}</span>
                  <span className="text-[10px] font-mono font-bold text-blue-600 shrink-0">{p.pid}</span>
                </div>
                <div className="text-[11px] text-slate-500 flex items-center justify-between mt-1">
                  <span>
                    {calculateAge(p.dateOfBirth) ?? 'N/A'} yrs • {formatGender(p.gender)}
                  </span>
                  <span className="font-semibold text-slate-700">{pOrders.length} lab(s)</span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <>
      <LabPageShell header={headerContent} kpis={kpisContent} rightPanel={rightPanelContent}>
        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
            <button onClick={() => void loadData()} className="underline font-bold cursor-pointer">
              Retry
            </button>
          </div>
        )}

        {!selectedPatient ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-xs text-slate-400">
            {loading ? 'Loading patient laboratory record...' : 'Select a patient from the directory to view clinical profile and lab history.'}
          </div>
        ) : (
          <>
            {/* Patient Clinical Header Card */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-700 font-black text-base flex items-center justify-center shrink-0">
                    <UserCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg font-extrabold text-slate-900">
                        {selectedPatient.fullName || `${selectedPatient.firstName} ${selectedPatient.lastName}`.trim()}
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-mono text-[11px] font-bold">
                        {selectedPatient.pid}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                        {selectedPatient.status || 'ACTIVE'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      DOB: {formatShortDate(selectedPatient.dateOfBirth)} (
                      {calculateAge(selectedPatient.dateOfBirth) ?? 'N/A'} yrs) • {formatGender(selectedPatient.gender)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Contact & Address</div>
                  <div className="flex items-center gap-2 text-slate-700 font-semibold">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{selectedPatient.phoneNumber || 'Not recorded'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">{selectedPatient.email || 'Not recorded'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">
                      {[selectedPatient.address, selectedPatient.city].filter(Boolean).join(', ') || 'Not recorded'}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Blood Group & Emergency</div>
                  <div className="text-base font-black text-slate-900">
                    Blood Type: <span className="text-rose-600">{selectedPatient.bloodType || 'Not recorded'}</span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Emergency:{' '}
                    {selectedPatient.emergencyContactName
                      ? `${selectedPatient.emergencyContactName} (${selectedPatient.emergencyContactPhone || ''})`
                      : 'Not recorded'}
                  </div>
                </div>

                <div
                  className={`p-3 rounded-xl border space-y-1.5 ${
                    selectedPatient.allergies
                      ? 'bg-rose-50/70 border-rose-200'
                      : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                    Allergy & Pre-Analytical Alerts
                  </div>
                  <div className={`text-xs font-bold ${selectedPatient.allergies ? 'text-rose-700' : 'text-slate-600'}`}>
                    {selectedPatient.allergies || 'No known allergies recorded'}
                  </div>
                </div>
              </div>
            </div>

            {/* Patient Lab Order History */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-800">Diagnostic Requisition History</h3>
                  <p className="text-[11px] text-slate-500">All orders, specimen statuses, and verified findings for this patient</p>
                </div>
                <span className="text-xs font-bold text-slate-500">{patientOrders.length} orders</span>
              </div>

              {patientOrders.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No laboratory requisitions recorded for this patient yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {patientOrders.map((order) => (
                    <div key={order.id} className="p-4 space-y-2.5 hover:bg-slate-50/60 transition">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-extrabold text-blue-600">{order.orderNumber}</span>
                            <span className="text-xs font-extrabold text-slate-900">{getOrderPrimaryTest(order)}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">
                              {getOrderDepartment(order)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Ordered: {formatLabDateTime(order.orderedAt)} • Physician:{' '}
                            {order.orderingDoctorName || 'Attending Physician'} • Status:{' '}
                            <span className="font-bold text-slate-700">{order.status}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => setReportOrder(order)}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-white text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" /> Report
                          </button>
                          <button
                            onClick={() =>
                              onNavigateTab?.(order.results.length > 0 || order.status === 'IN_LAB' ? 'results' : 'tests', {
                                orderId: order.id,
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            Open <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {order.results.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {order.results.map((r) => (
                            <div
                              key={r.id}
                              className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${
                                r.isAbnormal ? 'bg-rose-50/70 border-rose-200' : 'bg-slate-50 border-slate-200/70'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-slate-800 truncate">{r.testName}</div>
                                <div className="text-[10px] text-slate-500">
                                  {r.verifiedAt ? 'Verified' : 'Pending verification'}
                                </div>
                              </div>
                              <div className="font-mono font-extrabold text-slate-900 ml-2 shrink-0">
                                {r.value} {r.unit || ''}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </LabPageShell>

      {/* Full Patient Directory Modal */}
      {directoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Select Patient Record ({patients.length})</h3>
              <button onClick={() => setDirectoryOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 border-b border-slate-100">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, PID, or phone..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800"
                autoFocus
              />
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
              {filteredPatients.map((p) => (
                <div
                  key={p.id}
                  onClick={() => {
                    setSelectedPatientId(p.id);
                    setDirectoryOpen(false);
                  }}
                  className="p-3.5 hover:bg-blue-50/60 cursor-pointer flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {p.fullName || `${p.firstName} ${p.lastName}`}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {p.pid} • {formatGender(p.gender)} • {p.phoneNumber || 'No phone'}
                    </div>
                  </div>
                  <span className="text-blue-600 font-bold">View History →</span>
                </div>
              ))}
            </div>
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

export default PatientsPage;
