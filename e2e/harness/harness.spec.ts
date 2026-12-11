import type { Response } from '@playwright/test';

import { test as st } from '../fixtures/st';
import { login } from '../support/login';
import { apiData, captureApiResponse, nextGet, collectedApiData, visible } from '../support/page';
import { SafeError } from '../support/safe-error.mjs';
import { startServers } from './servers.mjs';

/**
 * The safety proof of HDN-272, against local fakes and a synthetic password from
 * `HARNESS_PW`. The five titles reuse the flow names so the real summary reporter
 * renders them; `harness.test.mjs` checks the expected code of each and that the
 * password shows up nowhere — not in stdout, stderr or any file left behind.
 *
 *   Login      passes: real form round trip, the login POST reaches the fake Keycloak
 *   Home       API answers 500                → E2E_API_STATUS:harness
 *   Guide      the page fires a business POST → E2E_WRITE_BLOCKED, the server never sees it
 *   Newcomers  a required component is missing → E2E_MISSING:harness-missing
 *   Ministry   wrong password                 → E2E_LOGIN_REJECTED
 */
type Servers = Awaited<ReturnType<typeof startServers>>;

const test = st.extend<object, { servers: Servers }>({
  servers: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const servers = await startServers(process.env['HARNESS_PW'] ?? '');
      await use(servers);
      await servers.close();
    },
    { scope: 'worker' },
  ],
  st: [
    async ({ servers }, use) => {
      await use({ baseURL: servers.appOrigin, login: 'tester', password: process.env['HARNESS_PW'] ?? '' });
    },
    { scope: 'worker' },
  ],
});

test('Login', async ({ page, st, servers }) => {
  const before = servers.seen.tokenPosts;
  await login(page, st);
  if (servers.seen.tokenPosts !== before + 1) throw new SafeError('E2E_HARNESS_TOKEN_POST');

  // Capture the complete body before leaving the document. Reading only afterwards
  // used to depend on Chromium retaining its network resource across navigation.
  const delayed = nextGet(page, '/v1/delayed');
  await page.evaluate(() => { void fetch('/api/v1/delayed'); });
  const response = await delayed;
  await page.goto('/');
  const data = await apiData<number[]>('harness-buffered', Promise.resolve(response));
  if (data.length !== 1 || data[0] !== 1) throw new SafeError('E2E_HARNESS_BODY');

  const collected: Response[] = [];
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/api/v1/replaced') collected.push(captureApiResponse(response));
  });
  const aborted = page.waitForEvent('requestfailed', request => request.url().includes('partial=1'));
  const replacement = nextGet(page, '/v1/replaced');
  await page.evaluate(async () => {
    const controller = new AbortController();
    await fetch('/api/v1/replaced?partial=1', { signal: controller.signal });
    controller.abort();
    await fetch('/api/v1/replaced');
  });
  const replacementData = await apiData<number[]>('harness-replacement', replacement);
  if (replacementData[0] !== 2) throw new SafeError('E2E_HARNESS_REPLACEMENT');
  await aborted;
  if (collected.length !== 2 || collected[0].request().failure()?.errorText !== 'net::ERR_ABORTED') {
    throw new SafeError('E2E_HARNESS_ABORT');
  }
  const collectionData = await collectedApiData<number[]>('harness-collected', collected);
  if (collectionData.length !== 1 || collectionData[0][0] !== 2) throw new SafeError('E2E_HARNESS_COLLECTION');

  // Empty/all-aborted collections must not pass without a complete response.
  for (const responses of [[], [collected[0]]]) {
    let actual = '';
    try { await collectedApiData('harness-collected', responses); }
    catch (error) { actual = error instanceof SafeError ? error.message : 'UNEXPECTED'; }
    if (actual !== 'E2E_API_TIMEOUT:harness-collected') throw new SafeError('E2E_HARNESS_FALSE_PASS');
  }

  // A good replacement must never hide a real failure elsewhere in the collection.
  for (const [path, code] of [
    ['/v1/broken', 'E2E_API_STATUS:harness-collected'],
    ['/v1/invalid-json', 'E2E_API_BODY:harness-collected'],
    ['/v1/rejected', 'E2E_API_FAILED:harness-collected'],
    ['/v1/network-failure', 'E2E_API_TRANSPORT:harness-collected'],
  ]) {
    const received = page.waitForResponse(response => new URL(response.url()).pathname === `/api${path}`);
    const failed = path === '/v1/network-failure' ? page.waitForEvent('requestfailed', request => request.url().endsWith(path)) : null;
    await page.evaluate(endpoint => { void fetch(`/api${endpoint}`).then(response => response.text()).catch(() => undefined); }, path);
    const response = captureApiResponse(await received);
    if (failed) {
      const request = await failed;
      if (request.failure()?.errorText === 'net::ERR_ABORTED') throw new SafeError('E2E_HARNESS_NETWORK');
    }
    let actual = '';
    try { await collectedApiData('harness-collected', [...collected, response]); }
    catch (error) { actual = error instanceof SafeError ? error.message : 'UNEXPECTED'; }
    if (actual !== code) throw new SafeError('E2E_HARNESS_FALSE_PASS');
  }

  for (const [path, code] of [
    ['/v1/invalid-json', 'E2E_API_BODY:harness-invalid'],
    ['/v1/rejected', 'E2E_API_FAILED:harness-invalid'],
  ]) {
    const pending = nextGet(page, path);
    await page.evaluate(endpoint => { void fetch(`/api${endpoint}`); }, path);
    let actual = '';
    try { await apiData('harness-invalid', pending); }
    catch (error) { actual = error instanceof SafeError ? error.message : 'UNEXPECTED'; }
    if (actual !== code) throw new SafeError('E2E_HARNESS_FALSE_PASS');
  }
  const transportFailure = {
    json: async () => ({ success: true, data: [] }),
    request: () => ({ failure: () => ({ errorText: 'net::ERR_CONNECTION_RESET' }) }),
  } as unknown as Response;
  let transportCode = '';
  try { await collectedApiData('harness-transport', [transportFailure]); }
  catch (error) { transportCode = error instanceof SafeError ? error.message : 'UNEXPECTED'; }
  if (transportCode !== 'E2E_API_TRANSPORT:harness-transport') throw new SafeError('E2E_HARNESS_COLLECTION_FALSE_PASS');
});

test('Home', async ({ page, st }) => {
  await login(page, st);
  const broken = nextGet(page, '/v1/broken');
  await page.goto('/?broken=1');
  await apiData('harness', broken);
});

test('Guide', async ({ page, st, servers }) => {
  await login(page, st);
  const failed = page.waitForEvent('requestfailed');
  await page.goto('/?write=1');
  await failed;
  if (servers.seen.apiWrites !== 0) throw new SafeError('E2E_HARNESS_WRITE_ARRIVED');
});

test('Newcomers', async ({ page, st }) => {
  await login(page, st);
  await visible('harness-missing', page.getByRole('heading', { name: 'Not on this page', exact: true }));
});

test('Ministry', async ({ page, st }) => {
  await login(page, { ...st, password: `wrong-${st.password}` });
});
