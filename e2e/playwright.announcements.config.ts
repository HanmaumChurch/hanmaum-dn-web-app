import { fileURLToPath } from 'node:url';
import { e2eConfig } from './playwright.base';

const PORT = 4306;

/**
 * 공지 장소 (#306) against the real web app on a local dev server, with a synthetic
 * Keycloak (`long-absent/fake-backend.ts`) and API (in the spec). Nothing is written to st.
 * Run: `npm run e2e:announcements`.
 */
const config = e2eConfig('./announcements');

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
