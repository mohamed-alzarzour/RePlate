// Universal Share Button Component
'use client';

import { useState } from 'react';
import { Share2, Copy, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ShareButtonProps {
  title: string;
  text?: string;
  url: string;
  className?: string;
  variant?: 'icon' | 'button';
}

export function ShareButton({ 
  title, 
  text, 
  url, 
  className = '',
  variant = 'icon' 
}: ShareButtonProps) {
  const [copied, setCopied] = useState(false);
  const [showToast, setShowToast] = useState(false);

  const handleShare = async () => {
    const resolvedUrl =
      url.startsWith('/') && typeof window !== 'undefined'
        ? `${window.location.origin}${url}`
        : url;

    // Use native share on mobile if available
    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: text || title,
          url: resolvedUrl,
        });
      } catch (error) {
        // User cancelled or error
        if ((error as Error).name !== 'AbortError') {
          console.error('Share failed:', error);
        }
      }
    } else {
      // Fallback to clipboard
      try {
        await navigator.clipboard.writeText(resolvedUrl);
        setCopied(true);
        setShowToast(true);
        
        setTimeout(() => setCopied(false), 2000);
        setTimeout(() => setShowToast(false), 3000);
      } catch (error) {
        console.error('Copy failed:', error);
      }
    }
  };

  if (variant === 'button') {
    return (
      <div className="relative">
        <button
          onClick={handleShare}
          className={`inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-medium transition-colors ${className}`}
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-green-500" />
              Copied!
            </>
          ) : (
            <>
              <Share2 className="w-4 h-4" />
              Share
            </>
          )}
        </button>
        
        {/* Toast */}
        <AnimatePresence>
          {showToast && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute top-full left-1/2 -translate-x-1/2 mt-2 px-4 py-2 bg-gray-900 text-white text-sm rounded-lg whitespace-nowrap z-50"
            >
              Link copied to clipboard!
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        onClick={handleShare}
        className={`p-2 hover:bg-gray-100 rounded-full transition-colors ${className}`}
        title="Share"
      >
        {copied ? (
          <Check className="w-5 h-5 text-green-500" />
        ) : (
          <Share2 className="w-5 h-5 text-gray-600" />
        )}
      </button>
      
      {/* Toast */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute top-full right-0 mt-2 px-4 py-2 bg-gray-900 text-white text-sm rounded-lg whitespace-nowrap z-50"
          >
            <div className="flex items-center gap-2">
              <Copy className="w-4 h-4" />
              Link copied!
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
