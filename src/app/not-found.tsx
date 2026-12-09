import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center space-y-8">
        <div className="relative w-64 h-64 mx-auto mb-8 animate-float">
          {/* Empty Plate Illustration */}
          <div className="absolute inset-0 bg-gray-200 rounded-full opacity-20" />
          <div className="relative text-9xl">🍽️</div>
          <div className="absolute -bottom-4 right-10 text-6xl rotate-12">🤔</div>
        </div>
        
        <div className="space-y-4">
          <h1 className="text-4xl font-bold text-gray-900">Oops! Empty Plate?</h1>
          <p className="text-lg text-gray-600">
            Looks like you&apos;ve wandered off the menu. Use the button below to find some delicious food.
          </p>
        </div>
        
        <Link 
          href="/"
          className="inline-flex items-center justify-center px-8 py-4 bg-[#22c55e] text-white font-bold rounded-2xl hover:bg-green-600 transition-all transform hover:scale-105 shadow-lg shadow-green-500/30"
        >
          Go Back Home
        </Link>
      </div>
    </main>
  );
}
