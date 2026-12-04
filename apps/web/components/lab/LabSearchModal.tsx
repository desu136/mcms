'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X, FlaskConical, ArrowRight, Loader2 } from 'lucide-react';
import { useAuth } from '../../lib/auth/auth-context';
import { fetchLabOrders } from '../../lib/api/clinical';
import type { LabOrderDTO } from '@mcms/contracts';

interface LabSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectOrder?: (order: LabOrderDTO) => void;
}

export default function LabSearchModal({
  isOpen,
  onClose,
  onSelectOrder,
}: LabSearchModalProps) {
  const router = useRouter();
  const { accessToken } = useAuth();
  const [query, setQuery] = useState('');
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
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
    setIsLoading(true);
    fetchLabOrders(accessToken)
      .then((data) => {
        if (active) setOrders(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, accessToken]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders.slice(0, 10);
    return orders.filter((o) => {
      const testNames = [
        ...(o.requestedTests?.map((t) => t.testName) ?? []),
        ...(o.results?.map((r) => r.testName) ?? []),
      ]
        .join(' ')
        .toLowerCase();
      const sampleIds = (o.samples?.map((s) => s.sampleId) ?? []).join(' ').toLowerCase();
      return (
        o.patientName.toLowerCase().includes(q) ||
        o.patientPid.toLowerCase().includes(q) ||
        o.orderNumber.toLowerCase().includes(q) ||
        testNames.includes(q) ||
        sampleIds.includes(q)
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
            placeholder="Search test orders, patient name, PID, or sample barcode..."
            className="flex-1 px-3 py-1.5 text-sm font-medium text-slate-800 placeholder-slate-400 bg-transparent focus:outline-none"
            autoFocus
          />
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 divide-y divide-slate-100">
          {isLoading ? (
            <div className="py-12 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>Loading laboratory orders...</span>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm">
              No matching orders or samples found
            </div>
          ) : (
            filteredOrders.map((ord) => {
              const primaryTest =
                ord.requestedTests?.[0]?.testName ||
                ord.results?.[0]?.testName ||
                ord.samples?.[0]?.sampleType ||
                'Laboratory Requisition';
              const sampleId = ord.samples?.[0]?.sampleId || ord.orderNumber;

              return (
                <div
                  key={ord.id}
                  onClick={() => {
                    if (onSelectOrder) {
                      onSelectOrder(ord);
                    } else {
                      router.push(`/lab/tests?orderId=${encodeURIComponent(ord.id)}`);
                    }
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
                        <span className="font-semibold text-slate-700">{primaryTest}</span>
                        <span>•</span>
                        <span>{ord.priority}</span>
                        <span>•</span>
                        <span className="font-mono">{sampleId}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        ord.status === 'VERIFIED'
                          ? 'bg-emerald-50 text-emerald-600'
                          : ord.status === 'RESULTED'
                          ? 'bg-purple-50 text-purple-600'
                          : ord.status === 'IN_LAB' || ord.status === 'SAMPLE_COLLECTED'
                          ? 'bg-blue-50 text-blue-600'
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
