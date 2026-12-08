import { expect, test } from '@playwright/test';
import { waitDesktopPanes } from './helpers';

test.describe('desktop finder', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  // Number keypad removed (MASTER: letter-browse only). Cover Browse path instead.

  test('Browse हिन्दी / letter works on desktop', async ({ page }) => {
    await page.goto('/song/hi-aadi-aur-ant-tu-hi-hai/');
    await waitDesktopPanes(page);
    await page.locator('.finder [role="tab"]', { hasText: 'Browse' }).click();
    const browse = page.locator('.finder .browse-panel');
    await expect(browse).toBeVisible({ timeout: 10_000 });
    await browse.getByRole('button', { name: 'हिन्दी', exact: true }).click();
    await expect(browse.locator('.browse-letters')).toBeVisible();
    await browse.locator('.browse-letter').filter({ hasText: 'अ' }).first().click();
    await expect(browse.locator('.browse-list .song-row').first()).toBeVisible({ timeout: 15_000 });
  });
});
