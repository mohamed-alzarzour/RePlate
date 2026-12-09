import Link from 'next/link';
import Image from 'next/image';
import { CategoryCarousel } from '@/presentation/components/features/search/CategoryCarousel';
import { RestaurantGrid } from '@/presentation/components/features/search/RestaurantCard';
import { RescueFeed } from '@/presentation/components/features/rescue/RescueFeed';
import { SpecialOffersCarousel } from '@/presentation/components/features/home/SpecialOffersCarousel';
import { HeroSection } from '@/presentation/components/features/home/HeroSection';
import { FeaturedRestaurants } from '@/presentation/components/features/home/FeaturedRestaurants';
import { getHomepageData } from '@/lib/data/cached-data';

export const metadata = {
  title: "RePlate - Food Delivery & Nightly Rescue",
  description: "Order from the best restaurants near you. Fresh ingredients, fast delivery, great prices. Help fight food waste with our nightly rescue program.",
};

// Helper function
function checkIsOpen(hours: any[]): boolean {
  if (!hours || hours.length === 0) return true; // Default open if no hours set
  const now = new Date();
  const day = now.toLocaleDateString('en-US', { weekday: 'long' });
  const today = hours.find(h => h.dayOfWeek === day.toUpperCase());
  if (!today || today.isClosed) return false;
  
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return time >= today.openTime && time <= today.closeTime;
}

export default async function Home() {
  // Fetch data server-side
  const data = await getHomepageData();
  
  const mapToRestaurantCard = (r: any) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    description: r.description || '',
    imageUrl: r.imageUrl || '/images/placeholder-restaurant.svg',
    rating: r.rating || 0,
    reviewCount: r.reviewCount || 0,
    deliveryTimeMin: r.estimatedPrepTime || 30,
    deliveryTimeMax: (r.estimatedPrepTime || 30) + 15,
    deliveryFee: r.deliveryFee || 0,
    minimumOrder: r.minimumOrderAmount || 0,
    cuisineTypes: r.cuisineTypes?.map((c: string) => c.charAt(0) + c.slice(1).toLowerCase()) || [],
    priceLevel: 2,
    distance: undefined,
    isOpen: checkIsOpen(r.operatingHours),
    hasRescueDeals: r.isRescueActive || (r.nightlyRescueItems && r.nightlyRescueItems.length > 0),
    isRescueActive: r.isRescueActive,
  });

  const popularRestaurants = data.popularRestaurants.map(mapToRestaurantCard);
  
  const popularIds = new Set(popularRestaurants.map((p: any) => p.id));
  const newRestaurants = data.newRestaurants
    .map(mapToRestaurantCard)
    .filter((r: { id: string }) => !popularIds.has(r.id));
    
  const allRestaurants = [...popularRestaurants, ...newRestaurants];

  // Logic for rescue banner display
  const now = new Date();
  const hour = now.getHours();
  const isRescueHours = hour >= 21 || hour < 2;

  return (
    <main className="min-h-screen bg-gray-50">
      {/* Client Component for interactive elements and address state */}
      <HeroSection />

      {/* Categories Rail */}
      <section className="container mx-auto px-4 py-8">
        <h2 className="text-xl font-bold text-gray-900 mb-4">What are you craving?</h2>
        <CategoryCarousel />
      </section>

      {/* Special Offers Carousel */}
      <section className="container mx-auto px-4">
        <SpecialOffersCarousel />
      </section>

      {/* Nightly Rescue Section - Only show if active deals exist */}
      <section className="relative py-12 overflow-hidden" style={{ backgroundColor: '#FFF5F0' }}>
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-64 h-64 bg-orange-500 rounded-full -translate-x-1/2 -translate-y-1/2" />
          <div className="absolute bottom-0 right-0 w-96 h-96 bg-orange-500 rounded-full translate-x-1/2 translate-y-1/2" />
        </div>
        
        <div className="relative container mx-auto px-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-3xl">♻️</span>
                <h2 className="text-2xl md:text-3xl font-bold" style={{ color: '#F75C03' }}>
                  Save Food, Save Money
                </h2>
                {isRescueHours && (
                  <span className="px-3 py-1 bg-orange-500 text-white text-sm font-medium rounded-full animate-pulse">
                    LIVE NOW
                  </span>
                )}
              </div>
              <p className="text-gray-600 max-w-lg">
                Rescue surplus food from local restaurants at up to 50% off. 
                Available nightly from 9 PM - 2 AM.
              </p>
            </div>
            <Link 
              href="/rescue"
              className="inline-flex items-center gap-1 px-6 py-3 text-white rounded-xl font-semibold hover:opacity-90 transition-opacity"
              style={{ backgroundColor: '#F75C03' }}
            >
              View All Rescue Deals
              <span>→</span>
            </Link>
          </div>

          <RescueFeed maxItems={4} />
        </div>
      </section>

      {/* Popular Near You - Extracted Server Component */}
      <FeaturedRestaurants popularRestaurants={popularRestaurants} />

      {/* All Restaurants */}
      <section className="container mx-auto px-4 py-12">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">All Restaurants</h2>
            <p className="text-gray-500">{allRestaurants.length} restaurants available</p>
          </div>
          <Link 
            href="/search"
            className="text-green-600 font-medium hover:text-green-700"
          >
            View all →
          </Link>
        </div>
        
        <RestaurantGrid restaurants={allRestaurants} />
      </section>

      {/* App Download Banner */}
      <section className="bg-gradient-to-r from-green-600 to-emerald-600 py-12">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="text-white text-center md:text-left">
              <h2 className="text-2xl md:text-3xl font-bold mb-2">Get the RePlate App</h2>
              <p className="text-green-100 max-w-md">
                Exclusive offers, faster ordering, and real-time tracking. Download now!
              </p>
            </div>
            <div className="flex gap-4 justify-center">
              <button className="flex items-center gap-3 px-6 py-3 bg-black text-white rounded-xl hover:bg-gray-900 transition-colors">
                <span className="text-2xl">🍎</span>
                <div className="text-left">
                  <div className="text-xs text-gray-400">Download on the</div>
                  <div className="font-semibold">App Store</div>
                </div>
              </button>
              <button className="flex items-center gap-3 px-6 py-3 bg-black text-white rounded-xl hover:bg-gray-900 transition-colors">
                <span className="text-2xl">🤖</span>
                <div className="text-left">
                  <div className="text-xs text-gray-400">Get it on</div>
                  <div className="font-semibold">Google Play</div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-white py-12">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-8">
            <div className="col-span-2 md:col-span-1">
              <div className="flex items-center mb-4">
                <Image src="/logos/logo_RePlate.png" alt="RePlate Logo" width={120} height={32} className="h-8 w-auto brightness-0 invert" unoptimized />
              </div>
              <p className="text-gray-400 text-sm">
                Delicious food delivered fast. Plus, help fight food waste with our nightly rescue program.
              </p>
            </div>
            
            <div>
              <h4 className="font-semibold mb-4">Explore</h4>
              <ul className="space-y-2 text-sm text-gray-400">
                <li><Link href="/search" className="hover:text-white transition-colors">Restaurants</Link></li>
                <li><Link href="/rescue" className="hover:text-white transition-colors">Rescue Deals</Link></li>
                <li><Link href="/tracking" className="hover:text-white transition-colors">Track Order</Link></li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-semibold mb-4">Partner</h4>
              <ul className="space-y-2 text-sm text-gray-400">
                <li><Link href="/restaurant/dashboard" className="hover:text-white transition-colors">Restaurant Portal</Link></li>
                <li><a href="#" className="hover:text-white transition-colors">Become a Partner</a></li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-semibold mb-4">Support</h4>
              <ul className="space-y-2 text-sm text-gray-400">
                <li><a href="#" className="hover:text-white transition-colors">Help Center</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Contact Us</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Privacy Policy</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Terms of Service</a></li>
              </ul>
            </div>
          </div>
          
          <div className="border-t border-gray-800 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-gray-500 text-sm">
              © 2024 RePlate. All rights reserved.
            </p>
            <div className="flex gap-4">
              <a href="#" className="text-gray-400 hover:text-white text-xl">📘</a>
              <a href="#" className="text-gray-400 hover:text-white text-xl">📸</a>
              <a href="#" className="text-gray-400 hover:text-white text-xl">🐦</a>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
