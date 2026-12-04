'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  MessageSquare,
  Calendar,
  Search,
  Send,
  CheckCheck,
  User,
  FlaskConical,
  Loader2,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '../../../lib/auth/auth-context';
import { fetchLabOrders } from '@/lib/api/clinical';
import { fetchPatients } from '@/lib/api/patients';
import { formatLabDateTime, getOrderPrimaryTest } from '../../../components/lab/labHelpers';
import type { LabOrderDTO, PatientDTO } from '@mcms/contracts';

type FilterCategory = 'All' | 'Doctors' | 'Patients';

interface ChatMessage {
  id: string;
  sender: 'user' | 'other';
  senderName: string;
  text: string;
  time: string;
}

interface LiveConversation {
  id: string;
  name: string;
  role: 'Doctor' | 'Patient';
  subtitle: string;
  patientId?: string;
  orderId?: string;
  messages: ChatMessage[];
}

export default function LabMessagesPage() {
  const { user, accessToken } = useAuth();
  const [orders, setOrders] = useState<LabOrderDTO[]>([]);
  const [patients, setPatients] = useState<PatientDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [customMessages, setCustomMessages] = useState<Record<string, ChatMessage[]>>({});
  const [selectedConvId, setSelectedConvId] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<FilterCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [inputText, setInputText] = useState('');

  const todayDisplay = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const dayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });

  const loadDirectory = useCallback(async () => {
    if (!accessToken) return;
    setIsLoading(true);
    try {
      const [ordRes, patRes] = await Promise.allSettled([
        fetchLabOrders(accessToken),
        fetchPatients(accessToken, { limit: 25 }),
      ]);
      if (ordRes.status === 'fulfilled') setOrders(ordRes.value);
      if (patRes.status === 'fulfilled') setPatients(patRes.value.data);
    } finally {
      setIsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const conversations: LiveConversation[] = useMemo(() => {
    const list: LiveConversation[] = [];
    const seenDocIds = new Set<string>();
    const seenPatIds = new Set<string>();

    // Ordering physicians from active lab orders
    orders.forEach((o) => {
      if (!seenDocIds.has(o.orderingDoctorId)) {
        seenDocIds.add(o.orderingDoctorId);
        const docName = o.orderingDoctorName || 'Attending Physician';
        const baseMsg: ChatMessage = {
          id: `init-doc-${o.id}`,
          sender: 'other',
          senderName: docName,
          text: `Lab Order ${o.orderNumber} (${getOrderPrimaryTest(o)}) submitted for ${o.patientName} [${o.status}].`,
          time: formatLabDateTime(o.orderedAt),
        };
        const threadKey = `doc-${o.orderingDoctorId}`;
        list.push({
          id: threadKey,
          name: docName,
          role: 'Doctor',
          subtitle: `Ordering MD • ${o.orderNumber}`,
          orderId: o.id,
          patientId: o.patientId,
          messages: [baseMsg, ...(customMessages[threadKey] ?? [])],
        });
      }

      if (!seenPatIds.has(o.patientId)) {
        seenPatIds.add(o.patientId);
        const threadKey = `pat-${o.patientId}`;
        const baseMsg: ChatMessage = {
          id: `init-pat-${o.id}`,
          sender: 'other',
          senderName: o.patientName,
          text: `Requisition ${o.orderNumber} • Specimen status: ${o.status}`,
          time: formatLabDateTime(o.orderedAt),
        };
        list.push({
          id: threadKey,
          name: o.patientName,
          role: 'Patient',
          subtitle: `${o.patientPid} • ${o.orderNumber}`,
          patientId: o.patientId,
          orderId: o.id,
          messages: [baseMsg, ...(customMessages[threadKey] ?? [])],
        });
      }
    });

    // Additional patients from directory
    patients.forEach((p) => {
      if (!seenPatIds.has(p.id)) {
        seenPatIds.add(p.id);
        const threadKey = `pat-${p.id}`;
        list.push({
          id: threadKey,
          name: p.fullName,
          role: 'Patient',
          subtitle: `${p.pid} • ${p.phoneNumber || 'Registered Patient'}`,
          patientId: p.id,
          messages: [...(customMessages[threadKey] ?? [])],
        });
      }
    });

    return list;
  }, [orders, patients, customMessages]);

  useEffect(() => {
    if (conversations.length > 0 && (!selectedConvId || !conversations.some((c) => c.id === selectedConvId))) {
      setSelectedConvId(conversations[0]!.id);
    }
  }, [conversations, selectedConvId]);

  const filteredConversations = useMemo(() => {
    return conversations.filter((c) => {
      if (activeCategory === 'Doctors' && c.role !== 'Doctor') return false;
      if (activeCategory === 'Patients' && c.role !== 'Patient') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.subtitle.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [conversations, activeCategory, searchQuery]);

  const activeConversation =
    conversations.find((c) => c.id === selectedConvId) ?? filteredConversations[0] ?? null;

  const handleSendMessage = () => {
    if (!inputText.trim() || !activeConversation) return;
    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: 'user',
      senderName: user?.displayName || 'Lab Technician',
      text: inputText.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setCustomMessages((prev) => ({
      ...prev,
      [activeConversation.id]: [...(prev[activeConversation.id] ?? []), newMsg],
    }));
    setInputText('');
  };

  return (
    <div className="min-h-screen w-full max-w-[1920px] mx-auto p-3 sm:p-5 lg:p-6 flex flex-col gap-4 bg-[#F4F7FB]">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
            <MessageSquare className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
              Clinical Coordination Messages
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Coordinate specimen status and critical findings with ordering physicians and care teams.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 shadow-2xs self-start md:self-auto">
          <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
          <div className="text-left">
            <div className="text-xs font-bold text-slate-800 leading-none">{todayDisplay}</div>
            <div className="text-[10px] text-slate-400 font-medium mt-0.5 leading-none">{dayName}</div>
          </div>
        </div>
      </div>

      {/* Main Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-[540px]">
        {/* Left Directory */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col overflow-hidden">
          <div className="p-3.5 border-b border-slate-100 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search doctors or patients..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              {(['All', 'Doctors', 'Patients'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer ${
                    activeCategory === cat
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {isLoading ? (
              <div className="py-12 text-center text-xs text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin mx-auto text-blue-600 mb-2" />
                Loading staff &amp; patient contacts...
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 px-4">
                No clinical contacts available yet. Contacts populate automatically from active lab orders and patients.
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = activeConversation?.id === conv.id;
                const last = conv.messages[conv.messages.length - 1];
                return (
                  <div
                    key={conv.id}
                    onClick={() => setSelectedConvId(conv.id)}
                    className={`p-3.5 cursor-pointer transition flex items-start gap-3 ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 font-bold text-xs ${
                        conv.role === 'Doctor'
                          ? 'bg-indigo-100 text-indigo-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {conv.role === 'Doctor' ? (
                        <Stethoscope className="w-4 h-4" />
                      ) : (
                        <User className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-800 text-xs truncate">
                          {conv.name}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          {conv.role}
                        </span>
                      </div>
                      <div className="text-[11px] text-blue-600 font-medium truncate">
                        {conv.subtitle}
                      </div>
                      {last && (
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {last.text}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Conversation Thread */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col overflow-hidden">
          {!activeConversation ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-slate-400 text-xs">
              <MessageSquare className="w-8 h-8 text-slate-300 mb-2" />
              Select a doctor or patient contact to view coordination notes.
            </div>
          ) : (
            <>
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-extrabold text-slate-900 text-sm">
                    {activeConversation.name}
                  </h2>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {activeConversation.subtitle}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {activeConversation.orderId && (
                    <Link
                      href={`/lab/tests?orderId=${encodeURIComponent(activeConversation.orderId)}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold hover:bg-blue-100 transition"
                    >
                      <FlaskConical className="w-3.5 h-3.5" />
                      <span>Open Order</span>
                    </Link>
                  )}
                  {activeConversation.patientId && (
                    <Link
                      href={`/lab/patients?patientId=${encodeURIComponent(activeConversation.patientId)}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold hover:bg-slate-100 transition"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Patient Chart</span>
                    </Link>
                  )}
                </div>
              </div>

              <div className="flex-1 p-5 overflow-y-auto space-y-3 bg-slate-50/40">
                {activeConversation.messages.length === 0 ? (
                  <div className="text-center text-xs text-slate-400 py-10">
                    No coordination messages recorded for this contact in the current session.
                  </div>
                ) : (
                  activeConversation.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col max-w-md ${
                        m.sender === 'user' ? 'ml-auto items-end' : 'items-start'
                      }`}
                    >
                      <div className="text-[10px] text-slate-400 font-semibold mb-1">
                        {m.senderName} • {m.time}
                      </div>
                      <div
                        className={`px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-2xs ${
                          m.sender === 'user'
                            ? 'bg-blue-600 text-white'
                            : 'bg-white border border-slate-200 text-slate-800'
                        }`}
                      >
                        {m.text}
                      </div>
                      {m.sender === 'user' && (
                        <CheckCheck className="w-3.5 h-3.5 text-blue-500 mt-0.5" />
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="p-3.5 border-t border-slate-100 flex items-center gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                  placeholder="Write a coordination note or critical value callback..."
                  className="flex-1 px-3.5 py-2.5 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <button
                  onClick={handleSendMessage}
                  disabled={!inputText.trim()}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
