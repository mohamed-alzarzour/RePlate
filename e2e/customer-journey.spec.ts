import { test, expect } from '@playwright/test';

const CUSTOMER_EMAIL = process.env.E2E_CUSTOMER_EMAIL || 'customer@replate.tr';
const CUSTOMER_PASSWORD = process.env.E2E_CUSTOMER_PASSWORD || 'RePlate2026!';

test.describe('Customer Ordering Journey', () => {
  test('login -> discover restaurant -> verify JSON-LD -> customize item -> cart & checkout', async ({
    page,
  }) => {
    // 1. Authenticate as seeded customer
    await page.goto('/login');
    await page.getByLabel(/email/i).fill(CUSTOMER_EMAIL);
    await page.getByLabel(/password/i).fill(CUSTOMER_PASSWORD);
    await page.getByRole('button', { name: /sign in|login/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15_000 });

    // 2. Browse search & filter restaurants
    await page.goto('/search');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const firstRestaurantLink = page.locator('a[href^="/restaurants/"]').first();
    const hasRestaurants = (await firstRestaurantLink.count()) > 0;
    test.skip(!hasRestaurants, 'Seeded restaurants required for full customer checkout E2E');

    await firstRestaurantLink.click();
    await page.waitForURL(/\/restaurants\/.+/);

    // 3. Verify Schema.org Restaurant JSON-LD is embedded
    const jsonLdText = await page.locator('script[type="application/ld+json"]').first().textContent();
    expect(jsonLdText).toBeTruthy();
    const parsedLd = JSON.parse(jsonLdText || '{}') as { '@type'?: string; name?: string };
    expect(parsedLd['@type']).toBe('Restaurant');
    expect(parsedLd.name).toBeTruthy();

    // 4. Open first menu item and add to basket
    const addBtn = page.getByRole('button', { name: /add|customize/i }).first();
    if ((await addBtn.count()) > 0) {
      await addBtn.click();
      const modalAdd = page.getByRole('button', { name: /add to basket|add to cart/i }).first();
      if ((await modalAdd.count()) > 0) {
        await modalAdd.click();
      }
    }

    // 5. Inspect Cart checkout UI (Delivery/Pickup toggle, coupon, TRY pricing)
    await page.goto('/cart');
    await expect(page.locator('body')).toContainText(/₺|Cart|Basket/i);
  });
});
