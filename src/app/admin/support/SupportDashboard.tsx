// Role-Aware Admin Support Hub
// - Super Admin (GLOBAL): Admin Requests to Me | All Admin Escalations | Customer Ticket Oversight (read-only by admin/city)
// - Regional Admin (REGION): Customer Tickets (Region/Direct) | Admin Requests to Me | Contact Super Admin (targeted)
// - City Admin (CITY): Customer Tickets (1-3 cities) | Contact Regional / Super Admin (targeted)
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
  Crown,
  Shield,
  Plus,
  X,
  AlertCircle,
  Globe,
  MapPin,
  Eye,
  Inbox,
  SendHorizontal,
  UserCheck,
} from 'lucide-react';
import { UserDetailsModal } from '@/presentation/components/features/admin/UserDetailsModal';
import { OrderDetailModal } from '@/presentation/components/features/admin/OrderDetailModal';
import type { AdminTier } from '@/lib/admin-hierarchy';

interface TicketUser {
  id: string;
  name: string;
  email: string;
  avatar?: string | null;
  role?: string;
  employeeNumber?: string | null;
  adminTier?: string | null;
  adminScopeRegion?: string | null;
  adminJurisdiction?: string[];
}

interface TargetAdminSummary {
  id: string;
  name: string;
  email: string;
  employeeNumber?: string | null;
  adminTier?: string | null;
  adminScopeRegion?: string | null;
  jobTitle?: string | null;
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
  channel: 'CUSTOMER_SUPPORT' | 'ADMIN_INTERNAL';
  status: 'OPEN' | 'IN_PROGRESS' | 'WAITING_CUSTOMER' | 'RESOLVED' | 'CLOSED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  region?: string | null;
  targetAdminId?: string | null;
  handledByAdminId?: string | null;
  createdAt: string;
  updatedAt: string;
  user: TicketUser;
  targetAdmin?: TargetAdminSummary | null;
  handledByAdmin?: {
    id: string;
    name: string;
    email: string;
    employeeNumber?: string | null;
    adminTier?: string | null;
  } | null;
  order?: { id: string; orderNumber: string; status: string } | null;
  restaurant?: { id: string; name: string; city: string } | null;
  messages: Message[];
}

interface FilterableAdmin {
  id: string;
  name: string;
  email: string;
  employeeNumber: string | null;
  adminTier: string;
  adminScopeRegion: string | null;
  adminJurisdiction: string[];
  isActive?: boolean;
}

interface RecipientOption {
  id: string;
  name: string;
  surname?: string | null;
  email: string;
  employeeNumber?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  adminTier: string;
  adminScopeRegion?: string | null;
  adminJurisdiction?: string[];
  isDirectSupervisor?: boolean;
}

type HubTab =
  | 'admin_inbox'
  | 'admin_all'
  | 'admin_sent'
  | 'customer_tickets'
  | 'customer_oversight';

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
  userId: string;
  adminTier: AdminTier;
  adminScopeRegion?: string | null;
  directCities?: string[];
}

export function SupportDashboard({
  userId,
  adminTier,
  adminScopeRegion,
  directCities = [],
}: SupportDashboardProps) {
  const searchParams = useSearchParams();
  const deepLinkedTicketId = searchParams.get('ticket');
  const contactAdminIdParam = searchParams.get('contactAdminId');

  const isGlobal = adminTier === 'GLOBAL';
  const isRegion = adminTier === 'REGION';
  const isCity = adminTier === 'CITY';

  const [activeTab, setActiveTab] = useState<HubTab>(
    isGlobal ? 'admin_inbox' : 'customer_tickets'
  );
  const [scopeMode, setScopeMode] = useState<'region' | 'direct'>('region');

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [selectedPermissions, setSelectedPermissions] = useState<{
    canReply: boolean;
    canManageStatus: boolean;
    readOnly: boolean;
  }>({ canReply: true, canManageStatus: true, readOnly: false });

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [oversightAdminId, setOversightAdminId] = useState('');
  const [oversightCity, setOversightCity] = useState('');
  const [filterableAdmins, setFilterableAdmins] = useState<FilterableAdmin[]>([]);
  const [isUserDetailsOpen, setIsUserDetailsOpen] = useState(false);
  const [inspectOrderId, setInspectOrderId] = useState<string | null>(null);

  // Targeted Admin-to-Admin Ticket Modal (Bidirectional across GLOBAL <-> REGION <-> CITY)
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const [regionalRecipients, setRegionalRecipients] = useState<RecipientOption[]>([]);
  const [superRecipients, setSuperRecipients] = useState<RecipientOption[]>([]);
  const [cityRecipients, setCityRecipients] = useState<RecipientOption[]>([]);
  const [recipientGroup, setRecipientGroup] = useState<'REGION' | 'GLOBAL' | 'CITY'>(
    isGlobal ? 'REGION' : isRegion ? 'CITY' : 'REGION'
  );
  const [selectedRecipientId, setSelectedRecipientId] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newPriority, setNewPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');
  const [newMessage, setNewMessage] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const buildQueryParams = useCallback(() => {
    const params = new URLSearchParams({ status: statusFilter });
    if (activeTab === 'admin_inbox') {
      params.set('channel', 'ADMIN_INTERNAL');
      params.set('box', 'inbox');
    } else if (activeTab === 'admin_all') {
      params.set('channel', 'ADMIN_INTERNAL');
      params.set('box', 'all');
    } else if (activeTab === 'admin_sent') {
      params.set('channel', 'ADMIN_INTERNAL');
      params.set('box', 'sent');
    } else if (activeTab === 'customer_oversight') {
      params.set('channel', 'CUSTOMER_SUPPORT');
      if (oversightAdminId) params.set('adminId', oversightAdminId);
      if (oversightCity.trim()) params.set('city', oversightCity.trim());
    } else {
      params.set('channel', 'CUSTOMER_SUPPORT');
      if (isRegion) {
        params.set('scope', scopeMode);
        if (oversightAdminId) params.set('adminId', oversightAdminId);
      }
    }
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    return params;
  }, [activeTab, statusFilter, oversightAdminId, oversightCity, isRegion, scopeMode, searchQuery]);

  const fetchTickets = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = buildQueryParams();
        const response = await fetch(`/api/admin/support?${params.toString()}`);
        const data = await response.json();
        if (response.ok) {
          setTickets(data.tickets || []);
          if (Array.isArray(data.filterableAdmins) && data.filterableAdmins.length > 0) {
            setFilterableAdmins(data.filterableAdmins);
          }
          setErrorBanner(null);
        } else if (!silent) {
          setErrorBanner(data.error || 'Failed to load tickets');
        }
      } catch (err) {
        if (!silent) {
          setErrorBanner(err instanceof Error ? err.message : 'Failed to load tickets');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [buildQueryParams]
  );

  const fetchTicketDetails = useCallback(async (ticketId: string) => {
    try {
      const response = await fetch(`/api/admin/support/${encodeURIComponent(ticketId)}`);
      const data = await response.json();
      if (response.ok && data.ticket) {
        setSelectedTicket(data.ticket);
        if (data.permissions) {
          setSelectedPermissions(data.permissions);
        }
      }
    } catch (error) {
      console.error('Fetch ticket error:', error);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchTickets(false);
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchTickets]);

  // Honor ?ticket=<id> deep links
  useEffect(() => {
    if (!deepLinkedTicketId) return;
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/admin/support/${encodeURIComponent(deepLinkedTicketId)}`);
      const data = await res.json();
      if (!cancelled && res.ok && data.ticket) {
        const t = data.ticket as Ticket;
        setSelectedTicket(t);
        if (data.permissions) setSelectedPermissions(data.permissions);
        if (t.channel === 'ADMIN_INTERNAL') {
          if (t.targetAdminId === userId) setActiveTab('admin_inbox');
          else if (t.user.id === userId) setActiveTab('admin_sent');
          else if (isGlobal) setActiveTab('admin_all');
        } else {
          setActiveTab(isGlobal ? 'customer_oversight' : 'customer_tickets');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deepLinkedTicketId, userId, isGlobal]);

  // Background poll every 12s
  const selectedId = selectedTicket?.id;
  useEffect(() => {
    const interval = setInterval(() => {
      void fetchTickets(true);
      if (selectedId) {
        void fetchTicketDetails(selectedId);
      }
    }, 12000);
    return () => clearInterval(interval);
  }, [fetchTickets, fetchTicketDetails, selectedId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedTicket?.messages?.length]);

  const openCreateInternalModal = useCallback(async (preselectAdminId?: string | null) => {
    setCreateModalOpen(true);
    setCreateError(null);
    setSelectedRecipientId('');
    setNewSubject('');
    setNewMessage('');
    setNewPriority('MEDIUM');
    setRecipientsLoading(true);
    try {
      const res = await fetch('/api/admin/support/recipients');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load administrators');
      const regs: RecipientOption[] = data.regionalAdmins || [];
      const sups: RecipientOption[] = data.superAdmins || [];
      const cities: RecipientOption[] = data.cityAdmins || [];
      setRegionalRecipients(regs);
      setSuperRecipients(sups);
      setCityRecipients(cities);

      if (preselectAdminId) {
        if (cities.some((c) => c.id === preselectAdminId)) {
          setRecipientGroup('CITY');
          setSelectedRecipientId(preselectAdminId);
          return;
        }
        if (regs.some((r) => r.id === preselectAdminId)) {
          setRecipientGroup('REGION');
          setSelectedRecipientId(preselectAdminId);
          return;
        }
        if (sups.some((s) => s.id === preselectAdminId)) {
          setRecipientGroup('GLOBAL');
          setSelectedRecipientId(preselectAdminId);
          return;
        }
      }

      if (isGlobal) {
        if (regs.length > 0) {
          setRecipientGroup('REGION');
          if (regs.length === 1) setSelectedRecipientId(regs[0].id);
        } else if (cities.length > 0) {
          setRecipientGroup('CITY');
          if (cities.length === 1) setSelectedRecipientId(cities[0].id);
        } else {
          setRecipientGroup('GLOBAL');
          if (sups.length === 1) setSelectedRecipientId(sups[0].id);
        }
      } else if (isRegion) {
        if (cities.length > 0) {
          setRecipientGroup('CITY');
          if (cities.length === 1) setSelectedRecipientId(cities[0].id);
        } else {
          setRecipientGroup('GLOBAL');
          if (sups.length === 1) setSelectedRecipientId(sups[0].id);
        }
      } else {
        if (regs.length > 0) {
          setRecipientGroup('REGION');
          if (regs.length === 1) setSelectedRecipientId(regs[0].id);
        } else {
          setRecipientGroup('GLOBAL');
          if (sups.length === 1) setSelectedRecipientId(sups[0].id);
        }
      }
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to load recipient admins');
    } finally {
      setRecipientsLoading(false);
    }
  }, [isGlobal, isRegion]);

  // Deep-link from Audit Logs "Message Admin" button (?contactAdminId=...)
  useEffect(() => {
    if (!contactAdminIdParam) return;
    const t = window.setTimeout(() => {
      void openCreateInternalModal(contactAdminIdParam);
    }, 0);
    return () => window.clearTimeout(t);
  }, [contactAdminIdParam, openCreateInternalModal]);

  const handleCreateInternalTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecipientId) {
      setCreateError('Please choose the specific administrator you want to contact.');
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch('/api/admin/support/internal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetAdminId: selectedRecipientId,
          subject: newSubject.trim(),
          message: newMessage.trim(),
          priority: newPriority,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send request');

      setCreateModalOpen(false);
      setActiveTab('admin_sent');
      if (data.ticket) {
        setSelectedTicket(data.ticket);
        setSelectedPermissions({ canReply: true, canManageStatus: true, readOnly: false });
      }
      await fetchTickets(true);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to send request');
    } finally {
      setCreating(false);
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || !selectedTicket || !selectedPermissions.canReply) return;

    setSending(true);
    setErrorBanner(null);
    try {
      const response = await fetch(`/api/admin/support/${encodeURIComponent(selectedTicket.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: message.trim() }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to send message');
      }
      setMessage('');
      await fetchTicketDetails(selectedTicket.id);
      await fetchTickets(true);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const updateTicketStatus = async (status: Ticket['status']) => {
    if (!selectedTicket || !selectedPermissions.canManageStatus) return;
    try {
      const res = await fetch(`/api/admin/support/${encodeURIComponent(selectedTicket.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      await fetchTicketDetails(selectedTicket.id);
      await fetchTickets(true);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const updateTicketPriority = async (priority: Ticket['priority']) => {
    if (!selectedTicket || !selectedPermissions.canManageStatus) return;
    try {
      const res = await fetch(`/api/admin/support/${encodeURIComponent(selectedTicket.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priority }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update priority');
      await fetchTicketDetails(selectedTicket.id);
      await fetchTickets(true);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update priority');
    }
  };

  const hubTabs: Array<{ id: HubTab; label: string; icon: React.ReactNode }> = isGlobal
    ? [
        { id: 'admin_inbox', label: 'Admin Requests to Me', icon: <Inbox className="w-4 h-4" /> },
        { id: 'admin_sent', label: 'Sent by Me', icon: <SendHorizontal className="w-4 h-4" /> },
        { id: 'admin_all', label: 'All Admin Escalations', icon: <Shield className="w-4 h-4" /> },
        {
          id: 'customer_oversight',
          label: 'Customer Ticket Oversight (Read-Only)',
          icon: <Eye className="w-4 h-4" />,
        },
      ]
    : isRegion
      ? [
          {
            id: 'customer_tickets',
            label: 'Customer Tickets',
            icon: <MessageSquare className="w-4 h-4" />,
          },
          { id: 'admin_inbox', label: 'Admin Inbox', icon: <Inbox className="w-4 h-4" /> },
          {
            id: 'admin_sent',
            label: 'Sent to Admins',
            icon: <SendHorizontal className="w-4 h-4" />,
          },
        ]
      : [
          {
            id: 'customer_tickets',
            label: 'Customer Tickets',
            icon: <MessageSquare className="w-4 h-4" />,
          },
          {
            id: 'admin_inbox',
            label: 'From Supervisors (Inbox)',
            icon: <Inbox className="w-4 h-4" />,
          },
          {
            id: 'admin_sent',
            label: 'My Sent Escalations',
            icon: <SendHorizontal className="w-4 h-4" />,
          },
        ];

  const activeRecipientChoices =
    recipientGroup === 'REGION'
      ? regionalRecipients
      : recipientGroup === 'CITY'
        ? cityRecipients
        : superRecipients;

  return (
    <div className="container mx-auto px-4 py-6 max-w-7xl space-y-4">
      {/* Top Role Header & Primary CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            {isGlobal ? (
              <Crown className="w-6 h-6 text-purple-600" />
            ) : (
              <MessageSquare className="w-6 h-6 text-red-500" />
            )}
            {isGlobal ? 'Admin Support & Customer Ticket Oversight' : 'Admin Support Hub'}
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {isGlobal
              ? 'Respond directly to Regional and City Admins who specifically select you, or audit local customer tickets (read-only).'
              : isRegion
                ? `Handle customer tickets for ${adminScopeRegion || 'your region'}, support your City Admins, or message a specific Super Admin.`
                : 'Handle customer support strictly for your assigned cities, or open a direct ticket with a specific Regional or Super Admin.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isRegion && activeTab === 'customer_tickets' && directCities.length > 0 && (
            <div className="inline-flex bg-white border border-gray-200 rounded-xl p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setScopeMode('region')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                  scopeMode === 'region'
                    ? 'bg-indigo-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Globe className="w-3.5 h-3.5" /> All Region
              </button>
              <button
                type="button"
                onClick={() => setScopeMode('direct')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                  scopeMode === 'direct'
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" /> My Direct Cities ({directCities.length})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void openCreateInternalModal()}
            className="px-4 py-2.5 bg-purple-600 text-white rounded-xl text-xs font-bold hover:bg-purple-700 inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            {isGlobal
              ? 'Message Regional / City Admin'
              : isRegion
                ? 'Message City / Super Admin'
                : 'Contact Regional / Super Admin'}
          </button>
        </div>
      </div>

      {/* Role-Aware Mode Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-2xl border border-gray-200 shadow-xs">
        {hubTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setActiveTab(t.id);
              setSelectedTicket(null);
              setErrorBanner(null);
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              activeTab === t.id
                ? isGlobal
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-gray-900 text-white shadow-xs'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* Super Admin Oversight Filter Bar */}
      {isGlobal && activeTab === 'customer_oversight' && (
        <div className="p-4 bg-purple-50 border border-purple-200 rounded-2xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-purple-900">
              <Eye className="w-4 h-4 text-purple-600 shrink-0" />
              <span>
                <strong>Customer Support Oversight (Read-Only):</strong> Routine customer tickets
                are routed directly to their local City/Regional Admin. Use the filters below to
                inspect tickets handled by a specific admin or city.
              </span>
            </div>
            <span className="px-2.5 py-0.5 bg-white border border-purple-200 rounded-full text-[11px] font-bold text-purple-700">
              READ-ONLY AUDIT
            </span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-purple-800 mb-1">
                Inspect Tickets for Specific Admin
              </label>
              <select
                value={oversightAdminId}
                onChange={(e) => setOversightAdminId(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-purple-200 rounded-xl text-xs font-medium"
              >
                <option value="">All City &amp; Regional Admins</option>
                {filterableAdmins.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.isActive === false ? ' [Inactive]' : ''}
                    {a.employeeNumber ? ` (${a.employeeNumber})` : ''} —{' '}
                    {a.adminTier === 'REGION'
                      ? `Region: ${a.adminScopeRegion || 'Assigned'}`
                      : `Cities: ${a.adminJurisdiction.join(', ')}`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-purple-800 mb-1">
                Filter by City / Area
              </label>
              <input
                type="text"
                value={oversightCity}
                onChange={(e) => setOversightCity(e.target.value)}
                placeholder="e.g. Karabük, Kastamonu, Istanbul..."
                className="w-full px-3 py-2 bg-white border border-purple-200 rounded-xl text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* Regional Admin Subordinate City Admin Filter Bar */}
      {isRegion && activeTab === 'customer_tickets' && filterableAdmins.length > 0 && (
        <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-indigo-900 font-medium">
            <strong>Regional Supervision:</strong> Filter customer, partner &amp; courier tickets by a subordinate City Admin.
          </div>
          <select
            aria-label="Filter by subordinate City Admin"
            value={oversightAdminId}
            onChange={(e) => setOversightAdminId(e.target.value)}
            className="px-3 py-1.5 bg-white border border-indigo-200 rounded-xl text-xs font-medium min-w-[230px]"
          >
            <option value="">All Regional &amp; City Admins</option>
            {filterableAdmins.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
                {a.isActive === false ? ' [Inactive]' : ''} —{' '}
                {a.adminTier === 'REGION'
                  ? `Region (${a.adminScopeRegion || 'You'})`
                  : a.adminJurisdiction.join(', ')}
              </option>
            ))}
          </select>
        </div>
      )}

      {errorBanner && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorBanner}
        </div>
      )}

      {/* Main Split Inbox + Thread View */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden h-[calc(100vh-20rem)] min-h-[520px] flex">
        {/* Left: Ticket List */}
        <div
          className={`w-full md:w-96 border-r border-gray-200 flex flex-col shrink-0 ${
            selectedTicket ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-3.5 border-b border-gray-100 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search subject, person, city, order #..."
                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {FILTER_STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    statusFilter === s
                      ? STATUS_COLORS[s]
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {s.replace(/_/g, ' ')}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
            {loading ? (
              <div className="flex items-center justify-center py-14 text-gray-400">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : tickets.length === 0 ? (
              <div className="p-8 text-center text-gray-500 text-sm">
                <MessageSquare className="w-9 h-9 mx-auto mb-2 text-gray-300" />
                <p className="font-medium">No tickets in this view</p>
                {!isGlobal && activeTab === 'admin_sent' && (
                  <button
                    type="button"
                    onClick={() => void openCreateInternalModal()}
                    className="mt-3 px-3.5 py-2 bg-purple-600 text-white rounded-xl text-xs font-semibold hover:bg-purple-700"
                  >
                    Start a Direct Admin Ticket
                  </button>
                )}
              </div>
            ) : (
              tickets.map((t) => {
                const isSelected = selectedTicket?.id === t.id;
                const isInternal = t.channel === 'ADMIN_INTERNAL';
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void fetchTicketDetails(t.id)}
                    className={`w-full text-left p-3.5 transition-colors hover:bg-gray-50 ${
                      isSelected ? 'bg-purple-50/70 border-l-4 border-purple-600' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-sm text-gray-900 line-clamp-1">
                        {t.subject}
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          STATUS_COLORS[t.status] || 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {t.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-gray-600">
                      <span className="font-medium">{t.user.name}</span>
                      {isInternal && t.targetAdmin && (
                        <span className="text-[11px] text-purple-700 font-semibold">
                          → {t.targetAdmin.name}
                        </span>
                      )}
                      {t.region && (
                        <span className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded text-[10px]">
                          {t.region}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-gray-400">
                      <span
                        className={`px-1.5 py-0.5 rounded font-semibold ${
                          PRIORITY_COLORS[t.priority] || 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {t.priority}
                      </span>
                      <span>{new Date(t.updatedAt).toLocaleDateString()}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Conversation Thread */}
        <div
          className={`flex-1 flex flex-col min-w-0 ${
            selectedTicket ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!selectedTicket ? (
            <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8 text-center">
              <MessageSquare className="w-12 h-12 mb-3 text-gray-300" />
              <p className="font-semibold text-gray-600">Select a ticket to inspect the thread</p>
              <p className="text-xs text-gray-400 mt-1 max-w-sm">
                {isGlobal
                  ? 'Direct admin tickets addressed to you are fully interactive. Customer tickets in Oversight are read-only.'
                  : 'Respond to customers in your area, or open a direct thread with a specific Regional or Super Admin.'}
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="p-4 border-b border-gray-200 bg-gray-50/70 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedTicket(null)}
                    className="md:hidden p-1.5 rounded-lg hover:bg-gray-200 text-gray-600"
                    aria-label="Back to ticket list"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-bold text-gray-900 text-sm truncate">
                        {selectedTicket.subject}
                      </h2>
                      {selectedTicket.channel === 'ADMIN_INTERNAL' ? (
                        <span className="px-2 py-0.5 bg-purple-100 text-purple-800 rounded-full text-[10px] font-bold">
                          ADMIN-TO-ADMIN
                        </span>
                      ) : selectedTicket.user.role === 'RESTAURANT_OWNER' ? (
                        <span className="px-2 py-0.5 bg-orange-100 text-orange-800 rounded-full text-[10px] font-bold">
                          PARTNER TICKET
                        </span>
                      ) : selectedTicket.user.role === 'COURIER' ? (
                        <span className="px-2 py-0.5 bg-sky-100 text-sky-800 rounded-full text-[10px] font-bold">
                          COURIER TICKET
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full text-[10px] font-bold">
                          CUSTOMER TICKET
                        </span>
                      )}
                      {selectedTicket.restaurant && (
                        <span className="px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-[10px] font-semibold">
                          Store: {selectedTicket.restaurant.name}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3.5 h-3.5" />
                        From: <strong className="text-gray-700">{selectedTicket.user.name}</strong> (
                        {selectedTicket.user.email})
                      </span>
                      {selectedTicket.targetAdmin && (
                        <span className="inline-flex items-center gap-1 text-purple-700 font-semibold">
                          <UserCheck className="w-3.5 h-3.5" />
                          To: {selectedTicket.targetAdmin.name}
                          {selectedTicket.targetAdmin.employeeNumber
                            ? ` (${selectedTicket.targetAdmin.employeeNumber})`
                            : ''}
                        </span>
                      )}
                      {selectedTicket.handledByAdmin && (
                        <span className="text-emerald-700 font-medium">
                          Handled by: {selectedTicket.handledByAdmin.name}
                        </span>
                      )}
                      {selectedTicket.region && (
                        <span className="px-1.5 py-0.5 bg-gray-200/80 text-gray-700 rounded text-[11px]">
                          {selectedTicket.region}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  {selectedTicket.channel === 'CUSTOMER_SUPPORT' && (
                    <button
                      type="button"
                      onClick={() => setIsUserDetailsOpen(true)}
                      className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> User Profile
                    </button>
                  )}
                  {selectedTicket.order && (
                    <button
                      type="button"
                      onClick={() => setInspectOrderId(selectedTicket.order!.id)}
                      className="px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-800 hover:bg-emerald-100 inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Order #{selectedTicket.order.orderNumber}
                    </button>
                  )}

                  {selectedPermissions.canManageStatus ? (
                    <>
                      <select
                        value={selectedTicket.priority}
                        onChange={(e) =>
                          void updateTicketPriority(e.target.value as Ticket['priority'])
                        }
                        aria-label="Ticket priority"
                        className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-semibold"
                      >
                        <option value="LOW">LOW</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="HIGH">HIGH</option>
                        <option value="URGENT">URGENT</option>
                      </select>

                      {selectedTicket.status !== 'RESOLVED' && selectedTicket.status !== 'CLOSED' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void updateTicketStatus('RESOLVED')}
                            className="px-2.5 py-1.5 bg-green-600 text-white rounded-lg text-xs font-semibold hover:bg-green-700 inline-flex items-center gap-1"
                          >
                            <CheckCircle className="w-3.5 h-3.5" /> Resolve
                          </button>
                          <button
                            type="button"
                            onClick={() => void updateTicketStatus('CLOSED')}
                            className="px-2.5 py-1.5 bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-300 inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Close
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void updateTicketStatus('OPEN')}
                          className="px-2.5 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Reopen
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="px-2.5 py-1 bg-purple-100 text-purple-800 rounded-full text-[11px] font-bold">
                      READ-ONLY OVERSIGHT
                    </span>
                  )}
                </div>
              </div>

              {/* Messages Thread */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/30">
                {selectedTicket.messages.map((msg) => {
                  const isMine = msg.sender?.id === userId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                          isMine
                            ? 'bg-purple-600 text-white rounded-br-sm'
                            : msg.isFromAdmin
                              ? 'bg-indigo-50 text-indigo-950 border border-indigo-200 rounded-bl-sm'
                              : 'bg-white text-gray-800 border border-gray-200 rounded-bl-sm'
                        }`}
                      >
                        <p
                          className={`text-[11px] font-semibold mb-1 ${
                            isMine ? 'text-purple-100' : 'text-gray-500'
                          }`}
                        >
                          {msg.sender?.name || (msg.isFromAdmin ? 'Admin' : 'Customer')} ·{' '}
                          {new Date(msg.createdAt).toLocaleString()}
                        </p>
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Reply Composer or Read-Only Notice */}
              {selectedPermissions.canReply && selectedTicket.status !== 'CLOSED' ? (
                <form
                  onSubmit={sendMessage}
                  className="p-3.5 border-t border-gray-200 bg-white flex gap-2"
                >
                  <input
                    type="text"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={
                      selectedTicket.channel === 'ADMIN_INTERNAL'
                        ? 'Write a direct reply to this administrator...'
                        : 'Write a reply to the customer...'
                    }
                    className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !message.trim()}
                    className="px-4 py-2.5 bg-purple-600 text-white rounded-xl text-sm font-semibold hover:bg-purple-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    Send
                  </button>
                </form>
              ) : (
                <div className="p-3.5 border-t border-gray-200 bg-gray-50 text-center text-xs text-gray-500">
                  {selectedTicket.status === 'CLOSED'
                    ? 'This ticket is closed.'
                    : selectedTicket.channel === 'CUSTOMER_SUPPORT'
                      ? 'Global Super Admins inspect customer tickets in read-only oversight mode. The local City or Regional Admin handles replies.'
                      : 'Only the sender and the specifically addressed administrator can reply to this internal ticket.'}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Targeted Admin-to-Admin Ticket Creation Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {isRegion ? 'Message a Specific Super Admin' : 'Request Support from an Admin'}
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Choose the exact administrator you want to message directly — no random routing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateInternalTicket} className="p-5 space-y-4">
              {createError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {createError}
                </div>
              )}

              {/* Recipient Tier Switcher (Bidirectional Pyramid) */}
              <div
                className={`grid gap-2 ${
                  isGlobal ? 'grid-cols-3' : 'grid-cols-2'
                }`}
              >
                {(isCity || isGlobal) && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecipientGroup('REGION');
                      setSelectedRecipientId(regionalRecipients[0]?.id || '');
                    }}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      recipientGroup === 'REGION'
                        ? 'bg-indigo-50 border-indigo-500 ring-2 ring-indigo-100'
                        : 'border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <p className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-indigo-600" />
                      Regional Admins ({regionalRecipients.length})
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {isGlobal
                        ? 'Message a specific Regional Admin directly'
                        : 'Escalate to a Regional Admin overseeing your area'}
                    </p>
                  </button>
                )}

                {(isRegion || isGlobal) && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecipientGroup('CITY');
                      setSelectedRecipientId(cityRecipients[0]?.id || '');
                    }}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      recipientGroup === 'CITY'
                        ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-100'
                        : 'border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <p className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-600" />
                      City Admins ({cityRecipients.length})
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {isGlobal
                        ? 'Message any City Admin directly'
                        : 'Follow up with a City Admin in your region'}
                    </p>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setRecipientGroup('GLOBAL');
                    setSelectedRecipientId(superRecipients[0]?.id || '');
                  }}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    recipientGroup === 'GLOBAL'
                      ? 'bg-purple-50 border-purple-500 ring-2 ring-purple-100'
                      : 'border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <p className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-purple-600" />
                    Super Admins ({superRecipients.length})
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Contact a specific Global Super Admin directly
                  </p>
                </button>
              </div>

              {/* Explicit Recipient Selector */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-2">
                  Select Specific{' '}
                  {recipientGroup === 'REGION'
                    ? 'Regional Admin'
                    : recipientGroup === 'CITY'
                      ? 'City Admin'
                      : 'Super Admin'}{' '}
                  *
                </label>
                {recipientsLoading ? (
                  <div className="py-6 text-center text-gray-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto" />
                  </div>
                ) : activeRecipientChoices.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    No active{' '}
                    {recipientGroup === 'REGION'
                      ? 'Regional Admins'
                      : recipientGroup === 'CITY'
                        ? 'City Admins in your scope'
                        : 'Super Admins'}{' '}
                    found.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {activeRecipientChoices.map((admin) => {
                      const selected = selectedRecipientId === admin.id;
                      return (
                        <button
                          key={admin.id}
                          type="button"
                          onClick={() => setSelectedRecipientId(admin.id)}
                          className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                            selected
                              ? 'bg-purple-50 border-purple-500 ring-2 ring-purple-100'
                              : 'bg-white border-gray-200 hover:border-purple-300'
                          }`}
                        >
                          <div>
                            <p className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                              {admin.name}
                              {admin.employeeNumber && (
                                <span className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded font-mono text-[10px]">
                                  {admin.employeeNumber}
                                </span>
                              )}
                              {admin.isDirectSupervisor && (
                                <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded text-[10px] font-bold">
                                  Direct Supervisor
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-gray-500">
                              {admin.jobTitle ||
                                (admin.adminTier === 'GLOBAL'
                                  ? 'Super Administrator'
                                  : admin.adminTier === 'REGION'
                                    ? `Regional Admin (${admin.adminScopeRegion || ''})`
                                    : `City Admin (${(admin.adminJurisdiction || []).join(', ')})`)}{' '}
                              · {admin.email}
                            </p>
                          </div>
                          <span
                            className={`w-4 h-4 rounded-full border-2 shrink-0 ${
                              selected ? 'bg-purple-600 border-purple-600' : 'border-gray-300'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 mb-1">Subject *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={200}
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="e.g., Restaurant payout escalation in Karabük"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) =>
                      setNewPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT')
                    }
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Message *</label>
                <textarea
                  required
                  minLength={3}
                  maxLength={2000}
                  rows={4}
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Describe the issue, order ID, or assistance needed..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-xl text-xs font-semibold hover:bg-gray-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !selectedRecipientId}
                  className="px-4 py-2 bg-purple-600 text-white rounded-xl text-xs font-bold hover:bg-purple-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {creating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Send Direct Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedTicket && isUserDetailsOpen && (
        <UserDetailsModal
          userId={selectedTicket.user.id}
          isOpen={isUserDetailsOpen}
          onClose={() => setIsUserDetailsOpen(false)}
          readOnly={isGlobal}
        />
      )}

      {inspectOrderId && (
        <OrderDetailModal
          orderId={inspectOrderId}
          isOpen={Boolean(inspectOrderId)}
          onClose={() => setInspectOrderId(null)}
        />
      )}
    </div>
  );
}
