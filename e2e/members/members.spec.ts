import { expect, test, type Locator, type Page } from '@playwright/test';
import { fakeKeycloak } from '../long-absent/fake-backend';

/**
 * #286: the 순 list of the approve select must not be clipped by the member table.
 * Fixed data against the real web app, so it never skips and the list is long enough
 * to scroll. The approval is a write, so it is only proven here, not on st.
 */

const MEMBER = '00000000-0000-4000-8000-000000000001';
const GROUPS = Array.from({ length: 30 }, (_, i) => ({
  publicId: `00000000-0000-4000-8000-0000000001${String(i + 1).padStart(2, '0')}`,
  name: `다니엘 ${i + 1}순`,
  division: '다니엘',
}));

/** One pending member and the groups; returns the PATCH calls the page sent. */
async function fakeApi(page: Page) {
  const patches: { path: string; body: unknown }[] = [];
  const member = {
    publicId: MEMBER,
    lastName: '홍',
    firstName: '길동',
    email: null,
    memberStatus: 'PENDING',
    baptism: null,
    groupName: null,
    trainings: [],
    activeMinistries: [],
  };

  await page.route('**/api/**', route => {
    const request = route.request();
    const url = new URL(request.url());
    const ok = (data: unknown) => route.fulfill({ json: { success: true, message: null, data } });

    if (request.method() === 'PATCH' && url.pathname === `/api/v1/members/${MEMBER}`) {
      patches.push({ path: url.pathname, body: request.postDataJSON() });
      member.memberStatus = 'ACTIVE';
      return ok(member);
    }
    if (request.method() === 'GET') {
      if (url.pathname === '/api/v1/members') {
        return ok({ content: [member], totalElements: 1, totalPages: 1, number: 0, size: 20 });
      }
      if (url.pathname === '/api/v1/members/count') {
        return ok({ count: url.searchParams.get('status') === member.memberStatus ? 1 : 0 });
      }
      if (url.pathname === '/api/v1/church-groups') return ok(GROUPS);
      if (url.pathname === '/api/v1/ministries' || url.pathname === '/api/v1/trainings/catalog') return ok([]);
    }
    return route.fulfill({ status: 503, json: { status: 503 } });
  });

  return patches;
}

/**
 * Mouse only: Playwright's own `click()` and `scrollIntoViewIfNeeded()` also scroll
 * clipping containers, which a user cannot, and would hide the bug.
 */
async function center(target: Locator): Promise<[number, number]> {
  const box = (await target.boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2];
}

test('the 순 list opens in full, scrolls to the last group and approves into it', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('app-lang', 'en'));
  await fakeKeycloak(page, ['pastor']);
  const patches = await fakeApi(page);
  await page.goto('/members');

  const table = page.getByRole('table', { name: 'Member list', exact: true });
  // The accessible name starts with the icon glyph.
  await table.getByRole('button', { name: /Approve$/ }).click();
  await table.getByRole('combobox', { name: 'Select group', exact: true }).click();

  const options = page.getByRole('listbox').getByRole('option');
  await expect(options).toHaveCount(GROUPS.length);
  const first = options.first();
  const last = options.last();
  await expect(first).toBeInViewport({ ratio: 1 });
  await expect(last).not.toBeInViewport();

  await page.mouse.move(...(await center(first)));
  await expect(async () => {
    await page.mouse.wheel(0, 400);
    await expect(last).toBeInViewport({ ratio: 1, timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await page.mouse.click(...(await center(last)));

  await expect.poll(() => patches).toEqual([
    { path: `/api/v1/members/${MEMBER}`, body: { memberStatus: 'ACTIVE', groupPublicId: GROUPS.at(-1)!.publicId } },
  ]);
  await expect(table.getByRole('button', { name: /Approve$/ })).toHaveCount(0);
});
