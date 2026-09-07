'use client';

import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { 
  Save, 
  MapPin, 
  Clock, 
  Info, 
  UtensilsCrossed, 
  AlertCircle,
  Loader2,
  Check,
  CreditCard,
  Wifi,
  Users,
  Globe,
  Facebook,
  Instagram,
  Twitter,
  DollarSign
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { DualImageInput } from '../../common/DualImageInput';

// --- Type Definitions ---
interface RestaurantSettingsFormData {
  // General
  name: string;
  description: string;
  phone: string;
  website: string;
  email?: string;

  // Location
  address: string; // Street
  buildingNo: string;
  floor: string;
  suite: string; // Flat/Unit
  city: string;
  state: string;
  zipCode: string;
  country: string;
  latitude: number;
  longitude: number;
  
  // Details
  cuisineTags: string[];
  priceRange: string;
  paymentMethods: string[];
  amenities: string[];
  capacity: number;
  socialMedia: {
      facebook: string;
      instagram: string;
      twitter: string;
  };
  
  // Visuals
  coverImage: string;
  themeColor: string;
  
  // Schedule
  operatingHours: {
    day: string;
    openTime: string;
    closeTime: string;
    isClosed: boolean;
  }[];
}

const DEFAULT_DATA: RestaurantSettingsFormData = {
  name: '', description: '', phone: '', website: '',
  address: '', buildingNo: '', floor: '', suite: '', city: 'Riyadh', state: 'Riyadh', zipCode: '', country: 'Saudi Arabia', latitude: 0, longitude: 0,
  cuisineTags: [], priceRange: '$$', paymentMethods: [], amenities: [], capacity: 0,
  socialMedia: { facebook: '', instagram: '', twitter: '' },
  coverImage: '', themeColor: '#22C55E',
  operatingHours: [
    { day: 'Monday', openTime: '10:00', closeTime: '22:00', isClosed: false },
    { day: 'Tuesday', openTime: '10:00', closeTime: '22:00', isClosed: false },
    { day: 'Wednesday', openTime: '10:00', closeTime: '22:00', isClosed: false },
    { day: 'Thursday', openTime: '10:00', closeTime: '22:00', isClosed: false },
    { day: 'Friday', openTime: '10:00', closeTime: '23:00', isClosed: false },
    { day: 'Saturday', openTime: '10:00', closeTime: '23:00', isClosed: false },
    { day: 'Sunday', openTime: '11:00', closeTime: '21:00', isClosed: false },
  ]
};

const AMENITIES_LIST = ['Wifi', 'Outdoor Seating', 'Parking', 'Wheelchair Accessible', 'Pet Friendly', 'Live Music', 'Bar'];
const PAYMENT_METHODS = ['Cash', 'Credit Card', 'Mada', 'Apple Pay', 'Google Pay'];
// Using expanded list (truncated for brevity in prompt, effectively same as before)
const CUISINES = [
  'American', 'Asian', 'Bakery', 'BBQ', 'Brazilian', 'Breakfast', 'Burgers', 
  'Cajun', 'Caribbean', 'Chicken', 'Chinese', 'Coffee', 'Comfort Food', 
  'Desserts', 'Ethiopian', 'European', 'Fast Food', 'French', 'German', 
  'Gluten-Free', 'Greek', 'Halal', 'Hawaiian', 'Healthy', 'Ice Cream', 
  'Indian', 'Italian', 'Japanese', 'Juice Bar', 'Korean', 'Kosher', 
  'Latin American', 'Lebanese', 'Mediterranean', 'Mexican', 'Middle Eastern', 
  'Moroccan', 'Organic', 'Peruvian', 'Pizza', 'Poke', 'Ramen', 'Russian', 
  'Salad', 'Sandwiches', 'Seafood', 'Smoothies', 'Soul Food', 'Soup', 
  'Spanish', 'Steak', 'Street Food', 'Sushi', 'Thai', 'Turkish', 'Vegan', 
  'Vegetarian', 'Vegetarian Friendly', 'Vietnamese', 'Wings'
];

const CITIES = ['Riyadh', 'Jeddah', 'Dammam', 'Mecca', 'Medina', 'Khobar', 'Tabuk', 'Abha', 'Qassim', 'Other'];
const COUNTRIES = ['Saudi Arabia', 'UAE', 'Kuwait', 'Bahrain', 'Qatar', 'Oman', 'Turkey', 'Syria', 'USA', 'UK', 'Other'];

interface RestaurantSettingsProps {
    restaurantId?: string;
    onUpdate?: () => void;
}

export function RestaurantSettings({ restaurantId, onUpdate }: RestaurantSettingsProps) {
  const [activeTab, setActiveTab] = useState<'general' | 'location' | 'details' | 'schedule'>('general');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingRequest, setPendingRequest] = useState<any>(null);

  const { register, handleSubmit, setValue, watch, reset, control, formState: { errors, isDirty } } = useForm<RestaurantSettingsFormData>({
    defaultValues: DEFAULT_DATA,
  });

  // Fetch Data
  useEffect(() => {
    async function fetchData() {
      try {
        setIsLoading(true);
        const response = await fetch('/api/restaurant');
        const data = await response.json();
        
        if (data.restaurant) {
          const r = data.restaurant;
          setPendingRequest(data.pendingRequest || null);
          
          // Determine source: request data (for resubmit) or live data
          const source = (data.pendingRequest && (data.pendingRequest.status === 'CHANGES_REQUESTED' || data.pendingRequest.status === 'PENDING')) 
            ? { ...r, ...data.pendingRequest.data } // Merge request data
            : r;
          
          if (data.pendingRequest?.data?.address) {
              // If address is object in JSON, merge it
              Object.assign(source, data.pendingRequest.data.address);
          }

          const social = source.socialMedia || {};
          
          reset({
            name: source.name || '',
            description: source.description || '',
            phone: source.phone || '',
            website: source.website || '',
            email: source.email || '',
            
            address: source.address || '', // Street
            buildingNo: source.buildingNo || '',
            floor: source.floor || '',
            suite: source.suite || '',
            city: source.city || 'Riyadh',
            state: source.state || '',
            zipCode: source.zipCode || '',
            country: source.country || 'Saudi Arabia',
            latitude: source.latitude || 0,
            longitude: source.longitude || 0,
            
            cuisineTags: source.enabledCategories || [], 
            priceRange: source.priceRange || '$$',
            paymentMethods: source.paymentMethods || [],
            amenities: source.amenities || [],
            capacity: source.capacity || 0,
            socialMedia: {
                facebook: social.facebook || '',
                instagram: social.instagram || '',
                twitter: social.twitter || ''
            },
            
            coverImage: source.coverImage || '',
            themeColor: source.themeColor || '#22C55E',
            
            operatingHours: mapHours(source.operatingHours)
          });
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    }
    fetchData();
  }, [reset]);

  const mapHours = (hours: any[]) => {
      if (!hours || hours.length === 0) return DEFAULT_DATA.operatingHours;
       const dayFormatMap: Record<string, string> = {
            'MONDAY': 'Monday', 'TUESDAY': 'Tuesday', 'WEDNESDAY': 'Wednesday',
            'THURSDAY': 'Thursday', 'FRIDAY': 'Friday', 'SATURDAY': 'Saturday', 'SUNDAY': 'Sunday',
          };
      const mapped = hours.map(h => ({
         day: dayFormatMap[h.dayOfWeek] || h.dayOfWeek,
         openTime: h.openTime || '10:00', closeTime: h.closeTime || '22:00', isClosed: h.isClosed ?? false
      }));
       const dayOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
       return mapped.sort((a, b) => dayOrder.indexOf(a.day) - dayOrder.indexOf(b.day));
  };

  const isPending = pendingRequest?.status === 'PENDING';
  const isChangesRequested = pendingRequest?.status === 'CHANGES_REQUESTED';
  const isDisabled = false; 

  const onSubmit = async (formData: RestaurantSettingsFormData) => {
      setIsSaving(true);
      setError(null);
      try {
          const payload = {
              ...formData,
              enabledCategories: formData.cuisineTags,
              socialMedia: formData.socialMedia,
              address: {
                  street: formData.address,
                  buildingNo: formData.buildingNo,
                  floor: formData.floor,
                  suite: formData.suite,
                  city: formData.city,
                  state: formData.state,
                  zipCode: formData.zipCode,
                  country: formData.country
              }
          };
          
          const res = await fetch('/api/restaurant', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
          });
          
          if (!res.ok) throw new Error('Failed to save');
          
          const result = await res.json();
          if (result.pendingApproval) setPendingRequest({ status: 'PENDING' });
          
          setShowSuccess(true);
          setTimeout(() => setShowSuccess(false), 3000);
          onUpdate?.();
      } catch (err) {
          setError('Failed to save settings');
      } finally {
          setIsSaving(false);
      }
  };

  const tabs = [
      { id: 'general', label: 'General Info', icon: Info },
      { id: 'location', label: 'Location', icon: MapPin },
      { id: 'details', label: 'Details & Amenities', icon: UtensilsCrossed },
      { id: 'schedule', label: 'Hours', icon: Clock },
  ];

  if (isLoading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="max-w-5xl mx-auto">
        {pendingRequest && (
        <div className={`mb-6 p-4 rounded-xl border flex items-start gap-3 ${
            isChangesRequested ? 'bg-orange-50 border-orange-200 text-orange-800' : 'bg-blue-50 border-blue-200 text-blue-800'
        }`}>
            <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
            <div>
                <h4 className="font-bold text-sm uppercase tracking-wide mb-1">
                    {isChangesRequested ? 'Action Required' : 'Changes Under Review'}
                </h4>
                <p className="text-sm">
                    {isChangesRequested 
                        ? 'An admin has requested changes. Please edit and resubmit.' 
                        : 'You have a pending review. Any new changes will be added to your existing request.'}
                </p>
                {isChangesRequested && pendingRequest.adminNote && (
                    <div className="mt-3 p-3 bg-white/50 rounded-lg text-sm border border-orange-100">
                        <span className="font-semibold">Admin Note:</span> {pendingRequest.adminNote}
                    </div>
                )}
            </div>
        </div>
        )}
        
        <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: showSuccess ? 1 : 0, y: showSuccess ? 0 : -20 }}
            className="fixed top-20 right-4 bg-green-500 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 z-50 pointer-events-none"
        >
            <Check className="w-5 h-5" />
            Settings saved successfully!
        </motion.div>

        <form onSubmit={handleSubmit(onSubmit)}>
            
            <div className="flex gap-2 mb-6 border-b border-gray-200 pb-1 overflow-x-auto">
                {tabs.map(tab => {
                    const Icon = tab.icon;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id as any)}
                            className={`flex items-center gap-2 px-4 py-3 font-medium text-sm rounded-t-lg transition-all ${
                                activeTab === tab.id 
                                    ? 'bg-white border-b-2 border-orange-500 text-orange-600' 
                                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                            }`}
                        >
                            <Icon className="w-4 h-4" />
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            <fieldset disabled={isDisabled} className="group-disabled:opacity-60">
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 min-h-[400px]">
                    
                    {activeTab === 'general' && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 max-w-2xl">
                             <div>
                                <DualImageInput 
                                    label="Cover Image"
                                    value={watch('coverImage')}
                                    onChange={(url) => setValue('coverImage', url || '', { shouldDirty: true })}
                                    endpoint="restaurantBanner"
                                />
                             </div>
                             <div className="grid md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Restaurant Name</label>
                                    <input {...register('name', { required: true })} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" placeholder="e.g. The Burger Joint" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
                                    <input {...register('phone', { required: true })} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" placeholder="+966 50 123 4567" />
                                </div>
                             </div>
                             <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                                <textarea {...register('description')} rows={4} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" placeholder="Tell us about your restaurant..." />
                             </div>
                             <div className="grid md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Website</label>
                                    <div className="relative">
                                        <Globe className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
                                        <input {...register('website')} className="w-full pl-10 p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" placeholder="https://example.com" />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Contact Email</label>
                                    <input {...register('email')} type="email" className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" placeholder="contact@example.com" />
                                </div>
                             </div>
                             
                             <div>
                                 <h4 className="font-semibold text-gray-900 mb-4 mt-8">Social Media</h4>
                                 <div className="space-y-3">
                                    <div className="flex items-center gap-2">
                                        <Facebook className="w-5 h-5 text-blue-600" />
                                        <input {...register('socialMedia.facebook')} className="flex-1 p-2 border rounded-lg text-sm" placeholder="Facebook URL" />
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Instagram className="w-5 h-5 text-pink-600" />
                                        <input {...register('socialMedia.instagram')} className="flex-1 p-2 border rounded-lg text-sm" placeholder="Instagram URL" />
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Twitter className="w-5 h-5 text-blue-400" />
                                        <input {...register('socialMedia.twitter')} className="flex-1 p-2 border rounded-lg text-sm" placeholder="Twitter/X URL" />
                                    </div>
                                 </div>
                             </div>
                        </motion.div>
                    )}

                    {activeTab === 'location' && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 max-w-2xl">
                             <div className="grid md:grid-cols-2 gap-4">
                                 <div>
                                     <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                                     <select {...register('city', { required: true })} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-white">
                                        <option value="">Select City...</option>
                                        {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                                     </select>
                                 </div>
                                 <div>
                                     <label className="block text-sm font-medium text-gray-700 mb-1">Country</label>
                                     <select {...register('country', { required: true })} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-white">
                                        {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
                                     </select>
                                 </div>
                             </div>
                             <div>
                                 <label className="block text-sm font-medium text-gray-700 mb-1">Street Address</label>
                                 <input {...register('address', { required: true })} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" placeholder="e.g. King Fahd Rd" />
                             </div>
                             <div className="grid md:grid-cols-3 gap-4">
                                 <div>
                                     <label className="block text-sm font-medium text-gray-700 mb-1">Building No.</label>
                                     <input {...register('buildingNo')} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" placeholder="e.g. 12" />
                                 </div>
                                 <div>
                                     <label className="block text-sm font-medium text-gray-700 mb-1">Floor</label>
                                     <input {...register('floor')} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" placeholder="e.g. 2" />
                                 </div>
                                 <div>
                                     <label className="block text-sm font-medium text-gray-700 mb-1">Flat / Unit</label>
                                     <input {...register('suite')} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" placeholder="e.g. 204" />
                                 </div>
                             </div>
                             <div className="grid md:grid-cols-2 gap-4">
                                 <div>
                                     <label className="block text-sm font-medium text-gray-700 mb-1">State / Province</label>
                                     <input {...register('state')} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" placeholder="Province" />
                                 </div>
                                 <div>
                                     <label className="block text-sm font-medium text-gray-700 mb-1">ZIP / Postal Code</label>
                                     <input {...register('zipCode')} className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" placeholder="12345" />
                                 </div>
                             </div>
                        </motion.div>
                    )}

                    {activeTab === 'details' && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8 max-w-3xl">
                             <div className="grid md:grid-cols-2 gap-8">
                                 <div>
                                     <label className="block text-sm font-medium text-gray-700 mb-3">Price Range</label>
                                     <div className="flex gap-2">
                                         {['$', '$$', '$$$', '$$$$'].map(price => (
                                             <label key={price} className="cursor-pointer">
                                                 <input type="radio" {...register('priceRange')} value={price} className="peer sr-only" />
                                                 <span className="block px-4 py-2 border rounded-lg peer-checked:bg-green-500 peer-checked:text-white peer-checked:border-green-500 hover:bg-gray-50 transition-all font-bold text-center">
                                                     {price}
                                                 </span>
                                             </label>
                                         ))}
                                     </div>
                                 </div>
                                 <div>
                                     <label className="block text-sm font-medium text-gray-700 mb-1">Seating Capacity</label>
                                     <div className="flex items-center gap-2">
                                        <Users className="w-5 h-5 text-gray-400" />
                                        <input {...register('capacity', { valueAsNumber: true })} type="number" className="w-24 p-2 border rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" placeholder="0" />
                                        <span className="text-gray-500 text-sm">guests</span>
                                     </div>
                                 </div>
                             </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-3">Cuisines</label>
                                <div className="flex flex-wrap gap-2 h-48 overflow-y-auto p-2 border rounded-xl">
                                    {CUISINES.map(c => {
                                        const current = watch('cuisineTags');
                                        const isSelected = current.includes(c);
                                        return (
                                            <button
                                                key={c}
                                                type="button"
                                                onClick={() => {
                                                    const updated = isSelected ? current.filter(x => x !== c) : [...current, c];
                                                    setValue('cuisineTags', updated, { shouldDirty: true });
                                                }}
                                                className={`px-3 py-1.5 rounded-full text-sm border transition-all ${
                                                    isSelected ? 'bg-orange-100 border-orange-200 text-orange-800 font-medium' : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
                                                }`}
                                            >
                                                {c}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
                                    <CreditCard className="w-4 h-4" /> Payment Methods
                                </label>
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                    {PAYMENT_METHODS.map(method => (
                                        <label key={method} className="flex items-center gap-2 p-3 border rounded-lg cursor-pointer hover:bg-gray-50">
                                            <input 
                                                type="checkbox" 
                                                value={method} 
                                                {...register('paymentMethods')}
                                                className="w-4 h-4 text-orange-600 rounded focus:ring-orange-500" 
                                            />
                                            <span className="text-sm text-gray-700">{method}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                            
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
                                    <Wifi className="w-4 h-4" /> Amenities
                                </label>
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                    {AMENITIES_LIST.map(amenity => (
                                        <label key={amenity} className="flex items-center gap-2 p-3 border rounded-lg cursor-pointer hover:bg-gray-50">
                                            <input 
                                                type="checkbox" 
                                                value={amenity} 
                                                {...register('amenities')}
                                                className="w-4 h-4 text-orange-600 rounded focus:ring-orange-500" 
                                            />
                                            <span className="text-sm text-gray-700">{amenity}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        </motion.div>
                    )}

                    {activeTab === 'schedule' && (
                         <div className="space-y-4 max-w-2xl">
                             <div className="bg-yellow-50 p-4 rounded-lg flex gap-3 text-yellow-800 text-sm mb-4">
                                 <Clock className="w-5 h-5 flex-shrink-0" />
                                 <p>Set your regular operating hours. You can switch to "Nightly Rescue" mode manually from the dashboard for last-minute deals.</p>
                             </div>
                             {watch('operatingHours').map((day, index) => (
                                <div key={day.day} className="flex items-center gap-4 p-3 border rounded-lg hover:bg-gray-50 transition-colors">
                                    <div className="w-28 font-medium text-gray-900">{day.day}</div>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            {...register(`operatingHours.${index}.isClosed`)}
                                            className="w-4 h-4 rounded text-red-500 focus:ring-red-500"
                                        />
                                        <span className="text-sm text-gray-500">Closed</span>
                                    </label>
                                    
                                    {!watch(`operatingHours.${index}.isClosed`) && (
                                        <div className="flex items-center gap-2 ml-auto">
                                            <input
                                                type="time"
                                                {...register(`operatingHours.${index}.openTime`)}
                                                className="p-1 border rounded text-sm outline-none focus:border-orange-500"
                                            />
                                            <span className="text-gray-400">-</span>
                                            <input
                                                type="time"
                                                {...register(`operatingHours.${index}.closeTime`)}
                                                className="p-1 border rounded text-sm outline-none focus:border-orange-500"
                                            />
                                        </div>
                                    )}
                                </div>
                             ))}
                         </div>
                    )}
                </div>
            </fieldset>
            
            <div className="mt-6 flex justify-end gap-3">
                <button
                    type="button"
                    onClick={() => reset()}
                    className="px-6 py-3 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors"
                >
                    Reset
                </button>
                <motion.button
                    type="submit"
                    disabled={isSaving || !isDirty}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-orange-500 to-red-600 text-white rounded-xl font-bold hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                    {isChangesRequested ? 'Resubmit Changes' : 'Save Settings'}
                </motion.button>
            </div>
        </form>
    </div>
  );
}
