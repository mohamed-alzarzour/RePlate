import { test, expect } from '@playwright/test';

test.describe('Public SEO, Accessibility & Auth Guard Smoke Suite', () => {
  test('robots.txt blocks private portals and exposes sitemap.xml', async ({ request }) => {
    const res = await request.get('/robots.txt');
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain('Disallow: /admin');
    expect(body).toContain('Disallow: /api/');
    expect(body).toContain('Sitemap:');
  });

  test('sitemap.xml returns valid XML containing core public routes', async ({ request }) => {
    const res = await request.get('/sitemap.xml');
    expect(res.status()).toBe(200);
    const xml = await res.text();
    expect(xml).toContain('<urlset');
    expect(xml).toContain('/rescue');
    expect(xml).toContain('/search');
  });

  test('homepage complies with WCAG viewport zoom and includes skip-to-content link', async ({
    page,
  }) => {
    await page.goto('/');
    const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(viewportMeta).toBeTruthy();
    expect(viewportMeta).not.toContain('user-scalable=no');
    expect(viewportMeta).not.toContain('maximum-scale=1');

    const skipLink = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skipLink).toHaveAttribute('href', '#main-content');
  });

  test('unauthenticated users are redirected to login from protected portals', async ({ page }) => {
    for (const protectedPath of ['/admin', '/restaurant/dashboard', '/courier', '/profile']) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/\/login/);
    }
  });
});
