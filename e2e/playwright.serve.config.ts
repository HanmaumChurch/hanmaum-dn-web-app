import { fileURLToPath } from 'node:url';
import { e2eConfig } from './playwright.base';

const PORT = 4293;

/**
 * 사역 올리기 (#293) against the real web app on a local dev server, with a synthetic
 * Keycloak (`long-absent/fake-backend.ts`) and API (in the spec). Nothing is recorded, as on st.
 * Run: `npx playwright test -c e2e/playwright.serve.config.ts`.
 */
const config = e2eConfig('./serve');

export default {
  ...config,
  reporter: [['list']],
  use: { ...config.use, baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npx ng serve --port ${PORT} --configuration development`,
    // From the repo root: Tailwind resolves its `content` globs against the cwd.
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 240_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
};
