// Support Dashboard Client Component - Deep links (?ticket=), ALL/CLOSED filters, Priority, Reopen & safe polling
'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  MessageSquare,
  Search,
  Send,
  User,
  CheckCircle,
  XCircle,
  ChevronLeft,
  Loader2,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import { UserDetailsModal } from '@/presentation/components/features/admin/UserDetailsModal';

interface TicketUser {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
}

interface Message {
  id: string;
  content: string;
  isFromAdmin: boolean;
  createdAt: string;
  sender?: {
    id: string;
    name: string;
    avatar: string | null;
    role: string;
  } | null;
}

interface Ticket {
  id: string;
  subject: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'WAITING_CUSTOMER' | 'RESOLVED' | 'CLOSED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  createdAt: string;
  updatedAt: string;
  user: TicketUser;
  messages: Message[];
}

const STATUS_COLORS: Record<string, string> = {
  ALL: 'bg-gray-900 text-white',
  OPEN: 'bg-red-100 text-red-700',
  IN_PROGRESS: 'bg-blue-100 text-blue-700',
  WAITING_CUSTOMER: 'bg-yellow-100 text-yellow-700',
  RESOLVED: 'bg-green-100 text-green-700',
  CLOSED: 'bg-gray-200 text-gray-700',
};

const PRIORITY_COLORS: Record<string, string> = {
  LOW: 'bg-gray-100 text-gray-600',
  MEDIUM: 'bg-blue-100 text-blue-600',
  HIGH: 'bg-orange-100 text-orange-600',
  URGENT: 'bg-red-100 text-red-600',
};

const FILTER_STATUSES = [
  'ALL',
  'OPEN',
  'IN_PROGRESS',
  'WAITING_CUSTOMER',
  'RESOLVED',
  'CLOSED',
] as const;

interface SupportDashboardProps {
  userId?: string;
  userRole?: string;
}

export function SupportDashboard(_props: SupportDashboardProps) {
  void _props;
  const searchParams = useSearchParams();
  const deepLinkedTicketId = searchParams.get('ticket');

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isUserDetailsOpen, setIsUserDetailsOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchTickets = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const response = await fetch(`/api/admin/support?status=${encodeURIComponent(statusFilter)}`);
        const data = await response.json();
        if (response.ok) {
          setTickets(data.tickets || []);
        }
      } catch (error) {
        console.error('Fetch tickets error:', error);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [statusFilter]
  );

  const fetchTicketDetails = useCallback(async (ticketId: string) => {
    try {
      const response = await fetch(`/api/admin/support/${encodeURIComponent(ticketId)}`);
      const data = await response.json();
      if (response.ok && data.ticket) {
        setSelectedTicket(data.ticket);
      }
    } catch (error) {
      console.error('Fetch ticket error:', error);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`/api/admin/support?status=${encodeURIComponent(statusFilter)}`);
        const data = await response.json();
        if (!cancelled && response.ok) {
          setTickets(data.tickets || []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [statusFilter]);

  // Honor ?ticket=<id> deep links
  useEffect(() => {
    if (!deepLinkedTicketId) return;
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/admin/support/${encodeURIComponent(deepLinkedTicketId)}`);
      const data = await res.json();
      if (!cancelled && res.ok && data.ticket) {
        setSelectedTicket(data.ticket);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deepLinkedTicketId]);

  // Non-hijacking background poll every 10s (preserves user's draft input & scroll)
  const selectedId = selectedTicket?.id;
  useEffect(() => {
    const interval = setInterval(() => {
      void fetchTickets(true);
      if (selectedId) {
        void fetchTicketDetails(selectedId);
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [fetchTickets, fetchTicketDetails, selectedId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedTicket?.messages?.length]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || !selectedTicket) return;

    setSending(true);
    try {
      const response = await fetch(`/api/admin/support/${encodeURIComponent(selectedTicket.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: message.trim() }),
      });

      const data = await response.json();
      if (response.ok && data.message) {
        setSelectedTicket((prev) =>
          prev
            ? {
                ...prev,
                status: 'WAITING_CUSTOMER',
                messages: [...prev.messages, data.message],
              }
            : null
        );
        setMessage('');
        void fetchTickets(true);
      } else {
        alert(data.error || 'Failed to send reply');
      }
    } finally {
      setSending(false);
    }
  };

  const patchTicket = async (payload: {
    status?: Ticket['status'];
    priority?: Ticket['priority'];
  }) => {
    if (!selectedTicket) return;
    try {
      const response = await fetch(`/api/admin/support/${encodeURIComponent(selectedTicket.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        setSelectedTicket((prev) => (prev ? { ...prev, ...payload } : null));
        void fetchTickets(true);
      }
    } catch (error) {
      console.error('Update ticket error:', error);
    }
  };

  const filteredTickets = tickets.filter(
    (t) =>
      t.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.user.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="bg-gray-100">
      <div className="flex h-[calc(100vh-10.5rem)]">
        {/* Ticket List */}
        <div
          className={`${selectedTicket ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-96 bg-white border-r border-gray-200`}
        >
          <div className="p-4 border-b border-gray-200">
            <h2 className="text-lg font-bold text-gray-900 mb-3">Support Tickets</h2>

            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tickets or users..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {FILTER_STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setStatusFilter(status);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-full whitespace-nowrap transition-colors ${
                    statusFilter === status
                      ? STATUS_COLORS[status]
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {status.replace(/_/g, ' ')}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center h-32">
                <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
              </div>
            ) : filteredTickets.length === 0 ? (
              <div className="text-center py-12 text-gray-500 text-sm">
                <MessageSquare className="w-10 h-10 mx-auto mb-2 text-gray-300" />
                <p>No tickets found</p>
              </div>
            ) : (
              filteredTickets.map((ticket) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => fetchTicketDetails(ticket.id)}
                  className={`w-full p-4 text-left border-b border-gray-100 hover:bg-gray-50 transition-colors ${
                    selectedTicket?.id === ticket.id ? 'bg-blue-50' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h3 className="font-semibold text-sm text-gray-900 truncate">
                      {ticket.subject}
                    </h3>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded-full shrink-0 ${PRIORITY_COLORS[ticket.priority]}`}
                    >
                      {ticket.priority}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 truncate">{ticket.user.name}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${STATUS_COLORS[ticket.status]}`}
                    >
                      {ticket.status.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[11px] text-gray-400">
                      {new Date(ticket.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Chat Thread */}
        <div className={`${selectedTicket ? 'flex' : 'hidden md:flex'} flex-col flex-1 bg-gray-50`}>
          {selectedTicket ? (
            <>
              <div className="bg-white border-b border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedTicket(null)}
                    className="md:hidden p-2 hover:bg-gray-100 rounded-lg"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <div>
                    <h3 className="font-bold text-gray-900">{selectedTicket.subject}</h3>
                    <button
                      type="button"
                      onClick={() => setIsUserDetailsOpen(true)}
                      className="flex items-center gap-1 text-xs text-gray-500 hover:text-blue-600"
                    >
                      <User className="w-3.5 h-3.5" />
                      {selectedTicket.user.name} • {selectedTicket.user.email}
                      <ExternalLink className="w-3 h-3 ml-0.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Ticket priority"
                    value={selectedTicket.priority}
                    onChange={(e) =>
                      patchTicket({ priority: e.target.value as Ticket['priority'] })
                    }
                    className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold bg-white"
                  >
                    <option value="LOW">Low Priority</option>
                    <option value="MEDIUM">Medium Priority</option>
                    <option value="HIGH">High Priority</option>
                    <option value="URGENT">Urgent</option>
                  </select>

                  {(selectedTicket.status === 'RESOLVED' || selectedTicket.status === 'CLOSED') ? (
                    <button
                      type="button"
                      onClick={() => patchTicket({ status: 'OPEN' })}
                      className="flex items-center gap-1 px-3 py-1.5 bg-blue-100 text-blue-700 rounded-lg text-xs font-semibold hover:bg-blue-200"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reopen
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => patchTicket({ status: 'RESOLVED' })}
                        className="flex items-center gap-1 px-3 py-1.5 bg-green-100 text-green-700 rounded-lg text-xs font-semibold hover:bg-green-200"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => patchTicket({ status: 'CLOSED' })}
                        className="flex items-center gap-1 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-200"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Close
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {selectedTicket.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.isFromAdmin ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[75%] rounded-2xl px-4 py-3 ${
                        msg.isFromAdmin
                          ? 'bg-blue-600 text-white rounded-br-md'
                          : 'bg-white text-gray-900 rounded-bl-md shadow-sm border border-gray-100'
                      }`}
                    >
                      <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                      <p
                        className={`text-[11px] mt-1 ${
                          msg.isFromAdmin ? 'text-blue-100' : 'text-gray-400'
                        }`}
                      >
                        {msg.sender?.name || (msg.isFromAdmin ? 'Support Admin' : 'Customer')} •{' '}
                        {new Date(msg.createdAt).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              {selectedTicket.status === 'CLOSED' ? (
                <div className="bg-gray-100 border-t border-gray-200 p-4 text-center text-xs text-gray-600">
                  This ticket is closed. Click <strong>Reopen</strong> above to continue chatting.
                </div>
              ) : (
                <form onSubmit={sendMessage} className="bg-white border-t border-gray-200 p-4">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Type your reply to the customer..."
                      className="flex-1 px-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                      disabled={sending}
                    />
                    <button
                      type="submit"
                      disabled={!message.trim() || sending}
                      className="px-5 py-2.5 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 disabled:opacity-50"
                    >
                      {sending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-gray-500">
              <MessageSquare className="w-14 h-14 mb-3 text-gray-300" />
              <p className="text-base font-semibold text-gray-800">Select a support ticket</p>
              <p className="text-sm">Choose a conversation from the left queue to inspect and reply.</p>
            </div>
          )}
        </div>
      </div>

      {selectedTicket && (
        <UserDetailsModal
          userId={selectedTicket.user.id}
          isOpen={isUserDetailsOpen}
          onClose={() => setIsUserDetailsOpen(false)}
        />
      )}
    </div>
  );
}
