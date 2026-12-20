import { expect, test, type Page, type Route } from '@playwright/test';
import { fakeKeycloak } from '../long-absent/fake-backend';

/**
 * 사역 올리기 (#293) with the keyboard, against the real web app with a synthetic
 * login and API. The st suite never writes, so a failing save is only proven here.
 */

const BASE = '/api/v1/serve/opportunities';

/** An empty list, and a POST that waits for `release` and then fails with 500. */
async function fakeServeApi(page: Page): Promise<{ posts: number; release: () => void }> {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const backend = { posts: 0, release };
  const json = (route: Route, status: number, body: unknown) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === BASE && request.method() === 'GET') return json(route, 200, { success: true, message: null, data: [] });
    if (path === BASE && request.method() === 'POST') {
      backend.posts++;
      await held;
      return json(route, 500, { status: 500 });
    }
    return json(route, 503, { status: 503 });
  });
  return backend;
}

/** Where the focus is: inside the 사역 올리기 dialog or not, and a short description. */
const focus = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return {
      inDialog: !!el?.closest('.p-dialog'),
      what: el ? `${el.tagName.toLowerCase()}#${el.id}.${el.className}`.slice(0, 80) : 'none',
    };
  });

test('Saving holds the focus in the dialog and gives the keyboard back after a 500', async ({ page }) => {
  await fakeKeycloak(page, ['pastor']);
  const backend = await fakeServeApi(page);
  await page.goto('/serve/opportunities');

  await page.getByTestId('serve-add').click();
  const dialog = page.locator('.p-dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('#serve-title').fill('Church cleanup');
  await dialog.getByTestId('serve-category').getByRole('combobox').click();
  await page.getByRole('option').first().click();
  await dialog.locator('#serve-capacity').fill('10');
  await dialog.locator('#serve-date').click();
  await page.locator('.p-datepicker-next-button').click();
  await page.locator('.p-datepicker-calendar').getByText('15', { exact: true }).click();
  // The closing panel hands the focus back to 날짜; let that land before going on.
  await expect(page.locator('.p-datepicker-panel')).toBeHidden();
  await expect(dialog.locator('#serve-time')).toHaveAttribute('placeholder', 'HH:mm');
  await dialog.locator('#serve-location').fill('Main hall');
  await dialog.locator('#serve-contact').fill('John Doe');

  // A selected date must stay valid if the time is still empty.
  await dialog.getByTestId('serve-save').getByRole('button').click();
  await expect(dialog.getByTestId('serve-error-date')).toHaveCount(0);
  await expect(dialog.getByTestId('serve-error-startsAt')).toBeVisible();
  expect(backend.posts).toBe(0);
  await dialog.locator('#serve-time').fill('10:00');
  await expect(dialog.getByTestId('serve-error-startsAt')).toHaveCount(0);

  // Enter on the focused save button: the button turns into a disabled spinner.
  await dialog.getByTestId('serve-save').getByRole('button').focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByTestId('serve-form')).toHaveAttribute('aria-busy', 'true');
  expect(backend.posts).toBe(1);
  // Before the fix the focus fell to <body> here, and the second Tab left the dialog.
  const afterSave = await focus(page);
  expect(afterSave.inDialog, `focus after saving starts: ${afterSave.what}`).toBe(true);

  for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Tab']) {
    await page.keyboard.press(key);
    const now = await focus(page);
    expect(now.inDialog, `focus after ${key}: ${now.what}`).toBe(true);
  }
  // Enter must not reach anything behind the dialog (the Home link before the fix).
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/serve\/opportunities$/);
  await expect(dialog).toBeVisible();

  backend.release();
  await expect(dialog.getByTestId('serve-save-failure')).toBeVisible();
  await expect(dialog.getByTestId('serve-form')).toHaveAttribute('aria-busy', 'false');
  await expect(dialog.locator('#serve-title')).toHaveValue('Church cleanup');
  await expect(dialog.locator('#serve-location')).toHaveValue('Main hall');

  // The keyboard works again: Tab cycles inside the dialog and reaches 제목, wherever the
  // focus starts (the form, or 날짜 when its panel hands the focus back late).
  let reachedTitle = false;
  for (let i = 0; i < 25 && !reachedTitle; i++) {
    await page.keyboard.press('Tab');
    const now = await focus(page);
    expect(now.inDialog, `focus after Tab ${i + 1} following the error: ${now.what}`).toBe(true);
    reachedTitle = await page.evaluate(() => document.activeElement?.id === 'serve-title');
  }
  expect(reachedTitle, 'Tab reaches 제목 after the error').toBe(true);
  await page.keyboard.type('!');
  await expect(dialog.locator('#serve-title')).toHaveValue('Church cleanup!');
});

test('edit and cancel directly from a row, with single-line tabs and read-only history', async ({ page }) => {
  await fakeKeycloak(page, ['admin']);
  const id = '7b0c1a52-0000-4000-8000-000000000001';
  const event = {
    publicId: id, title: 'Sunday cleanup', category: 'CLEANING', capacity: 10,
    startsAt: '2099-01-13T09:00:00Z', location: 'Hall', eligibility: 'OPEN_TO_ALL',
    registrationCount: 1, registered: false, cancelled: false,
  };
  const participant = { memberPublicId: '7b0c1a52-0000-4000-8000-000000000002', name: 'Kim'.repeat(30) };
  const detail = () => ({ ...event, contactPerson: 'Coordinator', description: 'Bring gloves', hasStarted: false });
  let finishCancellation!: () => void;
  const pendingCancellation = new Promise<void>(resolve => { finishCancellation = resolve; });
  await page.route('**/api/**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    if (path === BASE) return ok(event.cancelled ? [] : [event]);
    if (path === `${BASE}/${id}`) return ok(detail());
    if (path === `${BASE}/admin/${id}/registrations`) return ok(event.registrationCount ? [participant] : []);
    if (req.method() === 'DELETE' && path === `${BASE}/admin/${id}/registrations/${participant.memberPublicId}`) {
      event.registrationCount = 0;
      return route.fulfill({ status: 204 });
    }
    if (path === `${BASE}/admin`) return ok([event]);
    if (req.method() === 'PUT' && path === `${BASE}/admin/${id}`) {
      event.title = req.postDataJSON().title;
      return ok(detail());
    }
    if (req.method() === 'PUT' && path === `${BASE}/admin/${id}/cancellation`) {
      event.cancelled = true;
      await pendingCancellation;
      return ok(detail());
    }
    return route.fulfill({ status: 503 });
  });
  await page.goto('/serve/opportunities');
  const row = page.getByTestId('serve-row');
  await expect(row).toContainText(event.title);
  const tabs = page.locator('app-segmented-control button');
  await expect(tabs.first()).toHaveAccessibleName(/^(예정된 사역|Upcoming opportunities)$/);
  await expect(tabs.nth(1)).toHaveAccessibleName(/^(취소된 사역|History)$/);
  await expect(page.getByTestId('serve-card').locator('h2')).toHaveCount(0);
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    for (const tab of [tabs.first(), tabs.nth(1)]) {
      await expect(tab).toHaveCSS('white-space', 'nowrap');
      await expect(tab).toHaveCSS('font-size', '14px');
    }
    await expect.poll(() => row.evaluate(element => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const card = box('[data-testid="serve-card"]');
      const chips = element.querySelectorAll('app-badge span');
      const toggle = box('app-segmented-control');
      const add = box('[data-testid="serve-add"] button');
      return {
        top: element.querySelector('a')!.getBoundingClientRect().top - card.top,
        bottom: card.bottom - chips[chips.length - 1].getBoundingClientRect().bottom,
        left: chips[0].getBoundingClientRect().left - card.left,
        right: card.right - element.getBoundingClientRect().right,
        toggle: toggle.top - box('app-page-header header').bottom,
        aligned: Math.abs(add.top + add.height / 2 - toggle.top - toggle.height / 2) <= 1,
        rightAligned: Math.abs(add.right - card.right) <= 1 && add.left > toggle.right,
      };
    })).toEqual({ left: 15, right: 15, top: 15, bottom: 15, toggle: 10, aligned: true, rightAligned: true });
    for (const action of ['serve-row-edit', 'serve-row-delete']) {
      const button = row.getByTestId(action).getByRole('button');
      await expect(button).toBeVisible();
      await expect(button).toHaveCSS('border-top-width', '0px');
    }
  }
  const detailUrl = `/serve/opportunities/${id}`;
  await page.getByTestId('serve-card').click({ position: { x: 5, y: 5 } });
  await expect(page).toHaveURL(detailUrl);
  for (const [action, icon] of [['serve-edit', 'pi-pencil'], ['serve-delete', 'pi-trash']]) {
    const button = page.getByTestId(action).getByRole('button');
    await expect(button.locator(`.${icon}`)).toBeVisible();
    await expect(button).toHaveText('');
    await expect(button).toHaveAccessibleName(/\S/);
    await expect(button).toHaveCSS('border-top-width', '0px');
  }
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.locator('app-page-header h1').evaluate(title => {
      const center = (element: Element) => {
        const rect = element.getBoundingClientRect();
        return rect.top + rect.height / 2;
      };
      return ['serve-edit', 'serve-delete'].map(id =>
        Math.abs(center(document.querySelector(`[data-testid="${id}"] .pi`)!) - center(title)) <= 1);
    })).toEqual([true, true]);
  }
  const remove = page.getByTestId('serve-remove');
  await remove.click();
  await expect(page.locator('.p-dialog')).toContainText(participant.name);
  await page.getByTestId('serve-dismiss-remove').click();
  expect(event.registrationCount).toBe(1);
  await remove.click();
  await page.getByTestId('serve-confirm-remove').click();
  await expect(page.getByTestId('serve-participants')).toContainText('0/10');
  await expect(remove).toHaveCount(0);
  await page.goBack();
  await row.getByRole('link', { name: event.title }).press('Enter');
  await expect(page).toHaveURL(detailUrl);
  await page.goBack();
  await row.getByTestId('serve-row-edit').click();
  await expect(page.locator('#serve-contact')).toHaveValue('Coordinator');
  await page.locator('#serve-title').fill('Updated cleanup');
  await page.getByTestId('serve-save').click();
  await expect(row).toContainText('Updated cleanup');
  await expect(page).toHaveURL(/\/serve\/opportunities$/);
  await row.getByTestId('serve-row-delete').click();
  await expect(page.locator('.p-dialog')).toContainText('Updated cleanup');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('serve-confirm-delete')).toHaveCount(0);
  expect(event.cancelled).toBe(false);
  await row.getByTestId('serve-row-delete').click();
  await page.getByTestId('serve-confirm-delete').click();
  await expect.poll(() => event.cancelled).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('serve-confirm-delete')).toBeVisible();
  finishCancellation();
  await expect(page).toHaveURL(/\?tab=history$/);
  await expect(row).toContainText('Updated cleanup');
  await expect(row.getByRole('button')).toHaveCount(0);
  const chip = await row.locator('app-badge').first().boundingBox();
  if (!chip) throw new Error('Missing history badge');
  await page.mouse.click(chip.x + chip.width / 2, chip.y + chip.height / 2);
  await expect(page).toHaveURL(detailUrl);
  await expect(page.getByTestId('serve-edit')).toHaveCount(0);
});
