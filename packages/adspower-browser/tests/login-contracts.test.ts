import { afterEach, describe, expect, it, vi } from 'vitest';
import axios from 'axios';
import type { ClientSession } from '../src/clientSession';
import { createLoginReceiver } from '../src/loginReceiver';

const connection = { userId: 'test-user', apiPort: 50325, rpaPort: 20409 };
const receivers: Array<{ close: () => void }> = [];
afterEach(() => { receivers.splice(0).forEach(receiver => receiver.close()); });
async function setup() {
    const onKey = vi.fn(async (_key: ClientSession) => {});
    const receiver = await createLoginReceiver('https://app-wx.loginkits.com', onKey);
    receivers.push(receiver);
    const link = new URL(receiver.url);
    const fragment = new URLSearchParams(link.hash.slice(1));
    const callback = `http://127.0.0.1:${fragment.get('workbuddy_port')}/callback`;
    const state = fragment.get('workbuddy_state');
    const post = (body: unknown, origin = link.origin) => axios.post(callback, body, {
        headers: { Origin: origin }, proxy: false, validateStatus: () => true,
    });
    return { onKey, link, state, callback, post };
}
describe('WorkBuddy login callback security and lifecycle', () => {
    it('puts the challenge in the fragment and consumes it only once', async () => {
        const { onKey, link, state, post } = await setup();
        expect(link.search).toBe('?source=workbuddy');
        expect(link.pathname).toBe('/auth-cli.html');
        expect((await post({ ...connection, state, apiKey: 'test-key' })).data).toEqual({ accepted: true });
        expect((await post({ ...connection, state, apiKey: 'test-key' })).status).toBe(403);
        expect(onKey).toHaveBeenCalledExactlyOnceWith({ ...connection, state, apiKey: 'test-key' });
    });
    it('rejects an untrusted origin and incorrect challenge without consuming the session', async () => {
        const { onKey, state, post } = await setup();
        expect((await post({ ...connection, state, apiKey: 'key' }, 'https://attacker.example')).status).toBe(403);
        expect((await post({ ...connection, state: 'wrong', apiKey: 'key' })).status).toBe(403);
        expect(onKey).not.toHaveBeenCalled();
        expect((await post({ ...connection, state, apiKey: 'key' })).status).toBe(200);
    });
    it('supports private-network preflight for the exact authorized origin', async () => {
        const { callback, link } = await setup();
        const res = await axios.options(callback, { headers: { Origin: link.origin }, proxy: false });
        expect(res.status).toBe(204);
        expect(res.headers['access-control-allow-origin']).toBe(link.origin);
        expect(res.headers['access-control-allow-private-network']).toBe('true');
    });
    it('rejects oversized keys and malformed JSON', async () => {
        const { state, post, onKey, callback, link } = await setup();
        expect((await post({ ...connection, state, apiKey: 'x'.repeat(4097) })).status).toBe(400);
        const res = await axios.post(callback, '{bad', { transformRequest: [data => data], headers: { Origin: link.origin, 'Content-Type': 'application/json' }, proxy: false, validateStatus: () => true });
        expect(res.status).toBe(400);
        expect(onKey).not.toHaveBeenCalled();
    });
    it('requires all four client fields and allows the production client origin', async () => {
        const { state, post } = await setup();
        for (const missing of ['apiKey', 'userId', 'apiPort', 'rpaPort']) {
            const body: Record<string, unknown> = { ...connection, state, apiKey: 'key' };
            delete body[missing];
            expect((await post(body)).status).toBe(400);
        }
        expect((await post({ ...connection, state, apiKey: 'key', rpaPort: 65536 })).status).toBe(400);
        expect((await post({ ...connection, state, apiKey: 'key' }, 'https://app.adspower.com')).status).toBe(200);
    });

});
