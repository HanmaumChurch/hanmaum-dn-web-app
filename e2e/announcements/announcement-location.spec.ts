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
  await expect(dialog.locator('.image-preview')).toHaveCSS('height', '200px');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog.locator('.image-preview')).toHaveCSS('height', '170px');
  await expect(dialog.getByTestId('image-remove').getByRole('button')).toHaveCSS('min-height', '44px');
  await expect(save.getByRole('button')).toHaveCSS('min-height', '44px');
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  // J1 keeps the identical request after Escape and reopening the create dialog.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByTestId('announcement-add').click();
  await expect(dialog.locator('#announcement-title')).toHaveValue('Poster');
  await expect(dialog.locator('#announcement-title')).toBeDisabled();
  await expect(dialog.getByTestId('image-preview')).toBeVisible();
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

test('Upload locks closing, double submission and keyboard focus until the response', async ({ page }) => {
  await fakeKeycloak(page, ['pastor']);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let writes = 0;
  await page.route('**/api/**', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { success: true, data: [] } });
    writes++;
    await gate;
    return route.fulfill({ status: 413, json: {} });
  });
  await page.goto('/announcements');
  await page.getByTestId('announcement-add').click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#announcement-title').fill('Slow upload');
  await dialog.locator('#announcement-body').fill('Body');
  await dialog.locator('#announcement-start').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await dialog.locator('#announcement-start').click();
  await page.locator('.p-datepicker-calendar').getByText('15', { exact: true }).click();
  await expect(page.locator('.p-datepicker-panel')).toBeHidden();
  await dialog.locator('#announcement-image').setInputFiles({ name: 'poster.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64') });
  await expect(dialog.getByTestId('image-preview')).toBeVisible();
  await dialog.getByTestId('announcement-save').click();
  await expect(dialog.locator('form')).toHaveAttribute('aria-busy', 'true');
  await expect(dialog.locator('#announcement-title')).toBeDisabled();
  await expect(dialog.getByTestId('announcement-save').getByRole('button')).toBeDisabled();
  await expect(dialog.getByTestId('image-remove').getByRole('button')).toBeDisabled();
  await page.keyboard.press('Escape');
  for (const key of ['Tab', 'Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    await expect.poll(() => dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  }
  await page.locator('.p-dialog-mask').click({ position: { x: 2, y: 2 } });
  await expect(dialog).toBeVisible();
  expect(writes).toBe(1);
  release();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.locator('#announcement-title')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('Read-only access offers no announcement or image mutation', async ({ page }) => {
  await fakeKeycloak(page, ['general_operations_viewer']);
  await fakeAnnouncementApi(page);
  await page.goto('/announcements');
  await expect(page.getByTestId('announcement-add')).toBeHidden();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator('#announcement-image')).toHaveCount(0);
});

test('Approved image slots fit desktop and phone in both themes', async ({ page }) => {
  await fakeKeycloak(page, ['pastor']);
  await fakeAnnouncementApi(page);
  await page.goto('/announcements');
  await page.getByTestId('announcement-add').click();
  const dialog = page.getByRole('dialog');
  for (const state of ['empty', 'preview']) {
    if (state === 'preview') {
      await dialog.locator('#announcement-image').setInputFiles({ name: 'poster.png', mimeType: 'image/png',
        buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64') });
      await expect(dialog.getByTestId('image-preview')).toBeVisible();
    }
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1100 });
      for (const theme of ['light', 'dark']) {
        await page.evaluate(theme => document.documentElement.setAttribute('data-theme', theme), theme);
        const choice = dialog.locator(state === 'empty' ? '.image-choice' : '.image-preview');
        await expect.poll(() => dialog.evaluate(el => el.getBoundingClientRect().width))
          .toBeCloseTo(Math.min(width - 32, 560), 0);
        await dialog.locator('.p-dialog-content').evaluate(el => { el.scrollTop = el.scrollHeight; });
        await expect(choice).toBeInViewport({ ratio: 1 });
        const geometry = await dialog.evaluate(el => ({ width: el.getBoundingClientRect().width, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
        expect(geometry.width).toBeCloseTo(Math.min(width - 32, 560), 0);
        expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth);
        if (state === 'preview') expect((await choice.boundingBox())!.height).toBe(width === 390 ? 170 : 200);
      }
    }
  }
});

test('Unavailable managed or legacy links keep replace, remove and text-only saving available', async ({ page }) => {
  await fakeKeycloak(page, ['pastor']);
  const writes: Body[] = [];
  let failDownload!: () => void;
  const download = new Promise<void>(resolve => { failDownload = resolve; });
  await page.route('**/missing-image.png', async route => {
    await download;
    await route.fulfill({ status: 404, body: '' });
  });
  await page.route('**/api/**', route => {
    const request = route.request();
    const records = [
      { id: 'a1', title: 'Managed', imageVersion: 'v1', imageUrl: null },
      { id: 'a2', title: 'Legacy', imageUrl: '/missing-image.png' },
    ].map(record => ({ ...record, body: 'Body', category: 'NOTICE', startAt: '2026-09-01T00:00:00Z', endAt: null, isPinned: false }));
    if (request.method() === 'GET') return route.fulfill({ json: { success: true, data: records } });
    const body = request.postDataJSON() as Body;
    writes.push(body);
    return route.fulfill({ json: { success: true, data: { ...body, id: 'a1' } } });
  });
  await page.goto('/announcements');
  const dialog = page.getByRole('dialog');
  for (const id of ['a1', 'a2']) {
    await page.locator(`[data-announcement="${id}"]`).getByRole('button').click();
    await page.getByRole('menuitem').first().click();
    await expect(dialog.getByRole('status')).toBeVisible();
    if (id === 'a2') {
      await expect(dialog.getByTestId('announcement-save').getByRole('button')).toBeDisabled();
      await expect(dialog.getByTestId('image-replace')).toHaveCount(0);
      await expect(dialog.getByTestId('image-remove')).toHaveCount(0);
      failDownload();
    }
    await expect(dialog.getByTestId('image-replace').getByRole('button')).toBeEnabled();
    await expect(dialog.getByTestId('image-remove').getByRole('button')).toBeEnabled();
    await dialog.locator('#announcement-body').fill('Updated text');
    await dialog.getByTestId('announcement-save').click();
    await expect(dialog).toBeHidden();
  }
  expect(writes).toHaveLength(2);
  expect(writes[0]['removeImage']).toBeUndefined();
  expect(writes[1]['removeImage']).toBeUndefined();
  expect(writes[1]['imageUrl']).toBe('/missing-image.png');
});
