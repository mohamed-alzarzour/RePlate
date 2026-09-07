// Nightly Food Rescue Page
import { RescueFeed } from '@/presentation/components/features/rescue';

export const metadata = {
  title: 'Nightly Food Rescue | RePlate',
  description: 'Save food and save money with our Nightly Food Rescue program. Up to 50% off on delicious surplus food from local restaurants.',
};

export default function RescuePage() {
  return (
    <main className="min-h-screen bg-gray-50">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-green-600 via-emerald-600 to-teal-700 text-white py-16">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl">
            <h1 className="text-4xl md:text-5xl font-bold mb-4">
              🌙 Nightly Food Rescue
            </h1>
            <p className="text-xl text-green-100 mb-6">
              Great food shouldn&apos;t go to waste. Every night from 9 PM to 2 AM, 
              rescue delicious surplus meals at up to 50% off!
            </p>
            <div className="flex flex-wrap gap-4">
              {/* Stats will be dynamically loaded here in the future */}
            </div>
          </div>
        </div>
      </section>

      {/* Rescue Feed */}
      <div className="container mx-auto px-4 -mt-8">
        <RescueFeed />
      </div>

      {/* How It Works */}
      <section className="container mx-auto px-4 py-16">
        <h2 className="text-2xl font-bold text-center mb-12">How Nightly Rescue Works</h2>
        <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
          <div className="text-center">
            <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">🕘</span>
            </div>
            <h3 className="font-semibold mb-2">1. Check at 9 PM</h3>
            <p className="text-gray-600">
              Rescue items become available every night at 9 PM
            </p>
          </div>
          <div className="text-center">
            <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">🛒</span>
            </div>
            <h3 className="font-semibold mb-2">2. Claim Your Meal</h3>
            <p className="text-gray-600">
              Reserve your discounted meal before it&apos;s gone
            </p>
          </div>
          <div className="text-center">
            <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">🥡</span>
            </div>
            <h3 className="font-semibold mb-2">3. Pick It Up</h3>
            <p className="text-gray-600">
              Collect your food during the pickup window
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
