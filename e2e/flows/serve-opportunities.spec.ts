import { expect } from '@playwright/test';

import { test } from '../fixtures/st';
import { login } from '../support/login';
import { count, openFromNav, visible } from '../support/page';

interface Opportunity {
  publicId: string;
  title: string;
  category: string;
  startsAt: string;
  location: string;
  capacity: number;
  eligibility: string;
  registrationCount: number;
  registered: boolean;
}

// HDN-293 · Short-term serve: the list of upcoming opportunities and posting a new one.
test('Serve opportunities', async ({ page, st }) => {
  const opportunities: Opportunity[] = [{
    publicId: '00000000-0000-4000-8000-000000000293',
    title: 'Serve test fixture',
    category: 'WORSHIP',
    startsAt: '2099-01-10T09:00:00Z',
    location: 'Main hall',
    capacity: 12,
    eligibility: 'QUALIFICATION_REQUIRED',
    registrationCount: 8,
    registered: false,
  }];
  const posted: Record<string, unknown>[] = [];

  // These handlers use only an in-memory fixture. No opportunity is written to staging.
  await page.route('**/api/v1/serve/opportunities', async route => {
    const request = route.request();
    if (request.method() === 'GET') return route.fulfill({ json: { success: true, data: opportunities } });
    if (request.method() !== 'POST') return route.abort();
    const body = request.postDataJSON() as Record<string, unknown>;
    posted.push(body);
    const created = {
      ...body,
      publicId: '00000000-0000-4000-8000-000000000294',
      registrationCount: 0,
      registered: false,
      hasStarted: false,
    } as unknown as Opportunity;
    opportunities.push(created);
    await route.fulfill({ status: 201, json: { success: true, data: created } });
  });

  await login(page, st);
  await openFromNav(page, 'Short-term serve', '/serve/opportunities');

  // HDN-293 · The list shows date, title, category, eligibility and 신청 현황.
  await visible('serve-heading', page.getByRole('heading', { level: 1, name: 'Short-term serve', exact: true }));
  await count('serve-row', page.getByTestId('serve-row'), 1);
  const row = page.getByTestId('serve-row').first();
  await visible('serve-row-title', row.getByText('Serve test fixture', { exact: true }));
  await visible('serve-row-category', row.getByText('Worship', { exact: true }));
  await visible('serve-row-eligibility', row.getByText('Qualification required', { exact: true }));
  await visible('serve-row-count', row.getByText('8/12', { exact: true }));

  // HDN-293 · 사역 올리기 opens the dialog; an empty form is not sent.
  await page.getByRole('button', { name: 'Post opportunity', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await visible('serve-dialog', dialog);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await visible('serve-error-title', dialog.getByText('Enter a title.', { exact: true }));
  expect(posted).toHaveLength(0);

  // HDN-293 · A filled form is posted once, the dialog closes and the list shows the new entry.
  await dialog.getByLabel('Title').fill('  Church cleanup  ');
  const category = dialog.getByTestId('serve-category').getByRole('combobox');
  await category.click();
  await page.getByRole('option', { name: 'Cleaning', exact: true }).click();
  await dialog.getByLabel('Capacity').fill('10');
  await dialog.getByLabel('Date').click();
  await page.getByRole('button', { name: 'Next Month' }).click();
  await page.locator('.p-datepicker-calendar').getByText('15', { exact: true }).click();
  await dialog.getByLabel('Time').fill('10:00');
  await dialog.getByLabel('Location').fill('Main hall');
  await dialog.getByLabel('Contact person').fill('John Doe');
  // A double click must still post once (the dialog locks while the POST runs).
  await dialog.getByRole('button', { name: 'Save', exact: true }).dblclick();

  await expect(dialog).toBeHidden();
  expect(posted).toHaveLength(1);
  expect(posted[0]).toMatchObject({
    title: 'Church cleanup', category: 'CLEANING', capacity: 10,
    location: 'Main hall', contactPerson: 'John Doe', eligibility: 'OPEN_TO_ALL',
    qualificationText: null, description: null,
  });
  expect(posted[0]['startsAt']).toMatch(/^\d{4}-\d{2}-15T0[89]:00:00\.000Z$/);
  await visible('serve-toast', page.getByText('Opportunity posted.', { exact: true }));
  await count('serve-row-after-save', page.getByTestId('serve-row'), 2);
  await visible('serve-row-new', page.getByTestId('serve-row').getByText('Church cleanup', { exact: true }));

  await page.unroute('**/api/v1/serve/opportunities');
  await test.step('Read participants from staging when the tester has an upcoming opportunity', async () => {
    const listResponse = page.waitForResponse(response =>
      response.request().method() === 'GET' && new URL(response.url()).pathname === '/api/v1/serve/opportunities');
    await page.reload();
    const list = await listResponse;
    if (list.status() === 403) {
      test.info().annotations.push({ type: 'live data unavailable', description: 'The staging tester cannot read the serve list.' });
      return;
    }
    expect(list.ok()).toBe(true);
    const { data: items } = await list.json() as { data: Opportunity[] };
    const opportunity = items.find(item => item.registrationCount > 0) ?? items[0];
    if (!opportunity) {
      test.info().annotations.push({ type: 'live data unavailable', description: 'No upcoming serve opportunities exist on staging.' });
      return;
    }

    const participantsResponse = page.waitForResponse(response =>
      response.request().method() === 'GET' && new URL(response.url()).pathname
        === `/api/v1/serve/opportunities/admin/${opportunity.publicId}/registrations`);
    const row = page.locator(`[data-serve-opportunity="${opportunity.publicId}"]`);
    await row.getByRole('link').press('Enter');
    const participants = await participantsResponse;
    expect(participants.status()).toBe(200);
    expect(participants.headers()['cache-control']).toContain('no-store');
    const { data } = await participants.json() as { data: { name: string }[] };

    await expect(page).toHaveURL(new RegExp(`/serve/opportunities/${opportunity.publicId}$`));
    const card = page.getByTestId('serve-participants');
    await expect(card.getByRole('heading', { name: `Participants ${data.length}/${opportunity.capacity}` })).toBeVisible();
    const names = card.getByTestId('serve-participant').locator('span.type-body');
    await expect(names).toHaveCount(data.length);
    // Compare in memory so member names never appear in assertion output.
    const rendered = await names.allTextContents();
    expect(rendered.every((name, index) => name.trim() === data[index].name)).toBe(true);
    await page.getByRole('button', { name: 'Back to opportunities', exact: true }).click();
    await expect(page).toHaveURL(/\/serve\/opportunities$/);
  });
});
