import { expect, test } from '@playwright/test';

test('Flinki: brand name, six kind poses in the gallery, pose follows the verdict', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('startklar_lang', 'en'));
  await page.goto('./#/flinki');
  await expect(page).toHaveTitle('Flinki');
  await expect(page.locator('header a', { hasText: 'Flinki' })).toBeVisible();
  for (const pose of ['greeting', 'calm', 'correct', 'cheer', 'wink', 'proud', 'teacher'])
    await expect(page.locator(`main svg[data-pose="${pose}"]`)).toHaveCount(1);
  // no angry, sad, bored or neutral face exists
  await expect(
    page.locator('main svg[data-pose="error"], main svg[data-pose="waiting"]'),
  ).toHaveCount(0);

  await page.goto('./#/lesen/lesen-01/teil1');
  await page.getByTestId('item-1-a').click();
  await expect(page.getByTestId('verdict-1').locator('svg')).toHaveAttribute(
    'data-pose',
    /correct|teacher/,
  );
});

test('manifest says Flinki and keeps scope and start_url', async ({ request, baseURL }) => {
  const r = await request.get(new URL('manifest.webmanifest', baseURL).toString());
  const m = await r.json();
  expect(m.name).toBe('Flinki');
  expect(m.short_name).toBe('Flinki');
  expect(m.scope).toBe('./');
  expect(m.start_url).toBe('./');
});

test('home links to Büffel for vocabulary, opening in a new tab', async ({ page }) => {
  await page.goto('./#/');
  const a = page.getByTestId('buffel-link');
  await expect(a).toHaveAttribute('href', 'https://buffel.pages.dev/');
  await expect(a).toHaveAttribute('target', '_blank');
});

test('site and app icons are the fox, not the buffalo', async ({ page, request }) => {
  await page.goto('./');
  const icon = await page.locator('link[rel="icon"]').getAttribute('href');
  const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect(icon).toContain('flinki/favicon.svg');
  expect(touch).toContain('flinki/icon-180.png');
  for (const href of [icon, touch]) {
    const r = await request.get(new URL(href as string, page.url()).toString());
    expect(r.ok()).toBe(true);
  }
});
