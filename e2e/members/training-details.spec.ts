import { expect, test, type Page } from '@playwright/test';
import { fakeKeycloak } from '../long-absent/fake-backend';

/**
 * HDT-215: the 양육 tags of the 청년 table open a read-only details popover.
 * Synthetic records only. The member list is filtered and paged, so the test
 * can prove that opening and closing the popover keeps filter, page and scroll.
 */

const TOTAL = 45;
const TARGET = 33; // on the second page, below the fold of the row scroller
const MANY = 3; // the member who has taken every course of the catalog
const EXTRA = 12;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const CATALOG = [
  { code: 'QT_BASIC_SEMINAR', name: 'QT Basic Seminar', nameKo: '큐베세', sortOrder: 1 },
  { code: 'ONE_ON_ONE', name: 'One-to-One Discipleship Training', nameKo: '일대일', sortOrder: 2 },
  { code: 'YOUTH_POWER_DISCIPLESHIP', name: 'Youth Power Discipleship', nameKo: '제자반', sortOrder: 3 },
  ...Array.from({ length: EXTRA }, (_, i) => ({ code: `EXTRA_${i + 1}`, name: `Extra Course ${i + 1}`, nameKo: `추가 ${i + 1}`, sortOrder: 4 + i })),
].map(entry => ({ ...entry, publicId: entry.code, category: null, hasCohorts: entry.code !== 'ONE_ON_ONE', isActive: true, prerequisiteCode: null }));

const MEMBERS = Array.from({ length: TOTAL }, (_, i) => ({
  publicId: id(i + 1),
  lastName: 'Test',
  firstName: `Member ${i + 1}`,
  email: null,
  memberStatus: 'PENDING',
  baptism: null,
  groupName: null,
  activeMinistries: [],
  trainings: [
    { name: 'Youth Power Discipleship', status: 'COMPLETED' },
    { name: 'QT Basic Seminar', status: 'COMPLETED' },
    { name: 'One-to-One Discipleship Training', status: 'COMPLETED' },
  ],
}));

/** The member endpoint: the full records, in DTO order, which is not catalog order. */
function detail(n: number) {
  const extra = n !== MANY ? [] : Array.from({ length: EXTRA }, (_, i) => ({
    trainingPublicId: `EXTRA_${i + 1}`, name: `Extra Course ${i + 1}`, status: 'COMPLETED', cohort: `${i + 1}기`,
    appliedOn: '2023-01-01', startedOn: '2023-02-01', completedAt: '2023-06-01T00:00:00Z', note: 'Synthetic note', mentor: null,
  }));
  return {
    ...MEMBERS[n - 1],
    trainings: [
      ...extra,
      { trainingPublicId: 'YOUTH_POWER_DISCIPLESHIP', name: 'Youth Power Discipleship', status: 'COMPLETED', cohort: '7기', appliedOn: '2025-01-03', startedOn: '2025-02-04', completedAt: '2025-06-01T00:00:00Z', note: null, mentor: null },
      { trainingPublicId: 'QT_BASIC_SEMINAR', name: 'QT Basic Seminar', status: 'COMPLETED', cohort: '12기', appliedOn: null, startedOn: null, completedAt: '2024-03-01T00:00:00Z', note: null, mentor: null },
      { trainingPublicId: 'ONE_ON_ONE', name: 'One-to-One Discipleship Training', status: 'COMPLETED', mentor: 'Test Mentor', appliedOn: null, startedOn: null, completedAt: '2024-09-01T00:00:00Z', cohort: null, note: 'A long note '.repeat(40).trim() },
    ],
  };
}

/** Synthetic API; returns the member-detail paths and the list requests it served. */
async function fakeApi(page: Page, detailDelayMs = 0) {
  const details: string[] = [];
  const lists: URLSearchParams[] = [];
  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const ok = (data: unknown) => route.fulfill({ json: { success: true, message: null, data } });
    if (request.method() !== 'GET') return route.fulfill({ status: 503, json: { status: 503 } });

    if (url.pathname === '/api/v1/members') {
      lists.push(url.searchParams);
      const size = Number(url.searchParams.get('size') ?? 20);
      const number = Number(url.searchParams.get('page') ?? 0);
      return ok({
        content: MEMBERS.slice(number * size, (number + 1) * size),
        totalElements: TOTAL, totalPages: Math.ceil(TOTAL / size), number, size,
      });
    }
    if (url.pathname === '/api/v1/members/count') return ok({ count: 0 });
    const match = url.pathname.match(/^\/api\/v1\/members\/([0-9a-f-]{36})$/);
    if (match) {
      details.push(url.pathname);
      if (detailDelayMs) await new Promise(resolve => setTimeout(resolve, detailDelayMs));
      return ok(detail(MEMBERS.findIndex(m => m.publicId === match[1]) + 1));
    }
    if (url.pathname === '/api/v1/trainings/catalog') return ok(CATALOG);
    if (url.pathname === '/api/v1/church-groups' || url.pathname === '/api/v1/ministries') return ok([]);
    return route.fulfill({ status: 503, json: { status: 503 } });
  });
  return { details, lists };
}

test('a non-first 양육 tag opens its course first and Escape returns to the same place', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('app-lang', 'en'));
  await fakeKeycloak(page, ['pastor']);
  const { details, lists } = await fakeApi(page);
  // The 대기 deep link is the filter the list reads from the URL (PENDING or DELETED only).
  await page.goto('/members?status=PENDING');

  const table = page.getByRole('table', { name: 'Member list', exact: true });
  // The accessible name ends with the label; PrimeNG puts the icon glyph first.
  await page.getByRole('button', { name: /Next$/ }).click();
  await expect(table).toContainText(`Member ${TARGET}`);
  expect(details, 'no detail request on list load').toEqual([]);

  const row = table.getByRole('row').filter({ hasText: `Member ${TARGET}` });
  const tags = row.getByTestId('training-tag');
  await expect(tags).toHaveCount(3);
  const oneToOne = tags.nth(1);
  await expect(oneToOne).toHaveAccessibleName(/One-to-One/);

  await oneToOne.focus();
  const scroller = await oneToOne.evaluateHandle(el => {
    let node: HTMLElement | null = el.parentElement;
    while (node && node.scrollHeight <= node.clientHeight) node = node.parentElement;
    return node;
  });
  const scrollTop = await scroller.evaluate(el => (el as HTMLElement | null)?.scrollTop ?? 0);
  const url = page.url();
  const listRequests = lists.length;

  await page.keyboard.press('Enter');
  const popover = page.getByTestId('training-details');
  const records = popover.getByTestId('training-record');
  await expect(records).toHaveCount(3);
  await expect(records.locator('h3')).toHaveText([
    'One-to-One Discipleship Training', 'QT Basic Seminar', 'Youth Power Discipleship',
  ]);
  await expect(oneToOne).toHaveAttribute('aria-expanded', 'true');
  await expect(records.first().locator('dt')).toHaveText(['Applied', 'Started', 'Completed', 'Mentor', 'Note']);
  await expect(records.nth(1).locator('dt')).toHaveText(['Applied', 'Started', 'Completed', 'Cohort', 'Note']);
  expect(details).toEqual([`/api/v1/members/${id(TARGET)}`]);

  await page.keyboard.press('Escape');
  await expect(popover).toBeHidden();
  await expect(oneToOne).toBeFocused();
  await expect(oneToOne).toHaveAttribute('aria-expanded', 'false');
  expect(page.url(), 'no navigation').toBe(url);
  expect(lists.length, 'the list is not reloaded').toBe(listRequests);
  expect(lists.at(-1)?.get('status')).toBe('PENDING');
  expect(lists.at(-1)?.get('page')).toBe('1');
  expect(await scroller.evaluate(el => (el as HTMLElement | null)?.scrollTop ?? 0)).toBe(scrollTop);
});

test('one popover at a time, outside click closes it, and it fits a narrow table', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('app-lang', 'en'));
  await fakeKeycloak(page, ['pastor']);
  await fakeApi(page);
  await page.setViewportSize({ width: 834, height: 900 });
  await page.goto('/members');

  const table = page.getByRole('table', { name: 'Member list', exact: true });
  const first = table.getByRole('row').filter({ hasText: 'Member 1' }).first().getByTestId('training-tag').first();
  const second = table.getByRole('row').filter({ hasText: 'Member 2' }).first().getByTestId('training-tag').last();
  const popover = page.getByTestId('training-details');

  const url = page.url();
  await first.click();
  await expect(popover.getByTestId('training-record')).toHaveCount(3);
  await expect(popover.getByTestId('training-record').first()).toContainText('QT Basic Seminar');

  await second.click();
  await expect(popover).toHaveCount(1);
  await expect(popover.getByTestId('training-record').first()).toContainText('Youth Power Discipleship');
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  expect(page.url(), 'no navigation').toBe(url);

  const box = (await popover.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(834);
  expect(await popover.evaluate(el => el.scrollWidth <= el.clientWidth), 'the long note wraps').toBe(true);

  await page.mouse.click(5, 5);
  await expect(popover).toBeHidden();
  expect(page.url()).toBe(url);
});

/** The popover box lies inside the viewport on both axes. */
async function expectInViewport(page: Page, popover: ReturnType<Page['getByTestId']>) {
  const viewport = page.viewportSize()!;
  const box = (await popover.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
}

test('after loading, the popover fits the viewport and its last entry can be reached', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('app-lang', 'en'));
  await fakeKeycloak(page, ['pastor']);
  await fakeApi(page, 450);
  await page.setViewportSize({ width: 834, height: 900 });
  await page.goto('/members');

  const table = page.getByRole('table', { name: 'Member list', exact: true });
  const first = table.getByRole('row').filter({ hasText: 'Member 1' }).first().getByTestId('training-tag').first();
  const popover = page.getByTestId('training-details');

  await first.click();
  await expect(popover.getByTestId('training-details-loading')).toBeVisible();
  const records = popover.getByTestId('training-record');
  await expect(records).toHaveCount(3);
  // Repositioning runs after the render that swapped the skeleton for content.
  await expect.poll(async () => {
    const box = (await popover.boundingBox())!;
    return box.y >= 0 && box.y + box.height <= 900;
  }).toBe(true);
  await expectInViewport(page, popover);

  await records.last().scrollIntoViewIfNeeded();
  const last = (await records.last().boundingBox())!;
  const box = (await popover.boundingBox())!;
  expect(last.y + last.height, 'the last entry scrolls into the popover').toBeLessThanOrEqual(box.y + box.height + 1);
});

test('moving to a tag that has to scroll into view keeps the popover open there', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('app-lang', 'en'));
  await fakeKeycloak(page, ['pastor']);
  await fakeApi(page, 450);
  await page.setViewportSize({ width: 834, height: 700 });
  await page.goto('/members');

  const table = page.getByRole('table', { name: 'Member list', exact: true });
  const first = table.getByRole('row').filter({ hasText: 'Member 1' }).first().getByTestId('training-tag').first();
  const second = table.getByRole('row').filter({ hasText: 'Member 2' }).first().getByTestId('training-tag').last();
  const popover = page.getByTestId('training-details');

  await first.click();
  await expect(popover.getByTestId('training-record')).toHaveCount(3);

  await second.click();
  // The popover vanished only once the leave animation ended; an early check passes.
  await page.waitForTimeout(900);
  await expect(popover).toHaveCount(1);
  await expect(second).toHaveAttribute('aria-expanded', 'true');
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  await expect(popover.getByTestId('training-record').first()).toContainText('Youth Power Discipleship');
  await expectInViewport(page, popover);
  const tag = (await second.boundingBox())!;
  const box = (await popover.boundingBox())!;
  const gap = Math.min(Math.abs(box.y - (tag.y + tag.height)), Math.abs(tag.y - (box.y + box.height)));
  expect(gap, 'anchored at the second tag').toBeLessThan(48);
});

test('with every course taken, the popover stays in the viewport and scrolls inside', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('app-lang', 'en'));
  await fakeKeycloak(page, ['pastor']);
  await fakeApi(page);
  await page.setViewportSize({ width: 834, height: 700 });
  await page.goto('/members');

  const table = page.getByRole('table', { name: 'Member list', exact: true });
  const tag = table.getByRole('row').filter({ hasText: `Member ${MANY}` }).first().getByTestId('training-tag').first();
  const popover = page.getByTestId('training-details');
  const records = popover.getByTestId('training-record');

  await tag.click();
  await expect(records).toHaveCount(3 + EXTRA);
  await expect.poll(async () => {
    const box = (await popover.boundingBox())!;
    return box.y >= 0 && box.y + box.height <= 700;
  }).toBe(true);
  await expectInViewport(page, popover);
  expect(await popover.evaluate(el => el.scrollHeight > el.clientHeight), 'the body overflows').toBe(true);

  const scrollTop = await popover.evaluate(el => el.scrollTop);
  await popover.hover();
  await page.mouse.wheel(0, 2000);
  await expect.poll(() => popover.evaluate(el => el.scrollTop), 'the wheel scrolls the popover').toBeGreaterThan(scrollTop);
  await expect(popover, 'scrolling inside does not close it').toBeVisible();

  await popover.evaluate(el => el.scrollTo({ top: el.scrollHeight }));
  const last = (await records.last().boundingBox())!;
  const box = (await popover.boundingBox())!;
  expect(last.y + last.height, 'the last course is reachable').toBeLessThanOrEqual(box.y + box.height + 1);
  await expect(records.last()).toContainText('Extra Course 12');

  // Moving to another tag of the row shows its course from the top, not the end of the list.
  const other = table.getByRole('row').filter({ hasText: `Member ${MANY}` }).first().getByTestId('training-tag').last();
  await other.click();
  await expect(other).toHaveAttribute('aria-expanded', 'true');
  await expect(records.first()).toContainText('Youth Power Discipleship');
  await expect.poll(() => popover.evaluate(el => el.scrollTop), 'the move starts at the top').toBe(0);
  const heading = (await records.first().getByRole('heading').first().boundingBox())!;
  const moved = (await popover.boundingBox())!;
  expect(heading.y, 'the selected course is visible').toBeGreaterThanOrEqual(moved.y - 1);
  expect(heading.y + heading.height, 'the selected course is visible').toBeLessThanOrEqual(moved.y + moved.height + 1);
});

test('scrolling inside the open popover is kept while its course stays the same', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('app-lang', 'en'));
  await fakeKeycloak(page, ['pastor']);
  await fakeApi(page);
  await page.setViewportSize({ width: 834, height: 700 });
  await page.goto('/members');

  const tag = page.getByRole('table', { name: 'Member list', exact: true })
    .getByRole('row').filter({ hasText: `Member ${MANY}` }).first().getByTestId('training-tag').first();
  const popover = page.getByTestId('training-details');
  await tag.click();
  await expect(popover.getByTestId('training-record')).toHaveCount(3 + EXTRA);
  await popover.evaluate(el => el.scrollTo({ top: 400 }));
  await page.waitForTimeout(300);
  expect(await popover.evaluate(el => el.scrollTop)).toBeGreaterThan(300);
});
