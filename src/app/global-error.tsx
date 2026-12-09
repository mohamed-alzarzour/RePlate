'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[RePlate Global Error]', error.digest || error.name);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-gray-50 flex items-center justify-center p-6 font-sans antialiased">
        <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-8 max-w-md w-full text-center space-y-5">
          <h1 className="text-2xl font-bold text-gray-900">RePlate Encountered an Error</h1>
          <p className="text-sm text-gray-600">
            A critical application error occurred. Please try reloading the page.
          </p>
          {error.digest && (
            <p className="text-xs text-gray-400 font-mono">Reference: {error.digest}</p>
          )}
          <div className="flex gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={reset}
              className="px-5 py-2.5 bg-green-600 text-white rounded-xl font-semibold text-sm hover:bg-green-700"
            >
              Reload Page
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
