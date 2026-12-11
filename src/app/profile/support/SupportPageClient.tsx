'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MessageSquare,
  Plus,
  Send,
  X,
  Loader2,
  AlertCircle,
  Clock,
  ChevronLeft,
  MapPin,
} from 'lucide-react';
import { ALL_PRESET_WORLD_CITIES } from '@/lib/world-cities';

interface Ticket {
  id: string;
  subject: string;
  status: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
  _count: { messages: number };
}

interface Message {
  id: string;
  content: string;
  isFromAdmin: boolean;
  senderId: string;
  createdAt: string;
}

interface TicketDetail {
  id: string;
  subject: string;
  status: string;
  priority: string;
  createdAt: string;
  user: { id: string; name: string; email: string; avatar?: string };
  messages: Message[];
}

interface ConversationApiItem {
  id: string;
  subject: string;
  status: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
}

// ─── Create Ticket Form ──────────────────────────────────
function CreateTicketForm({
  onClose,
  onCreated,
  initialOrderId = '',
  initialRestaurantId = '',
  initialSubject = '',
}: {
  onClose: () => void;
  onCreated: (createdTicketId?: string) => void;
  initialOrderId?: string;
  initialRestaurantId?: string;
  initialSubject?: string;
}) {
  const [subject, setSubject] = useState(initialSubject);
  const [issueType, setIssueType] = useState<'ORDER' | 'PAYMENT' | 'ACCOUNT' | 'COUPON' | 'OTHER'>(
    initialOrderId ? 'ORDER' : 'ORDER'
  );
  const [orderId, setOrderId] = useState(initialOrderId);
  const [city, setCity] = useState('');
  const [messageText, setMessageText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSubject = subject.trim();
    const cleanMessage = messageText.trim();

    if (cleanSubject.length < 2) {
      setError('Please enter a subject (at least 2 characters).');
      return;
    }
    if (cleanMessage.length < 3) {
      setError('Please enter a message describing your issue (at least 3 characters).');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/support/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issueType,
          subject: cleanSubject,
          initialMessage: cleanMessage,
          ...(orderId.trim() ? { orderId: orderId.trim() } : {}),
          ...(initialRestaurantId.trim() ? { restaurantId: initialRestaurantId.trim() } : {}),
          ...(city.trim() ? { city: city.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to create support ticket. Please try again.');
        return;
      }
      onCreated(data.ticket?.id);
      onClose();
    } catch {
      setError('Network error while creating ticket. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="ticket-subject" className="block text-sm font-medium text-gray-700 mb-1">
          Subject *
        </label>
        <input
          id="ticket-subject"
          name="subject"
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            if (error) setError(null);
          }}
          required
          minLength={2}
          maxLength={200}
          placeholder="Brief summary of your issue (e.g., Missing item in order)"
          className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
        />
      </div>
      <div>
        <label htmlFor="ticket-issue-type" className="block text-sm font-medium text-gray-700 mb-1">
          Issue Type
        </label>
        <select
          id="ticket-issue-type"
          name="issueType"
          value={issueType}
          onChange={(e) => setIssueType(e.target.value as typeof issueType)}
          className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent bg-white"
        >
          <option value="ORDER">Order Issue</option>
          <option value="PAYMENT">Payment Problem</option>
          <option value="ACCOUNT">Account Help</option>
          <option value="COUPON">Coupon / Discount Issue</option>
          <option value="OTHER">Other</option>
        </select>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="ticket-order-id" className="block text-sm font-medium text-gray-700 mb-1">
            Order ID <span className="text-xs text-gray-400 font-normal">(Optional)</span>
          </label>
          <input
            id="ticket-order-id"
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            placeholder="Attach order ID if relevant"
            className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent"
          />
        </div>
        <div>
          <label htmlFor="ticket-city" className="block text-sm font-medium text-gray-700 mb-1">
            City / Area <span className="text-xs text-gray-400 font-normal">(Optional)</span>
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="ticket-city"
              list="support-world-cities"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Auto-detected or choose city"
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent"
            />
            <datalist id="support-world-cities">
              {ALL_PRESET_WORLD_CITIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        </div>
      </div>
      <div>
        <label htmlFor="ticket-message" className="block text-sm font-medium text-gray-700 mb-1">
          Message *
        </label>
        <textarea
          id="ticket-message"
          name="message"
          value={messageText}
          onChange={(e) => {
            setMessageText(e.target.value);
            if (error) setError(null);
          }}
          required
          minLength={3}
          maxLength={2000}
          rows={5}
          placeholder="Describe your issue in detail..."
          className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
        />
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex items-center gap-3 pt-2">
        <button type="button" onClick={onClose} className="px-4 py-2 text-gray-600 hover:text-gray-800">
          Cancel
        </button>
        <SubmitButton pending={submitting} />
      </div>
    </form>
  );
}

function SubmitButton({ pending }: { pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="flex-1 px-4 py-2 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
    >
      {pending ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" />
          Creating...
        </>
      ) : (
        <>
          <Send className="w-4 h-4" />
          Submit Ticket
        </>
      )}
    </button>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    OPEN: 'bg-green-100 text-green-700',
    IN_PROGRESS: 'bg-blue-100 text-blue-700',
    WAITING_CUSTOMER: 'bg-amber-100 text-amber-700',
    RESOLVED: 'bg-gray-100 text-gray-700',
    CLOSED: 'bg-gray-100 text-gray-500',
  };

  return (
    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${styles[status] || styles.OPEN}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

// ─── Main Support Page Component ─────────────────────────
export default function SupportPage() {
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [prefillOrderId, setPrefillOrderId] = useState('');
  const [prefillRestaurantId, setPrefillRestaurantId] = useState('');
  const [prefillSubject, setPrefillSubject] = useState('');
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchTickets = useCallback(async () => {
    try {
      const res = await fetch('/api/support/conversations?status=ALL');
      const data = await res.json();
      if (res.ok && data.conversations) {
        setTickets(
          (data.conversations as ConversationApiItem[]).map((c) => ({
            id: c.id,
            subject: c.subject,
            status: c.status,
            priority: c.priority,
            createdAt: c.createdAt,
            updatedAt: c.updatedAt,
            _count: { messages: c.messageCount || 0 },
          }))
        );
      }
    } catch (e) {
      console.error('Failed to fetch tickets', e);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchTicketDetail = useCallback(async (ticketId: string) => {
    try {
      const res = await fetch(`/api/admin/support/${ticketId}`);
      const data = await res.json();
      if (res.ok && data.ticket) {
        setSelectedTicket(data.ticket);
      }
    } catch (e) {
      console.error('Failed to fetch ticket detail', e);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/support/conversations?status=ALL');
        const data = await res.json();
        if (!cancelled && res.ok && data.conversations) {
          setTickets(
            (data.conversations as ConversationApiItem[]).map((c) => ({
              id: c.id,
              subject: c.subject,
              status: c.status,
              priority: c.priority,
              createdAt: c.createdAt,
              updatedAt: c.updatedAt,
              _count: { messages: c.messageCount || 0 },
            }))
          );
        }
      } catch (e) {
        console.error('Failed to fetch tickets', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Read deep-linked ?orderId=, ?restaurantId=, ?subject= from courier/partner/tracking CTAs
  useEffect(() => {
    const t = setTimeout(() => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const qOrder = params.get('orderId')?.trim() || '';
      const qRest = params.get('restaurantId')?.trim() || '';
      const qSubject = params.get('subject')?.trim() || '';
      if (qOrder || qRest || qSubject) {
        if (qOrder) setPrefillOrderId(qOrder);
        if (qRest) setPrefillRestaurantId(qRest);
        if (qSubject) setPrefillSubject(qSubject);
        setShowNewTicket(true);
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Poll for new messages every 5s when a ticket is open
  useEffect(() => {
    if (!selectedTicket) return;
    const interval = setInterval(() => {
      fetchTicketDetail(selectedTicket.id);
    }, 5000);
    return () => clearInterval(interval);
  }, [selectedTicket, fetchTicketDetail]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedTicket?.messages]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || !selectedTicket || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/admin/support/${selectedTicket.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: message }),
      });
      if (res.ok) {
        setMessage('');
        await fetchTicketDetail(selectedTicket.id);
      }
    } catch (e) {
      console.error('Failed to send message', e);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto py-8 px-4">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Support Center</h1>
          <p className="text-gray-500 mt-1">Manage your support requests</p>
        </div>
        <button
          onClick={() => setShowNewTicket(true)}
          className="flex items-center gap-2 px-4 py-2 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors shadow-sm shadow-green-200"
        >
          <Plus className="w-5 h-5" />
          New Ticket
        </button>
      </div>

      {/* New Ticket Modal */}
      <AnimatePresence>
        {showNewTicket && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowNewTicket(false)}
              className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
            >
              <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 pointer-events-auto">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold text-gray-900">Create New Ticket</h2>
                  <button onClick={() => setShowNewTicket(false)} className="text-gray-400 hover:text-gray-600">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <CreateTicketForm
                  initialOrderId={prefillOrderId}
                  initialRestaurantId={prefillRestaurantId}
                  initialSubject={prefillSubject}
                  onClose={() => setShowNewTicket(false)}
                  onCreated={(createdTicketId) => {
                    setPrefillOrderId('');
                    setPrefillRestaurantId('');
                    setPrefillSubject('');
                    void fetchTickets();
                    if (createdTicketId) {
                      void fetchTicketDetail(createdTicketId);
                    }
                  }}
                />
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main Layout */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex" style={{ height: '70vh' }}>
        {/* Ticket Sidebar */}
        <div className={`${selectedTicket ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-80 lg:w-96 border-r border-gray-100`}>
          <div className="p-4 border-b border-gray-100">
            <h3 className="font-semibold text-gray-900">Your Tickets</h3>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center h-32">
                <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
              </div>
            ) : tickets.length === 0 ? (
              <div className="text-center py-12 px-4">
                <MessageSquare className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                <p className="text-gray-500">No tickets yet</p>
                <p className="text-sm text-gray-400 mt-1">Create a new ticket to get started</p>
              </div>
            ) : (
              tickets.map((ticket) => (
                <button
                  key={ticket.id}
                  onClick={() => fetchTicketDetail(ticket.id)}
                  className={`w-full p-4 text-left border-b border-gray-50 hover:bg-gray-50 transition-colors ${
                    selectedTicket?.id === ticket.id ? 'bg-green-50 border-l-4 border-l-green-500' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h4 className="font-medium text-gray-900 text-sm truncate">{ticket.subject}</h4>
                    <StatusBadge status={ticket.status} />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-400 mt-2">
                    <Clock className="w-3 h-3" />
                    {new Date(ticket.updatedAt).toLocaleDateString()}
                    <span>•</span>
                    <MessageSquare className="w-3 h-3" />
                    {ticket._count.messages}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Chat Area */}
        <div className={`${selectedTicket ? 'flex' : 'hidden md:flex'} flex-col flex-1 bg-gray-50`}>
          {selectedTicket ? (
            <>
              <div className="bg-white border-b border-gray-200 p-4">
                <div className="flex items-center gap-3">
                  <button onClick={() => setSelectedTicket(null)} className="md:hidden p-2 hover:bg-gray-100 rounded-lg">
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <div className="flex-1">
                    <h2 className="font-bold text-gray-900">{selectedTicket.subject}</h2>
                    <div className="flex items-center gap-2 mt-1">
                      <StatusBadge status={selectedTicket.status} />
                      <span className="text-xs text-gray-400">Created {new Date(selectedTicket.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {selectedTicket.messages.map((msg) => (
                  <div key={msg.id} className={`flex ${msg.isFromAdmin ? 'justify-start' : 'justify-end'}`}>
                    <div className={`max-w-[75%] rounded-2xl px-4 py-3 ${
                      msg.isFromAdmin
                        ? 'bg-white text-gray-900 rounded-bl-md shadow-sm border border-gray-100'
                        : 'bg-green-500 text-white rounded-br-md'
                    }`}>
                      {msg.isFromAdmin && <p className="text-xs font-semibold text-blue-600 mb-1">Support Agent</p>}
                      <p className="text-sm">{msg.content}</p>
                      <p className={`text-xs mt-1 ${msg.isFromAdmin ? 'text-gray-400' : 'text-green-100'}`}>
                        {new Date(msg.createdAt).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              {selectedTicket.status !== 'CLOSED' ? (
                <form onSubmit={sendMessage} className="bg-white border-t border-gray-200 p-4 space-y-2">
                  {selectedTicket.status === 'RESOLVED' && (
                    <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                      This ticket is marked Resolved. Sending a reply will automatically reopen it for your area admin.
                    </p>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={
                        selectedTicket.status === 'RESOLVED'
                          ? 'Reply to reopen this ticket...'
                          : 'Type your message...'
                      }
                      className="flex-1 px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                      disabled={sending}
                    />
                    <button
                      type="submit"
                      disabled={!message.trim() || sending}
                      className="px-6 py-3 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="bg-gray-100 border-t border-gray-200 p-4 text-center text-sm text-gray-500">
                  This ticket is closed. Create a new ticket if you need further help.
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-500">
              <div className="text-center">
                <MessageSquare className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                <p className="text-lg font-medium">Select a ticket</p>
                <p className="text-sm">Choose from the list to view the conversation</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
