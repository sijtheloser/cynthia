import { expect, test } from '@playwright/test';
import {
  cleanupE2EUsers,
  createE2EUser,
  createServiceClient,
  fetchLatestOtpFromMailpit,
  signInWithPasswordViaUi,
} from './helpers/e2e-fixtures';

test.describe('Landing Page, OG metadata, Verified Auth, and Personalization', () => {
  const createdUserIds: string[] = [];

  test.afterAll(async () => {
    await cleanupE2EUsers(createdUserIds);
  });

  test('unauthenticated / renders responsive 960px Landing Page with 4 pillars, accessible CTAs, and zero story leak', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const response = await page.goto('/');
    expect(response).not.toBeNull();
    expect(response!.status()).toBe(200);
    expect(response!.headers()['x-saintly-auth']).toBe('gate');
    expect(response!.headers()['cache-control']).toContain('no-store');

    const rawHtml = await response!.text();
    expect(rawHtml).not.toContain('Giovanni di Pietro');
    expect(rawHtml).not.toContain('wealthy cloth merchant');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Walk with the saints in daily prayer' }),
    ).toBeVisible();

    for (const pillarTitle of [
      'Saint of the Day',
      'Daily Prayers',
      'Saints Library',
      'Nine-Day Novenas',
    ]) {
      await expect(page.getByRole('heading', { name: pillarTitle })).toBeVisible();
    }

    const createAccount = page.getByRole('link', { name: 'Create Account' });
    const signIn = page.getByRole('link', { name: 'Sign In' });
    await expect(createAccount).toHaveAttribute('href', '/register');
    await expect(signIn).toHaveAttribute('href', '/login');

    const createBox = await createAccount.boundingBox();
    const signInBox = await signIn.boundingBox();
    expect(createBox).not.toBeNull();
    expect(signInBox).not.toBeNull();
    expect(createBox!.height).toBeGreaterThanOrEqual(44);
    expect(signInBox!.height).toBeGreaterThanOrEqual(44);

    // Also verify zero horizontal overflow on mobile 390px viewport
    await page.setViewportSize({ width: 390, height: 844 });
    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(noHorizontalOverflow).toBe(true);
  });

  test('unauthenticated /saints/francis and /prayers/the-angelus return HTTP 200 Preview Gate, valid OG metadata, < 200 KB JPEG, 401 card, and zero content leak', async ({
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
    await expect(page.getByRole('link', { name: 'Sign In' })).toHaveAttribute(
      'href',
      '/login?next=%2Fsaints%2Ffrancis',
    );
    await expect(page.getByRole('link', { name: 'Create Account' })).toHaveAttribute(
      'href',
      '/register?next=%2Fsaints%2Ffrancis',
    );
    await expect(page.locator('input')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /google/i })).toHaveCount(0);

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

    const prayerRes = await page.goto('/prayers/the-angelus');
    expect(prayerRes).not.toBeNull();
    expect(prayerRes!.status()).toBe(200);
    expect(prayerRes!.headers()['x-saintly-auth']).toBe('gate');
    expect(prayerRes!.headers()['cache-control']).toContain('no-store');

    const prayerHtml = await prayerRes!.text();
    const prayerVisible = await page.locator('body').innerText();
    await expect(
      page.getByRole('heading', { name: 'Sign in to pray The Angelus' }),
    ).toBeVisible();
    expect(prayerHtml).not.toContain('The Angel of the Lord declared unto Mary');
    expect(prayerVisible).not.toContain('The Angel of the Lord declared unto Mary');
  });

  test('3-step /register -> personalized greeting & initials badge -> /account name & password edit -> Sign Out -> /login', async ({
    page,
  }) => {
    const regEmail = `register-e2e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.test`;
    const serviceClient = createServiceClient();

    // 1. Start at Landing Page -> Create Account
    await page.goto('/');
    await page.getByRole('link', { name: 'Create Account' }).click();
    await page.waitForURL((url) => url.pathname === '/register');

    // Step 1: Name & Email + Turnstile
    await page.getByLabel('First Name').fill('Elena');
    await page.getByLabel('Last Name').fill('Reyes');
    await page.getByLabel('Email address').fill(regEmail);

    const sendCodeButton = page.getByRole('button', { name: 'Send verification code' });
    await expect(sendCodeButton).toBeEnabled({ timeout: 25_000 });
    await sendCodeButton.click();

    // Step 2: 6-digit Mailpit verification
    const otpInput = page.getByLabel('6-digit verification code');
    await expect(otpInput).toBeVisible({ timeout: 20_000 });
    const otpCode = await fetchLatestOtpFromMailpit(regEmail);
    await otpInput.fill(otpCode);
    await page.getByRole('button', { name: 'Verify email' }).click();

    // Step 3: Live 4-rule PasswordChecklist
    await expect(page.getByText(/Email verified:/i)).toBeVisible({ timeout: 20_000 });
    const createAccountBtn = page.getByRole('button', { name: 'Create account & continue' });
    await expect(createAccountBtn).toBeDisabled();

    await page.getByLabel('Password', { exact: true }).fill('Saintly2026');
    await page.getByLabel('Confirm password', { exact: true }).fill('Saintly2026');
    await expect(createAccountBtn).toBeEnabled();
    await createAccountBtn.click();

    await page.waitForURL((url) => url.pathname === '/', { timeout: 25_000 });

    const { data: profileRow } = await serviceClient
      .from('profiles')
      .select('id')
      .eq('email', regEmail)
      .maybeSingle();
    if (profileRow?.id) {
      createdUserIds.push(profileRow.id);
    }

    // 2. Verify personalized greeting and >= 44x44px initials badge across all 4 primary tabs
    await expect(page.getByText(/Good (morning|afternoon|evening), Elena/i)).toBeVisible();
    for (const tabPath of ['/', '/saints', '/prayers', '/favourites']) {
      if (new URL(page.url()).pathname !== tabPath) {
        await page.goto(tabPath);
      }
      const avatarLink = page.getByRole('link', { name: 'Account and settings for Elena Reyes' });
      await expect(avatarLink).toBeVisible();
      await expect(avatarLink.getByTestId('account-avatar-initials')).toHaveText('ER');
      const box = await avatarLink.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    // Verify authenticated PNG Quote Card access
    const authCardRes = await page.request.get('/api/og/saint/francis?format=card');
    expect(authCardRes.status()).toBe(200);
    expect(authCardRes.headers()['content-type']).toContain('image/png');
    expect((await authCardRes.body()).byteLength).toBeGreaterThan(0);

    // 3. Edit First Name & Last Name on /account and confirm immediate greeting + badge refresh
    await page.goto('/account');
    await expect(page.getByText('Elena Reyes')).toBeVisible();
    await page.getByLabel('First Name').fill('Clara');
    await page.getByLabel('Last Name').fill('Vega');
    await page.getByRole('button', { name: 'Save name' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Your name has been updated.' }),
    ).toBeVisible();
    await expect(page.getByText('Clara Vega')).toBeVisible();

    await page.goto('/');
    await expect(page.getByText(/Good (morning|afternoon|evening), Clara/i)).toBeVisible();
    await expect(
      page
        .getByRole('link', { name: 'Account and settings for Clara Vega' })
        .getByTestId('account-avatar-initials'),
    ).toHaveText('CV');

    // 4. Collapsible Change Password on /account (wrong current password -> success)
    await page.goto('/account');
    await page.getByRole('button', { name: /change password/i }).click();

    await page.getByLabel('Current password', { exact: true }).fill('WrongCurrent1');
    await page.getByLabel('New password', { exact: true }).fill('NewSaintly2027');
    await page.getByLabel('Confirm new password', { exact: true }).fill('NewSaintly2027');

    const updatePwBtn = page.getByRole('button', { name: 'Update password' });
    await expect(updatePwBtn).toBeEnabled({ timeout: 25_000 });
    await updatePwBtn.click();

    await expect(
      page.getByRole('alert').filter({ hasText: 'Current password is incorrect.' }),
    ).toBeVisible();

    await page.getByLabel('Current password', { exact: true }).fill('Saintly2026');
    await expect(updatePwBtn).toBeEnabled({ timeout: 25_000 });
    await updatePwBtn.click();

    await expect(
      page.getByRole('status').filter({ hasText: 'Password updated successfully.' }),
    ).toBeVisible();

    // 5. Sign Out, verify old password fails on /login, and new password signs in
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await page.waitForURL((url) => url.pathname === '/login');

    await page.getByLabel('Email address').fill(regEmail);
    await page.getByLabel('Password', { exact: true }).fill('Saintly2026');
    const signInBtn = page.getByRole('button', { name: 'Sign In', exact: true });
    await expect(signInBtn).toBeEnabled({ timeout: 25_000 });
    await signInBtn.click();

    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'Incorrect password. Please try again or reset your password.' }),
    ).toBeVisible();

    await page.getByLabel('Password', { exact: true }).fill('NewSaintly2027');
    await expect(signInBtn).toBeEnabled({ timeout: 25_000 });
    await signInBtn.click();

    await page.waitForURL((url) => url.pathname === '/', { timeout: 25_000 });
    await expect(page.getByText(/Good (morning|afternoon|evening), Clara/i)).toBeVisible();
  });

  test('existence-aware /login hints unregistered emails to /register and /forgot-password resets password via 6-digit code', async ({
    page,
  }) => {
    const unknownEmail = `unregistered-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.test`;

    // 1. Existence-aware /login check (zero Google OAuth)
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /google/i })).toHaveCount(0);

    await page.getByLabel('Email address').fill(unknownEmail);
    await page.getByLabel('Password', { exact: true }).fill('SomePassword1');
    const signInBtn = page.getByRole('button', { name: 'Sign In', exact: true });
    await expect(signInBtn).toBeEnabled({ timeout: 25_000 });
    await signInBtn.click();

    const notFoundAlert = page.getByRole('alert').filter({ hasText: /Create an account first/i });
    await expect(notFoundAlert).toBeVisible();
    await expect(notFoundAlert.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      `/register?email=${encodeURIComponent(unknownEmail)}`,
    );

    // 2. 3-step /forgot-password recovery with a fresh pre-created user (avoids 30s per-email cooldown)
    const resetUser = await createE2EUser({
      role: 'user',
      prefix: 'reset-e2e',
      firstName: 'Tomas',
      lastName: 'Diaz',
      password: 'OldResetPass1',
    });
    createdUserIds.push(resetUser.id);

    await page.goto(`/forgot-password?email=${encodeURIComponent(resetUser.email)}`);
    const sendResetBtn = page.getByRole('button', { name: 'Send 6-digit reset code' });
    await expect(sendResetBtn).toBeEnabled({ timeout: 25_000 });
    await sendResetBtn.click();

    const resetOtpInput = page.getByLabel('6-digit reset code');
    await expect(resetOtpInput).toBeVisible({ timeout: 20_000 });
    const resetCode = await fetchLatestOtpFromMailpit(resetUser.email);
    await resetOtpInput.fill(resetCode);
    await page.getByRole('button', { name: 'Verify code' }).click();

    await expect(page.getByText(/Email verified:/i)).toBeVisible({ timeout: 20_000 });
    await page.getByLabel('New password', { exact: true }).fill('ResetPass2028');
    await page.getByLabel('Confirm new password', { exact: true }).fill('ResetPass2028');

    const saveResetBtn = page.getByRole('button', { name: 'Save new password & sign in' });
    await expect(saveResetBtn).toBeEnabled();
    await saveResetBtn.click();

    await page.waitForURL((url) => url.pathname === '/', { timeout: 25_000 });
    await expect(page.getByText(/Good (morning|afternoon|evening), Tomas/i)).toBeVisible();
    await expect(
      page
        .getByRole('link', { name: 'Account and settings for Tomas Diaz' })
        .getByTestId('account-avatar-initials'),
    ).toHaveText('TD');

    // 3. Sign out and sign back in with the newly reset password
    await page.goto('/account');
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await page.waitForURL((url) => url.pathname === '/login');

    await signInWithPasswordViaUi(page, resetUser.email, 'ResetPass2028', '/');
    await expect(page.getByText(/Good (morning|afternoon|evening), Tomas/i)).toBeVisible();
  });
});
