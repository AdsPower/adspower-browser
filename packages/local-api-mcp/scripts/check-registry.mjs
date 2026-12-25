import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => JSON.parse(readFileSync(new URL('../' + file, import.meta.url), 'utf8'));
const pkg = read('package.json');
const server = read('server.json');
assert.equal(server.name, 'io.github.AdsPower/adspower-browser');
assert.equal(pkg.mcpName, server.name, 'npm mcpName must match server.json name');
assert.equal(server.version, pkg.version, 'Update server.json version');
assert.equal(server.packages.length, 1);
const [entry] = server.packages;
assert.equal(entry.identifier, pkg.name);
assert.equal(entry.registryType, 'npm');
assert.equal(entry.version, pkg.version, 'Update server.json packages[0].version');
assert.equal(entry.transport.type, 'stdio');
assert.equal(entry.environmentVariables.find(v => v.name === 'API_KEY')?.isSecret, true);
console.log('Local metadata matches:', server.name, pkg.version);

if (process.argv.includes('--published')) {
  const url = 'https://registry.npmjs.org/' + encodeURIComponent(pkg.name) + '/' + encodeURIComponent(pkg.version);
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw Error('Cannot verify ' + url + ' (HTTP ' + res.status + '). Publish this version to npm first.');
  const published = await res.json();
  for (const key of ['name', 'version', 'mcpName']) {
    assert.equal(published[key], pkg[key], 'Published npm metadata mismatch: ' + key);
  }
  console.log('Verified npm ownership marker:', url);
}
