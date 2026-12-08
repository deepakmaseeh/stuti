import { expect, test } from '@playwright/test';
import { waitHydrated } from './helpers';

test.describe('columns layout', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('Columns layout pref applies on the song page', async ({ page }) => {
    await page.addInitScript(() => {
      if (localStorage.getItem('stuti:prefs')) return;
      localStorage.setItem(
        'stuti:prefs',
        JSON.stringify({
          layers: { n: true, r: true, e: false },
          size: 2,
          theme: 'system',
          layout: 'columns',
        }),
      );
    });
    await page.goto('/song/hi-aadi-aur-ant-tu-hi-hai/');
    await waitHydrated(page);
    await expect(page.locator('html')).toHaveAttribute('data-layout', 'columns');
    await expect(page.locator('.line .n').first()).toBeVisible();
    await expect(page.locator('.line .r').first()).toBeVisible();
  });
});
