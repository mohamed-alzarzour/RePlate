import { describe, it, expect, vi } from 'vitest';
import { buildRestaurantJsonLd, serializeJsonLd } from '@/lib/seo';
import robots from '@/app/robots';

vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: {
    restaurant: {
      findMany: vi.fn().mockRejectedValue(new Error('DB offline')),
    },
  },
}));

describe('SEO helpers, JSON-LD, robots.txt, and offline sitemap resilience', () => {
  it('builds valid Schema.org Restaurant JSON-LD with address, geo, rating, and hours', () => {
    const ld = buildRestaurantJsonLd({
      name: 'Safranbolu Ocakbaşı',
      slug: 'safranbolu-ocakbasi',
      description: 'Charcoal grilled kebabs in Karabük',
      imageUrl: '/images/safranbolu.jpg',
      phone: '+90 370 555 0101',
      street: '100. Yıl Mah. Atatürk Bulvarı No: 12',
      city: 'Karabük',
      state: 'Karabük',
      zipCode: '78000',
      country: 'Turkey',
      latitude: 41.2061,
      longitude: 32.6204,
      cuisineTypes: ['TURKISH', 'BBQ'],
      priceRange: '₺₺',
      rating: 4.86,
      reviewCount: 42,
      operatingHours: [
        { dayOfWeek: 'MONDAY', openTime: '09:00', closeTime: '23:00', isClosed: false },
        { dayOfWeek: 'SUNDAY', openTime: '10:00', closeTime: '22:00', isClosed: true },
      ],
    });

    expect(ld['@context']).toBe('https://schema.org');
    expect(ld['@type']).toBe('Restaurant');
    expect(ld.name).toBe('Safranbolu Ocakbaşı');
    expect(ld.servesCuisine).toEqual(['Turkish', 'Bbq']);
    expect(ld.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: 4.9,
      reviewCount: 42,
      bestRating: 5,
      worstRating: 1,
    });
    expect(ld.openingHoursSpecification).toEqual([
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: 'Monday',
        opens: '09:00',
        closes: '23:00',
      },
    ]);
  });

  it('escapes HTML script breakout characters in serialized JSON-LD', () => {
    const serialized = serializeJsonLd({ name: '</script><script>alert(1)</script>' });
    expect(serialized).not.toContain('</script>');
    expect(serialized).toContain('\\u003c/script>');
  });

  it('robots() allows public discovery routes and blocks private/admin portals', () => {
    const config = robots();
    const firstRule = Array.isArray(config.rules) ? config.rules[0] : config.rules;
    expect(firstRule.allow).toContain('/rescue');
    expect(firstRule.disallow).toContain('/admin');
    expect(firstRule.disallow).toContain('/api/');
    expect(firstRule.disallow).toContain('/courier');
    expect(config.sitemap).toMatch(/\/sitemap\.xml$/);
  });

  it('sitemap() gracefully falls back to core static routes when DB is offline', async () => {
    const { default: sitemap } = await import('@/app/sitemap');
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.endsWith('/'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/rescue'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/search'))).toBe(true);
  });
});
