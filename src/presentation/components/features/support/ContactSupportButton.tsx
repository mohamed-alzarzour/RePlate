// Contact Support Button with Issue Selector and Chat Window
'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  MessageSquare, 
  X, 
  Send, 
  Loader2,
  User,
  ShoppingBag,
  CreditCard,
  Ticket,
  HelpCircle,
  ChevronRight
} from 'lucide-react';

interface Message {
  id: string;
  content: string;
  isFromAdmin: boolean;
  createdAt: string;
}

type IssueType = 'ACCOUNT' | 'ORDER' | 'PAYMENT' | 'COUPON' | 'OTHER';

const ISSUE_OPTIONS: { type: IssueType; label: string; icon: React.ReactNode }[] = [
  { type: 'ACCOUNT', label: 'Account Issues', icon: <User className="w-5 h-5" /> },
  { type: 'ORDER', label: 'Order Problems', icon: <ShoppingBag className="w-5 h-5" /> },
  { type: 'PAYMENT', label: 'Payment Issues', icon: <CreditCard className="w-5 h-5" /> },
  { type: 'COUPON', label: 'Coupon Problems', icon: <Ticket className="w-5 h-5" /> },
  { type: 'OTHER', label: 'Other Questions', icon: <HelpCircle className="w-5 h-5" /> },
];

const ACTIVE_TICKET_STORAGE_KEY = 'replate_active_support_ticket';

export function ContactSupportButton() {
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState<'select' | 'describe' | 'chat'>('select');
  const [selectedIssue, setSelectedIssue] = useState<IssueType | null>(null);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Restore active ticket from sessionStorage on mount so closing/reopening keeps live chat state
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const saved = sessionStorage.getItem(ACTIVE_TICKET_STORAGE_KEY);
        if (saved) {
          setTicketId(saved);
          setStep('chat');
        }
      } catch {
        // Ignore storage errors
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Poll for new messages
  useEffect(() => {
    if (!ticketId || step !== 'chat') return;

    const fetchMessages = async () => {
      try {
        const response = await fetch(`/api/support/tickets/${ticketId}/messages`);
        const data = await response.json();
        if (response.ok) {
          setMessages(data.messages);
        }
      } catch (err) {
        console.error('Failed to fetch messages:', err);
      }
    };

    fetchMessages();
    const interval = setInterval(fetchMessages, 5000); // Poll every 5 seconds

    return () => clearInterval(interval);
  }, [ticketId, step]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSelectIssue = (type: IssueType) => {
    setSelectedIssue(type);
    setSubject(ISSUE_OPTIONS.find((o) => o.type === type)?.label || '');
    setSubmitError(null);
    setStep('describe');
  };

  const handleSubmitIssue = async () => {
    if (!selectedIssue || !description.trim()) return;

    setIsLoading(true);
    setSubmitError(null);
    try {
      const response = await fetch('/api/support/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issueType: selectedIssue,
          subject: subject.trim() || undefined,
          initialMessage: description.trim(),
        }),
      });

      const data = await response.json();
      if (response.ok) {
        setTicketId(data.ticket.id);
        try {
          sessionStorage.setItem(ACTIVE_TICKET_STORAGE_KEY, data.ticket.id);
        } catch {
          // Ignore storage errors
        }
        setStep('chat');
        setMessages([{
          id: 'initial',
          content: description.trim(),
          isFromAdmin: false,
          createdAt: new Date().toISOString(),
        }]);
      } else {
        setSubmitError(data.error || 'Could not create support ticket. Please try again.');
      }
    } catch (err) {
      console.error('Failed to create conversation:', err);
      setSubmitError('Network error while starting support chat.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!ticketId || !newMessage.trim()) return;

    const messageContent = newMessage;
    setNewMessage('');
    setIsSending(true);

    // Optimistic update
    const tempMessage: Message = {
      id: `temp-${Date.now()}`,
      content: messageContent,
      isFromAdmin: false,
      createdAt: new Date().toISOString(),
    };
    setMessages(prev => [...prev, tempMessage]);

    try {
      const response = await fetch(`/api/support/tickets/${ticketId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: messageContent }),
      });

      if (!response.ok) {
        throw new Error('Failed to send');
      }
    } catch (err) {
      console.error('Failed to send message:', err);
      // Remove optimistic message on failure
      setMessages(prev => prev.filter(m => m.id !== tempMessage.id));
    } finally {
      setIsSending(false);
    }
  };

  // Closing modal minimizes it while preserving active chat ticket across toggles
  const handleClose = () => {
    setIsOpen(false);
  };

  const handleStartNewTicket = () => {
    try {
      sessionStorage.removeItem(ACTIVE_TICKET_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setStep('select');
    setSelectedIssue(null);
    setSubject('');
    setDescription('');
    setSubmitError(null);
    setTicketId(null);
    setMessages([]);
  };

  return (
    <>
      {/* Floating Button */}
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 p-4 bg-green-600 text-white rounded-full shadow-lg hover:bg-green-700 transition-all hover:scale-105 z-40"
        aria-label="Contact Support"
      >
        <MessageSquare className="w-6 h-6" />
      </button>

      {/* Modal */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 p-4"
            onClick={handleClose}
          >
            <motion.div
              initial={{ scale: 0.95, y: 20, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 20, opacity: 0 }}
              className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between p-4 border-b bg-green-600 text-white">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-5 h-5" />
                  <h3 className="font-bold">
                    {step === 'select' && 'Contact Support'}
                    {step === 'describe' && 'Describe Your Issue'}
                    {step === 'chat' && 'Support Chat'}
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  {step === 'chat' && (
                    <button
                      type="button"
                      onClick={handleStartNewTicket}
                      className="px-2.5 py-1 bg-white/15 hover:bg-white/25 rounded-lg text-xs font-semibold transition-colors"
                    >
                      New Ticket
                    </button>
                  )}
                  <button
                    onClick={handleClose}
                    className="p-1 hover:bg-white/20 rounded-full transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Content */}
              <div className="max-h-[70vh] overflow-y-auto">
                {/* Step 1: Issue Selection */}
                {step === 'select' && (
                  <div className="p-4 space-y-2">
                    <p className="text-gray-600 text-sm mb-4">
                      What do you need help with?
                    </p>
                    {ISSUE_OPTIONS.map((option) => (
                      <button
                        key={option.type}
                        onClick={() => handleSelectIssue(option.type)}
                        className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-green-100 text-green-600 rounded-lg">
                            {option.icon}
                          </div>
                          <span className="font-medium">{option.label}</span>
                        </div>
                        <ChevronRight className="w-5 h-5 text-gray-400" />
                      </button>
                    ))}
                  </div>
                )}

                {/* Step 2: Describe Issue */}
                {step === 'describe' && (
                  <div className="p-4 space-y-4">
                    <div className="flex items-center gap-2 p-3 bg-green-50 rounded-xl">
                      {ISSUE_OPTIONS.find(o => o.type === selectedIssue)?.icon}
                      <span className="font-medium text-green-800">
                        {ISSUE_OPTIONS.find(o => o.type === selectedIssue)?.label}
                      </span>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        Subject
                      </label>
                      <input
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        maxLength={200}
                        placeholder="Short summary of your issue..."
                        className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        Please describe your issue
                      </label>
                      <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Tell us what's happening..."
                        rows={4}
                        className="w-full px-4 py-3 border border-gray-200 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    {submitError && (
                      <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-medium">
                        {submitError}
                      </div>
                    )}

                    <div className="flex gap-3">
                      <button
                        onClick={() => setStep('select')}
                        className="flex-1 py-3 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
                      >
                        Back
                      </button>
                      <button
                        onClick={handleSubmitIssue}
                        disabled={!description.trim() || isLoading}
                        className="flex-1 py-3 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Starting...
                          </>
                        ) : (
                          'Start Chat'
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 3: Chat Window */}
                {step === 'chat' && (
                  <div className="flex flex-col h-[400px]">
                    {/* Messages */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex ${msg.isFromAdmin ? 'justify-start' : 'justify-end'}`}
                        >
                          <div
                            className={`max-w-[80%] p-3 rounded-2xl ${
                              msg.isFromAdmin
                                ? 'bg-gray-100 text-gray-900 rounded-tl-sm'
                                : 'bg-green-600 text-white rounded-tr-sm'
                            }`}
                          >
                            <p className="text-sm">{msg.content}</p>
                            <p className={`text-xs mt-1 ${msg.isFromAdmin ? 'text-gray-500' : 'text-green-200'}`}>
                              {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </p>
                          </div>
                        </div>
                      ))}
                      <div ref={messagesEndRef} />
                    </div>

                    {/* Message Input */}
                    <div className="p-4 border-t">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newMessage}
                          onChange={(e) => setNewMessage(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                          placeholder="Type a message..."
                          className="flex-1 px-4 py-2 border border-gray-200 rounded-full focus:outline-none focus:ring-2 focus:ring-green-500"
                        />
                        <button
                          onClick={handleSendMessage}
                          disabled={!newMessage.trim() || isSending}
                          className="p-2 bg-green-600 text-white rounded-full hover:bg-green-700 transition-colors disabled:opacity-50"
                        >
                          {isSending ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : (
                            <Send className="w-5 h-5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
