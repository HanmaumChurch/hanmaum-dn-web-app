import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

test('Azure SSO preserves Keycloak fallback and rejects unexpected source', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'dn-prod-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const file = 'src/app/core/services/auth.service.ts';
  const copy = join(cwd, file);
  mkdirSync(dirname(copy), { recursive: true });
  copyFileSync(file, copy);
  const run = () => execFileSync(process.execPath, [resolve('scripts/production/prepare-sso.cjs')],
    { cwd, stdio: 'pipe' });
  run();
  const result = readFileSync(copy, 'utf8');
  assert.match(result, /initializeDnLogin\(kc\), \(\) => kc\.init/);
  assert.match(result, /retryDnLogin\(kc\), \(\) => kc\.login/);
  assert.match(result, /\/dn-login\.v1\.js/);
  assert.throws(run);
  assert.equal(readFileSync(copy, 'utf8'), result);
});
