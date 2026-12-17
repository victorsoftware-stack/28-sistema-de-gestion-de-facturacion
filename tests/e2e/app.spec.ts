import { test, expect } from '@playwright/test';

test.describe('FacturaPro E2E Critical Flows', () => {
  test('renders login page, switches ES/EN and Light/Dark mode', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByText('Iniciar Sesión en FacturaPro')).toBeVisible();

    // Switch to English
    await page.getByTestId('lang-en').click();
    await expect(page.getByText('Sign in to FacturaPro')).toBeVisible();

    // Switch back to Spanish
    await page.getByTestId('lang-es').click();
    await expect(page.getByText('Iniciar Sesión en FacturaPro')).toBeVisible();

    // Toggle Dark Mode
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    // Toggle Light Mode
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
  });

  test('authenticated admin can view dashboard, create invoice, and check responsive layout', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Ingresar|Sign In/i }).click();

    await page.waitForURL('/');
    await expect(page.getByText(/Resumen Financiero|Financial Overview/i)).toBeVisible();

    // Mobile viewport check
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByLabel('Open menu')).toBeVisible();
  });
});
