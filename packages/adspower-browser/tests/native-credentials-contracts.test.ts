import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ functions: {} as Record<string, ReturnType<typeof vi.fn>>, struct: vi.fn(), decode: vi.fn() }));
vi.mock('koffi', () => ({ default: {
    load: () => ({ func: (signature: string) => {
        const name = signature.match(/(\w+)\(/)![1];
        return mocks.functions[name] ||= vi.fn(() => 0);
    } }),
    struct: mocks.struct, decode: mocks.decode,
} }));
import { nativeCredentials } from '../src/nativeCredentials';
const platform = process.platform;
const account = 'b'.repeat(64);
beforeEach(() => { mocks.functions = {}; mocks.decode.mockReset(); mocks.struct.mockReset(); });
afterEach(() => Object.defineProperty(process, 'platform', { value: platform }));
describe('native credential API boundaries', () => {
    it('macOS disables UI before access and restores the prior policy on failure', () => {
        Object.defineProperty(process, 'platform', { value: 'darwin' });
        mocks.functions.SecKeychainGetUserInteractionAllowed = vi.fn(out => { out[0] = 1; return 0; });
        mocks.functions.SecKeychainFindGenericPassword = vi.fn(() => -25308);
        expect(() => nativeCredentials({ operation: 'read', account })).toThrow('MACOS_-25308');
        expect(mocks.functions.SecKeychainSetUserInteractionAllowed.mock.calls).toEqual([[0], [1]]);
        expect(mocks.functions.SecKeychainSetUserInteractionAllowed.mock.invocationCallOrder[0]).toBeLessThan(mocks.functions.SecKeychainFindGenericPassword.mock.invocationCallOrder[0]);
    });
    it('macOS treats absent entries as deletable but never as readable', () => {
        Object.defineProperty(process, 'platform', { value: 'darwin' });
        mocks.functions.SecKeychainFindGenericPassword = vi.fn(() => -25300);
        expect(nativeCredentials({ operation: 'delete', account })).toBeUndefined();
        expect(() => nativeCredentials({ operation: 'read', account })).toThrow('MACOS_-25300');
    });
    it('Windows writes a persistent generic credential without UI or shell APIs', () => {
        Object.defineProperty(process, 'platform', { value: 'win32' });
        let payload;
        mocks.functions.CredWriteW = vi.fn(value => { payload = { ...value, CredentialBlob: Buffer.from(value.CredentialBlob) }; return 1; });
        nativeCredentials({ operation: 'write', account, secret: 'fake-key' });
        expect(payload).toMatchObject({ Type: 1, Persist: 2, CredentialBlobSize: 8, TargetName: `com.adspower.cli.runtime.v1/${account}` });
        expect(payload.CredentialBlob.toString()).toBe('fake-key');
    });
    it('Windows reports read errors and makes missing deletion idempotent', () => {
        Object.defineProperty(process, 'platform', { value: 'win32' });
        mocks.functions.GetLastError = vi.fn(() => 1168);
        expect(() => nativeCredentials({ operation: 'read', account })).toThrow('WINDOWS_1168');
        expect(nativeCredentials({ operation: 'delete', account })).toBeUndefined();
    });
    it('Windows frees credential buffers after reading', () => {
        Object.defineProperty(process, 'platform', { value: 'win32' });
        mocks.functions.CredReadW = vi.fn((_target, _type, _flags, out) => { out[0] = 'pointer'; return 1; });
        mocks.decode.mockReturnValueOnce({ CredentialBlob: 'blob', CredentialBlobSize: 8 }).mockReturnValueOnce(Buffer.from('fake-key'));
        expect(nativeCredentials({ operation: 'read', account })).toBe('fake-key');
        expect(mocks.functions.CredFree).toHaveBeenCalledWith('pointer');
    });
});
