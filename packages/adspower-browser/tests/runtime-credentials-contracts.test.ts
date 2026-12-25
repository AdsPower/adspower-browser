import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { credentialVault } from '../src/credentialVault';
import { saveRuntimeKey } from '../src/runtimeCredentials';
import { getApiKeyAndPort, readPidFile, removePidFile, writePidFile } from '../src/tools';
import { store } from '../src/store';

// The bundled CLI loads its version relative to cli/, while Vitest runs from src/tools/.
vi.mock('fs-extra2', async importOriginal => {
    const { default: fs } = await importOriginal<{ default: typeof import("fs-extra2") }>();
    return { ...fs, readJsonSync: (file: string) =>
        file.endsWith('package.json') ? { version: 'test' } : fs.readJsonSync(file) };
});
let dir: string;
vi.mock('../src/tools/paths', () => ({ getPidFileDir: () => dir }));
vi.mock('../src/credentialVault', () => ({
    credentialVault: { write: vi.fn(), read: vi.fn(), remove: vi.fn() },
    CredentialStoreError: Error,
}));
beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ads-test-'));
    vi.resetAllMocks();
});
afterEach(() => {
    store.clear();
    rmSync(dir, { recursive: true, force: true });
});
const file = () => join(dir, readdirSync(dir)[0]);
it('persists only metadata and resolves the key from the vault', () => {
    store.setStoreValue('apiKey', 'fixture-secret');
    expect(store.getAllStoreValue()).not.toHaveProperty('apiKey');
    vi.mocked(credentialVault.read).mockReturnValue('fixture-secret');
    const credentialAccount = saveRuntimeKey('fixture-secret');
    expect(credentialVault.write).toHaveBeenCalledWith(credentialAccount, 'fixture-secret');
    writePidFile({ apiKey: 'fixture-secret', credentialAccount, pid: '42', apiPort: '50325' });
    expect(readFileSync(file(), 'utf8')).not.toContain('fixture-secret');
    expect(getApiKeyAndPort({})).toMatchObject({ apiKey: 'fixture-secret', port: '50325' });
    expect(credentialVault.read).toHaveBeenCalledTimes(2);
    removePidFile('old-session');
    expect(credentialVault.remove).not.toHaveBeenCalled();
    removePidFile();
    expect(credentialVault.remove).toHaveBeenCalledWith(credentialAccount);
    expect(readPidFile()).toEqual({});
});
it('scrubs old keys without migrating or accepting them', () => {
    writePidFile({});
    writeFileSync(file(), JSON.stringify({ pid: '42', apiKey: 'old-key' }));
    expect(() => getApiKeyAndPort({})).toThrow('Missing runtime credentials');
    expect(JSON.parse(readFileSync(file(), 'utf8'))).toEqual({ pid: '42' });
    expect(credentialVault.write).not.toHaveBeenCalled();
});
it('fails closed on inaccessible storage or a failed round trip', () => {
    vi.mocked(credentialVault.write).mockImplementationOnce(() => { throw Error('locked'); });
    expect(() => saveRuntimeKey('fixture')).toThrow('locked');
    expect(() => saveRuntimeKey('fixture')).toThrow('VERIFICATION_FAILED');
    expect(readdirSync(dir)).toEqual([]);
});
