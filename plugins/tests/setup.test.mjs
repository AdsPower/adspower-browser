import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Codex forwards host variables without overriding ports or embedding a key', async () => {
  const root = new URL('../codex/', import.meta.url);
  const plugin = JSON.parse(await readFile(new URL('.codex-plugin/plugin.json', root)));
  assert.equal(plugin.mcpServers, './.mcp.json');
  const manifest = JSON.parse(await readFile(new URL(plugin.mcpServers, root)));
  const server = manifest.mcpServers['adspower-local-api'];
  assert.equal(server.command, 'npx');
  assert.deepEqual(server.args, ['-y', 'local-api-mcp-typescript@latest']);
  assert.deepEqual(server.env_vars, ['API_KEY', 'PORT', 'RPA_PORT']);
  assert.equal(server.env, undefined);
  for (const file of [plugin.interface.logo, plugin.interface.composerIcon,
    plugin.skills + 'adspower-setup/SKILL.md']) {
    assert.ok((await readFile(new URL(file, root))).length);
  }
});

for (const platform of ['claude','cursor']) {
  test(platform + ' settings map to MCP without embedding credentials', async () => {
    const read = async path => JSON.parse(await readFile(new URL('../'+platform+'/'+path, import.meta.url)));
    const manifest = await read('.'+platform+'-plugin/plugin.json');
    const claude = platform === 'claude';
    const config = claude ? manifest.userConfig : manifest.variables.properties;
    const server = (await read(claude ? '.mcp.json' : 'mcp.json')).mcpServers['adspower-local-api'];
    assert.equal(config.PORT.default,50325);
    assert.equal(config.RPA_PORT.default,20409);
    assert.ok(claude ? config.API_KEY.sensitive : config.API_KEY.writeOnly);
    for (const key of ['API_KEY','PORT','RPA_PORT']) {
      assert.equal(server.env[key], '$'+'{'+(claude?'user_config.':'')+key+'}');
    }
  });
}
