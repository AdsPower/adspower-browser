import { afterEach, describe, expect, it, vi } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { browserHandlers, proxyHandlers } from '@adspower/local-api-core';
import { registerTools } from '../src/utils/toolRegister.js';

type RegisteredTool = {
    description: string;
    inputSchema: Record<string, unknown>;
    handler: (args: Record<string, unknown>) => Promise<unknown>;
};

function captureRegisteredTools(): Record<string, RegisteredTool> {
    const registered: Record<string, RegisteredTool> = {};
    const fakeServer = {
        tool(name: string, description: string, inputSchema: Record<string, unknown>, handler: RegisteredTool['handler']) {
            registered[name] = { description, inputSchema, handler };
        }
    };

    registerTools(fakeServer as any);
    return registered;
}

afterEach(() => {
    vi.restoreAllMocks();
});

const localApiToolExpectations: Array<{ tool: string; mustInclude: string[] }> = [
    { tool: 'get-dynamic-proxy-traffic', mustInclude: ['start_date', 'end_date'] },
    { tool: 'open-browser', mustInclude: ['profile_id', 'profile_no', 'open_mode'] },
    { tool: 'close-browser', mustInclude: ['profile_id', 'profile_no', 'open_mode'] },
    { tool: 'create-browser', mustInclude: ['group_id', 'category_id'] },
    { tool: 'update-browser', mustInclude: ['profile_id', 'launch_args'] },
    { tool: 'delete-browser', mustInclude: ['profile_id'] },
    { tool: 'get-recycle-bin-list', mustInclude: ['page', 'limit'] },
    { tool: 'restore-recycle-bin', mustInclude: ['profile_id', 'profile_no', 'group_id'] },
    { tool: 'get-browser-list', mustInclude: ['group_id', 'profile_id', 'profile_no', 'sort_type', 'sort_order'] },
    { tool: 'get-opened-browser', mustInclude: ['type'] },
    { tool: 'move-browser', mustInclude: ['user_ids', 'group_id'] },
    { tool: 'get-profile-cookies', mustInclude: ['profile_id'] },
    { tool: 'get-profile-ua', mustInclude: ['profile_id'] },
    { tool: 'new-fingerprint', mustInclude: ['profile_id'] },
    { tool: 'delete-cache-v2', mustInclude: ['profile_id', 'type'] },
    { tool: 'share-profile', mustInclude: ['profile_id', 'receiver', 'share_type'] },
    { tool: 'get-browser-active', mustInclude: ['profile_id', 'profile_no', 'open_mode'] },
    { tool: 'get-cloud-active', mustInclude: ['user_ids'] },
    { tool: 'create-group', mustInclude: ['group_name'] },
    { tool: 'update-group', mustInclude: ['group_id', 'group_name'] },
    { tool: 'get-group-list', mustInclude: ['group_name', 'page_size'] },
    { tool: 'create-member', mustInclude: ['user_group_id', 'email', 'password', 'identity'] },
    { tool: 'update-member', mustInclude: ['user_id', 'authorized_group', 'group_update_type'] },
    { tool: 'reset-member-password', mustInclude: ['user_id', 'unbind_phone'] },
    { tool: 'delete-member', mustInclude: ['user_id'] },
    { tool: 'get-member-list', mustInclude: ['user_id', 'email', 'user_group_id', 'page', 'limit'] },
    { tool: 'get-member-group-list', mustInclude: ['page', 'limit'] },
    { tool: 'get-application-list', mustInclude: ['category_id'] },
    { tool: 'create-proxy', mustInclude: ['proxies'] },
    { tool: 'update-proxy', mustInclude: ['proxy_id', 'proxy_url'] },
    { tool: 'get-proxy-list', mustInclude: ['proxy_id'] },
    { tool: 'delete-proxy', mustInclude: ['proxy_id'] },
];

describe('registerTools wires MCP input schemas with Postman external keys', () => {
    const registered = captureRegisteredTools();

    it('registers the expected Local API tools with callable handlers', () => {
        expect(registered['open-browser']?.handler).toBeTypeOf('function');
        expect(registered['get-application-list']?.handler).toBeTypeOf('function');
        expect(registered['update-proxy']?.handler).toBeTypeOf('function');
    });

    it('reports cloud errors without suggesting local recovery', async () => {
        const message = 'Cloud session not found';
        vi.spyOn(browserHandlers, 'closeBrowser').mockRejectedValue(new Error(message));
        const close = captureRegisteredTools()['close-browser'].handler;
        const result = await close({ profile_id: 'abc123', open_mode: 'cloud' });
        expect(result).toEqual({ isError: true, content: [{ type: 'text', text: message }] });
    });

    it.each([
        { args: {}, isError: undefined },
        { args: { type: 'local' }, isError: undefined },
        { args: { type: 'cloud' }, isError: true },
        { args: { type: 'all' }, isError: true },
    ])('preserves local listing errors and flags cloud failures for $args', async ({ args, isError }) => {
        const message = 'Listing failed';
        vi.spyOn(browserHandlers, 'getOpenedBrowser').mockRejectedValue(new Error(message));
        const list = captureRegisteredTools()['get-opened-browser'].handler;
        expect(await list(args)).toEqual({ isError, content: [{ type: 'text', text: message }] });
    });

    it('registers all six Local API v2 member tools', () => {
        const memberTools = [
            'create-member',
            'update-member',
            'reset-member-password',
            'delete-member',
            'get-member-list',
            'get-member-group-list',
        ];

        for (const name of memberTools) {
            expect(registered[name], `missing MCP tool ${name}`).toBeDefined();
            expect(registered[name]?.handler).toBeTypeOf('function');
            expect(registered[name]?.description ?? '').toContain('Triggers');
        }
    });

    it.each(localApiToolExpectations)('$tool exposes Postman keys in the schema passed to McpServer.tool()', ({ tool, mustInclude }) => {
        const registration = registered[tool];
        expect(registration, `tool ${tool} should be registered by registerTools()`).toBeDefined();

        const keys = Object.keys(registration.inputSchema);
        for (const key of mustInclude) {
            expect(keys, `tool ${tool} must accept Postman key "${key}"`).toContain(key);
        }
    });

    it('registers real MCP handlers without passing Zod 4 validators into the SDK Zod 3 parser', async () => {
        const server = new McpServer({ name: 'test', version: '0.0.0' });
        registerTools(server);

        const handlers = (server.server as any)._requestHandlers as Map<string, Function>;
        const listTools = await handlers.get('tools/list')?.({ method: 'tools/list' }, {});
        const openBrowser = listTools.tools.find((tool: any) => tool.name === 'open-browser');

        expect(openBrowser.inputSchema.properties).toHaveProperty('profile_id');
        const opened = listTools.tools.find((tool: any) => tool.name === 'get-opened-browser');
        expect(opened.inputSchema.properties.type.enum).toEqual(['local', 'cloud', 'all']);
        expect(opened.inputSchema.required ?? []).not.toContain('type');
        expect(opened.inputSchema.properties).not.toHaveProperty('open_mode');
        const memberToolNames = listTools.tools.map((tool: { name: string }) => tool.name);
        expect(memberToolNames).toEqual(expect.arrayContaining([
            'create-member',
            'update-member',
            'reset-member-password',
            'delete-member',
            'get-member-list',
            'get-member-group-list',
        ]));
        await expect(
            handlers.get('tools/call')?.({
                method: 'tools/call',
                params: { name: 'create-member', arguments: { user_group_id: 'role-1', email: 'a@b.com', password: 'short' } },
            }, {})
        ).rejects.toThrow(/identity|Invalid arguments/);
        await expect(
            handlers.get('tools/call')?.({
                method: 'tools/call',
                params: { name: 'open-browser', arguments: {} },
            }, {})
        ).rejects.toThrow(/Either profile_id or profile_no must be provided/);
        await expect(
            handlers.get('tools/call')?.({
                method: 'tools/call',
                params: { name: 'get-opened-browser', arguments: { open_mode: 'cloud' } },
            }, {})
        ).rejects.toThrow(/Invalid arguments/);
        await expect(
            handlers.get('tools/call')?.({
                method: 'tools/call',
                params: { name: 'get-cloud-active', arguments: { user_ids: 'abc123', open_mode: 'cloud' } },
            }, {})
        ).rejects.toThrow(/open_mode/);
    });

    it('describes get-application-list via buildMcpToolDescription (intent + Triggers)', () => {
        const desc = registered['get-application-list']?.description ?? '';
        expect(desc).toContain('Triggers');
        expect(desc).toMatch(/application|分页/);
    });

    it('describes open-browser with English and Chinese trigger phrases from metadata', () => {
        const desc = registered['open-browser']?.description ?? '';
        expect(desc).toMatch(/open browser|launch profile/i);
        expect(desc).toMatch(/打开浏览器|profile/);
    });

    it('describes get-browser-list with list/search semantics from metadata', () => {
        const desc = registered['get-browser-list']?.description ?? '';
        expect(desc).toMatch(/list|search/i);
        expect(desc).toMatch(/列表|查询|搜索/);
    });

    it('describes connect-browser-with-ws with ws / Playwright / automation from metadata', () => {
        const desc = registered['connect-browser-with-ws']?.description ?? '';
        expect(desc).toMatch(/ws|Playwright|automation/i);
        expect(desc).toMatch(/Playwright|自动化|ws/);
    });

    it('keeps create-proxy on the MCP compatibility wrapper until the SDK can expose root arrays safely', () => {
        const keys = Object.keys(registered['create-proxy']?.inputSchema ?? {});
        expect(keys).toContain('proxies');
        expect(keys).not.toContain('type');
        expect(keys).not.toContain('host');
    });

    it('unwraps the MCP compatibility wrapper before calling createProxy', async () => {
        const createProxy = vi.spyOn(proxyHandlers, 'createProxy').mockResolvedValue('ok');
        const payload = {
            proxies: [
                {
                    type: 'http',
                    host: '127.0.0.1',
                    port: '8080',
                },
            ],
        };

        await registered['create-proxy']?.handler(payload);

        expect(createProxy).toHaveBeenCalledWith(payload.proxies);
    });
});
