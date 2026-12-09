import { fileURLToPath } from 'node:url';
import { e2eConfig } from './playwright.base';

const PORT = 4286;

/**
 * 청년 list (#286) against the real web app on a local dev server, with a synthetic
 * Keycloak and API. Nothing is recorded, as on st. Run: `npm run e2e:members`.
 */
const config = e2eConfig('./members');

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
