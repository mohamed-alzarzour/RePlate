// Nightly Food Rescue Page
import { RescueFeed } from '@/presentation/components/features/rescue';
import { SustainabilityImpactBanner } from '@/presentation/components/features/rescue/SustainabilityImpactBanner';

export const metadata = {
  title: 'Nightly Food Rescue | RePlate',
  description:
    'Save food and save money with our Nightly Food Rescue program. Up to 70% off on delicious surplus food from local restaurants.',
};

export default function RescuePage() {
  return (
    <main className="min-h-screen bg-gray-50">
      {/* Hero Section with Live Platform Sustainability Impact */}
      <section className="bg-gradient-to-br from-green-600 via-emerald-600 to-teal-700 text-white py-14 pb-20">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl">
            <h1 className="text-4xl md:text-5xl font-bold mb-4">🌙 Nightly Food Rescue</h1>
            <p className="text-lg md:text-xl text-green-100 max-w-2xl">
              Great food shouldn&apos;t go to waste. Every night from 21:00 to 02:00, rescue
              freshly prepared surplus meals from local restaurants at up to 70% off!
            </p>
            <SustainabilityImpactBanner variant="hero" />
          </div>
        </div>
      </section>

      {/* Rescue Feed */}
      <div className="container mx-auto px-4 -mt-8">
        <RescueFeed />
      </div>

      {/* How It Works */}
      <section className="container mx-auto px-4 py-16">
        <h2 className="text-2xl font-bold text-center mb-12 text-gray-900">
          How Nightly Rescue Works
        </h2>
        <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
          <div className="text-center bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">🕘</span>
            </div>
            <h3 className="font-bold text-gray-900 mb-2">1. Browse at 21:00</h3>
            <p className="text-gray-600 text-sm">
              Partner restaurants list unsold freshly made dishes nightly at 21:00 (Turkey time).
            </p>
          </div>
          <div className="text-center bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <div className="w-16 h-16 bg-orange-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">🛒</span>
            </div>
            <h3 className="font-bold text-gray-900 mb-2">2. Claim &amp; Get Pickup PIN</h3>
            <p className="text-gray-600 text-sm">
              Add rescue portions to your basket and check out to receive your unique 6-digit PIN.
            </p>
          </div>
          <div className="text-center bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <div className="w-16 h-16 bg-emerald-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">🌱</span>
            </div>
            <h3 className="font-bold text-gray-900 mb-2">3. Pick Up &amp; Save CO₂</h3>
            <p className="text-gray-600 text-sm">
              Show your PIN at the counter during the pickup window and track your eco-impact!
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
