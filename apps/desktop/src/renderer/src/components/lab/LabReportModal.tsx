import React from 'react';
import { X, Printer, FlaskConical, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { LabOrderDTO } from '@mcms/contracts';
import { calculateAge, formatGender, formatLabDateTime, formatShortDate } from './labHelpers';

export interface LabReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: LabOrderDTO | null;
  clinicName?: string | undefined;
  clinicCode?: string | undefined;
}

export function LabReportModal({
  isOpen,
  onClose,
  order,
  clinicName = 'MCMS Modern Clinic Management System',
  clinicCode,
}: LabReportModalProps) {
  if (!isOpen || !order) return null;

  const age = calculateAge(order.patientDateOfBirth);
  const genderLabel = formatGender(order.patientGender);
  const verifiedCount = order.results.filter((r) => Boolean(r.verifiedAt)).length;
  const isFullyVerified =
    order.status === 'VERIFIED' ||
    (order.results.length > 0 && verifiedCount === order.results.length);
  const hasAbnormal = order.results.some((r) => r.isAbnormal);
  const verifiers = Array.from(
    new Set(order.results.map((r) => r.verifiedByName).filter((x): x is string => Boolean(x))),
  );
  const performers = Array.from(
    new Set(order.results.map((r) => r.performedByName).filter((x): x is string => Boolean(x))),
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto print:bg-white print:p-0">
      <div className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-6 print:shadow-none print:border-none print:my-0">
        {/* Modal Header (hidden in print) */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Official Laboratory Report</h2>
              <p className="text-[11px] text-slate-500 font-medium">
                {order.orderNumber} • {order.patientName} ({order.patientPid})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print Report
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-6 sm:p-8 space-y-6 text-slate-800 max-h-[80vh] overflow-y-auto print:max-h-none print:overflow-visible">
          {/* Clinic Letterhead */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b-2 border-slate-900/10">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-black tracking-tight text-slate-900">{clinicName}</span>
                {clinicCode && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                    {clinicCode}
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-blue-600 mt-0.5 uppercase tracking-wider">
                Clinical Pathology & Diagnostic Laboratory
              </p>
            </div>

            <div className="sm:text-right space-y-1">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Requisition Number</div>
              <div className="text-base font-black font-mono text-slate-900">{order.orderNumber}</div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-slate-50 border-slate-200 text-slate-700">
                {isFullyVerified ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">VERIFIED REPORT</span>
                  </>
                ) : (
                  <span className="text-amber-700">STATUS: {order.status}</span>
                )}
              </div>
            </div>
          </div>

          {/* Patient & Order Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/80 rounded-2xl p-4 border border-slate-200/80 text-xs">
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Patient Details</div>
              <div className="text-sm font-extrabold text-slate-900">{order.patientName}</div>
              <div className="text-slate-600 font-semibold">
                PID: <span className="font-mono text-slate-900">{order.patientPid}</span>
                {age !== null ? ` • ${age} yrs` : ''} • {genderLabel}
              </div>
              <div className="text-slate-500">
                Blood Group: <span className="font-bold text-slate-800">{order.patientBloodType || 'Not recorded'}</span>
                {order.patientPhone ? ` • Tel: ${order.patientPhone}` : ''}
              </div>
              {order.patientAllergies && (
                <div className="text-rose-600 font-semibold">Allergies: {order.patientAllergies}</div>
              )}
            </div>

            <div className="space-y-1.5 sm:text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Order & Specimen</div>
              <div className="text-slate-700 font-semibold">
                Requesting Physician:{' '}
                <span className="font-bold text-slate-900">{order.orderingDoctorName || 'Attending Physician'}</span>
              </div>
              <div className="text-slate-500">Ordered: {formatLabDateTime(order.orderedAt)}</div>
              <div className="text-slate-500">
                Priority: <span className="font-bold text-slate-800">{order.priority}</span>
              </div>
              {order.samples[0] && (
                <div className="text-slate-500">
                  Sample: <span className="font-mono font-semibold text-slate-800">{order.samples[0].sampleId}</span> (
                  {order.samples[0].sampleType})
                </div>
              )}
            </div>
          </div>

          {/* Clinical Notes */}
          {order.clinicalNotes && (
            <div className="px-4 py-3 rounded-xl bg-blue-50/50 border border-blue-100 text-xs text-slate-700">
              <span className="font-bold text-blue-900 uppercase tracking-wider text-[10px] mr-2">Clinical Indication:</span>
              {order.clinicalNotes}
            </div>
          )}

          {/* Requested Panels Summary if no results yet or mixed */}
          {order.requestedTests && order.requestedTests.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Requested Panels</div>
              <div className="flex flex-wrap gap-1.5">
                {order.requestedTests.map((t, idx) => (
                  <span
                    key={`${t.testName}-${idx}`}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold border border-slate-200"
                  >
                    {t.testName}
                    {t.testCategory ? ` (${t.testCategory})` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Results Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Diagnostic Laboratory Findings
              </h3>
              {hasAbnormal && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                  <AlertTriangle className="w-3 h-3" /> Abnormal Values Flagged
                </span>
              )}
            </div>

            {order.results.length === 0 ? (
              <div className="p-6 text-center rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
                No laboratory result parameters have been recorded for this requisition yet.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3.5">Test Parameter</th>
                      <th className="py-2.5 px-3.5">Result</th>
                      <th className="py-2.5 px-3.5">Reference Range</th>
                      <th className="py-2.5 px-3.5">Flag</th>
                      <th className="py-2.5 px-3.5">Verification</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {order.results.map((r) => (
                      <tr key={r.id} className={r.isAbnormal ? 'bg-rose-50/40' : ''}>
                        <td className="py-3 px-3.5">
                          <div className="font-bold text-slate-900">{r.testName}</div>
                          {r.testCategory && <div className="text-[10px] text-slate-500">{r.testCategory}</div>}
                          {r.notes && <div className="text-[10px] text-slate-600 mt-0.5 italic">Note: {r.notes}</div>}
                        </td>
                        <td className="py-3 px-3.5 font-extrabold font-mono text-slate-900">
                          {r.value} {r.unit || ''}
                        </td>
                        <td className="py-3 px-3.5 text-slate-600">{r.referenceRange || 'Not specified'}</td>
                        <td className="py-3 px-3.5">
                          {r.isAbnormal ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold text-[10px]">
                              ABNORMAL
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                              NORMAL
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 text-[11px] text-slate-600">
                          {r.verifiedAt ? (
                            <div>
                              <span className="font-bold text-emerald-700">Verified</span>
                              <div className="text-[10px] text-slate-500">
                                {r.verifiedByName || 'Lab Staff'} • {formatShortDate(r.verifiedAt)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-amber-600 font-semibold">Pending Review</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Footer / Sign-off */}
          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-[11px] text-slate-500">
            <div>
              <div>
                <span className="font-bold text-slate-700">Performed By:</span>{' '}
                {performers.length > 0 ? performers.join(', ') : 'Pending completion'}
              </div>
              <div className="mt-1">
                <span className="font-bold text-slate-700">Verified & Released By:</span>{' '}
                {verifiers.length > 0 ? verifiers.join(', ') : 'Awaiting verification'}
              </div>
            </div>
            <div className="sm:text-right">
              <div>Generated: {new Date().toLocaleString()}</div>
              <div className="text-[10px] text-slate-400 mt-1">
                Electronically authenticated via MCMS Laboratory Information Workstation
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default LabReportModal;

