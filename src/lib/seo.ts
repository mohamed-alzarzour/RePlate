// Pure SEO helpers for canonical URLs and Schema.org JSON-LD structured data

export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.AUTH_URL ||
    'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export interface RestaurantJsonLdInput {
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  phone?: string | null;
  street?: string | null;
  city: string;
  state?: string | null;
  zipCode?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  cuisineTypes?: string[];
  priceRange?: string | null;
  rating?: number;
  reviewCount?: number;
  operatingHours?: Array<{
    dayOfWeek: string;
    openTime: string;
    closeTime: string;
    isClosed: boolean;
  }>;
}

const SCHEMA_DAY_MAP: Record<string, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
};

export function buildRestaurantJsonLd(input: RestaurantJsonLdInput): Record<string, unknown> {
  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}/restaurants/${encodeURIComponent(input.slug)}`;

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: input.name,
    url: canonicalUrl,
    description:
      input.description ||
      `Order delivery, pickup, or Nightly Food Rescue surplus deals from ${input.name} on RePlate.`,
    priceRange: input.priceRange || '₺₺',
    servesCuisine: (input.cuisineTypes || []).map((c) =>
      c
        .replace(/_/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
    ),
    address: {
      '@type': 'PostalAddress',
      streetAddress: input.street || '',
      addressLocality: input.city,
      addressRegion: input.state || input.city,
      postalCode: input.zipCode || '',
      addressCountry: input.country === 'Turkey' || !input.country ? 'TR' : input.country,
    },
  };

  if (input.imageUrl) {
    jsonLd.image = input.imageUrl.startsWith('http')
      ? input.imageUrl
      : `${siteUrl}${input.imageUrl.startsWith('/') ? '' : '/'}${input.imageUrl}`;
  }

  if (input.phone) {
    jsonLd.telephone = input.phone;
  }

  if (typeof input.latitude === 'number' && typeof input.longitude === 'number') {
    jsonLd.geo = {
      '@type': 'GeoCoordinates',
      latitude: input.latitude,
      longitude: input.longitude,
    };
  }

  if (typeof input.reviewCount === 'number' && input.reviewCount > 0 && typeof input.rating === 'number') {
    jsonLd.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(input.rating.toFixed(1)),
      reviewCount: input.reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  if (input.operatingHours && input.operatingHours.length > 0) {
    const specs = input.operatingHours
      .filter((h) => !h.isClosed && SCHEMA_DAY_MAP[h.dayOfWeek])
      .map((h) => ({
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: SCHEMA_DAY_MAP[h.dayOfWeek],
        opens: h.openTime,
        closes: h.closeTime,
      }));
    if (specs.length > 0) {
      jsonLd.openingHoursSpecification = specs;
    }
  }

  return jsonLd;
}

/**
 * Safely serialize JSON-LD for <script type="application/ld+json"> preventing script-breakout XSS.
 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
