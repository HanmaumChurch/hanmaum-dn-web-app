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
  await dialog.locator('#serve-time').fill('10:00');
  await dialog.locator('#serve-location').fill('Main hall');
  await dialog.locator('#serve-contact').fill('John Doe');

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
