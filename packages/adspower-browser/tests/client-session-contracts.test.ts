import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
const testPath = vi.hoisted(() => ({ directory: '' }));
vi.mock('../src/tools/paths', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    return { getPidFileDir: (create = true) => {
        if (!testPath.directory) throw new Error('Test directory is not initialized');
        const dir = path.join(testPath.directory, '.adspowerCli');
        if (create) fs.mkdirSync(dir, { recursive: true });
        return dir;
    } };
});
const vault = vi.hoisted(() => ({ write: vi.fn(), read: vi.fn(), remove: vi.fn() }));
vi.mock('../src/credentialVault', () => ({ workBuddyVault: vault }));
import { saveClientSession, readClientSession, removeClientSession, hasClientSession } from '../src/clientSession';
let directory: string;
const session = { apiKey: 'TEST-SECRET-ONLY', userId: 'test-user', apiPort: 50325, rpaPort: 20409 };
const account = createHash('sha256').update(session.userId).digest('hex');
const file = () => path.join(directory, '.adspowerCli', 'client-user.json');
beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ads-vault-contract-'));
    testPath.directory = directory;
    vi.resetAllMocks();
    vault.read.mockReturnValue(session.apiKey);
});
afterEach(() => { vi.restoreAllMocks(); fs.rmSync(directory, { recursive: true, force: true }); });
describe('system-backed client sessions', () => {
    it('persists only metadata and obtains the key from the vault', () => {
        saveClientSession(session);
        expect(vault.write).toHaveBeenCalledWith(account, session.apiKey);
        expect(fs.readFileSync(file(), 'utf8')).not.toContain(session.apiKey);
        expect(JSON.parse(fs.readFileSync(file(), 'utf8'))).not.toHaveProperty('apiKey');
        expect(readClientSession()).toEqual(session);
        expect(hasClientSession()).toBe(true);
    });
    it('does not write metadata if the vault write or read-back fails', () => {
        vault.write.mockImplementationOnce(() => { throw new Error('STORE_LOCKED'); });
        expect(() => saveClientSession(session)).toThrow('STORE_LOCKED');
        expect(fs.existsSync(file())).toBe(false);
        vault.read.mockImplementationOnce(() => { throw new Error('STORE_DENIED'); });
        expect(() => saveClientSession(session)).toThrow('STORE_DENIED');
        expect(fs.existsSync(file())).toBe(false);
    });
    it('propagates missing/locked credentials instead of treating them as logged out', () => {
        saveClientSession(session);
        vault.read.mockImplementationOnce(() => { throw new Error('STORE_MISSING'); });
        expect(() => readClientSession()).toThrow('STORE_MISSING');
    });
    it('refuses legacy plaintext without reading it as an API credential', () => {
        saveClientSession(session);
        fs.writeFileSync(file(), JSON.stringify({ userId: session.userId }));
        fs.writeFileSync(path.join(path.dirname(file()), createHash('md5').update(session.userId).digest('hex')), JSON.stringify(session));
        vault.read.mockClear();
        expect(() => readClientSession()).toThrow('Legacy plaintext');
        expect(vault.read).not.toHaveBeenCalled();
        removeClientSession();
        expect(fs.existsSync(file())).toBe(false);
    });
    it('keeps metadata on failed deletion so logout can be retried', () => {
        saveClientSession(session);
        vault.remove.mockImplementationOnce(() => { throw new Error('STORE_DENIED'); });
        expect(() => removeClientSession()).toThrow('STORE_DENIED');
        expect(fs.existsSync(file())).toBe(true);
        removeClientSession();
        expect(vault.remove).toHaveBeenCalledWith(account);
        expect(readClientSession()).toBeUndefined();
        removeClientSession();
    });
    it('rejects changed credential references and corrupt JSON', () => {
        saveClientSession(session);
        const metadata = JSON.parse(fs.readFileSync(file(), 'utf8'));
        fs.writeFileSync(file(), JSON.stringify({ ...metadata, credentialAccount: '0'.repeat(64) }));
        expect(() => readClientSession()).toThrow('Invalid client connection metadata');
        fs.writeFileSync(file(), '{invalid');
        expect(() => readClientSession()).toThrow('Cannot read client connection metadata');
    });
});
it('keeps the original credential and ports when replacement verification fails', () => {
    saveClientSession(session);
    vault.read.mockReturnValueOnce('wrong');
    expect(() => saveClientSession({ ...session, apiKey: 'new', apiPort: 50001 })).toThrow();
    expect(vault.write.mock.calls[1][0]).not.toBe(account);
    expect(vault.remove).not.toHaveBeenCalledWith(account);
    expect(readClientSession()).toEqual(session);
});
it('migrates secure v2 metadata on the next successful login', () => {
    fs.mkdirSync(path.dirname(file()));
    const old = path.join(path.dirname(file()), createHash('md5').update(session.userId).digest('hex'));
    fs.writeFileSync(file(), JSON.stringify({ userId: session.userId }));
    fs.writeFileSync(old, JSON.stringify({ version: 2, userId: session.userId, apiPort: 50325, rpaPort: 20409, credentialAccount: account }));
    expect(readClientSession()).toEqual(session);
    saveClientSession({ ...session, apiPort: 50123 });
    expect(readClientSession()?.apiPort).toBe(50123);
    expect(fs.existsSync(old)).toBe(false);
});
