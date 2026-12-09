import Link from 'next/link';

export interface FeaturedRestaurantItem {
  id: string;
  slug: string;
  name: string;
  imageUrl?: string | null;
  rating: number;
  deliveryFee: number;
  deliveryTimeMin: number;
  deliveryTimeMax: number;
  cuisineTypes?: string[];
}

export function FeaturedRestaurants({
  popularRestaurants,
}: {
  popularRestaurants: FeaturedRestaurantItem[];
}) {
  if (!popularRestaurants || popularRestaurants.length === 0) return null;

  return (
    <section className="container mx-auto px-4 py-12">
      <div className="flex items-end justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Popular Near You</h2>
          <p className="text-gray-500">Top-rated restaurants in your area</p>
        </div>
        <Link 
          href="/search?sortBy=rating"
          className="text-green-600 font-medium hover:text-green-700"
        >
          See all →
        </Link>
      </div>
      
      {/* Horizontal scroll on mobile, grid on desktop */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {popularRestaurants.map((restaurant) => (
          <Link key={restaurant.id} href={`/restaurants/${restaurant.slug}`}>
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-lg transition-all group">
              <div className="relative h-36 overflow-hidden">
                <div 
                  className="w-full h-full bg-cover bg-center bg-gray-100 transition-transform duration-300 group-hover:scale-105"
                  style={{ backgroundImage: `url(${restaurant.imageUrl})` }}
                />
                {restaurant.deliveryFee === 0 && (
                  <div className="absolute top-2 left-2 px-2 py-1 bg-blue-500 text-white text-xs font-medium rounded-full">
                    Free Delivery
                  </div>
                )}
              </div>
              <div className="p-4">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h3 className="font-bold text-gray-900 truncate">{restaurant.name}</h3>
                  <div className="flex items-center gap-1 bg-green-50 px-2 py-0.5 rounded-full flex-shrink-0">
                    <span className="text-xs">⭐</span>
                    <span className="text-sm font-semibold text-green-700">{restaurant.rating}</span>
                  </div>
                </div>
                <p className="text-sm text-gray-500 mb-2">{restaurant.cuisineTypes?.join(' • ')}</p>
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <span>🕐 {restaurant.deliveryTimeMin}-{restaurant.deliveryTimeMax} min</span>
                  <span>•</span>
                  <span>💵 {restaurant.deliveryFee === 0 ? 'Free' : `₺${restaurant.deliveryFee}`}</span>
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
