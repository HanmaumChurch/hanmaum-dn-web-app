// Adapt only the disposable PROD checkout. The modal is served by Azure Caddy.
const fs = require('node:fs');
const file = 'src/app/core/services/auth.service.ts';
let source = fs.readFileSync(file, 'utf8');

function replaceOnce(pattern, value) {
  if (source.match(pattern)?.length !== 1) {
    throw new Error('Review SSO integration before publishing');
  }
  source = source.replace(pattern, value);
}

replaceOnce(
  /const authenticated = await (kc\.init\(\{\s*onLoad:\s*'login-required',\s*pkceMethod:\s*'S256',\s*checkLoginIframe: false,\s*\}\));/g,
  'const authenticated: boolean = await loadDnModal().then(m => m.initializeDnLogin(kc), () => $1);',
);
replaceOnce(
  /void this\._kc\?\.login\(\);/g,
  'const kc = this._kc; if (kc) void loadDnModal().then(m => m.retryDnLogin(kc), () => kc.login());',
);
fs.writeFileSync(file, source + `
function loadDnModal() {
  const path: string = '/dn-login.v1.js';
  return import(/* @vite-ignore */ path);
}
`);
