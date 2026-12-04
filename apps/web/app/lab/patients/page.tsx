'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  User,
  Users,
  Calendar,
  Plus,
  Clock,
  CheckCircle2,
  Search,
  Eye,
  Phone,
  MapPin,
  Printer,
  ShieldCheck,
  AlertTriangle,
  FileText,
  X,
  Barcode,
  History,
  Building2,
  FlaskConical,
  TestTube2,
  ClipboardList,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../../lib/auth/auth-context';
import { fetchPatients, fetchPatientById } from '@/lib/api/patients';
import { fetchLabOrders } from '@/lib/api/clinical';
import LabReportModal from '../../../components/doctor/LabReportModal';
import {
  calculateAge,
  formatGender,
  formatLabDateTime,
  getOrderPrimaryTest,
  getOrderDepartment,
  getErrorMessage,
} from '../../../components/lab/labHelpers';
import type { PatientDTO, LabOrderDTO } from '@mcms/contracts';

export default function LabPatientLookupPage() {
  const { accessToken } = useAuth();

  const [patients, setPatients] = useState<PatientDTO[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<PatientDTO | null>(null);
  const [patientOrders, setPatientOrders] = useState<LabOrderDTO[]>([]);
  const [isLoadingPatients, setIsLoadingPatients] = useState(true);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All Departments');
  const [statusFilter, setStatusFilter] = useState('All Statuses');

  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [modalSearchInput, setModalSearchInput] = useState('');
  const [reportOrder, setReportOrder] = useState<LabOrderDTO | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const todayDisplay = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const dayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });

  const loadPatientOrders = useCallback(
    async (pId: string) => {
      if (!accessToken || !pId) return;
      setIsLoadingOrders(true);
      try {
        const orders = await fetchLabOrders(accessToken, { patientId: pId });
        setPatientOrders(orders);
      } catch (err) {
        showToast(getErrorMessage(err, 'Failed to load patient lab orders.'), 'error');
      } finally {
        setIsLoadingOrders(false);
      }
    },
    [accessToken],
  );

  const loadPatients = useCallback(
    async (query = '') => {
      if (!accessToken) return;
      setIsLoadingPatients(true);
      setLoadError(null);
      try {
        const res = await fetchPatients(accessToken, {
          search: query || undefined,
          limit: 50,
        });
        setPatients(res.data);
        return res.data;
      } catch (err) {
        setLoadError(getErrorMessage(err, 'Failed to fetch patient directory.'));
        return [];
      } finally {
        setIsLoadingPatients(false);
      }
    },
    [accessToken],
  );

  // Initial load & ?patientId= query parameter handling
  useEffect(() => {
    if (!accessToken) return;
    let active = true;

    const init = async () => {
      const list = await loadPatients();
      if (!active) return;

      const qPatientId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('patientId')
          : null;

      if (qPatientId) {
        const inList = list?.find((p) => p.id === qPatientId);
        if (inList) {
          setSelectedPatient(inList);
          void loadPatientOrders(inList.id);
          return;
        }
        try {
          const single = await fetchPatientById(qPatientId, accessToken);
          if (active) {
            setSelectedPatient(single);
            void loadPatientOrders(single.id);
            return;
          }
        } catch {
          // fallback to first in list
        }
      }

      if (list && list.length > 0) {
        setSelectedPatient(list[0]!);
        void loadPatientOrders(list[0]!.id);
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [accessToken, loadPatients, loadPatientOrders]);

  const handleSelectPatient = (p: PatientDTO) => {
    setSelectedPatient(p);
    setIsSearchModalOpen(false);
    void loadPatientOrders(p.id);
  };

  const handleSearch = async () => {
    const q = searchQuery.trim();
    const list = await loadPatients(q);
    if (list && list.length > 0) {
      setSelectedPatient(list[0]!);
      void loadPatientOrders(list[0]!.id);
    } else if (q) {
      showToast(`No patients found matching "${q}".`, 'error');
    }
  };

  const filteredOrders = useMemo(() => {
    return patientOrders.filter((ord) => {
      if (
        departmentFilter !== 'All Departments' &&
        getOrderDepartment(ord) !== departmentFilter
      ) {
        return false;
      }
      if (statusFilter !== 'All Statuses' && ord.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [patientOrders, departmentFilter, statusFilter]);

  const stats = useMemo(() => {
    const total = patientOrders.length;
    const completed = patientOrders.filter(
      (o) => o.status === 'RESULTED' || o.status === 'VERIFIED',
    ).length;
    const pending = patientOrders.filter(
      (o) =>
        o.status === 'ORDERED' ||
        o.status === 'SAMPLE_COLLECTED' ||
        o.status === 'IN_LAB',
    ).length;
    const abnormal = patientOrders.filter((o) =>
      o.results?.some((r) => r.isAbnormal),
    ).length;
    return { total, completed, pending, abnormal };
  }, [patientOrders]);

  const age = calculateAge(selectedPatient?.dateOfBirth);
  const latestOrder = patientOrders[0] ?? null;

  const renderStatusBadge = (status: string) => {
    if (status === 'VERIFIED') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
          Verified
        </span>
      );
    }
    if (status === 'RESULTED') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200/80">
          Resulted
        </span>
      );
    }
    if (status === 'IN_LAB' || status === 'SAMPLE_COLLECTED') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200/80">
          {status === 'IN_LAB' ? 'In Lab' : 'Collected'}
        </span>
      );
    }
    if (status === 'CANCELLED') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-500">
          Cancelled
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
        Ordered
      </span>
    );
  };

  return (
    <div className="min-h-screen w-full max-w-[1920px] mx-auto p-3 sm:p-5 lg:p-6 flex flex-col gap-4 bg-[#F4F7FB]">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
            <User className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
              Patient Clinical Lookup
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Review patient demographics, allergies, blood group, and complete laboratory history.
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
            onClick={() => {
              setModalSearchInput('');
              void loadPatients();
              setIsSearchModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-blue-500/25 transition cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Browse Patient Directory</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            onClick={() => void loadPatients()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleSearch()}
            placeholder="Search patient by name, PID, or phone number..."
            className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm bg-slate-50/70 border border-slate-200/80 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
          />
        </div>

        <button
          onClick={() => void handleSearch()}
          disabled={isLoadingPatients}
          className="px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-blue-500/20 transition shrink-0 flex items-center gap-2 cursor-pointer"
        >
          {isLoadingPatients && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>Search</span>
        </button>

        <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap sm:flex-nowrap">
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50/70 border border-slate-200/80 rounded-xl focus:outline-none cursor-pointer"
          >
            <option value="All Departments">All Categories</option>
            <option value="Hematology">Hematology</option>
            <option value="Biochemistry">Biochemistry</option>
            <option value="Microbiology">Microbiology</option>
            <option value="Immunology">Immunology</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50/70 border border-slate-200/80 rounded-xl focus:outline-none cursor-pointer"
          >
            <option value="All Statuses">All Statuses</option>
            <option value="ORDERED">Ordered</option>
            <option value="SAMPLE_COLLECTED">Sample Collected</option>
            <option value="IN_LAB">In Lab</option>
            <option value="RESULTED">Resulted</option>
            <option value="VERIFIED">Verified</option>
          </select>
        </div>
      </div>

      {/* Main Content */}
      {isLoadingPatients && !selectedPatient ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center text-slate-400 text-sm">
          <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600 mb-2" />
          Loading patient directory...
        </div>
      ) : !selectedPatient ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center text-slate-400 text-sm space-y-2">
          <Users className="w-8 h-8 mx-auto text-slate-300" />
          <div className="font-bold text-slate-700">No patient selected</div>
          <p className="text-xs">Search for a patient or open the directory to inspect lab history.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column */}
          <div className="lg:col-span-3 space-y-4">
            {/* Identity Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5">
              <div className="flex items-start gap-4">
                <img
                  src={`https://ui-avatars.com/api/?name=${encodeURIComponent(selectedPatient.fullName)}&background=dbeafe&color=1e40af&bold=true`}
                  alt={selectedPatient.fullName}
                  className="w-16 h-16 rounded-full object-cover ring-3 ring-blue-500/20 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-extrabold text-slate-800 leading-snug truncate">
                    {selectedPatient.fullName}
                  </h3>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-xs font-mono font-bold text-slate-500">
                      {selectedPatient.pid}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-200">
                      {selectedPatient.status || 'ACTIVE'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3.5 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                <div className="flex items-center gap-2.5">
                  <User className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <span className="font-medium">
                    {formatGender(selectedPatient.gender)}
                    {age !== null ? ` • ${age} years` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <span className="font-medium">
                    {selectedPatient.dateOfBirth
                      ? new Date(selectedPatient.dateOfBirth).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })
                      : 'DOB not recorded'}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Phone className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <span className="font-medium">{selectedPatient.phoneNumber || 'No phone on file'}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <span className="font-medium">
                    {[selectedPatient.address, selectedPatient.city].filter(Boolean).join(', ') ||
                      'No address on file'}
                  </span>
                </div>
              </div>
            </div>

            {/* Latest Requisition Context */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5">
              <div className="flex items-center gap-2 pb-3.5 border-b border-slate-100 text-slate-800 font-bold text-xs sm:text-sm">
                <Building2 className="w-4 h-4 text-blue-600" />
                <span>Latest Lab Requisition</span>
              </div>

              {latestOrder ? (
                <div className="pt-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-slate-400 font-medium">Order #</span>
                    <span className="font-mono font-bold text-slate-800">{latestOrder.orderNumber}</span>
                  </div>
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-slate-400 font-medium">Category</span>
                    <span className="font-semibold text-slate-700">{getOrderDepartment(latestOrder)}</span>
                  </div>
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-slate-400 font-medium">Requested</span>
                    <span className="font-semibold text-slate-700">{formatLabDateTime(latestOrder.orderedAt)}</span>
                  </div>
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-slate-400 font-medium">Ordering Doctor</span>
                    <span className="font-semibold text-slate-800">
                      {latestOrder.orderingDoctorName || 'Attending'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="pt-3.5 text-xs text-slate-400">
                  No lab orders recorded for this patient yet.
                </div>
              )}
            </div>

            {/* Clinical Safety Details */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5">
              <div className="flex items-center gap-2 pb-3.5 border-b border-slate-100 text-slate-800 font-bold text-xs sm:text-sm">
                <Users className="w-4 h-4 text-blue-600" />
                <span>Clinical Details</span>
              </div>

              <div className="pt-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-0.5">
                  <span className="text-slate-400 font-medium">Blood Group</span>
                  <span className="font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                    {selectedPatient.bloodType || 'Unknown'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-0.5 gap-2">
                  <span className="text-slate-400 font-medium shrink-0">Allergies</span>
                  <span className="font-semibold text-slate-700 text-right">
                    {selectedPatient.allergies || 'NKDA'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-0.5 gap-2">
                  <span className="text-slate-400 font-medium shrink-0">Emergency Contact</span>
                  <span className="font-semibold text-slate-700 text-right">
                    {selectedPatient.emergencyContactName
                      ? `${selectedPatient.emergencyContactName}${selectedPatient.emergencyContactRel ? ` (${selectedPatient.emergencyContactRel})` : ''}`
                      : 'Not recorded'}
                  </span>
                </div>
                {selectedPatient.emergencyContactPhone && (
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-slate-400 font-medium">Emergency Phone</span>
                    <span className="font-semibold text-slate-700">
                      {selectedPatient.emergencyContactPhone}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Center Column */}
          <div className="lg:col-span-6 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 xl:gap-3">
              <div className="bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                  Total Orders
                </div>
                <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                  {stats.total}
                </div>
              </div>
              <div className="bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                  Completed
                </div>
                <div className="text-xl sm:text-2xl font-black text-emerald-600 mt-1">
                  {stats.completed}
                </div>
              </div>
              <div className="bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                  In Progress
                </div>
                <div className="text-xl sm:text-2xl font-black text-amber-500 mt-1">
                  {stats.pending}
                </div>
              </div>
              <div className="bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                  Abnormal
                </div>
                <div className="text-xl sm:text-2xl font-black text-rose-500 mt-1">
                  {stats.abnormal}
                </div>
              </div>
            </div>

            {/* Ordered Tests Table */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-xs sm:text-sm font-bold text-slate-800">
                  Laboratory History for {selectedPatient.fullName}
                </h2>
                <button
                  onClick={() => void loadPatientOrders(selectedPatient.id)}
                  className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingOrders ? 'animate-spin' : ''}`} />
                  <span>{filteredOrders.length} orders</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-bold text-slate-500">
                      <th className="py-3 px-3.5">Order #</th>
                      <th className="py-3 px-3">Test(s)</th>
                      <th className="py-3 px-3">Specimen</th>
                      <th className="py-3 px-3">Ordered Date</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {isLoadingOrders ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          <Loader2 className="w-5 h-5 animate-spin mx-auto text-blue-600 mb-1" />
                          Loading patient orders...
                        </td>
                      </tr>
                    ) : filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          No laboratory orders found for this patient.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-3.5 font-mono font-bold text-blue-600 whitespace-nowrap">
                            {ord.orderNumber}
                          </td>
                          <td className="py-3 px-3 font-bold text-slate-800 max-w-[180px] truncate">
                            {getOrderPrimaryTest(ord)}
                          </td>
                          <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                            {ord.samples?.[0]?.sampleType || 'Blood'}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap text-slate-500">
                            {formatLabDateTime(ord.orderedAt)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {renderStatusBadge(ord.status)}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => setReportOrder(ord)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-blue-600 bg-blue-50/80 hover:bg-blue-100 border border-blue-200/60 transition cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Report</span>
                              </button>
                              <Link
                                href={`/lab/tests?orderId=${encodeURIComponent(ord.id)}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition"
                              >
                                Process
                              </Link>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-3 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5">
              <div className="flex items-center gap-2 pb-3.5 border-b border-slate-100 text-slate-800 font-bold text-xs sm:text-sm">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <span>Quick Actions</span>
              </div>

              <div className="pt-3.5 grid grid-cols-2 gap-2.5">
                <Link
                  href="/lab/tests"
                  className="flex flex-col items-center justify-center p-3 rounded-xl border border-slate-200/90 hover:border-blue-300 hover:bg-blue-50/50 transition group text-center"
                >
                  <ClipboardList className="w-5 h-5 text-blue-600 mb-1.5" />
                  <span className="text-[10px] font-bold text-slate-700">Lab Queue</span>
                </Link>

                <Link
                  href="/lab/results"
                  className="flex flex-col items-center justify-center p-3 rounded-xl border border-slate-200/90 hover:border-blue-300 hover:bg-blue-50/50 transition group text-center"
                >
                  <FlaskConical className="w-5 h-5 text-blue-600 mb-1.5" />
                  <span className="text-[10px] font-bold text-slate-700">Enter Result</span>
                </Link>

                <Link
                  href="/lab/samples"
                  className="flex flex-col items-center justify-center p-3 rounded-xl border border-slate-200/90 hover:border-blue-300 hover:bg-blue-50/50 transition group text-center"
                >
                  <TestTube2 className="w-5 h-5 text-blue-600 mb-1.5" />
                  <span className="text-[10px] font-bold text-slate-700">Samples</span>
                </Link>

                <button
                  onClick={() => latestOrder && setReportOrder(latestOrder)}
                  disabled={!latestOrder}
                  className="flex flex-col items-center justify-center p-3 rounded-xl border border-slate-200/90 hover:border-blue-300 hover:bg-blue-50/50 transition group text-center cursor-pointer disabled:opacity-40"
                >
                  <Printer className="w-5 h-5 text-blue-600 mb-1.5" />
                  <span className="text-[10px] font-bold text-slate-700">Latest Report</span>
                </button>
              </div>
            </div>

            {/* Recent Results Summary */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5">
              <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
                <div className="flex items-center gap-2 text-slate-800 font-bold text-xs sm:text-sm">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span>Recent Findings</span>
                </div>
                <Link href="/lab/results" className="text-[11px] font-semibold text-blue-600 hover:underline">
                  All Results
                </Link>
              </div>

              <div className="pt-3.5 space-y-3">
                {patientOrders.flatMap((o) => o.results ?? []).length === 0 ? (
                  <div className="text-xs text-slate-400 py-4 text-center">
                    No findings recorded yet for this patient.
                  </div>
                ) : (
                  patientOrders
                    .flatMap((o) => o.results ?? [])
                    .slice(0, 5)
                    .map((res) => (
                      <div key={res.id} className="flex items-start gap-2.5 text-xs">
                        {res.isAbnormal ? (
                          <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-800 truncate">{res.testName}</div>
                          <div className="text-[11px] font-mono font-semibold text-slate-600">
                            {res.value} {res.unit || ''} • {res.verifiedAt ? 'Verified' : 'Unverified'}
                          </div>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <LabReportModal
        isOpen={Boolean(reportOrder)}
        onClose={() => setReportOrder(null)}
        order={reportOrder}
      />

      {/* Patient Directory Modal */}
      {isSearchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
              <div className="flex items-center gap-2">
                <Search className="w-5 h-5 text-blue-600" />
                <h3 className="font-extrabold text-slate-800 text-sm">Patient Directory Search</h3>
              </div>
              <button
                onClick={() => setIsSearchModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Type patient name, phone, or PID..."
                  value={modalSearchInput}
                  onChange={(e) => {
                    setModalSearchInput(e.target.value);
                    void loadPatients(e.target.value);
                  }}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                />
              </div>
            </div>

            <div className="p-4 space-y-2 overflow-y-auto flex-1">
              {isLoadingPatients ? (
                <div className="py-8 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  <span>Searching patient registry...</span>
                </div>
              ) : patients.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  No patients found in clinic directory.
                </div>
              ) : (
                patients.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => handleSelectPatient(p)}
                    className="flex items-center justify-between p-3 rounded-2xl border border-slate-200/80 hover:border-blue-400 hover:bg-blue-50/60 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-xs">
                        {p.firstName[0]}
                        {p.lastName[0]}
                      </div>
                      <div>
                        <div className="font-bold text-slate-800 text-xs">{p.fullName}</div>
                        <div className="text-[11px] text-slate-400">
                          {p.pid} • {formatGender(p.gender)} • {p.phoneNumber || 'No phone'}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-blue-600 hover:underline">Select</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 animate-in slide-in-from-bottom-3 duration-200 ${
            toast.type === 'error' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
          }`}
        >
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
