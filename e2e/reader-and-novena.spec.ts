import { expect, test, type Page } from '@playwright/test';
import {
  cleanupE2EUsers,
  createE2EUser,
  signInViaMagicLinkCallback,
} from './helpers/e2e-fixtures';

async function assertNovenaDayTapTargets(page: Page): Promise<void> {
  const dayButtons = page.getByRole('group', { name: 'Novena days' }).getByRole('button');
  await expect(dayButtons).toHaveCount(9);

  for (let index = 0; index < 9; index += 1) {
    const box = await dayButtons.nth(index).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
}

test.describe('Reader navigation, search, prayer reader, novena tracker, and favourites', () => {
  const createdUserIds: string[] = [];

  test.use({ viewport: { width: 390, height: 844 } });

  test.afterAll(async () => {
    await cleanupE2EUsers(createdUserIds);
  });

  test('4-tab responsive layout, library search, prayer rubrics & scale, 5+4 novena, and favourites sync', async ({
    page,
  }) => {
    const user = await createE2EUser({ role: 'user', prefix: 'reader-e2e' });
    createdUserIds.push(user.id);

    await signInViaMagicLinkCallback(page, user.email, '/');

    // Verify personalized greeting and >= 44x44px initials badge on Today
    await expect(page.getByText(/Good (morning|afternoon|evening), Maria/i)).toBeVisible();
    const todayAvatar = page.getByRole('link', { name: 'Account and settings for Maria Santos' });
    await expect(todayAvatar.getByTestId('account-avatar-initials')).toHaveText('MS');
    const avatarBox = await todayAvatar.boundingBox();
    expect(avatarBox).not.toBeNull();
    expect(avatarBox!.width).toBeGreaterThanOrEqual(44);
    expect(avatarBox!.height).toBeGreaterThanOrEqual(44);

    // 1. Verify 320x568 responsiveness with all 4 bottom tabs and zero horizontal overflow
    await page.setViewportSize({ width: 320, height: 568 });
    const mainNav = page.getByRole('navigation', { name: 'Main' });
    for (const label of ['Today', 'Saints', 'Prayers', 'Favourites']) {
      await expect(mainNav.getByRole('link', { name: label })).toBeVisible();
    }
    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(noHorizontalOverflow).toBe(true);

    // 2. Restore 390x844 and verify Saints search by patronage & feast day
    await page.setViewportSize({ width: 390, height: 844 });
    await mainNav.getByRole('link', { name: 'Saints' }).click();
    await page.waitForURL((url) => url.pathname === '/saints');
    await expect(
      page
        .getByRole('link', { name: 'Account and settings for Maria Santos' })
        .getByTestId('account-avatar-initials'),
    ).toHaveText('MS');

    const searchInput = page.getByLabel('Search saints by name, feast day, or patronage');
    await searchInput.fill('lost');
    await expect(page.getByRole('heading', { name: 'Saint Anthony of Padua' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Saint Joseph' })).toBeHidden();

    await searchInput.fill('19 March');
    await expect(page.getByRole('heading', { name: 'Saint Joseph' })).toBeVisible();

    // 3. Navigate to /prayers, switch tabs, and verify The Angelus rubrics & reader scale
    await mainNav.getByRole('link', { name: 'Prayers' }).click();
    await page.waitForURL((url) => url.pathname === '/prayers');
    await expect(
      page
        .getByRole('link', { name: 'Account and settings for Maria Santos' })
        .getByTestId('account-avatar-initials'),
    ).toHaveText('MS');

    await expect(page.getByRole('tabpanel', { name: 'Daily' })).toBeVisible();
    await page.getByRole('tab', { name: 'Novenas' }).click();
    await expect(page.getByRole('tabpanel', { name: 'Novenas' })).toBeVisible();
    await page.getByRole('tab', { name: 'Saint Prayers' }).click();
    await expect(page.getByRole('tabpanel', { name: 'Saint Prayers' })).toBeVisible();
    await page.getByRole('tab', { name: 'Daily' }).click();
    await expect(page.getByRole('tabpanel', { name: 'Daily' })).toBeVisible();

    await page.locator('a[href="/prayers/the-angelus"]').click();
    await page.waitForURL((url) => url.pathname === '/prayers/the-angelus');

    const rubricPara = page.locator('.prayer-text p', { hasText: '(Let us pray.)' });
    await expect(rubricPara).toBeVisible();
    await expect(rubricPara).toHaveClass(/\brubric\b/);

    const prayForUsPara = page.locator('.prayer-text p', {
      hasText: /^Pray for us, O holy Mother/,
    });
    await expect(prayForUsPara).toBeVisible();
    await expect(prayForUsPara).not.toHaveClass(/\brubric\b/);

    const readScale = () =>
      page.evaluate(() =>
        Number(
          getComputedStyle(document.documentElement)
            .getPropertyValue('--reader-scale')
            .trim() || '1',
        ),
      );
    const scaleBefore = await readScale();
    await page.getByRole('button', { name: 'Larger text' }).click();
    await expect.poll(readScale).toBeGreaterThan(scaleBefore);

    // 4. Verify 5+4 novena day tap targets (>= 44x44px at 390x844 and 320x568), reset vs remove
    await page.goto('/saints/joseph/novena');
    await assertNovenaDayTapTargets(page);

    await page.setViewportSize({ width: 320, height: 568 });
    await assertNovenaDayTapTargets(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'I prayed day 1' }).click();
    await expect(page.getByText('1 of 9 days prayed')).toBeVisible();

    await page
      .getByRole('group', { name: 'Novena days' })
      .getByRole('button', { name: /^Day 2/ })
      .click();
    await page.getByRole('button', { name: 'I prayed day 2' }).click();
    await expect(page.getByText('2 of 9 days prayed')).toBeVisible();

    await page.getByLabel('Your private intention').fill('For family peace and health');
    await page.getByRole('button', { name: 'Save intention' }).click();
    await expect(page.getByText('Private intention saved.')).toBeVisible();

    await page.getByRole('button', { name: 'Reset days' }).click();
    await expect(page.getByText('0 of 9 days prayed')).toBeVisible();
    await expect(page.getByLabel('Your private intention')).toHaveValue(
      'For family peace and health',
    );

    await page.getByRole('button', { name: 'Remove novena' }).click();
    await expect(page.getByText('Novena removed from your progress.')).toBeVisible();
    await expect(page.getByText('0 of 9 days prayed')).toBeVisible();
    await expect(page.getByLabel('Your private intention')).toHaveValue('');

    // 5. Toggle Favourite on Saint Joseph, verify #fav-badge and /favourites list
    await page.goto('/saints/joseph');
    await expect(page.locator('#fav-badge')).toBeHidden();

    await page.getByRole('button', { name: 'Save Saint Joseph to favourites' }).click();
    await expect(page.locator('#fav-badge')).toBeVisible();
    await expect(page.locator('#fav-badge')).toHaveText('1');

    await mainNav.locator('a[href="/favourites"]').click();
    await page.waitForURL((url) => url.pathname === '/favourites');
    await expect(
      page
        .getByRole('link', { name: 'Account and settings for Maria Santos' })
        .getByTestId('account-avatar-initials'),
    ).toHaveText('MS');
    await expect(page.getByRole('heading', { name: 'Saint Joseph', exact: true })).toBeVisible();
  });

  test('unauthenticated /prayers/novenas/sacred-heart-of-jesus returns HTTP 200 OG Preview Gate with zero novena prayer leak', async ({
    page,
  }) => {
    const response = await page.goto('/prayers/novenas/sacred-heart-of-jesus');
    expect(response).not.toBeNull();
    expect(response!.status()).toBe(200);
    expect(response!.headers()['x-saintly-auth']).toBe('gate');
    expect(response!.headers()['cache-control']).toContain('no-store');

    const rawHtml = await response!.text();
    const visibleText = await page.locator('body').innerText();

    await expect(
      page.getByRole('heading', { name: 'Sign in to pray Novena to the Sacred Heart of Jesus' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign In' })).toHaveAttribute(
      'href',
      '/login?next=%2Fprayers%2Fnovenas%2Fsacred-heart-of-jesus',
    );
    await expect(page.getByRole('link', { name: 'Create Account' })).toHaveAttribute(
      'href',
      '/register?next=%2Fprayers%2Fnovenas%2Fsacred-heart-of-jesus',
    );

    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      /Novena to the Sacred Heart of Jesus/,
    );
    const ogDescription = await page
      .locator('meta[property="og:description"]')
      .getAttribute('content');
    expect(ogDescription?.trim().length ?? 0).toBeGreaterThan(0);

    for (const leakedFragment of [
      'O my Jesus, you have said',
      'Heart of Burning Love',
      'pierced for our salvation',
      'Meek and Humble of Heart',
    ]) {
      expect(rawHtml).not.toContain(leakedFragment);
      expect(visibleText).not.toContain(leakedFragment);
    }
  });

  test('authenticated standalone novena tracking surfaces in unified Active Novenas on / and /prayers with Reset days and Remove novena', async ({
    page,
  }) => {
    const user = await createE2EUser({ role: 'user', prefix: 'standalone-novena-e2e' });
    createdUserIds.push(user.id);

    await signInViaMagicLinkCallback(page, user.email, '/prayers');

    // Open Novenas tab -> General Devotion Novenas -> Sacred Heart of Jesus
    await page.getByRole('tab', { name: 'Novenas' }).click();
    await expect(
      page.getByRole('heading', { name: 'General Devotion Novenas' }),
    ).toBeVisible();

    await page
      .locator('a[href="/prayers/novenas/sacred-heart-of-jesus"]')
      .click();
    await page.waitForURL((url) => url.pathname === '/prayers/novenas/sacred-heart-of-jesus');

    // Verify 9 >= 44x44px day buttons at both 390x844 and 320x568
    await assertNovenaDayTapTargets(page);
    await page.setViewportSize({ width: 320, height: 568 });
    await assertNovenaDayTapTargets(page);
    await page.setViewportSize({ width: 390, height: 844 });

    // Mark Day 1 and save a private intention
    await page.getByRole('button', { name: 'I prayed day 1' }).click();
    await expect(page.getByText('1 of 9 days prayed')).toBeVisible();

    const privateIntention = 'For renewal and peace in our family';
    await page.getByLabel('Your private intention').fill(privateIntention);
    await page.getByRole('button', { name: 'Save intention' }).click();
    await expect(page.getByText('Private intention saved.')).toBeVisible();

    // Verify unified Active Novenas on / (Today)
    await page.goto('/');
    const todayActiveSection = page.getByRole('region', { name: 'Active novenas' });
    await expect(
      todayActiveSection.getByRole('heading', { name: 'Novena to the Sacred Heart of Jesus' }),
    ).toBeVisible();
    await expect(todayActiveSection.getByText(privateIntention)).toBeVisible();
    await expect(
      todayActiveSection.getByRole('img', { name: '1 of 9 days prayed' }),
    ).toBeVisible();

    // Verify unified Active Novenas on /prayers (Novenas tab)
    await page.goto('/prayers?tab=novenas');
    const prayersActiveSection = page.getByRole('region', { name: 'Active Novenas' });
    await expect(
      prayersActiveSection.getByRole('heading', { name: 'Novena to the Sacred Heart of Jesus' }),
    ).toBeVisible();
    await expect(prayersActiveSection.getByText(privateIntention)).toBeVisible();

    // Return to standalone novena -> Reset days preserves intention -> Remove novena clears progress
    await prayersActiveSection.getByRole('link', { name: 'Pray Day 2' }).click();
    await page.waitForURL((url) => url.pathname === '/prayers/novenas/sacred-heart-of-jesus');

    await page.getByRole('button', { name: 'Reset days' }).click();
    await expect(page.getByText('0 of 9 days prayed')).toBeVisible();
    await expect(page.getByLabel('Your private intention')).toHaveValue(privateIntention);

    await page.getByRole('button', { name: 'Remove novena' }).click();
    await expect(page.getByText('Novena removed from your progress.')).toBeVisible();
    await expect(page.getByText('0 of 9 days prayed')).toBeVisible();
    await expect(page.getByLabel('Your private intention')).toHaveValue('');
  });
});
