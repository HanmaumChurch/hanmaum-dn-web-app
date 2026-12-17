import { test } from 'node:test';
import assert from 'node:assert/strict';

import { resolveEnvironment } from './generate-vercel-env.mjs';

const SHARED = {
  API_DOMAIN: 'dn-api.prod.hanmaum.de',
  STAGING_API_DOMAIN: 'dn-api.st.hanmaum.de',
  AUTH_DOMAIN: 'auth.hanmaum.de',
  KEYCLOAK_REALM: 'hanmaum-dn-prod',
  STAGING_KEYCLOAK_REALM: 'hanmaum-dn-st',
};

test('preview prefers the STAGING_* values over shared ones (#127)', () => {
  const env = resolveEnvironment({ ...SHARED, VERCEL_ENV: 'preview' });
  assert.equal(env.apiBaseUrl, 'https://dn-api.st.hanmaum.de/api');
  assert.equal(env.keycloak.realm, 'hanmaum-dn-st');
  assert.equal(env.keycloak.url, 'https://auth.hanmaum.de');
});

test('production keeps the plain values', () => {
  const env = resolveEnvironment({ ...SHARED, VERCEL_ENV: 'production' });
  assert.equal(env.apiBaseUrl, 'https://dn-api.prod.hanmaum.de/api');
  assert.equal(env.keycloak.realm, 'hanmaum-dn-prod');
  assert.equal(env.keycloak.url, 'https://auth.hanmaum.de');
});

test('a preview that still resolves to the prod API fails the build', () => {
  assert.throws(
    () => resolveEnvironment({ VERCEL_ENV: 'preview', API_DOMAIN: 'dn-api.prod.hanmaum.de', KEYCLOAK_REALM: 'hanmaum-dn-st' }),
    /prod API/,
  );
});

test('a preview that still resolves to a prod realm fails the build', () => {
  assert.throws(
    () => resolveEnvironment({
      VERCEL_ENV: 'preview',
      STAGING_API_DOMAIN: 'dn-api.st.hanmaum.de',
      APP_SECURITY_KEYCLOAK_PUBLIC_ISSUER: 'https://auth.hanmaum.de/realms/hanmaum-dn-prod',
    }),
    /prod realm/,
  );
});

test('a legacy ST issuer still selects Azure in preview', () => {
  const env = resolveEnvironment({
    VERCEL_ENV: 'preview',
    STAGING_APP_SECURITY_KEYCLOAK_PUBLIC_ISSUER: 'https://auth.graceops.de/realms/hanmaum-dn-st',
  });
  assert.equal(env.keycloak.url, 'https://auth.hanmaum.de');
  assert.equal(env.keycloak.realm, 'hanmaum-dn-st');
  assert.equal(env.apiBaseUrl, '/api');
});

test('local builds without variables fall back to the dev defaults', () => {
  assert.deepEqual(resolveEnvironment({}), {
    production: true,
    apiBaseUrl: '/api',
    keycloak: { url: 'http://localhost:8091', realm: 'hanmaum', clientId: 'hanmaum-dashboard' },
  });
});

test('old hosted configuration uses the new DN hosts without changing API paths', () => {
  for (const host of ['api.graceops.de', 'api.prod.ldn-hanmaum.de']) {
    const config = { API_DOMAIN: host, AUTH_DOMAIN: 'auth.ldn-hanmaum.de' };
    const env = resolveEnvironment({ ...config, VERCEL_ENV: 'production' });
    assert.equal(env.apiBaseUrl, 'https://dn-api.prod.hanmaum.de/api');
    assert.equal(env.keycloak.url, 'https://auth.hanmaum.de');
    assert.throws(() => resolveEnvironment({ ...config, VERCEL_ENV: 'preview' }), /prod API/);
  }
  const st = resolveEnvironment({ VERCEL_ENV: 'preview', STAGING_API_DOMAIN: 'api.staging.graceops.de' });
  assert.equal(st.apiBaseUrl, 'https://dn-api.st.hanmaum.de/api');
});
