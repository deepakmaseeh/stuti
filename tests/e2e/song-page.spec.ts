import { expect, test, type Page } from '@playwright/test';
import { waitHydrated } from './helpers';

/** Hindi TLBC song with a chorus section. */
const HI = '/song/hi-aaj-fasi-majhdhar-main/';

async function gotoHydrated(page: Page, url: string) {
  await page.goto(url);
  await waitHydrated(page);
}

async function expectNoOverlapOrHScroll(page: Page) {
  const result = await page.evaluate(() => {
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const spans = [...document.querySelectorAll('.lyrics .line > span')].filter(visible);
    const overlaps: string[] = [];
    for (let i = 0; i < spans.length - 1; i++) {
      const a = spans[i]!.getBoundingClientRect();
      const b = spans[i + 1]!.getBoundingClientRect();
      if (Math.abs(b.top - a.top) <= 8) continue;
      if (b.top < a.bottom - 1) overlaps.push(`${spans[i]!.textContent} / ${spans[i + 1]!.textContent}`);
    }
    const doc = document.documentElement;
    return { overlaps, hScroll: doc.scrollWidth - doc.clientWidth };
  });
  expect(result.overlaps).toEqual([]);
  expect(result.hScroll).toBeLessThanOrEqual(1);
}

test.describe('song page', () => {
  test('renders native layer, lang attributes and the chorus marker', async ({ page }) => {
    await page.goto(HI);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('आज फँसी मजधार');
    await expect(page.locator('.line .n[lang="hi"]').first()).toBeVisible();
    await expect(page.locator('.chorus-marker').first()).toBeVisible();
    await expect(page.locator('.sec--chorus')).toHaveCount(1);
    await expect(page.locator('.song__subtitle.visually-hidden')).toHaveCount(1);
  });

  test('Roman toggle persists across reload; native stays on', async ({ page }) => {
    await page.addInitScript(() => {
      if (localStorage.getItem('stuti:prefs')) return;
      localStorage.setItem(
        'stuti:prefs',
        JSON.stringify({ layers: { n: true, r: true, e: false }, size: 2, theme: 'system' }),
      );
    });
    await gotoHydrated(page, HI);
    const tools = page.locator('.toolbar');
    const roman = tools.getByRole('button', { name: 'Roman' });
    await expect(roman).toHaveAttribute('aria-pressed', 'true');
    await expect(tools.getByRole('button', { name: 'हिन्दी' })).toHaveCount(0);
    await expect(tools.getByRole('button', { name: /^English/ })).toHaveCount(0);

    await roman.click();
    await expect(roman).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('html')).toHaveAttribute('data-layers', 'n');

    await page.reload();
    await waitHydrated(page);
    await expect(page.locator('html')).toHaveAttribute('data-layers', 'n');
    await expect(tools.getByRole('button', { name: 'Roman' })).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.line .n').first()).toBeVisible();
  });

  test('native layer stays on when Roman is off', async ({ page }) => {
    await page.addInitScript(() => {
      if (localStorage.getItem('stuti:prefs')) return;
      localStorage.setItem(
        'stuti:prefs',
        JSON.stringify({ layers: { n: true, r: true, e: false }, size: 2, theme: 'system' }),
      );
    });
    await gotoHydrated(page, HI);
    const tools = page.locator('.toolbar');
    const roman = tools.getByRole('button', { name: 'Roman' });
    await roman.click();
    await expect(roman).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('html')).toHaveAttribute('data-layers', 'n');
    await expect(page.locator('.line .n').first()).toBeVisible();
  });

  test('A+ to the maximum size: no overlapping lines, no horizontal scroll', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'stuti:prefs',
        JSON.stringify({ layers: { n: true, r: true, e: true }, size: 0, theme: 'system' }),
      );
    });
    await gotoHydrated(page, HI);
    const larger = page.getByRole('button', { name: 'Larger text' });
    while (await larger.isEnabled()) await larger.click();
    await expect(page.locator('html')).toHaveAttribute('data-size', '5');
    await expectNoOverlapOrHScroll(page);
  });

  test('size 5 with the root font size at 200%', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'stuti:prefs',
        JSON.stringify({ layers: { n: true, r: true, e: true }, size: 5, theme: 'system' }),
      );
    });
    await page.goto(HI);
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    await expectNoOverlapOrHScroll(page);
  });

  test('works with JavaScript disabled', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(HI);
    await expect(page.locator('.line .n').first()).toBeVisible();
    await ctx.close();
  });

  test('number permalink redirects to the song', async ({ page }) => {
    await page.goto('/b/tlbc/3/');
    await expect(page).toHaveURL(/\/song\/hi-aaj-fasi-majhdhar-main\/\?from=tlbc$/);
  });

  test('compact toolbar: Present in-row; Share/PPT only via ⋮ on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoHydrated(page, HI);
    const tools = page.locator('.toolbar--compact .tools');
    await expect(tools.getByRole('button', { name: 'Roman' })).toBeVisible();
    await expect(tools.getByRole('button', { name: 'Smaller text' })).toBeVisible();
    await expect(tools.locator('[data-feature="add-to-set"]')).toBeVisible();
    await expect(tools.locator('[data-feature="present"]')).toBeVisible();
    await expect(tools.locator('[data-feature="present"]')).toHaveAttribute('href', /\/present\/\?song=/);
    await expect(tools.locator('[data-feature="share"]')).toBeHidden();
    await expect(tools.locator('[data-feature="ppt"]')).toBeHidden();
    await expect(tools.locator('[data-feature="pdf"]')).toBeHidden();
    await expect(tools.locator('[data-feature="keep-awake"]')).toBeHidden();
  });
});
