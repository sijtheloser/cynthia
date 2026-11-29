import { expect, test } from '@playwright/test';
import {
  cleanupE2EUsers,
  createE2EUser,
  createPortraitPngBuffer,
  createServiceClient,
  signInViaMagicLinkCallback,
} from './helpers/e2e-fixtures';

test.describe('Curator /admin CMS workflows', () => {
  const createdUserIds: string[] = [];
  const createdSaintIds: string[] = [];
  const createdPrayerIds: string[] = [];
  const createdPortraitPaths: string[] = [];

  test.afterAll(async () => {
    const serviceClient = createServiceClient();

    for (const prayerId of createdPrayerIds) {
      await serviceClient.from('daily_prayers').delete().eq('id', prayerId);
    }

    for (const saintId of createdSaintIds) {
      await serviceClient.from('saints').delete().eq('id', saintId);
    }

    if (createdPortraitPaths.length > 0) {
      await serviceClient.storage
        .from('saint-portraits')
        .remove(createdPortraitPaths)
        .catch(() => undefined);
    }

    await cleanupE2EUsers(createdUserIds);
  });

  test('redirects non-admin users from /admin to /', async ({ page }) => {
    const regularUser = await createE2EUser({ role: 'user', prefix: 'nonadmin-e2e' });
    createdUserIds.push(regularUser.id);

    await signInViaMagicLinkCallback(page, regularUser.email, '/');
    await page.goto('/admin');
    await page.waitForURL((url) => url.pathname === '/');
    expect(new URL(page.url()).pathname).toBe('/');
  });

  test('desktop + mobile Saint CMS lifecycle: upload, focal tap, draft isolation, publish, slug lock, unpublish, and delete', async ({
    browser,
  }) => {
    const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const saintName = `Saint Clare E2E ${suffix}`;
    const serviceClient = createServiceClient();

    const adminUser = await createE2EUser({ role: 'admin', prefix: 'admin-saint-e2e' });
    const readerUser = await createE2EUser({ role: 'user', prefix: 'reader-check-e2e' });
    createdUserIds.push(adminUser.id, readerUser.id);

    const adminContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const readerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const adminPage = await adminContext.newPage();
    const readerPage = await readerContext.newPage();

    try {
      await signInViaMagicLinkCallback(readerPage, readerUser.email, '/saints');
      await signInViaMagicLinkCallback(adminPage, adminUser.email, '/admin/saints/new');

      // Desktop >= 960px split shows both form and sticky mobile live preview
      const editorPane = adminPage.getByTestId('saint-editor-pane');
      const livePreview = adminPage.getByTestId('mobile-saint-preview');
      await expect(editorPane).toBeVisible();
      await expect(livePreview).toBeVisible();

      // Upload 480x600 PNG portrait via FocalPointPicker
      const pngBuffer = await createPortraitPngBuffer();
      await adminPage.locator('input[type="file"]').setInputFiles({
        name: 'clare-e2e.png',
        mimeType: 'image/png',
        buffer: pngBuffer,
      });
      await expect(adminPage.getByText('Replace photo')).toBeVisible({ timeout: 20_000 });

      // Click focal stage at 30% horizontal, 35% vertical
      const focalStage = adminPage.getByRole('application', {
        name: /Portrait focal point picker/,
      });
      const stageBox = await focalStage.boundingBox();
      expect(stageBox).not.toBeNull();
      await focalStage.click({
        position: {
          x: Math.round(stageBox!.width * 0.3),
          y: Math.round(stageBox!.height * 0.35),
        },
      });
      await expect(
        adminPage.getByText(/Focal point:\s*(29|30|31)%\s*·\s*(34|35|36)%/),
      ).toBeVisible();

      // Fill required draft fields (Name + August 11) and Save Draft
      await adminPage.getByLabel('Saint Name').fill(saintName);
      await adminPage.getByLabel('Feast Month').selectOption('8');
      await adminPage.getByLabel('Feast Day').selectOption('11');

      const originalSlug = await adminPage.getByLabel('URL Slug').inputValue();
      expect(originalSlug).toMatch(/^saint-clare-e2e-/);

      await adminPage.getByRole('button', { name: 'Save Draft' }).click();
      await adminPage.waitForURL(/\/admin\/saints\/[0-9a-f-]{36}$/);

      const saintId = new URL(adminPage.url()).pathname.split('/').pop()!;
      createdSaintIds.push(saintId);

      const { data: savedDraftRow } = await serviceClient
        .from('saints')
        .select('portrait_path, status')
        .eq('id', saintId)
        .single();
      expect(savedDraftRow?.status).toBe('draft');
      expect(savedDraftRow?.portrait_path).toMatch(/^[0-9a-f-]{36}\.jpg$/);
      const portraitPath = savedDraftRow!.portrait_path!;
      createdPortraitPaths.push(portraitPath);

      await expect(editorPane.getByText('Draft', { exact: true })).toBeVisible();

      // Draft saint must NOT appear to signed-in regular readers
      await readerPage.goto('/saints');
      await expect(readerPage.getByRole('heading', { name: 'Saints Library' })).toBeVisible();
      await expect(readerPage.getByText(saintName)).toHaveCount(0);

      // Switch admin viewport to mobile 390x844 and toggle Live Preview <-> Edit
      await adminPage.setViewportSize({ width: 390, height: 844 });
      await adminPage.getByRole('tab', { name: 'Live Preview' }).click();
      await expect(livePreview).toBeVisible();
      await expect(livePreview.getByText(saintName)).toBeVisible();
      await expect(editorPane).toBeHidden();

      await adminPage.getByRole('tab', { name: 'Edit' }).click();
      await expect(editorPane).toBeVisible();

      // Complete publish requirements and Publish
      await adminPage
        .getByLabel(/^Background Story/)
        .fill(
          'Saint Clare of Assisi founded the Order of Poor Ladies and embraced joyful Gospel poverty.',
        );
      await adminPage
        .getByLabel(/^Their Life/)
        .fill(
          'On Palm Sunday night she left her family home to follow Christ in radical simplicity alongside Saint Francis.',
        );

      await adminPage.getByRole('button', { name: 'Publish', exact: true }).click();
      await expect(editorPane.getByText('Published', { exact: true })).toBeVisible();
      await expect(editorPane.getByText('Locked', { exact: true })).toBeVisible();

      const slugInput = adminPage.getByLabel('URL Slug');
      await expect(slugInput).toHaveAttribute('readonly', '');
      await expect(slugInput).toHaveValue(originalSlug);

      // Rename saint and verify slug stays locked & reader can view /saints/${originalSlug}
      await adminPage.getByLabel('Saint Name').fill('Saint Clare Renamed E2E');
      await adminPage.getByRole('button', { name: 'Save Published Changes' }).click();
      await expect(adminPage.getByText('Published changes saved.')).toBeVisible();
      await expect(slugInput).toHaveValue(originalSlug);

      await readerPage.goto(`/saints/${originalSlug}`);
      await expect(
        readerPage.getByRole('heading', { level: 1, name: 'Saint Clare Renamed E2E', exact: true }),
      ).toBeVisible();

      // Unpublish and verify published_at stays preserved while status returns to draft
      await adminPage.getByRole('button', { name: 'Unpublish' }).click();
      await expect(
        adminPage.getByText(
          'Saint unpublished to Draft. Its original publish date and URL slug are preserved.',
        ),
      ).toBeVisible();

      const { data: unpublishedRow } = await serviceClient
        .from('saints')
        .select('status, published_at')
        .eq('id', saintId)
        .single();
      expect(unpublishedRow?.status).toBe('draft');
      expect(unpublishedRow?.published_at).not.toBeNull();

      // Delete saint and verify DB row and storage portrait are removed
      await adminPage.getByRole('button', { name: 'Delete', exact: true }).click();
      await adminPage.getByRole('button', { name: 'Confirm Delete' }).click();
      await adminPage.waitForURL((url) => url.pathname === '/admin/saints');

      const { data: deletedRow } = await serviceClient
        .from('saints')
        .select('id')
        .eq('id', saintId)
        .maybeSingle();
      expect(deletedRow).toBeNull();

      const { data: remainingFiles } = await serviceClient.storage
        .from('saint-portraits')
        .list('', { search: portraitPath });
      expect((remainingFiles ?? []).some((item) => item.name === portraitPath)).toBe(false);
    } finally {
      await adminContext.close();
      await readerContext.close();
    }
  });

  test('Daily Prayer Admin mobile live preview rubric check, publish, reader check, and UI delete', async ({
    browser,
  }) => {
    const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const prayerTitle = `Peaceful E2E Prayer ${suffix}`;
    const serviceClient = createServiceClient();

    const adminUser = await createE2EUser({ role: 'admin', prefix: 'admin-prayer-e2e' });
    createdUserIds.push(adminUser.id);

    const adminContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const adminPage = await adminContext.newPage();

    try {
      await signInViaMagicLinkCallback(adminPage, adminUser.email, '/admin/prayers/new');

      await adminPage.getByLabel('Title').fill(prayerTitle);
      const prayerSlug = await adminPage.getByLabel('URL Slug').inputValue();
      expect(prayerSlug).toMatch(/^peaceful-e2e-prayer-/);

      await adminPage.getByLabel('Prayer Text').fill('(Kneel quietly.)\nPray for peace.');

      // Toggle Live Preview on mobile 390x844
      await adminPage.getByRole('button', { name: 'Live Preview' }).click();
      const preview = adminPage.getByTestId('prayer-live-preview');
      await expect(preview).toBeVisible();

      const previewRubrics = preview.locator('.prayer-text p.rubric');
      await expect(previewRubrics).toHaveCount(1);
      await expect(previewRubrics.first()).toHaveText('(Kneel quietly.)');

      const previewSpokenLine = preview.locator('.prayer-text p', { hasText: 'Pray for peace.' });
      await expect(previewSpokenLine).toBeVisible();
      await expect(previewSpokenLine).not.toHaveClass(/\brubric\b/);

      // Switch back to Edit and Publish
      await adminPage.getByRole('button', { name: 'Edit', exact: true }).click();
      await adminPage.getByRole('button', { name: 'Publish', exact: true }).click();
      await adminPage.waitForURL(/\/admin\/prayers\/[0-9a-f-]{36}$/);

      const prayerId = new URL(adminPage.url()).pathname.split('/').pop()!;
      createdPrayerIds.push(prayerId);

      // Verify in reader route
      await adminPage.goto(`/prayers/${prayerSlug}`);
      await expect(adminPage.getByRole('heading', { name: prayerTitle })).toBeVisible();
      const readerRubric = adminPage.locator('.prayer-text p', { hasText: '(Kneel quietly.)' });
      await expect(readerRubric).toHaveClass(/\brubric\b/);
      const readerSpoken = adminPage.locator('.prayer-text p', { hasText: 'Pray for peace.' });
      await expect(readerSpoken).toBeVisible();
      await expect(readerSpoken).not.toHaveClass(/\brubric\b/);

      // Clean up test daily prayer via UI Delete -> Confirm Delete
      await adminPage.goto(`/admin/prayers/${prayerId}`);
      await adminPage.getByRole('button', { name: 'Delete', exact: true }).click();
      await adminPage.getByRole('button', { name: 'Confirm Delete' }).click();
      await adminPage.waitForURL((url) => url.pathname === '/admin/prayers');

      const { data: deletedPrayer } = await serviceClient
        .from('daily_prayers')
        .select('id')
        .eq('id', prayerId)
        .maybeSingle();
      expect(deletedPrayer).toBeNull();
    } finally {
      await adminContext.close();
    }
  });
});
