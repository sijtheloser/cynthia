import { expect, test } from '@playwright/test';
import {
  cleanupE2EUsers,
  createServiceClient,
  fetchLatestOtpFromMailpit,
} from './helpers/e2e-fixtures';

test.describe('Authentication, OG metadata, and Sign-In Gate', () => {
  const createdUserIds: string[] = [];

  test.afterAll(async () => {
    await cleanupE2EUsers(createdUserIds);
  });

  test('unauthenticated /saints/francis returns HTTP 200 gate, OG tags, < 200 KB JPEG, 401 card, and zero story leak', async ({
    page,
    request,
  }) => {
    const response = await page.goto('/saints/francis');
    expect(response).not.toBeNull();
    expect(response!.status()).toBe(200);
    expect(response!.headers()['x-saintly-auth']).toBe('gate');
    expect(response!.headers()['cache-control']).toContain('no-store');

    const rawHtml = await response!.text();
    const visibleText = await page.locator('body').innerText();

    await expect(
      page.getByRole('heading', { name: 'Sign in to read about Saint Francis of Assisi' }),
    ).toBeVisible();

    for (const leakedStoryFragment of [
      'Giovanni di Pietro',
      'rebuild my Church',
      'wealthy cloth merchant',
      'San Damiano',
    ]) {
      expect(rawHtml).not.toContain(leakedStoryFragment);
      expect(visibleText).not.toContain(leakedStoryFragment);
    }

    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      /Saint Francis/,
    );
    const ogDescription = await page
      .locator('meta[property="og:description"]')
      .getAttribute('content');
    expect(ogDescription?.trim().length ?? 0).toBeGreaterThan(0);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /\/api\/og\/saint\/francis$/,
    );

    const ogImageRes = await request.get('/api/og/saint/francis');
    expect(ogImageRes.status()).toBe(200);
    expect(ogImageRes.headers()['content-type']).toContain('image/jpeg');
    const ogImageBytes = await ogImageRes.body();
    expect(ogImageBytes.byteLength).toBeGreaterThan(0);
    expect(ogImageBytes.byteLength).toBeLessThan(200 * 1024);

    const unauthCardRes = await request.get('/api/og/saint/francis?format=card');
    expect(unauthCardRes.status()).toBe(401);
  });

  test('unauthenticated /prayers/the-angelus returns HTTP 200 Sign-In Gate with zero prayer leak', async ({
    page,
  }) => {
    const response = await page.goto('/prayers/the-angelus');
    expect(response).not.toBeNull();
    expect(response!.status()).toBe(200);
    expect(response!.headers()['x-saintly-auth']).toBe('gate');
    expect(response!.headers()['cache-control']).toContain('no-store');

    const rawHtml = await response!.text();
    const visibleText = await page.locator('body').innerText();

    await expect(
      page.getByRole('heading', { name: 'Sign in to pray The Angelus' }),
    ).toBeVisible();

    expect(rawHtml).not.toContain('The Angel of the Lord declared unto Mary');
    expect(visibleText).not.toContain('The Angel of the Lord declared unto Mary');
  });

  test('6-digit Email OTP login with Turnstile test key unlocks Saint Francis and PNG Quote Card', async ({
    page,
  }) => {
    const otpEmail = `otp-e2e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.test`;
    const serviceClient = createServiceClient();

    await page.goto('/saints/francis');
    await page.getByLabel('Email address').fill(otpEmail);

    const sendCodeButton = page.getByRole('button', { name: 'Send 6-digit sign-in code' });
    await expect(sendCodeButton).toBeEnabled({ timeout: 25_000 });
    await sendCodeButton.click();

    const otpInput = page.getByLabel('6-digit sign-in code');
    await expect(otpInput).toBeVisible();

    const otpCode = await fetchLatestOtpFromMailpit(otpEmail);

    await otpInput.fill(otpCode);
    await page.getByRole('button', { name: 'Verify & Sign In' }).click();

    await expect(
      page.getByRole('heading', { level: 1, name: 'Saint Francis of Assisi', exact: true }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/wealthy cloth merchant/i)).toBeVisible();

    const { data: profileRow } = await serviceClient
      .from('profiles')
      .select('id')
      .eq('email', otpEmail)
      .maybeSingle();
    if (profileRow?.id) {
      createdUserIds.push(profileRow.id);
    }

    const authCardRes = await page.request.get('/api/og/saint/francis?format=card');
    expect(authCardRes.status()).toBe(200);
    expect(authCardRes.headers()['content-type']).toContain('image/png');
    const cardBytes = await authCardRes.body();
    expect(cardBytes.byteLength).toBeGreaterThan(0);
  });
});
