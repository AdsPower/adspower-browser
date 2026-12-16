import { createServer, type Server } from 'node:http';
import { once } from 'node:events';
import { expect, it, vi } from 'vitest';
import { createMcpClient } from './e2e-tool-validation/runner/mcpClient';

async function listen(server: Server, port = 0) {
    server.listen(port, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected TCP address');
    return address.port;
}

it('distinguishes local services over stdio and preserves the status response after recovery', async () => {
    const local = createServer((_, response) => response.end('{"code":0,"msg":"ok"}'));
    const rpa = createServer();
    const port = await listen(local);
    const rpaPort = await listen(rpa);
    await new Promise<void>(resolve => local.close(() => resolve()));
    vi.stubEnv('PORT', String(port));
    vi.stubEnv('RPA_PORT', String(rpaPort));
    vi.stubEnv('API_KEY', 'test-only');
    const client = await createMcpClient();
    try {
        const tools = await client.listTools();
        expect(tools.find(t => t.name === 'get-browser-list')?.description).toContain('Local API');
        const call = async (name: string, args = {}, failure = false) => {
            const result = await client.callTool(name, args);
            expect(Boolean(result.isError)).toBe(failure);
            const block = result.content[0];
            if (block.type !== 'text') throw new Error('Expected text');
            expect(block.text).not.toContain('test-only');
            return JSON.parse(block.text) as unknown;
        };
        expect(await call('check-status', { diagnostics: true })).toMatchObject({
            local_api: { tcp_reachable: false, port }, rpa_plus: { tcp_reachable: true, port: rpaPort }
        });
        expect(await call('get-browser-list', {}, true)).toMatchObject({
            service: 'local_api', code: 'ECONNREFUSED', port, next_action: expect.stringContaining('PORT')
        });
        await listen(local, port);
        await new Promise<void>(resolve => rpa.close(() => resolve()));
        expect(await call('check-status')).toEqual({ code: 0, msg: 'ok' });
        expect(await call('check-status', { diagnostics: true })).toMatchObject({
            local_api: { tcp_reachable: true }, rpa_plus: { tcp_reachable: false }
        });
        expect(await call('rpa-get-rpa-config', {}, true)).toMatchObject({ service: 'rpa_plus', port: rpaPort });
    } finally {
        vi.unstubAllEnvs();
        local.close();
        rpa.close();
        await client.close();
    }
});
