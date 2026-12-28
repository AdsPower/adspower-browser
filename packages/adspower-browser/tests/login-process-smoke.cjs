const fs = require('node:fs');
const { createServer } = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ads-login-smoke-'));
const preload = path.join(tmp, 'preload.cjs');
fs.writeFileSync(preload, `require('node:os').homedir = () => ${JSON.stringify(tmp)};`);
const testUserId = 'local-' + createHash('sha256').update(tmp).digest('hex');
const credentialAccount = createHash('sha256').update(testUserId).digest('hex');
const cli = path.resolve(__dirname, '../cli/index.js');
const run = (args, mode = true) => {
  const env = { ...process.env }; delete env.IS_WORKBUDDY;
  if (mode) env.IS_WORKBUDDY = '1';
  return spawn(process.execPath, ['--require', preload, cli, ...args], { env, stdio: ['ignore','pipe','pipe'] });
};
const collect = child => new Promise((resolve, reject) => {
  let output = '', error = ''; child.stdout.on('data', chunk => output += chunk); child.stderr.on('data', chunk => error += chunk);
  child.on('error', reject); child.on('close', code => resolve({ code, output, error }));
});
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  let parent;
  const requests = [];
  const serve = label => createServer((req, res) => {
    requests.push({ label, url: req.url, auth: req.headers.authorization });
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ code: 0, data: { list: [], thread: '2' } }));
  });
  const local = serve('local'), rpa = serve('rpa');
  await Promise.all([local, rpa].map(server => new Promise(resolve => server.listen(0, '127.0.0.1', resolve))));
  try {
    for (const mode of [false, true]) {
      const help = await collect(run(['--help'], mode));
      assert.equal(help.code, 0);
      for (const cmd of ['login','logout','logstatus']) assert.equal(new RegExp('  ' + cmd + '[ \[\n]').test(help.output), mode);
      for (const cmd of ['start','stop','restart','status']) assert.equal(new RegExp('  ' + cmd + '[ \[\n]').test(help.output), !mode);
    }
    fs.mkdirSync(path.join(tmp, '.adspowerCli'));
    fs.writeFileSync(path.join(tmp, '.adspowerCli', 'workbuddy-login.json'), JSON.stringify({ id: 'stale', expiresAt: 0 }));
    parent = run(['login']);
    const url = await new Promise((resolve,reject) => {
      let output = '';
      const timer = setTimeout(() => reject(Error('URL timeout')), 10000);
      parent.stdout.on('data', chunk => { output += chunk; if (output.includes('\n')) { clearTimeout(timer); parent.kill('SIGKILL'); resolve(new URL(output.trim())); } });
      parent.on('error', reject);
    });

    const fragment = new URLSearchParams(url.hash.slice(1));
    const callback = `http://127.0.0.1:${fragment.get('workbuddy_port')}/callback`;
    assert.equal((await collect(run(['logstatus']))).code, 1);
    const connection = { apiKey: 'fake-smoke-key', apiPort: local.address().port, rpaPort: rpa.address().port };
    const waiting = fetch(callback, { method: 'POST', headers: { Origin: url.origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'wait', state: fragment.get('workbuddy_state') }) });
    await wait(100);
    const response = await fetch(callback, { method: 'POST', headers: { Origin: url.origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...connection, state: fragment.get('workbuddy_state') }) });
    assert.equal((await waiting).status, 204);
    assert.equal(response.status, 200); assert.deepEqual(await response.json(), { accepted: true });
    await wait(200);
    const file = path.join(tmp, '.adspowerCli', 'client-user.json');
    const metadata = JSON.parse(fs.readFileSync(file));
    assert.deepEqual(metadata, { version: 3, userId: testUserId, apiPort: connection.apiPort, rpaPort: connection.rpaPort, credentialAccount });
    assert.equal(fs.readFileSync(file, 'utf8').includes(connection.apiKey), false);
    if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    const status = await collect(run(['logstatus']));
    assert.equal(status.code, 0); assert.deepEqual(JSON.parse(status.output), { authenticated: true, state: 'ready' });
    assert.equal(fs.existsSync(path.join(tmp, '.adspowerCli', createHash('md5').update('1.0.0').digest('hex'))), false);
    assert.equal((await collect(run(['get-browser-list', '{}']))).code, 0);
    assert.equal((await collect(run(['rpa-get-rpa-config', '{}']))).code, 0);
    assert.equal(requests.length, 2);
    assert.equal(requests[0].label, 'local'); assert.equal(requests[0].auth, 'Bearer fake-smoke-key');
    assert.equal(requests[1].label, 'rpa'); assert.match(requests[1].url, /getConfig/);
    fs.writeFileSync(file, JSON.stringify({ ...metadata, rpaPort: 0 }));
    assert.equal((await collect(run(['logstatus']))).code, 1);
    fs.writeFileSync(file, JSON.stringify(metadata));
    const worker = path.join(path.dirname(cli), 'credentialWorker.js');
    const vault = (operation, secret) => JSON.parse(execFileSync(process.execPath, [worker], {
      input: JSON.stringify({ operation, scope: 'workbuddy', account: credentialAccount, secret }), timeout: 5000,
    }).toString());
    assert.equal(vault('delete').ok, true);
    const missing = await collect(run(['logstatus']));
    assert.equal(missing.code, 1); assert.match(missing.error, /System credential store unavailable/);
    assert.equal((await collect(run(['get-browser-list', '{}']))).code, 1);
    assert.equal(requests.length, 2); // No business request after credential loss.
    assert.equal(vault('write', connection.apiKey).ok, true);
    assert.equal((await collect(run(['logout']))).code, 0);
    assert.equal(fs.existsSync(file), false);
    assert.equal((await collect(run(['logstatus']))).code, 1);
    assert.equal((await collect(run(['logout']))).code, 0);
    assert.equal((await collect(run(['login']))).code, 0);
    const pending = await collect(run(['login'])); assert.equal(pending.code, 0);
    assert.equal((await collect(run(['logout']))).code, 0);
    assert.equal(fs.existsSync(path.join(tmp,'.adspowerCli','workbuddy-login.json')),false);
    console.log('PASS: mode visibility, detached callback, complete persistent credentials, status without runtime, Local API and RPA command routing, logout cleanup and pending cancellation.');
  } finally {
    try {
    const cleanup = JSON.parse(execFileSync(process.execPath, [path.join(path.dirname(cli), 'credentialWorker.js')], { input: JSON.stringify({ operation: 'delete', scope: 'workbuddy', account: credentialAccount }), timeout: 5000 }).toString());
    assert.equal(cleanup.ok, true, 'system credential cleanup must succeed');
    } finally {
    local.close(); rpa.close();
    parent?.kill();
    fs.rmSync(path.join(tmp,'.adspowerCli','workbuddy-login.json'), {force:true});
    await wait(700); fs.rmSync(tmp,{recursive:true,force:true});
    }
  }
})().catch(error=>{ console.error(error); process.exitCode=1; });
