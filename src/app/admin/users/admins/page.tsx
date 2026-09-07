'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { 
  Users, 
  Plus, 
  MapPin, 
  Shield, 
  Trash2, 
  Loader2,
  X,
  Check
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  adminJurisdiction: string[];
  createdAt: string;
}

export default function AdminManagementPage() {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [jurisdictionInput, setJurisdictionInput] = useState('');
  const [jurisdictions, setJurisdictions] = useState<string[]>([]);

  const { register, handleSubmit, reset } = useForm();
  
  const fetchAdmins = async () => {
    try {
      const res = await fetch('/api/admin/manage-admins');
      if (res.ok) {
        const data = await res.json();
        setAdmins(data.admins);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmins();
  }, []);

  const addJurisdiction = () => {
      if (jurisdictionInput.trim() && !jurisdictions.includes(jurisdictionInput.trim())) {
          setJurisdictions([...jurisdictions, jurisdictionInput.trim()]);
          setJurisdictionInput('');
      }
  };

  const removeJurisdiction = (city: string) => {
      setJurisdictions(jurisdictions.filter(c => c !== city));
  };

  const onSubmit = async (data: any) => {
      try {
          const res = await fetch('/api/admin/manage-admins', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                  ...data,
                  adminJurisdiction: jurisdictions
              })
          });
          
          if (res.ok) {
              fetchAdmins();
              setIsModalOpen(false);
              reset();
              setJurisdictions([]);
          } else {
              const err = await res.json();
              alert(err.error);
          }
      } catch (err) {
          alert('Failed to create admin');
      }
  };

  if (loading) return <div className="p-8"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-8">
        <div>
           <h1 className="text-3xl font-bold flex items-center gap-2">
               <Shield className="w-8 h-8 text-purple-600" />
               Admin Management
           </h1>
           <p className="text-gray-500">Manage system administrators and regional assignments</p>
        </div>
        <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 bg-purple-600 text-white rounded-xl font-medium hover:bg-purple-700 transition-colors flex items-center gap-2 shadow-sm"
        >
            <Plus className="w-5 h-5" />
            New Admin
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
         <table className="w-full">
             <thead className="bg-gray-50 border-b border-gray-100">
                 <tr>
                     <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">User</th>
                     <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Role</th>
                     <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Jurisdiction</th>
                     <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Date Added</th>
                 </tr>
             </thead>
             <tbody className="divide-y divide-gray-100">
                 {admins.map(admin => (
                     <tr key={admin.id} className="hover:bg-gray-50">
                         <td className="px-6 py-4">
                             <div>
                                 <p className="font-bold text-gray-900">{admin.name}</p>
                                 <p className="text-sm text-gray-500">{admin.email}</p>
                             </div>
                         </td>
                         <td className="px-6 py-4">
                             <span className="px-2 py-1 rounded-full text-xs font-bold uppercase bg-blue-100 text-blue-700">
                                 {admin.role.replace('_', ' ')}
                             </span>
                         </td>
                         <td className="px-6 py-4">
                             <div className="flex flex-wrap gap-1">
                                 {admin.adminJurisdiction.length > 0 ? (
                                     admin.adminJurisdiction.map(city => (
                                         <span key={city} className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-xs border border-gray-200">
                                             {city}
                                         </span>
                                     ))
                                 ) : (
                                     <span className="text-gray-400 italic text-sm">Global / None</span>
                                 )}
                             </div>
                         </td>
                         <td className="px-6 py-4 text-sm text-gray-500">
                             {new Date(admin.createdAt).toLocaleDateString()}
                         </td>
                     </tr>
                 ))}
             </tbody>
         </table>
      </div>

      <AnimatePresence>
          {isModalOpen && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                  <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden"
                  >
                        <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                            <h3 className="text-xl font-bold">Create New Admin</h3>
                            <button onClick={() => setIsModalOpen(false)}><X className="text-gray-400 hover:text-gray-600" /></button>
                        </div>
                        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
                                <input {...register('name', { required: true })} className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 outline-none" placeholder="John Doe" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                                <input {...register('email', { required: true })} type="email" className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 outline-none" placeholder="john@example.com" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Temporary Password</label>
                                <input {...register('password', { required: true })} type="password" className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 outline-none" placeholder="••••••••" />
                            </div>
                            
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Jurisdiction (Cities)</label>
                                <div className="flex gap-2 mb-2">
                                    <input 
                                        value={jurisdictionInput}
                                        onChange={e => setJurisdictionInput(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addJurisdiction())}
                                        className="flex-1 px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 outline-none" 
                                        placeholder="e.g. New York" 
                                    />
                                    <button type="button" onClick={addJurisdiction} className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200">Add</button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {jurisdictions.map(city => (
                                        <span key={city} className="px-2 py-1 bg-purple-50 text-purple-700 rounded-lg text-sm flex items-center gap-1 border border-purple-100">
                                            {city}
                                            <button type="button" onClick={() => removeJurisdiction(city)}><X className="w-3 h-3" /></button>
                                        </span>
                                    ))}
                                </div>
                            </div>

                            <button type="submit" className="w-full py-3 bg-purple-600 text-white rounded-xl font-bold hover:bg-purple-700 mt-4">
                                Create Admin User
                            </button>
                        </form>
                  </motion.div>
              </div>
          )}
      </AnimatePresence>
    </div>
  );
}
