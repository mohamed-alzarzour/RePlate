'use client';

import { useState, useEffect } from 'react';
import { UploadDropzone } from '@/lib/uploadthing';
import Image from 'next/image';
import { Link2, Upload, X, Image as ImageIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface DualImageInputProps {
  value: string | null;
  onChange: (url: string | null) => void;
  endpoint?: 'menuItemImage' | 'restaurantBanner' | 'profilePicture'; // Typed endpoints from error message
  label?: string;
  className?: string;
}

export function DualImageInput({ 
  value, 
  onChange, 
  endpoint = 'menuItemImage',
  label = 'Image',
  className = ''
}: DualImageInputProps) {
  const [mode, setMode] = useState<'url' | 'upload'>('upload');
  const [urlInput, setUrlInput] = useState('');

  // Sync internal input state if value changes externally (and matches URL pattern)
  // Only sync if we are in URL mode or if value is a string (to prepopulate)
  useEffect(() => {
    if (value) {
      setUrlInput(value);
    }
  }, [value]);

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVal = e.target.value;
    setUrlInput(newVal);
    // Debounce or just pass? For simplicity pass immediately, form validation handles the rest.
    // If empty, pass null
    if (newVal.trim() === '') {
        onChange(null);
    } else {
        onChange(newVal);
    }
  };

  const handleRemove = () => {
    onChange(null);
    setUrlInput('');
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {label && <label className="block text-sm font-medium text-gray-700">{label}</label>}

      {/* Preview Area */}
      {value && (
        <div className="relative w-full h-48 rounded-xl overflow-hidden bg-gray-100 border border-gray-200 group">
          <Image 
            src={value} 
            alt="Preview"
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover" 
            onError={(e) => { (e.target as HTMLImageElement).src = '/images/placeholder-food.jpg'; }}
            unoptimized
          />
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <button
              type="button"
              onClick={handleRemove}
              className="bg-red-500 text-white px-4 py-2 rounded-lg font-medium hover:bg-red-600 transition-colors flex items-center gap-2"
            >
              <X className="w-4 h-4" />
              Remove Image
            </button>
          </div>
        </div>
      )}

      {/* Input Mode Toggle */}
      {!value && (
        <div className="bg-gray-50 p-1 rounded-xl flex gap-1 border border-gray-200 w-fit">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
              mode === 'upload' 
                ? 'bg-white text-gray-900 shadow-sm' 
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Upload className="w-4 h-4" />
            Upload File
          </button>
          <button
            type="button"
            onClick={() => setMode('url')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
              mode === 'url' 
                ? 'bg-white text-gray-900 shadow-sm' 
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Link2 className="w-4 h-4" />
            Enter URL
          </button>
        </div>
      )}

      {/* Input Area */}
      {!value && (
        <AnimatePresence mode="wait">
          {mode === 'upload' ? (
            <motion.div
              key="upload"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
            >
              <UploadDropzone
                endpoint={endpoint}
                onClientUploadComplete={(res: any) => {
                  if (res && res[0]) {
                    onChange(res[0].ufsUrl || res[0].url);
                  }
                }}
                onUploadError={(error: Error) => {
                  console.error('Upload Error:', error);
                  alert(`Upload failed: ${error.message}`);
                }}
                appearance={{
                  container: 'border-2 border-dashed border-gray-300 rounded-xl p-6 bg-white hover:border-orange-400 transition-colors cursor-pointer',
                  uploadIcon: 'text-orange-500 w-10 h-10',
                  label: 'text-gray-600 font-medium mt-2',
                  allowedContent: 'text-gray-400 text-xs mt-1',
                  button: 'bg-orange-500 hover:bg-orange-600 text-white font-medium px-4 py-2 rounded-lg mt-4 w-auto text-sm'
                }}
              />
            </motion.div>
          ) : (
            <motion.div
              key="url"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
            >
              <div className="relative">
                <ImageIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="url"
                  placeholder="https://example.com/image.jpg"
                  value={urlInput}
                  onChange={handleUrlChange}
                  className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none"
                />
              </div>
              <p className="text-xs text-gray-500 mt-2 ml-1">Paste a direct link to an image hosted elsewhere.</p>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
