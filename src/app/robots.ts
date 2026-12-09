import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/search', '/restaurants', '/restaurants/', '/rescue'],
        disallow: [
          '/admin',
          '/admin/',
          '/api/',
          '/cart',
          '/courier',
          '/profile',
          '/profile/',
          '/restaurant/dashboard',
          '/tracking/',
          '/reset-password',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
