import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiModule from '../src/constants/api.js';
import { browserHandlers } from '../src/handlers/browser.js';
import { resolveOpenBrowserHeadless } from '../src/utils/openBrowserHeadless.js';

describe('resolveOpenBrowserHeadless', () => {
    it('Linux 且无 DISPLAY/WAYLAND 且未传 headless → headless=1 且 marked auto', () => {
        const env = { ...process.env, CI: undefined, DISPLAY: '', WAYLAND_DISPLAY: '' };
        const r = resolveOpenBrowserHeadless({ profile_id: 'x' }, env, 'linux');
        expect(r.params.headless).toBe('1');
        expect(r.didAutoSetHeadless).toBe(true);
    });

    it('显式 headless=0 → 不修改且不标记 auto', () => {
        const r = resolveOpenBrowserHeadless(
            { profile_id: 'x', headless: '0' },
            {},
            'linux'
        );
        expect(r.params.headless).toBe('0');
        expect(r.didAutoSetHeadless).toBe(false);
    });

    it('CI=true 且未传 headless → headless=1', () => {
        const r = resolveOpenBrowserHeadless({ profile_id: 'x' }, { CI: 'true' }, 'darwin');
        expect(r.params.headless).toBe('1');
        expect(r.didAutoSetHeadless).toBe(true);
    });

    it('macOS 有 DISPLAY 类无关变量、无 CI、未传 headless → 不写入 headless', () => {
        const r = resolveOpenBrowserHeadless({ profile_id: 'x' }, {}, 'darwin');
        expect(r.params.headless).toBeUndefined();
        expect(r.didAutoSetHeadless).toBe(false);
    });
});

describe('browserHandlers.openBrowser headless integration', () => {
    const origEnv = process.env;

    beforeEach(() => {
        vi.restoreAllMocks();
    });

    afterEach(() => {
        process.env = origEnv;
    });

    it('omitted headless on linux headless env → POST body includes headless 1', async () => {
        const post = vi.fn().mockResolvedValue({
            data: { code: 0, msg: 'success', data: { ws: { puppeteer: 'ws://x' } } },
        });
        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ post } as any);
        vi.spyOn(process, 'platform', 'get').mockReturnValue('linux');
        process.env = { ...origEnv, DISPLAY: '', WAYLAND_DISPLAY: '', CI: '' };

        await browserHandlers.openBrowser({ profile_id: 'p1' });

        expect(post).toHaveBeenCalled();
        const body = post.mock.calls[0][1];
        expect(body.headless).toBe('1');
    });

    it('explicit headless=0 → POST body keeps 0', async () => {
        const post = vi.fn().mockResolvedValue({
            data: { code: 0, msg: 'success', data: { ws: { puppeteer: 'ws://x' } } },
        });
        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ post } as any);
        vi.spyOn(process, 'platform', 'get').mockReturnValue('linux');
        process.env = { ...origEnv, DISPLAY: '', WAYLAND_DISPLAY: '', CI: '' };

        await browserHandlers.openBrowser({ profile_id: 'p1', headless: '0' });

        const body = post.mock.calls[0][1];
        expect(body.headless).toBe('0');
    });

    it('returns the client data unchanged when headless is inferred locally', async () => {
        const post = vi.fn().mockResolvedValue({
            data: { code: 0, msg: 'success', data: { ws: { puppeteer: 'ws://x' } } },
        });
        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ post } as any);
        vi.spyOn(process, 'platform', 'get').mockReturnValue('linux');
        process.env = { ...origEnv, DISPLAY: '', WAYLAND_DISPLAY: '', CI: '' };

        const out = await browserHandlers.openBrowser({ profile_id: 'p1' });
        expect(JSON.parse(out)).toEqual({ ws: { puppeteer: 'ws://x' } });
    });

    it.each([
        { kind: 'new', session: { runtime_id: 'r001' } },
        { kind: 'reused', session: { runtime_id: 'r002', duration_seconds: 120 } },
    ])('preserves a $kind cloud session without inferring headless from the host', async ({ session }) => {
        const data = {
            profile_id: 'abc123',
            ...session,
            status: 'running',
            started_at: 1760000000,
            connect_url: `https://viewer.example/${session.runtime_id}?token=a%2Bb%3D&tab=1`,
            ws: { puppeteer: `wss://cdp.example/${session.runtime_id}?token=x%2Fy%3D&v=2` },
        };
        const client = apiModule.getApiClient();
        const get = vi.spyOn(client, 'get').mockRejectedValue(new Error('Unexpected Local API status request'));
        const post = vi.spyOn(client, 'post').mockResolvedValue({ data: { code: 0, data: structuredClone(data) } });
        vi.spyOn(apiModule, 'getApiClient').mockReturnValue(client);
        process.env = { ...origEnv, CI: 'true' };

        const output = await browserHandlers.openBrowser({ profile_id: 'abc123', open_mode: 'cloud' });

        expect(get).not.toHaveBeenCalled();
        expect(post).toHaveBeenCalledTimes(1);
        expect(post).toHaveBeenCalledWith(`${apiModule.getLocalApiBase()}/api/v2/browser-profile/start`, {
            profile_id: 'abc123', open_mode: 'cloud',
        });
        expect(JSON.parse(output)).toEqual(data);
    });
});
