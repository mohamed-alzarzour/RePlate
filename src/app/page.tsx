import Link from 'next/link';
import Image from 'next/image';
import { CategoryCarousel } from '@/presentation/components/features/search/CategoryCarousel';
import { RestaurantGrid, type Restaurant } from '@/presentation/components/features/search/RestaurantCard';
import { RescueFeed } from '@/presentation/components/features/rescue/RescueFeed';
import { SpecialOffersCarousel } from '@/presentation/components/features/home/SpecialOffersCarousel';
import { HeroSection } from '@/presentation/components/features/home/HeroSection';
import { FeaturedRestaurants } from '@/presentation/components/features/home/FeaturedRestaurants';
import { getHomepageData } from '@/lib/data/cached-data';
import { isRestaurantOpenNow, mapPriceRangeToLevel } from '@/lib/search-params';

export const metadata = {
  title: 'RePlate - Food Delivery & Nightly Rescue',
  description:
    'Order from the best restaurants near you. Fresh ingredients, fast delivery, great prices. Help fight food waste with our nightly rescue program.',
};

interface HomepageRestaurantRecord {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  imageUrl: string | null;
  rating: number;
  reviewCount: number;
  estimatedPrepTime: number;
  deliveryFee: number;
  minimumOrderAmount: number;
  cuisineTypes: string[];
  priceRange?: string | null;
  isRescueActive: boolean;
  closedEarlyUntil?: Date | string | null;
  closedEarlyReason?: string | null;
  autoOpenEnabled?: boolean | null;
  manualOpenDate?: string | null;
  timezone?: string | null;
  operatingHours?: Array<{
    dayOfWeek: string;
    openTime: string;
    closeTime: string;
    isClosed: boolean;
  }>;
  nightlyRescueItems?: Array<{ id: string }>;
}

function isTurkeyRescueHours(now: Date): boolean {
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    hour12: false,
  }).format(now);
  const hour = Number(hourStr);
  return hour >= 21 || hour < 2;
}

export default async function Home() {
  const data = await getHomepageData();
  const now = new Date();

  const mapToRestaurantCard = (r: HomepageRestaurantRecord): Restaurant => ({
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
    cuisineTypes:
      r.cuisineTypes?.map((c) =>
        c
          .replace(/_/g, ' ')
          .toLowerCase()
          .replace(/\b\w/g, (ch) => ch.toUpperCase())
      ) || [],
    priceLevel: mapPriceRangeToLevel(r.priceRange),
    distance: undefined,
    isOpen: isRestaurantOpenNow(
      r.operatingHours ?? [],
      now,
      r.closedEarlyUntil,
      r.timezone || 'Europe/Istanbul',
      { autoOpenEnabled: r.autoOpenEnabled, manualOpenDate: r.manualOpenDate }
    ),
    hasRescueDeals: r.isRescueActive || Boolean(r.nightlyRescueItems?.length),
    isRescueActive: r.isRescueActive,
  });

  const popularRestaurants = (data.popularRestaurants as HomepageRestaurantRecord[]).map(
    mapToRestaurantCard
  );

  const popularIds = new Set(popularRestaurants.map((p) => p.id));
  const newRestaurants = (data.newRestaurants as HomepageRestaurantRecord[])
    .map(mapToRestaurantCard)
    .filter((r) => !popularIds.has(r.id));

  const allRestaurants = [...popularRestaurants, ...newRestaurants];
  const isRescueHours = isTurkeyRescueHours(now);

  return (
    <main className="min-h-screen bg-gray-50">
      {/* Hero with interactive address switcher & search */}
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

      {/* Nightly Rescue Section */}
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
                Rescue surplus food from local restaurants at up to 70% off. Available nightly from
                9:00 PM – 2:00 AM.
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

      {/* Popular Near You */}
      <FeaturedRestaurants popularRestaurants={popularRestaurants} />

      {/* All Restaurants */}
      <section className="container mx-auto px-4 py-12">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">All Restaurants</h2>
            <p className="text-gray-500">{allRestaurants.length} restaurants available</p>
          </div>
          <Link href="/search" className="text-green-600 font-medium hover:text-green-700">
            View all →
          </Link>
        </div>

        <RestaurantGrid restaurants={allRestaurants} />
      </section>

      {/* Partner & Courier Join Banner */}
      <section className="bg-gradient-to-r from-green-600 to-emerald-600 py-12">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="text-white text-center md:text-left">
              <h2 className="text-2xl md:text-3xl font-bold mb-2">
                Grow with RePlate — Zero Waste, More Orders
              </h2>
              <p className="text-green-100 max-w-lg">
                Join local restaurants rescuing surplus nightly meals, or deliver flexibly across
                your city as a RePlate Courier.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 justify-center">
              <Link
                href="/register?role=RESTAURANT_OWNER"
                className="px-6 py-3 bg-white text-green-700 font-semibold rounded-xl hover:bg-green-50 transition-colors shadow-sm"
              >
                Become a Partner
              </Link>
              <Link
                href="/register?role=COURIER"
                className="px-6 py-3 bg-green-900/40 border border-white/30 text-white font-semibold rounded-xl hover:bg-green-900/60 transition-colors"
              >
                Deliver with Us
              </Link>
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
                <Image
                  src="/logos/logo_RePlate.png"
                  alt="RePlate Logo"
                  width={120}
                  height={32}
                  style={{ width: 'auto', height: '32px' }}
                  className="brightness-0 invert"
                  unoptimized
                />
              </div>
              <p className="text-gray-400 text-sm">
                Delicious food delivered fast across Turkey. Fight food waste nightly with surplus
                rescue meals.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-4">Explore</h4>
              <ul className="space-y-2 text-sm text-gray-400">
                <li>
                  <Link href="/search" className="hover:text-white transition-colors">
                    Restaurants
                  </Link>
                </li>
                <li>
                  <Link href="/rescue" className="hover:text-white transition-colors">
                    Rescue Deals
                  </Link>
                </li>
                <li>
                  <Link href="/profile/orders" className="hover:text-white transition-colors">
                    Track &amp; My Orders
                  </Link>
                </li>
                <li>
                  <Link href="/cart" className="hover:text-white transition-colors">
                    My Basket
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold mb-4">Partner &amp; Fleet</h4>
              <ul className="space-y-2 text-sm text-gray-400">
                <li>
                  <Link href="/restaurant/dashboard" className="hover:text-white transition-colors">
                    Restaurant Portal
                  </Link>
                </li>
                <li>
                  <Link
                    href="/register?role=RESTAURANT_OWNER"
                    className="hover:text-white transition-colors"
                  >
                    Become a Partner
                  </Link>
                </li>
                <li>
                  <Link href="/courier" className="hover:text-white transition-colors">
                    Courier Portal
                  </Link>
                </li>
                <li>
                  <Link
                    href="/register?role=COURIER"
                    className="hover:text-white transition-colors"
                  >
                    Become a Courier
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold mb-4">Support</h4>
              <ul className="space-y-2 text-sm text-gray-400">
                <li>
                  <Link href="/profile/support" className="hover:text-white transition-colors">
                    Help Center
                  </Link>
                </li>
                <li>
                  <Link href="/profile/support" className="hover:text-white transition-colors">
                    Contact Support
                  </Link>
                </li>
                <li>
                  <Link href="/profile/settings" className="hover:text-white transition-colors">
                    Account Settings
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-t border-gray-800 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-gray-500 text-sm">
              © {new Date().getFullYear()} RePlate. All rights reserved.
            </p>
            <p className="text-gray-500 text-xs">
              Built for sustainable local food delivery &amp; nightly rescue.
            </p>
          </div>
        </div>
      </footer>
    </main>
  );
}
