import type { MetadataRoute } from 'next';
import { prisma } from '@/infrastructure/database/prisma/client';
import { getSiteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, lastModified: now, changeFrequency: 'hourly', priority: 1.0 },
    { url: `${siteUrl}/search`, lastModified: now, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${siteUrl}/restaurants`, lastModified: now, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${siteUrl}/rescue`, lastModified: now, changeFrequency: 'always', priority: 0.95 },
    { url: `${siteUrl}/login`, lastModified: now, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${siteUrl}/register`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
  ];

  try {
    const restaurants = await prisma.restaurant.findMany({
      where: { isActive: true, isApproved: true },
      select: { slug: true, updatedAt: true },
      take: 500,
    });

    const restaurantRoutes: MetadataRoute.Sitemap = restaurants.map((r) => ({
      url: `${siteUrl}/restaurants/${encodeURIComponent(r.slug)}`,
      lastModified: r.updatedAt,
      changeFrequency: 'daily',
      priority: 0.8,
    }));

    return [...staticRoutes, ...restaurantRoutes];
  } catch {
    // Gracefully return static routes if DB is unreachable during offline builds
    return staticRoutes;
  }
}
