import React, { useState, useEffect, useMemo } from 'react';
import { Search, X, FlaskConical, ArrowRight, Loader2, AlertCircle } from 'lucide-react';
import type { LabOrderDTO } from '@mcms/contracts';
import { useAuth } from '../../auth/AuthContext';
import { fetchLabOrders } from '../../api/clinical';
import { getOrderPrimaryTest, getOrderDepartment, getErrorMessage } from './labHelpers';

export interface LabSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectOrder?: (order: LabOrderDTO) => void;
  onNavigateTab?: (tab: string, opts?: { orderId?: string; patientId?: string }) => void;
}

export function LabSearchModal({
  isOpen,
  onClose,
  onSelectOrder,
  onNavigateTab,
}: LabSearchModalProps) {
  const { accessToken } = useAuth();
  const [query, setQuery] = useState('');
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
      } else if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !accessToken) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchLabOrders(accessToken)
      .then((res) => {
        if (!active) return;
        setOrders(Array.isArray(res) ? res : []);
      })
      .catch((err) => {
        if (!active) return;
        setError(getErrorMessage(err, 'Failed to load lab orders'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, accessToken]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders.slice(0, 15);
    return orders.filter((o) => {
      const primaryTest = getOrderPrimaryTest(o).toLowerCase();
      const dept = getOrderDepartment(o).toLowerCase();
      const sampleId = (o.samples[0]?.sampleId || '').toLowerCase();
      const allTests = (o.requestedTests || []).map((t) => t.testName.toLowerCase()).join(' ');
      return (
        o.patientName.toLowerCase().includes(q) ||
        o.patientPid.toLowerCase().includes(q) ||
        o.orderNumber.toLowerCase().includes(q) ||
        primaryTest.includes(q) ||
        allTests.includes(q) ||
        sampleId.includes(q) ||
        dept.includes(q)
      );
    });
  }, [orders, query]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4">
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden z-10 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center px-4 py-3.5 border-b border-slate-100">
          <Search className="w-5 h-5 text-slate-400 shrink-0 ml-1" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search test orders, patient name, PID, sample ID, department..."
            className="flex-1 px-3 py-1.5 text-sm font-medium text-slate-800 placeholder-slate-400 bg-transparent focus:outline-none"
            autoFocus
          />
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 divide-y divide-slate-100">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-slate-400 text-sm">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading live requisitions...
            </div>
          ) : error ? (
            <div className="py-10 px-4 flex items-center justify-center gap-2 text-rose-600 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm">
              No matching orders or samples found
            </div>
          ) : (
            filteredOrders.map((ord) => {
              const sampleId = ord.samples[0]?.sampleId || 'No specimen yet';
              const targetTab =
                ord.status === 'RESULTED' || ord.status === 'VERIFIED' || ord.status === 'COMPLETED'
                  ? 'results'
                  : ord.status === 'COLLECTED' || ord.status === 'PENDING'
                  ? 'samples'
                  : 'tests';

              return (
                <div
                  key={ord.id}
                  onClick={() => {
                    onSelectOrder?.(ord);
                    onNavigateTab?.(targetTab, { orderId: ord.id, patientId: ord.patientId });
                    onClose();
                  }}
                  className="flex items-center justify-between p-3 rounded-2xl hover:bg-blue-50/60 cursor-pointer transition group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-blue-100/70 text-blue-600 flex items-center justify-center shrink-0">
                      <FlaskConical className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800 truncate">
                          {ord.patientName}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {ord.patientPid}
                        </span>
                        <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                          {ord.orderNumber}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 truncate flex items-center gap-2 mt-0.5">
                        <span className="font-semibold text-slate-700">{getOrderPrimaryTest(ord)}</span>
                        <span>•</span>
                        <span>{getOrderDepartment(ord)}</span>
                        <span>•</span>
                        <span className="font-mono">{sampleId}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        ord.status === 'VERIFIED' || ord.status === 'COMPLETED'
                          ? 'bg-emerald-50 text-emerald-600'
                          : ord.status === 'IN_LAB' || ord.status === 'PROCESSING' || ord.status === 'IN_PROGRESS'
                          ? 'bg-blue-50 text-blue-600'
                          : ord.status === 'RESULTED'
                          ? 'bg-purple-50 text-purple-600'
                          : 'bg-amber-50 text-amber-600'
                      }`}
                    >
                      {ord.status}
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-blue-600 transition" />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default LabSearchModal;
