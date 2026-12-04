import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  MessageSquare,
  Search,
  Send,
  RefreshCw,
  Loader2,
  AlertCircle,
  FlaskConical,
  User,
  ArrowRight,
  Stethoscope,
} from 'lucide-react';
import type { LabOrderDTO, PatientDTO } from '@mcms/contracts';
import { useAuth } from '../../auth/AuthContext';
import { fetchLabOrders } from '../../api/clinical';
import { fetchPatients } from '../../api/patients';
import {
  getInitials,
  getOrderPrimaryTest,
  formatLabDateTime,
  getErrorMessage,
} from '../../components/lab/labHelpers';

export interface MessagesPageProps {
  onNavigateTab?: (tab: string, opts?: { orderId?: string; patientId?: string }) => void;
}

interface ThreadItem {
  id: string;
  title: string;
  subtitle: string;
  roleTag: 'Physician' | 'Patient';
  order?: LabOrderDTO;
  patient?: PatientDTO;
}

interface LocalNote {
  id: string;
  author: string;
  text: string;
  timestamp: string;
}

const NOTES_STORAGE_KEY = 'mcms_desktop_lab_thread_notes';

export function MessagesPage({ onNavigateTab }: MessagesPageProps) {
  const { accessToken, user } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [patients, setPatients] = useState<PatientDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filterRole, setFilterRole] = useState<'All' | 'Physician' | 'Patient'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState('');

  const [notesByThread, setNotesByThread] = useState<Record<string, LocalNote[]>>(() => {
    try {
      const raw = localStorage.getItem(NOTES_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as Record<string, LocalNote[]>;
    } catch {
      // ignore
    }
    return {};
  });

  useEffect(() => {
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notesByThread));
  }, [notesByThread]);

  const loadContext = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const [ordRes, patRes] = await Promise.all([
        fetchLabOrders(accessToken),
        fetchPatients(accessToken, { limit: 100 }),
      ]);
      setOrders(Array.isArray(ordRes) ? ordRes : []);
      setPatients(Array.isArray(patRes?.data) ? patRes.data : []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load clinical contacts and orders.'));
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const threads = useMemo<ThreadItem[]>(() => {
    const items: ThreadItem[] = [];
    const seenDoc = new Set<string>();

    for (const o of orders) {
      const docKey = `${o.orderingDoctorId || o.orderingDoctorName || o.id}`;
      if (!seenDoc.has(docKey)) {
        seenDoc.add(docKey);
        items.push({
          id: `doc-${docKey}`,
          title: o.orderingDoctorName || 'Requesting Physician',
          subtitle: `${o.orderNumber} • ${o.patientName} (${getOrderPrimaryTest(o)})`,
          roleTag: 'Physician',
          order: o,
        });
      }
    }

    for (const p of patients) {
      const fullName = p.fullName || `${p.firstName} ${p.lastName}`.trim();
      const relatedOrder = orders.find((o) => o.patientId === p.id || o.patientPid === p.pid);
      items.push({
        id: `pat-${p.id}`,
        title: fullName,
        subtitle: `${p.pid}${p.phoneNumber ? ` • ${p.phoneNumber}` : ''}`,
        roleTag: 'Patient',
        patient: p,
        ...(relatedOrder ? { order: relatedOrder } : {}),
      });
    }

    return items;
  }, [orders, patients]);

  const filteredThreads = useMemo(() => {
    return threads.filter((t) => {
      if (filterRole !== 'All' && t.roleTag !== filterRole) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return t.title.toLowerCase().includes(q) || t.subtitle.toLowerCase().includes(q);
      }
      return true;
    });
  }, [threads, filterRole, searchQuery]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) || filteredThreads[0] || null,
    [threads, selectedThreadId, filteredThreads],
  );

  const threadNotes = activeThread ? notesByThread[activeThread.id] || [] : [];

  const handleSendNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !noteInput.trim()) return;
    const entry: LocalNote = {
      id: `note-${Date.now()}`,
      author: user?.displayName || user?.email || 'Lab Technician',
      text: noteInput.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setNotesByThread((prev) => ({
      ...prev,
      [activeThread.id]: [...(prev[activeThread.id] || []), entry],
    }));
    setNoteInput('');
  };

  return (
    <div className="min-h-full w-full max-w-[1920px] mx-auto p-3 sm:p-5 lg:p-6 flex flex-col gap-4 bg-[#F4F7FB]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-cyan-500 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
            <MessageSquare className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
              Clinical Communication & Shift Notes
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Live ordering physicians and patients from clinic requisitions with persistent bench handover notes.
            </p>
          </div>
        </div>

        <button
          onClick={() => void loadContext()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-2xs transition cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Contacts
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
          <button onClick={() => void loadContext()} className="underline font-bold cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Split Panel */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[520px]">
        {/* Left: Contacts List */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col overflow-hidden">
          <div className="p-3.5 border-b border-slate-100 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search doctors, patients, order #..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(['All', 'Physician', 'Patient'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setFilterRole(r)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    filterRole === r ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {r === 'All' ? 'All' : `${r}s`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[540px]">
            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                Loading active threads...
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">No active physicians or patients found.</div>
            ) : (
              filteredThreads.map((t) => {
                const isSelected = activeThread?.id === t.id;
                const count = (notesByThread[t.id] || []).length;
                return (
                  <button
                    key={t.id}
                    onClick={() => setSelectedThreadId(t.id)}
                    className={`w-full text-left p-3.5 flex items-center gap-3 transition cursor-pointer ${
                      isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                        t.roleTag === 'Physician' ? 'bg-blue-100 text-blue-700' : 'bg-cyan-100 text-cyan-700'
                      }`}
                    >
                      {getInitials(t.title)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 truncate">{t.title}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {t.roleTag}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">{t.subtitle}</div>
                    </div>
                    {count > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Thread & Clinical Context */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col overflow-hidden">
          {!activeThread ? (
            <div className="flex-1 flex items-center justify-center p-12 text-xs text-slate-400">
              Select an ordering physician or patient on the left to log coordination notes.
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    {activeThread.roleTag === 'Physician' ? (
                      <Stethoscope className="w-5 h-5" />
                    ) : (
                      <User className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">{activeThread.title}</div>
                    <div className="text-[11px] text-slate-500">{activeThread.subtitle}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {activeThread.order && (
                    <button
                      onClick={() => onNavigateTab?.('tests', { orderId: activeThread.order!.id })}
                      className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <FlaskConical className="w-3.5 h-3.5" /> Open Order <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                  {(activeThread.patient?.id || activeThread.order?.patientId) && (
                    <button
                      onClick={() => {
                        const pid = activeThread.patient?.id || activeThread.order?.patientId;
                        if (pid) onNavigateTab?.('patients', { patientId: pid });
                      }}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Patient Chart
                    </button>
                  )}
                </div>
              </div>

              {/* Clinical Order Context Strip */}
              {activeThread.order && (
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-[11px] text-slate-600 flex flex-wrap items-center gap-3">
                  <span>
                    Requisition: <strong className="font-mono text-slate-900">{activeThread.order.orderNumber}</strong>
                  </span>
                  <span>
                    Status: <strong className="text-slate-900">{activeThread.order.status}</strong>
                  </span>
                  <span>Ordered: {formatLabDateTime(activeThread.order.orderedAt)}</span>
                  {activeThread.order.clinicalNotes && (
                    <span className="text-blue-700 font-semibold">Note: {activeThread.order.clinicalNotes}</span>
                  )}
                </div>
              )}

              {/* Notes Body */}
              <div className="flex-1 p-4 space-y-3 overflow-y-auto bg-slate-50/40 min-h-[320px]">
                {threadNotes.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    No bench communication or shift handover notes logged for {activeThread.title} yet.
                  </div>
                ) : (
                  threadNotes.map((n) => (
                    <div key={n.id} className="max-w-lg ml-auto bg-blue-600 text-white rounded-2xl rounded-br-xs p-3 text-xs shadow-xs">
                      <div className="flex items-center justify-between gap-4 text-[10px] text-blue-100 font-semibold mb-1">
                        <span>{n.author}</span>
                        <span>{n.timestamp}</span>
                      </div>
                      <div>{n.text}</div>
                    </div>
                  ))
                )}
              </div>

              {/* Composer */}
              <form onSubmit={handleSendNote} className="p-3.5 border-t border-slate-100 flex items-center gap-2 bg-white">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder={`Log shift or callback note regarding ${activeThread.title}...`}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={!noteInput.trim()}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> Save Note
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default MessagesPage;
