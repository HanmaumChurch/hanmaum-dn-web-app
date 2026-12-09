import { test } from '../fixtures/st';
import { login } from '../support/login';
import { apiData, count, inViewport, loaded, nextGet, openFromNav, visible } from '../support/page';

// HDN-286 / HDN-301 · Members: one filter list open at a time, and the 순 list of a
// pending member opens in full. Read only — the approval is cancelled, never chosen.
test('Members', async ({ page, st }) => {
  await login(page, st);

  const list = nextGet(page, '/v1/members');
  await openFromNav(page, 'Members', '/members');
  await apiData('members', list);
  await loaded('members', page);

  await count('members-error', page.getByRole('heading', { name: 'Could not load the list', exact: true }), 0);
  await visible('members-heading', page.getByRole('heading', { level: 1, name: 'Members', exact: true }));
  await visible('members-search', page.getByRole('searchbox', { name: 'Search members', exact: true }));

  // HDN-301: opening a second filter closes the first.
  const chip = (name: string) => page.locator('app-filter-select').getByRole('button', { name: new RegExp(`^${name}( · |$)`) });
  await chip('Status').click();
  await visible('members-filter-status-list', page.getByRole('listbox', { name: 'Status', exact: true }));
  await chip('Group').click();
  await visible('members-filter-group-list', page.getByRole('listbox', { name: 'Group', exact: true }));
  await count('members-filter-lists', page.getByRole('listbox'), 1);

  // HDN-286: filter by 대기중, then open a pending member's 순 list.
  await chip('Status').click();
  const pending = nextGet(page, '/v1/members', params => params.get('status') === 'PENDING');
  await page.getByRole('listbox', { name: 'Status', exact: true }).getByRole('option', { name: /^Pending/ }).click();
  const members = await apiData<{ content: unknown[] }>('members-pending', pending);
  await loaded('members-pending', page);
  await count('members-filter-lists-closed', page.getByRole('listbox'), 0);
  if (members.content.length === 0) return;

  const table = page.getByRole('table', { name: 'Member list', exact: true });
  await table.getByRole('button', { name: 'Approve', exact: true }).first().click();
  const select = table.getByRole('combobox', { name: 'Select group', exact: true });
  await visible('members-approve-group', select);
  await select.click();
  const option = page.getByRole('listbox').getByRole('option').first();
  await visible('members-approve-group-option', option);
  await inViewport('members-approve-group-option', option);
  await page.keyboard.press('Escape');
  await table.getByRole('button', { name: 'Cancel', exact: true }).click();
  await visible('members-approve-cancelled', table.getByRole('button', { name: 'Approve', exact: true }).first());
});
