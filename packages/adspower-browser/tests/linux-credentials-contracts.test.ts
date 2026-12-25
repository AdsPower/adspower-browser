import { createCipheriv, createDecipheriv, getDiffieHellman, hkdfSync } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ sessionBus: vi.fn() }));
vi.mock('dbus-next', () => ({
    sessionBus: mock.sessionBus,
    Message: class { constructor(value: object) { Object.assign(this, value); } },
    Variant: class { constructor(public signature: string, public value: unknown) {} },
}));
import { linuxCredentials } from '../src/linuxCredentials';
import { nativeCredentials } from '../src/nativeCredentials';
const account = 'a'.repeat(64);
const path = '/org/freedesktop/secrets/collection/login/1';
const session = '/org/freedesktop/secrets/session/1';
const savedAddress = process.env.DBUS_SESSION_BUS_ADDRESS;
let bus: EventEmitter & { call: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> };
let stored = 'fake-api-key';
let existing = true;
let locked = false;
let collection = '/org/freedesktop/secrets/collection/login';
let prompt = '/';
let serverKey: Buffer;
let lastEncrypted: Buffer;
beforeEach(() => {
    process.env.DBUS_SESSION_BUS_ADDRESS = 'unix:path=/run/user/1000/bus';
    existing = true; locked = false; stored = 'fake-api-key'; prompt = '/';
    collection = '/org/freedesktop/secrets/collection/login';
    bus = Object.assign(new EventEmitter(), { call: vi.fn(async (message) => {
        const { member, body } = message;
        let result: unknown[];
        switch (member) {
            case 'GetNameOwner': result = [':1.42']; break;
            case 'SearchItems': result = [existing && !locked ? [path] : [], locked ? [path] : []]; break;
            case 'Get': result = [{ signature: 'b', value: locked }]; break;
            case 'ReadAlias': result = [collection]; break;
            case 'OpenSession': {
                expect(body[0]).toBe('dh-ietf1024-sha256-aes128-cbc-pkcs7');
                const dh = getDiffieHellman('modp2');
                const pub = dh.generateKeys();
                const shared = dh.computeSecret(body[1].value);
                serverKey = Buffer.from(hkdfSync('sha256', shared, Buffer.alloc(0), Buffer.alloc(0), 16));
                shared.fill(0);
                result = [{ signature: 'ay', value: pub }, session]; break;
            }
            case 'GetSecret': {
                const iv = Buffer.alloc(16, 7);
                const cipher = createCipheriv('aes-128-cbc', serverKey, iv);
                result = [[session, iv, Buffer.concat([cipher.update(stored), cipher.final()]), 'text/plain']]; break;
            }
            case 'SetSecret':
            case 'CreateItem': {
                const value = member === 'SetSecret' ? body[0] : body[1];
                expect(value[0]).toBe(session);
                lastEncrypted = Buffer.from(value[2]);
                const decipher = createDecipheriv('aes-128-cbc', serverKey, value[1]);
                stored = Buffer.concat([decipher.update(value[2]), decipher.final()]).toString();
                result = member === 'SetSecret' ? [] : [prompt === '/' ? path : '/', prompt]; break;
            }
            case 'Delete': result = [prompt]; break;
            case 'Dismiss': case 'Close': result = []; break;
            default: throw new Error('Unexpected interactive or unscoped method: ' + member);
        }
        return { body: result };
    }), disconnect: vi.fn() });
    mock.sessionBus.mockReset().mockReturnValue(bus);
});
afterEach(() => {
    if (savedAddress === undefined) delete process.env.DBUS_SESSION_BUS_ADDRESS;
    else process.env.DBUS_SESSION_BUS_ADDRESS = savedAddress;
    serverKey?.fill(0);
});
const calls = (member: string) => bus.call.mock.calls.map(([message]) => message).filter(message => message.member === member);
describe('Linux noninteractive Secret Service credentials', () => {
    it('decrypts a credential via an encrypted session and closes resources', async () => {
        expect(await linuxCredentials({ operation: 'read', account })).toBe('fake-api-key');
        expect(calls('SearchItems')[0].body).toEqual([{ service: 'com.adspower.cli.runtime.v1', account }]);
        expect(calls('Close')).toHaveLength(1);
        expect(bus.disconnect).toHaveBeenCalledOnce();
        expect(bus.call.mock.calls.every(([message]) => message.flags === 2)).toBe(true);
        expect(calls('GetSecret')[0].destination).toBe(':1.42');
    });
    it('encrypts an existing key update without putting it in metadata', async () => {
        await linuxCredentials({ operation: 'write', account, secret: 'new-fake-key' });
        expect(stored).toBe('new-fake-key');
        expect(lastEncrypted.includes(Buffer.from(stored))).toBe(false);
        expect(calls('CreateItem')).toHaveLength(0);
    });
    it('creates only in an existing unlocked persistent default collection', async () => {
        existing = false;
        await linuxCredentials({ operation: 'write', account, secret: 'new-fake-key' });
        expect(stored).toBe('new-fake-key');
        const create = calls('CreateItem')[0];
        expect(create.path).toBe(collection);
        expect(create.body[0]['org.freedesktop.Secret.Item.Attributes'].value).toEqual({ service: 'com.adspower.cli.runtime.v1', account });
        expect(create.body[2]).toBe(true);
    });
    it.each(['read', 'write', 'delete'] as const)('fails closed for locked credentials during %s', async operation => {
        locked = true;
        await expect(linuxCredentials({ operation, account, secret: 'fake-key' })).rejects.toThrow('LINUX_LOCKED');
        expect(calls('OpenSession')).toHaveLength(0);
        expect(bus.disconnect).toHaveBeenCalledOnce();
    });
    it('does not unlock a locked default collection', async () => {
        existing = false;
        const implementation = bus.call.getMockImplementation()!;
        bus.call.mockImplementation(message => message.member === 'Get'
            ? Promise.resolve({ body: [{ signature: 'b', value: true }] }) : implementation(message));
        await expect(linuxCredentials({ operation: 'write', account, secret: 'fake-key' })).rejects.toThrow('LINUX_LOCKED');
        expect(calls('CreateItem')).toHaveLength(0);
    });
    it.each(['/', '/org/freedesktop/secrets/collection/session'])('rejects unavailable or transient default collection %s', async value => {
        existing = false; collection = value;
        await expect(linuxCredentials({ operation: 'write', account, secret: 'fake-key' })).rejects.toThrow('LINUX_PERSISTENT_COLLECTION_REQUIRED');
        expect(calls('CreateItem')).toHaveLength(0);
    });
    it('treats missing deletion as success but missing reads as errors', async () => {
        existing = false;
        expect(await linuxCredentials({ operation: 'delete', account })).toBeUndefined();
        await expect(linuxCredentials({ operation: 'read', account })).rejects.toThrow('LINUX_NOT_FOUND');
        expect(calls('Delete')).toHaveLength(0);
    });
    it('deletes only the matching item without opening a secret session', async () => {
        await linuxCredentials({ operation: 'delete', account });
        expect(calls('Delete')[0].path).toBe(path);
        expect(calls('OpenSession')).toHaveLength(0);
    });
    it.each(['write', 'delete'] as const)('dismisses %s prompts without displaying them', async operation => {
        existing = operation === 'delete'; prompt = '/org/freedesktop/secrets/prompt/1';
        await expect(linuxCredentials({ operation, account, secret: 'fake-key' })).rejects.toThrow('LINUX_INTERACTION_REQUIRED');
        expect(calls('Dismiss')[0].path).toBe(prompt);
        expect(calls('Prompt')).toHaveLength(0);
    });
    it('does not downgrade when encrypted sessions are unsupported and redacts provider errors', async () => {
        const implementation = bus.call.getMockImplementation()!;
        bus.call.mockImplementation(message => {
            if (message.member === 'OpenSession') throw new Error('fake-secret-in-provider-error');
            return implementation(message);
        });
        await expect(linuxCredentials({ operation: 'read', account })).rejects.toThrow(/^LINUX_SECRET_SERVICE_UNAVAILABLE$/);
        expect(calls('OpenSession')).toHaveLength(1);
        expect(bus.disconnect).toHaveBeenCalledOnce();
    });
    it('handles bus connection errors without hanging or exposing the native error', async () => {
        bus.call.mockImplementation(() => { queueMicrotask(() => bus.emit('error', new Error('private-data'))); return new Promise(() => {}); });
        await expect(linuxCredentials({ operation: 'read', account })).rejects.toThrow('LINUX_SESSION_BUS_UNAVAILABLE');
        expect(bus.disconnect).toHaveBeenCalledOnce();
    });
    it.each([undefined, 'tcp:host=remote,port=123', 'unixexec:path=sh', 'unix:abstract=test'])('rejects unsupported bus address %s without autolaunch', async address => {
        if (address === undefined) delete process.env.DBUS_SESSION_BUS_ADDRESS;
        else process.env.DBUS_SESSION_BUS_ADDRESS = address;
        await expect(linuxCredentials({ operation: 'read', account })).rejects.toThrow('LINUX_SESSION_BUS_UNAVAILABLE');
        expect(mock.sessionBus).not.toHaveBeenCalled();
    });
    it('routes Linux native reads to the async adapter', async () => {
        const platform = process.platform;
        Object.defineProperty(process, 'platform', { value: 'linux' });
        try { expect(await nativeCredentials({ operation: 'read', account })).toBe('fake-api-key'); }
        finally { Object.defineProperty(process, 'platform', { value: platform }); }
    });
});
