import { expect, test } from '@playwright/test';
import { fakeKeycloak } from '../long-absent/fake-backend';

test('양육 saves each course field independently and restores it after reload', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('app-lang', 'en'));
  await fakeKeycloak(page, ['pastor']);
  const id = '00000000-0000-4000-8000-000000000001';
  const catalog = ['QT_BASIC_SEMINAR', 'ONE_ON_ONE', 'YOUTH_POWER_DISCIPLESHIP']
    .map((code, sortOrder) => ({ code, name: code, publicId: code, sortOrder, isActive: true }));
  const member = {
    publicId: id, groupPublicId: 'group', memberStatus: 'ACTIVE', firstName: 'Test', lastName: 'Member',
    trainings: catalog.map(({ publicId }) => ({
      trainingPublicId: publicId, name: publicId, status: 'IN_PROGRESS', completedAt: null,
    })),
  };
  await page.route('**/api/**', route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    if (path === '/api/v1/ministries') return ok([]);
    if (path === `/api/v1/members/${id}` || path === `/api/v1/members/${id}/ministries`) return ok(member);
    if (path === '/api/v1/trainings/catalog') return ok(catalog);
    if (path === '/api/v1/church-groups') return ok([{ publicId: 'group', name: 'Test', division: '다니엘' }]);
    if (path === '/api/v1/church-groups/members') return ok({ content: [member] });
    if (path === `/api/v1/church-groups/members/${id}/record`) return ok(member);
    if (request.method() === 'PUT' && [
      `/api/v1/church-groups/members/${id}/trainings`,
      `/api/v1/members/${id}/trainings`,
    ].includes(path)) {
      const { trainings } = request.postDataJSON();
      member.trainings = trainings.map((item: { trainingPublicId: string }) => ({
        ...item, name: item.trainingPublicId,
      }));
      return ok(member);
    }
    return route.fulfill({ status: 404 });
  });
  await page.goto(`/church-groups?record=${id}`);
  const cases = [
    ['QBS', 'cohort', '12기'],
    ['One-to-one', 'mentor', 'Test Mentor'],
    ['Discipleship', 'cohort', '7기'],
  ];
  for (const [course, field, value] of cases) {
    const row = page.getByTestId('record-row').filter({ hasText: course });
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    const editor = page.getByTestId('record-editor');
    await expect(editor.locator('#record-mentor, #record-cohort')).toHaveCount(1);
    await editor.locator('#record-' + field).fill(value);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(row).toContainText(value);
  }
  await page.reload();
  for (const [course, , value] of cases) {
    await expect(page.getByTestId('record-row').filter({ hasText: course })).toContainText(value);
  }

  // Read through the member endpoint after writing via the standalone training page.
  await page.goto(`/members/${id}`);
  const details = page.getByTestId('training-card').getByTestId('training-record');
  await expect(details).toHaveCount(3);
  for (const [index, [, field, value]] of cases.entries()) {
    const record = details.filter({ hasText: catalog[index].name });
    await expect(record).toContainText('In progress');
    await expect(record).toContainText(value);
    await expect(record.locator('dt')).toHaveText([
      'Applied', 'Started', 'Completed', field === 'mentor' ? 'Mentor' : 'Cohort', 'Note',
    ]);
  }

  const desktop = page.viewportSize()!;
  await page.setViewportSize({ width: 375, height: 812 });
  for (const record of await details.all()) {
    expect(await record.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await page.setViewportSize(desktop);

  await page.goto(`/members/${id}/edit`);
  await page.getByRole('tab', { name: 'Training' }).click();
  const qbs = page.locator('#memberTrainingCohort-0');
  const mentor = page.locator('#memberTrainingMentor-1');
  const discipleship = page.locator('#memberTrainingCohort-2');
  await expect(qbs).toHaveValue('12기');
  await expect(mentor).toHaveValue('Test Mentor');
  await expect(discipleship).toHaveValue('7기');
  await qbs.fill('13기');
  await mentor.clear();
  await discipleship.fill('8기');
  await page.locator('#memberTrainingNote-1').fill('Wednesday');
  await page.locator('#memberTrainingAppliedOn-0').fill('2025-01-03');
  await page.locator('#memberTrainingStartedOn-0').fill('2025.02.04');
  await page.locator('footer button[type=submit]').click();
  await page.waitForURL(`**/members/${id}`);
  await expect(details.filter({ hasText: 'QT_BASIC_SEMINAR' }).locator('dd')).toHaveText([
    '2025-01-03', '2025-02-04', '—', '13기', '—',
  ]);
  await expect(details.filter({ hasText: 'ONE_ON_ONE' }).locator('dd')).toHaveText([
    '—', '—', '—', '—', 'Wednesday',
  ]);

  await page.goto(`/church-groups?record=${id}`);
  const rows = page.getByTestId('record-row');
  await expect(rows.filter({ hasText: 'QBS' })).toContainText('13기');
  await expect(rows.filter({ hasText: 'QBS' })).toContainText('2025.01.03');
  await expect(rows.filter({ hasText: 'QBS' })).toContainText('2025.02.04');
  await expect(rows.filter({ hasText: 'Discipleship' })).toContainText('8기');
  const oneToOne = rows.filter({ hasText: 'One-to-one' });
  await expect(oneToOne).toContainText('Wednesday');
  await expect(oneToOne).not.toContainText('Test Mentor');
});
