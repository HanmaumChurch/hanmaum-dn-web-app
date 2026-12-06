import { expect } from '@playwright/test';

import { test } from '../fixtures/st';
import { login } from '../support/login';
import { openFromNav } from '../support/page';

test('changes an announcement category and edits contact and tags', async ({ page, st }) => {
  let announcement = {
    id: '00000000-0000-4000-8000-000000000299',
    title: 'Announcements test fixture',
    body: 'Test fixture content',
    category: 'NOTICE',
    startAt: '2026-12-01T10:00:00Z',
    endAt: null,
    isPinned: false,
    contact: 'Previous contact',
    tags: ['Old tag', 'Keep this'],
  };

  // These handlers use only an in-memory fixture. No announcement is written to staging.
  await page.route('**/api/v1/announcements/admin', route =>
    route.fulfill({ json: { success: true, data: [announcement] } }),
  );
  await page.route(`**/api/v1/announcements/${announcement.id}`, async route => {
    if (route.request().method() !== 'PUT') return route.abort();
    const update = route.request().postDataJSON() as Partial<typeof announcement>;
    announcement = { ...announcement, ...update };
    await route.fulfill({ json: { success: true, data: announcement } });
  });

  await login(page, st);
  await openFromNav(page, 'Announcements', '/announcements');

  const row = page.locator(`[data-announcement="${announcement.id}"]`);
  const edit = async () => {
    await row.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Edit', exact: true }).click();
  };
  await edit();

  const dialog = page.getByRole('dialog');
  const category = dialog.getByTestId('announcement-category').getByRole('combobox');
  await category.click();
  await page.getByRole('option', { name: 'Ministry', exact: true }).click();
  await expect(category).toHaveText('Ministry');

  await dialog.getByLabel('Contact', { exact: true }).fill('Ask the youth team');
  await dialog.getByLabel('Additional tags').fill('Keep this\nNew tag');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(row.getByText('Ministry', { exact: true })).toBeVisible();

  await edit();
  await expect(category).toHaveText('Ministry');
  await expect(dialog.getByLabel('Contact', { exact: true })).toHaveValue('Ask the youth team');
  await expect(dialog.getByLabel('Additional tags')).toHaveValue('Keep this\nNew tag');
});
