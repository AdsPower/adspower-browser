import { spawn } from 'node:child_process';

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const path = join(homedir(), '.adspower', 'codex-mcp.json');
let config = {};
try {
  config = JSON.parse(readFileSync(path, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw new Error('Cannot read ' + path + '. Check file permissions and JSON syntax.');
}
for (const key of ['API_KEY', 'PORT', 'RPA_PORT']) {
  if (config[key] != null) process.env[key] = String(config[key]);
}

const spec = process.argv[2];
if (!/^local-api-mcp-typescript@(latest|\^?\d+\.\d+\.\d+)$/.test(spec)) {
  throw new Error('Invalid AdsPower MCP package');
}
if (!process.env.API_KEY?.trim() || process.env.API_KEY === '${API_KEY}') {
  throw new Error('Set API_KEY in ~/.adspower/codex-mcp.json or the MCP environment.');
}
for (const key of ['PORT', 'RPA_PORT']) {
  const value = process.env[key];
  if (key === 'RPA_PORT' && !value) continue;
  if (!/^\d+$/.test(value) || +value < 1 || +value > 65535) {
    throw new Error(key + ' must be an integer from 1 to 65535.');
  }
}
const windows = process.platform === 'win32';
const child = spawn('npx', ['-y', windows ? '"' + spec + '"' : spec], {
  shell: windows, stdio: 'inherit'
});
child.on('exit', code => { process.exitCode = code ?? 1; });
