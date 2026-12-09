import { expect, type Locator, type Page, type Response } from '@playwright/test';

import { SafeError } from './safe-error.mjs';

type CapturedBody = { parsed: true; value: unknown } | { parsed: false };
const bodies = new WeakMap<Response, Promise<CapturedBody>>();

/** Read while the response belongs to the current document, before later navigation.
 * Capture failures as values immediately: unused/aborted responses must not produce
 * unhandled rejections, and raw response bodies/errors must never reach the reporter. */
export function captureApiResponse(response: Response): Response {
  if (!bodies.has(response)) {
    bodies.set(response, response.json().then(
      value => ({ parsed: true, value } as const),
      () => ({ parsed: false } as const),
    ));
  }
  return response;
}

/**
 * Helpers that turn every Playwright failure into a fixed code. The original error is
 * dropped on purpose: it can quote page content, and the summary must not.
 */

/** `E2E_MISSING:<component>` unless the element becomes visible. */
export async function visible(component: string, locator: Locator): Promise<void> {
  try {
    await expect(locator).toBeVisible();
  } catch {
    throw new SafeError(`E2E_MISSING:${component}`);
  }
}

/** `E2E_OFFSCREEN:<component>` unless the element lies inside the viewport, e.g. not cut off by its container. */
export async function inViewport(component: string, locator: Locator): Promise<void> {
  try {
    await expect(locator).toBeInViewport();
  } catch {
    throw new SafeError(`E2E_OFFSCREEN:${component}`);
  }
}

/** `E2E_COUNT:<component>` unless exactly `count` elements match. */
export async function count(component: string, locator: Locator, expected: number): Promise<void> {
  try {
    await expect(locator).toHaveCount(expected);
  } catch {
    throw new SafeError(`E2E_COUNT:${component}`);
  }
}

/** Waits for the app's own GET to `/api<path>`. Register before the navigation that triggers it. */
export function nextGet(page: Page, path: string, query?: (params: URLSearchParams) => boolean): Promise<Response> {
  return page.waitForResponse(async response => {
    if (response.request().method() !== 'GET') return false;
    const url = new URL(response.url());
    if (!url.pathname.endsWith(`/api${path}`) || (query && !query(url.searchParams))) return false;
    captureApiResponse(response);
    // On abort Chromium may never resolve finished(). waitForResponse evaluates
    // subsequent responses independently, so a replacement can still match.
    // Do not copy this await into a sequential response-collection loop.
    await response.finished();
    await bodies.get(response);
    return response.request().failure() === null;
  });
}

/**
 * The `data` of a successful `ApiResponse`. A non-2xx status or `success: false` fails the
 * flow — an error or skeleton fallback in the UI must never pass as loaded.
 */
export async function apiData<T>(api: string, pending: Promise<Response>): Promise<T> {
  let response: Response;
  try {
    response = await pending;
  } catch {
    throw new SafeError(`E2E_API_TIMEOUT:${api}`);
  }
  return successData<T>(api, response);
}

export async function successData<T>(api: string, response: Response): Promise<T> {
  if (!response.ok()) throw new SafeError(`E2E_API_STATUS:${api}`);
  captureApiResponse(response);
  const captured = await bodies.get(response)!;
  if (!captured.parsed) throw new SafeError(`E2E_API_BODY:${api}`);
  const body = captured.value as { success?: boolean; data?: T } | null;
  if (body?.success !== true) throw new SafeError(`E2E_API_FAILED:${api}`);
  return body.data as T;
}

/** Validate every collected response, except a request explicitly cancelled by
 * the client. Await body capture instead of finished(), which can hang on abort.
 * Empty/all-aborted collections fail because they prove no completed response.
 * Other transport failures and every HTTP/JSON/API error remain failures. */
export async function collectedApiData<T>(api: string, responses: readonly Response[]): Promise<T[]> {
  responses.forEach(captureApiResponse);
  const data: T[] = [];
  for (const response of responses) {
    await bodies.get(response)!;
    const failure = response.request().failure();
    if (failure?.errorText === 'net::ERR_ABORTED') continue;
    if (failure) throw new SafeError(`E2E_API_TRANSPORT:${api}`);
    data.push(await successData<T>(api, response));
  }
  if (data.length === 0) throw new SafeError(`E2E_API_TIMEOUT:${api}`);
  return data;
}

/** Fails with `E2E_FORBIDDEN` on the 403 screen, `E2E_PATH:<path>` anywhere else unexpected. */
export async function onPath(page: Page, path: string): Promise<void> {
  try {
    await expect(page).toHaveURL(url => url.pathname === path || url.pathname === '/forbidden');
  } catch {
    throw new SafeError(`E2E_PATH:${path.replace(/\W+/g, '') || 'home'}`);
  }
  if (new URL(page.url()).pathname === '/forbidden') throw new SafeError('E2E_FORBIDDEN');
}

/** The main navigation of the shell. */
export function mainNav(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Main navigation' });
}

/** Opens a screen through the main navigation, the way a user does. */
export async function openFromNav(page: Page, linkName: string, path: string): Promise<void> {
  const link = mainNav(page).getByRole('link', { name: linkName, exact: true });
  await visible(`nav-${path.replace(/\W+/g, '')}`, link);
  await link.click();
  await onPath(page, path);
}

/** Every `aria-busy` region in the page content has finished loading. */
export async function loaded(component: string, page: Page): Promise<void> {
  await count(`${component}-busy`, page.locator('main [aria-busy="true"]'), 0);
}
