import { expect, test, type Page, type Route } from '@playwright/test';
import { fakeKeycloak } from '../long-absent/fake-backend';

/**
 * 공지 장소 (#306) against the real web app with a synthetic login and an in-memory
 * API. The st suite never writes, so creating and clearing are only proven here.
 */

const BASE = '/api/v1/announcements';

type Body = Record<string, unknown>;

/** Stores what is posted and put, and answers the admin list with it. */
async function fakeAnnouncementApi(page: Page): Promise<{ sent: Body[] }> {
  const sent: Body[] = [];
  let stored: Body[] = [];
  const ok = (route: Route, data: unknown) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) });

  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (path === `${BASE}/admin` && method === 'GET') return ok(route, stored);
    if ((path === BASE && method === 'POST') || (path === `${BASE}/a1` && method === 'PUT')) {
      const body = request.postDataJSON() as Body;
      sent.push(body);
      stored = [{ ...body, id: 'a1' }];
      return ok(route, stored[0]);
    }
    return route.fulfill({ status: 503, contentType: 'application/json', body: '{"status":503}' });
  });
  return { sent };
}

test('Creates a 공지 with a 장소 and clears it again when editing', async ({ page }) => {
  await fakeKeycloak(page, ['pastor']);
  const backend = await fakeAnnouncementApi(page);
  await page.goto('/announcements');

  const dialog = page.locator('.p-dialog');
  const location = dialog.locator('#announcement-location');
  const save = dialog.getByTestId('announcement-save');
  const openEdit = async () => {
    await page.locator('[data-announcement="a1"]').getByRole('button').click();
    await page.getByRole('menuitem').first().click();
    await expect(dialog).toBeVisible();
  };

  await page.getByTestId('announcement-add').click();
  await dialog.locator('#announcement-title').fill('Church cleanup');
  await dialog.locator('#announcement-body').fill('Bring gloves.');
  await dialog.locator('#announcement-start').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await dialog.locator('#announcement-start').click();
  await page.locator('.p-datepicker-calendar').getByText('15', { exact: true }).click();
  await expect(page.locator('.p-datepicker-panel')).toBeHidden();
  await location.fill('  Main hall  ');
  await save.click();
  await expect(dialog).toBeHidden();
  expect(backend.sent[0]['location']).toBe('Main hall');

  await openEdit();
  await expect(location).toHaveValue('Main hall');
  await location.fill('   ');
  await save.click();
  await expect(dialog).toBeHidden();
  expect(backend.sent[1]['location']).toBeNull();

  await openEdit();
  await expect(location).toHaveValue('');
});

test('Preview, reject bad files, retry one creation and cancel removal', async ({ page }) => {
  await fakeKeycloak(page, ['pastor']);
  const attempts: { path: string; contentType: string; containsImage: boolean }[] = [];
  const removals: Body[] = [];
  const replacements: { method: string; containsImage: boolean }[] = [];
  let saved: Body | undefined;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  const imageUrl = 'data:image/png;base64,' + png.toString('base64');
  await page.route('**/api/**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    if (path === BASE + '/admin') return ok(saved ? [saved] : []);
    if (path.startsWith(BASE + '/with-image/')) {
      attempts.push({ path, contentType: req.headers()['content-type'], containsImage: req.postDataBuffer()?.includes(png) ?? false });
      if (!saved) {
        saved = { id: 'a1', title: 'Poster', body: 'Sunday', category: 'NOTICE', startAt: new Date().toISOString(), imageUrl };
        return route.abort('connectionreset');
      }
      return ok(saved);
    }
    if (path === BASE + '/a1/with-image') {
      replacements.push({ method: req.method(), containsImage: req.postDataBuffer()?.includes(png) ?? false });
      return ok(saved);
    }
    if (path === BASE + '/a1' && req.method() === 'PUT') {
      removals.push(req.postDataJSON());
      saved = { ...req.postDataJSON(), id: 'a1' };
      return ok(saved);
    }
    return route.fulfill({ status: 503, json: {} });
  });
  await page.goto('/announcements');
  await page.getByTestId('announcement-add').click();
  const dialog = page.locator('.p-dialog');
  await dialog.locator('#announcement-title').fill('Poster');
  await dialog.locator('#announcement-body').fill('Sunday');
  await dialog.locator('#announcement-start').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await dialog.locator('#announcement-start').click();
  await page.locator('.p-datepicker-calendar').getByText('15', { exact: true }).click();
  await expect(page.locator('.p-datepicker-panel')).toBeHidden();
  const picker = dialog.locator('#announcement-image');
  const save = dialog.getByTestId('announcement-save');
  await picker.setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('broken') });
  await expect(dialog.getByRole('alert')).toBeVisible();
  await picker.setInputFiles({ name: 'poster.png', mimeType: 'image/png', buffer: png });
  await expect(dialog.getByTestId('image-preview')).toBeVisible();
  await save.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.locator('#announcement-title')).toHaveValue('Poster');
  await expect(dialog.getByTestId('image-remove').getByRole('button')).toBeDisabled();
  await expect(dialog.locator('#announcement-title')).toBeDisabled();
  await expect(picker).toBeDisabled();
  await expect(dialog.getByTestId('image-preview')).toHaveCSS('height', '200px');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog.getByTestId('image-preview')).toHaveCSS('height', '170px');
  await expect(dialog.getByTestId('image-remove').getByRole('button')).toHaveCSS('min-height', '44px');
  await expect(save.getByRole('button')).toHaveCSS('min-height', '44px');
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByTestId('announcement-add').click();
  await expect(dialog.locator('#announcement-title')).toHaveValue('Poster');
  await expect(dialog.locator('#announcement-title')).toBeDisabled();
  await expect(dialog.getByTestId('image-preview')).toBeVisible();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await save.click();
  await expect(dialog).toBeHidden();
  expect(attempts).toHaveLength(2);
  expect(attempts[1].path).toBe(attempts[0].path);
  for (const attempt of attempts) {
    expect(attempt.contentType).toContain('multipart/form-data');
    expect(attempt.containsImage).toBe(true);
  }
  await page.locator('[data-announcement="a1"]').getByRole('button').click();
  await page.getByRole('menuitem').first().click();
  await picker.setInputFiles({ name: 'replacement.png', mimeType: 'image/png', buffer: png });
  await expect(dialog.getByTestId('image-preview')).toHaveAttribute('src', /^blob:/);
  await save.click();
  await expect(dialog).toBeHidden();
  expect(replacements).toEqual([{ method: 'PUT', containsImage: true }]);
  for (const cancel of [true, false]) {
    await page.locator('[data-announcement="a1"]').getByRole('button').click();
    await page.getByRole('menuitem').first().click();
    await expect(dialog.getByTestId('image-preview')).toBeVisible();
    await dialog.getByTestId('image-remove').getByRole('button').click();
    await expect(dialog.getByTestId('image-preview')).toBeHidden();
    if (cancel) await page.keyboard.press('Escape');
    else await save.click();
    await expect(dialog).toBeHidden();
  }
  expect(removals).toHaveLength(1);
  expect(removals[0]['removeImage']).toBe(true);
  expect(saved?.['imageUrl']).toBeNull();
});
