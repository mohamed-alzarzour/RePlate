'use client';

import { useState } from 'react';
import { UploadDropzone } from '@/lib/uploadthing';
import Image from 'next/image';
import { Link2, Upload, X, Image as ImageIcon, Check, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface DualImageInputProps {
  value: string | null;
  onChange: (url: string | null) => void;
  endpoint?:
    | 'menuItemImage'
    | 'restaurantBanner'
    | 'profilePicture'
    | 'reviewImage'
    | 'courierDocument';
  label?: string;
  className?: string;
}

function isPreviewableUrl(raw: string | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  );
}

export function DualImageInput({
  value,
  onChange,
  endpoint = 'menuItemImage',
  label = 'Image',
  className = '',
}: DualImageInputProps) {
  const [mode, setMode] = useState<'url' | 'upload'>('upload');
  const [urlDraft, setUrlDraft] = useState<string>(value || '');
  const [prevValue, setPrevValue] = useState<string | null>(value);
  const [imgError, setImgError] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Sync external value changes (e.g. form reset) without useEffect setState cascades
  if (value !== prevValue) {
    setPrevValue(value);
    setUrlDraft(value || '');
    setImgError(false);
    setUploadError(null);
  }

  const handleUrlInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    setUrlDraft(next);
    setImgError(false);
    setUploadError(null);
    const trimmed = next.trim();
    onChange(trimmed === '' ? null : trimmed);
  };

  const handleRemove = () => {
    setUrlDraft('');
    setImgError(false);
    setUploadError(null);
    onChange(null);
  };

  const showPreview = Boolean(value && isPreviewableUrl(value) && !imgError);

  return (
    <div className={`space-y-3 ${className}`}>
      {(label || value) && (
        <div className="flex items-center justify-between gap-2">
          {label ? (
            <label className="block text-sm font-medium text-gray-700">{label}</label>
          ) : (
            <span />
          )}
          {value && (
            <button
              type="button"
              onClick={handleRemove}
              className="text-xs font-medium text-red-600 hover:text-red-700 inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              Clear Image
            </button>
          )}
        </div>
      )}

      {/* Preview Area */}
      {showPreview && value && (
        <div className="relative w-full h-44 rounded-xl overflow-hidden bg-gray-100 border border-gray-200 group">
          <Image
            src={value}
            alt="Image preview"
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover"
            onError={() => setImgError(true)}
            unoptimized
          />
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <button
              type="button"
              onClick={handleRemove}
              className="bg-red-500 text-white px-4 py-2 rounded-lg font-medium hover:bg-red-600 transition-colors flex items-center gap-2 text-sm"
            >
              <X className="w-4 h-4" />
              Remove Image
            </button>
          </div>
        </div>
      )}

      {/* Broken image warning when user pasted an unreachable link */}
      {imgError && value && (
        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Preview could not load from that URL. Double-check the direct image link or upload a
            file instead.
          </span>
        </div>
      )}

      {/* Inline upload error with instant fallback to URL */}
      {uploadError && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            Upload failed: {uploadError}
          </span>
          <button
            type="button"
            onClick={() => {
              setUploadError(null);
              setMode('url');
            }}
            className="font-semibold underline text-red-800 hover:text-red-900"
          >
            Paste Image URL instead
          </button>
        </div>
      )}

      {/* Always keep mode toggle mounted so typing a URL never unmounts the input */}
      <div className="bg-gray-50 p-1 rounded-xl flex gap-1 border border-gray-200 w-fit">
        <button
          type="button"
          onClick={() => {
            setUploadError(null);
            setMode('upload');
          }}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
            mode === 'upload'
              ? 'bg-white text-gray-900 shadow-sm'
              : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          Upload File
        </button>
        <button
          type="button"
          onClick={() => {
            setUploadError(null);
            setMode('url');
          }}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
            mode === 'url'
              ? 'bg-white text-gray-900 shadow-sm'
              : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          <Link2 className="w-3.5 h-3.5" />
          Enter URL
        </button>
      </div>

      {/* Input Area */}
      <AnimatePresence mode="wait">
        {mode === 'upload' ? (
          !showPreview ? (
            <motion.div
              key="upload"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
            >
              <UploadDropzone
                endpoint={endpoint}
                onClientUploadComplete={(
                  res: Array<{ ufsUrl?: string; url?: string; serverData?: { url?: string } }>
                ) => {
                  const first = res?.[0];
                  const uploadedUrl = first?.ufsUrl || first?.serverData?.url || first?.url;
                  if (uploadedUrl) {
                    setUrlDraft(uploadedUrl);
                    setImgError(false);
                    setUploadError(null);
                    onChange(uploadedUrl);
                  }
                }}
                onUploadError={(error: Error) => {
                  console.error('Upload Error:', error);
                  setUploadError(error.message || 'Check your connection or UPLOADTHING_TOKEN');
                }}
                appearance={{
                  container:
                    'border-2 border-dashed border-gray-300 rounded-xl p-5 bg-white hover:border-orange-400 transition-colors cursor-pointer',
                  uploadIcon: 'text-orange-500 w-9 h-9',
                  label: 'text-gray-600 font-medium text-sm mt-2',
                  allowedContent: 'text-gray-400 text-xs mt-1',
                  button:
                    'bg-orange-500 hover:bg-orange-600 text-white font-medium px-4 py-2 rounded-lg mt-3 w-auto text-sm ut-uploading:bg-orange-400',
                }}
              />
            </motion.div>
          ) : (
            <p key="uploaded-note" className="text-xs text-green-700 inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              Image attached. Click &quot;Clear Image&quot; to upload a different file.
            </p>
          )
        ) : (
          <motion.div
            key="url"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
          >
            <div className="relative">
              <ImageIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                inputMode="url"
                placeholder="https://images.unsplash.com/..."
                value={urlDraft}
                onChange={handleUrlInputChange}
                className="w-full pl-9 pr-9 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none"
              />
              {urlDraft && (
                <button
                  type="button"
                  onClick={handleRemove}
                  aria-label="Clear image URL"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-1.5 ml-1">
              Paste a direct image link (https://... or /images/...).
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
