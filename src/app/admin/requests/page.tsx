'use client';

import { useState, useEffect } from 'react';
import { Check, X, Loader2, MessageSquare, AlertCircle, ArrowRight, User } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ModificationRequest {
  id: string;
  type: 'INFO_UPDATE' | 'MENU_UPDATE' | 'NEW_MENU_ITEM';
  data: any;
  originalData: any;
  status: string;
  createdAt: string;
  adminNote?: string;
  targetCity: string;
  isUnassigned?: boolean;
  restaurant: {
    name: string;
    owner: { email: string };
  };
}

// Diff Helper
function DiffView({ original, proposed }: { original: any, proposed: any }) {
    if (!original && !proposed) return null;
    
    // For NEW_MENU_ITEM, we only have proposed usually
    if (!original && proposed) {
        return (
            <div className="bg-green-50 p-4 rounded-lg border border-green-100">
                <h4 className="text-xs font-bold text-green-700 uppercase mb-2">New Item Proposal</h4>
                <pre className="text-sm overflow-auto max-h-60 text-green-900 whitespace-pre-wrap font-mono">
                    {JSON.stringify(proposed, null, 2)}
                </pre>
            </div>
        );
    }

    const keys = new Set([...Object.keys(original || {}), ...Object.keys(proposed || {})]);
    
    return (
        <div className="grid grid-cols-2 gap-4">
            <div className="bg-red-50 p-4 rounded-lg border border-red-100">
                <h4 className="text-xs font-bold text-red-700 uppercase mb-2">Current Value</h4>
                {Array.from(keys).map(key => (
                    <div key={`orig-${key}`} className="mb-2">
                         <span className="text-xs font-semibold text-gray-500">{key}:</span>
                         <div className="text-sm font-mono text-gray-800 break-all">
                             {typeof original?.[key] === 'object' 
                                ? JSON.stringify(original?.[key]) 
                                : String(original?.[key] ?? 'N/A')}
                         </div>
                    </div>
                ))}
            </div>
            <div className="bg-green-50 p-4 rounded-lg border border-green-100">
                <h4 className="text-xs font-bold text-green-700 uppercase mb-2">Proposed Value</h4>
                 {Array.from(keys).map(key => {
                     const isChanged = JSON.stringify(original?.[key]) !== JSON.stringify(proposed?.[key]);
                     return (
                        <div key={`prop-${key}`} className={`mb-2 ${isChanged ? 'bg-green-100 -mx-2 px-2 rounded' : ''}`}>
                            <span className="text-xs font-semibold text-gray-500">{key}:</span>
                            <div className="text-sm font-mono text-gray-800 break-all">
                                {typeof proposed?.[key] === 'object' 
                                    ? JSON.stringify(proposed?.[key]) 
                                    : String(proposed?.[key] ?? 'N/A')}
                            </div>
                        </div>
                     );
                 })}
            </div>
        </div>
    );
}

export default function AdminRequestsPage() {
  const [requests, setRequests] = useState<ModificationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Action State
  const [activeRequest, setActiveRequest] = useState<ModificationRequest | null>(null);
  const [actionType, setActionType] = useState<'REJECT' | 'REQUEST_CHANGES' | null>(null);
  const [note, setNote] = useState('');
  const [processing, setProcessing] = useState(false);

  const fetchRequests = async () => {
    try {
      const res = await fetch('/api/admin/modification-requests');
      if (res.ok) {
        const json = await res.json();
        setRequests(json.requests);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const executeAction = async (id: string, action: 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES', noteVal?: string) => {
    if (processing) return;
    setProcessing(true);
    
    try {
      const res = await fetch(`/api/admin/modification-requests/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, note: noteVal }),
      });

      if (res.ok) {
        setRequests(prev => prev.filter(r => r.id !== id));
        closeModal();
      } else {
        const d = await res.json();
        alert(`Failed: ${d.error}`);
      }
    } catch (err) {
      alert('Error performing action');
    } finally {
      setProcessing(false);
    }
  };

  const openActionModal = (req: ModificationRequest, type: 'REJECT' | 'REQUEST_CHANGES') => {
      setActiveRequest(req);
      setActionType(type);
      setNote('');
  };

  const closeModal = () => {
      setActiveRequest(null);
      setActionType(null);
      setNote('');
  };

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold">Pending Change Requests</h1>
          <button onClick={fetchRequests} className="text-sm text-blue-600 hover:underline">Refresh</button>
      </div>
      
      {requests.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 rounded-xl border border-dashed border-gray-300">
            <Check className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 font-medium">All caught up! No pending requests.</p>
        </div>
      ) : (
        <div className="grid gap-6">
            {requests.map(req => (
                <motion.div 
                    key={req.id} 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden"
                >
                    {/* Header */}
                    <div className="p-4 border-b border-gray-100 flex justify-between items-start bg-gray-50/50">
                        <div className="flex gap-4 items-start">
                             <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold shrink-0">
                                {req.restaurant.name.charAt(0)}
                             </div>
                             <div>
                                <h3 className="font-bold text-gray-900">{req.restaurant.name}</h3>
                                <div className="flex items-center gap-2 text-sm text-gray-500">
                                    <User className="w-3 h-3" />
                                    {req.restaurant.owner.email}
                                    <span className="text-gray-300">|</span>
                                    <span>{req.targetCity}</span>
                                </div>
                                {req.isUnassigned && (
                                    <div className="mt-1 flex items-center gap-1 text-xs text-red-600 font-bold bg-red-50 px-2 py-0.5 rounded border border-red-100">
                                        <AlertCircle className="w-3 h-3" />
                                        Unassigned Region
                                    </div>
                                )}
                             </div>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                             <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide border ${
                                 req.type === 'NEW_MENU_ITEM' ? 'bg-purple-100 text-purple-700 border-purple-200' : 'bg-blue-100 text-blue-700 border-blue-200'
                             }`}>
                                {req.type.replace('_', ' ')}
                             </span>
                             <span className="text-xs text-gray-400">
                                {new Date(req.createdAt).toLocaleDateString()}
                             </span>
                        </div>
                    </div>

                    {/* Content */}
                    <div className="p-6">
                        <DiffView original={req.originalData} proposed={req.data} />
                        
                        {req.adminNote && (
                            <div className="mt-4 p-3 bg-gray-100 rounded text-sm text-gray-600 italic border-l-4 border-gray-300">
                                Note: {req.adminNote}
                            </div>
                        )}
                    </div>

                    {/* Actions */}
                    <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
                        <button
                            onClick={() => openActionModal(req, 'REQUEST_CHANGES')}
                            className="px-4 py-2 bg-white border border-orange-200 text-orange-700 rounded-lg hover:bg-orange-50 font-medium text-sm flex items-center gap-2"
                        >
                            <MessageSquare className="w-4 h-4" /> Request Changes
                        </button>
                        <button
                            onClick={() => openActionModal(req, 'REJECT')}
                            className="px-4 py-2 bg-white border border-red-200 text-red-600 rounded-lg hover:bg-red-50 font-medium text-sm flex items-center gap-2"
                        >
                            <X className="w-4 h-4" /> Reject
                        </button>
                        <button
                            onClick={() => {
                                if(confirm('Approve these changes?')) executeAction(req.id, 'APPROVE');
                            }}
                            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium text-sm flex items-center gap-2 shadow-sm"
                        >
                            <Check className="w-4 h-4" /> Approve
                        </button>
                    </div>
                </motion.div>
            ))}
        </div>
      )}

      {/* Action Modal */}
      <AnimatePresence>
        {activeRequest && actionType && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                <motion.div 
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.9, opacity: 0 }}
                    className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
                >
                    <div className="p-6">
                        <h3 className="text-lg font-bold text-gray-900 mb-2">
                            {actionType === 'REJECT' ? 'Reject Request' : 'Request Changes'}
                        </h3>
                        <p className="text-sm text-gray-500 mb-4">
                            {actionType === 'REJECT' 
                                ? 'Please provide a reason for rejecting this request.' 
                                : 'Please describe what changes are needed.'}
                        </p>
                        
                        <textarea
                            value={note}
                            onChange={e => setNote(e.target.value)}
                            placeholder="Enter your feedback here..."
                            className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none h-32 resize-none"
                            autoFocus
                        />
                    </div>
                    <div className="p-4 bg-gray-50 flex justify-end gap-3">
                        <button 
                            onClick={closeModal}
                            className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-medium"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={() => executeAction(activeRequest.id, actionType, note)}
                            disabled={!note.trim() || processing}
                            className={`px-4 py-2 text-white rounded-lg font-medium flex items-center gap-2 ${
                                actionType === 'REJECT' ? 'bg-red-600 hover:bg-red-700' : 'bg-orange-500 hover:bg-orange-600'
                            } disabled:opacity-50`}
                        >
                            {processing && <Loader2 className="w-4 h-4 animate-spin" />}
                            {actionType === 'REJECT' ? 'Reject' : 'Send Request'}
                        </button>
                    </div>
                </motion.div>
            </div>
        )}
      </AnimatePresence>
    </div>
  );
}
