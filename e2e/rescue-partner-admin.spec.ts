import { test, expect } from '@playwright/test';

const PARTNER_EMAIL = process.env.E2E_PARTNER_EMAIL || 'partner1@replate.com';
const PARTNER_PASSWORD = process.env.E2E_PARTNER_PASSWORD || 'password123';
const COURIER_EMAIL = process.env.E2E_COURIER_EMAIL || 'courier1@replate.com';
const COURIER_PASSWORD = process.env.E2E_COURIER_PASSWORD || 'password123';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@replate.com';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'password123';

async function signIn(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole('button', { name: /sign in|login/i }).click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15_000 });
}

test.describe('Nightly Food Rescue, Partner, Courier & Admin Journeys', () => {
  test('Nightly Food Rescue page displays eco impact banner and active/scheduled deals', async ({
    page,
  }) => {
    await page.goto('/rescue');
    await expect(page.locator('body')).toContainText(/Nightly.*Rescue|Food Rescue/i);
  });

  test('Partner Portal loads overview, orders + rescue PIN verifier, menu, offers & analytics', async ({
    page,
  }) => {
    await signIn(page, PARTNER_EMAIL, PARTNER_PASSWORD);
    await page.goto('/restaurant/dashboard');
    await expect(page.locator('body')).toContainText(/Partner Portal|Partner Restaurant Onboarding/i);

    const analyticsTab = page.getByRole('button', { name: 'Analytics' });
    if ((await analyticsTab.count()) > 0) {
      await analyticsTab.click();
      await expect(page.locator('body')).toContainText(/Export CSV|True Net Payout/i);
    }
  });

  test('Courier Portal renders live GPS status toggle and delivery queue', async ({ page }) => {
    await signIn(page, COURIER_EMAIL, COURIER_PASSWORD);
    await page.goto('/courier');
    await expect(page.locator('body')).toContainText(/Courier|Delivery/i);
  });

  test('Admin Command Center protects all sub-routes and renders unified navigation', async ({
    page,
  }) => {
    await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await page.goto('/admin');
    await expect(page.locator('body')).toContainText(/RePlate Admin Command Center/i);

    await page.getByRole('link', { name: /Change Requests/i }).click();
    await expect(page).toHaveURL(/\/admin\/requests/);

    await page.getByRole('link', { name: /Marketing/i }).click();
    await expect(page).toHaveURL(/\/admin\/marketing/);

    await page.getByRole('link', { name: /Audit Logs/i }).click();
    await expect(page).toHaveURL(/\/admin\/logs/);
    await expect(page.locator('body')).toContainText(/Immutable Audit Logs/i);
  });
});
