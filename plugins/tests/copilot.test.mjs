import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../copilot/', import.meta.url));
const audit = 'skills/adspower-profile-audit/scripts/audit.py';
const triage = 'skills/adspower-rpa-triage/scripts/triage.py';

function run(t, script, csv, baseline, shouldFail = false) {
  const dir = mkdtempSync(join(tmpdir(), 'adspower-test-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  writeFileSync(join(dir, 'current.csv'), csv);
  const args = [join(root, script), 'current.csv'];
  if (baseline !== undefined) {
    writeFileSync(join(dir, 'baseline.csv'), baseline);
    args.push('--baseline', 'baseline.csv');
  }
  const result = spawnSync('python3', args, {cwd: dir, encoding: 'utf8'});
  if (result.error) throw result.error;
  assert.doesNotMatch(result.stdout + result.stderr, /PRIVATE|Traceback/);
  assert.equal(result.status, shouldFail ? 2 : 0, result.stderr);
  if (!shouldFail) return JSON.parse(result.stdout);
}

test('Copilot uses an exact npm release', () => {
  const server = JSON.parse(readFileSync(join(root, 'mcp.json'))).mcpServers['adspower-local-api'];
  assert.equal(server.command, 'npx');
  assert.match(server.args[1], /^local-api-mcp-typescript@\d+\.\d+\.\d+$/);
});

test('compares by text ID, handles quoted names, additions, removals and reused proxies', t => {
  const header = 'profile_id,name,proxyid,scope\n';
  const result = run(t, audit, header + '1,"PRIVATE, one",P1,A\n01,b,P1,A\n3,c,,A',
    header + '01,b,P1,A\n1,"PRIVATE, one",P2,A\n4,d,,A');
  assert.deepEqual(result.shared_proxy_reference, [[1, 2]]);
  assert.deepEqual(result.diff.changed, [{baseline: 2, current: 1, fields: ['proxy']}]);
  assert.deepEqual(result.diff.current_only, [3]);
  assert.deepEqual(result.diff.baseline_only, [3]);
  assert.equal(result.diff.scope_verified, true);
});

test('reports duplicate and missing IDs, rejects ambiguous comparisons', t => {
  const rows = '\uFEFF环境ID,名称\n01,a\n01,b\n,PRIVATE';
  const data = run(t, audit, rows);
  assert.deepEqual(data.duplicate_id, [[1, 2]]);
  assert.deepEqual(data.missing_id, [3]);
  assert.equal(data.shared_proxy_reference, null);
  run(t, audit, rows, rows, true);
  run(t, audit, 'profile_id,scope\n1,A', 'profile_id,scope\n1,B', true);
});

test('counts unique profiles, skips conflicts, and hides raw steps and logs', t => {
  const data = run(t, triage, 'run_id,profile_id,status,first_failed_step,error_summary\n' +
    '1,PRIVATE,failed,PRIVATE,timeout\n1,PRIVATE,failed,PRIVATE,timeout\n' +
    '2,PRIVATE,failed,PRIVATE,missing field\n3,p,running,,\n3,p,success,,\n4,q,999,,');
  assert.deepEqual(data.status_counts, {failed: 2, conflicting: 1, unknown: 1});
  assert.equal(data.affected_profiles, 1);
  assert.equal(data.duplicate_reports, 1);
  assert.deepEqual(data.failed_step_groups, [[1, 3]]);
  assert.deepEqual(data.conflict_first_records, [4]);
});

test('Chinese outcomes distinguish queued, skipped and failed', t => {
  const data = run(t, triage, '执行记录ID,环境ID,最终状态,错误摘要\n1,A,排队中,\n1,B,已跳过,\n1,C,失败,选择器超时');
  assert.deepEqual(data.status_counts, {pending: 1, skipped: 1, failed: 1});
  assert.deepEqual(data.missing_step, [3]);
  assert.deepEqual(data.failure_hints['3'], ['timeout', 'element']);
});

test('invalid inputs fail closed without echoing data', t => {
  for (const script of [audit, triage]) {
    for (const csv of ['', 'profile_id,run_id,status\n1,PRIVATE', 'profile_id,run_id,status\n"PRIVATE',
      'profile_id,run_id,status,status\n1,PRIVATE,success,failed']) run(t, script, csv, undefined, true);
  }
});
