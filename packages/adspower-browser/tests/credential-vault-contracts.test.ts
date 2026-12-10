import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const child = vi.hoisted(() => ({ execFileSync: vi.fn() }));
vi.mock('node:child_process', () => child);
import { credentialVault } from '../src/credentialVault';
const platform = process.platform;
const account = 'a'.repeat(64);
beforeEach(() => { child.execFileSync.mockReset(); Object.defineProperty(process, 'platform', { value: 'darwin' }); });
afterEach(() => Object.defineProperty(process, 'platform', { value: platform }));
describe('noninteractive credential helper transport', () => {
    it('sends secrets only on stdin with bounded runtime and hidden windows', () => {
        child.execFileSync.mockReturnValue(Buffer.from('{"ok":true}'));
        credentialVault.write(account, 'FAKE-SECRET');
        const [exe, args, options] = child.execFileSync.mock.calls[0];
        expect(exe).toBe(process.execPath);
        expect(args.join(' ')).not.toContain('FAKE-SECRET');
        expect(JSON.parse(options.input).secret).toBe('FAKE-SECRET');
        expect(options).toMatchObject({ timeout: 5000, windowsHide: true, killSignal: 'SIGKILL', stdio: ['pipe', 'pipe', 'pipe'] });
    });
    it('does not expose stdout or secret-bearing process errors', () => {
        child.execFileSync.mockImplementation(() => { throw Object.assign(new Error('FAKE-SECRET'), { stdout: 'FAKE-SECRET' }); });
        try { credentialVault.read(account); throw new Error('Expected failure'); }
        catch (error) { expect(String(error)).toContain('HELPER_FAILED_OR_TIMED_OUT'); expect(String(error)).not.toContain('FAKE-SECRET'); }
    });
    it('reports native failures and rejects malformed helper results', () => {
        child.execFileSync.mockReturnValueOnce(Buffer.from('{"ok":false,"code":"MACOS_-25308"}'));
        expect(() => credentialVault.read(account)).toThrow('MACOS_-25308');
        child.execFileSync.mockReturnValueOnce(Buffer.from('{"ok":true}'));
        expect(() => credentialVault.read(account)).toThrow('INVALID_SECRET');
    });
    it('routes Linux through the bounded credential helper', () => {
        Object.defineProperty(process, 'platform', { value: 'linux' });
        child.execFileSync.mockReturnValue(Buffer.from('{"ok":true,"secret":"fake-key"}'));
        expect(credentialVault.read(account)).toBe('fake-key');
        expect(child.execFileSync).toHaveBeenCalledOnce();
    });
    it('fails on unsupported platforms without launching a helper or falling back', () => {
        Object.defineProperty(process, 'platform', { value: 'freebsd' });
        expect(() => credentialVault.read(account)).toThrow('UNSUPPORTED_PLATFORM');
        expect(child.execFileSync).not.toHaveBeenCalled();
    });
});
