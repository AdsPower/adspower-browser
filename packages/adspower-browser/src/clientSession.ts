import * as fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { credentialVault } from './credentialVault';
import { getPidFileDir } from './tools/paths';

export interface ClientSession { apiKey: string; userId: string; apiPort: number; rpaPort: number }
export const isClientMode = (): boolean => process.env.IS_WORKBUDDY !== undefined;
const userFile = (userId: string): string => path.join(getPidFileDir(false), createHash('md5').update(userId).digest('hex'));
const indexFile = (): string => path.join(getPidFileDir(false), 'client-user.json');
interface SessionMetadata { version: 2; userId: string; apiPort: number; rpaPort: number; credentialAccount: string }
const credentialAccount = (userId: string): string => createHash('sha256').update(userId).digest('hex');
const validPort = (value: unknown): boolean => Number.isInteger(value) && Number(value) > 0 && Number(value) <= 65535;
export function isClientSession(value: unknown): value is ClientSession {
    if (!value || typeof value !== 'object') return false;
    const session = value as ClientSession;
    return typeof session.apiKey === 'string' && !!session.apiKey.trim() && session.apiKey.length <= 4096
        && !/[\r\n]/.test(session.apiKey) && typeof session.userId === 'string' && !!session.userId.trim()
        && session.userId.length <= 256 && session.userId !== '1.0.0'
        && validPort(session.apiPort) && validPort(session.rpaPort);
}
function writePrivateJson(file: string, value: unknown): void {
    const temporary = `${file}.${randomUUID()}.tmp`;
    try {
        fs.writeFileSync(temporary, JSON.stringify(value), { mode: 0o600, flag: 'wx' });
        fs.renameSync(temporary, file);
    } finally { fs.rmSync(temporary, { force: true }); }
}
function readUserId(): string | undefined {
    let value: unknown;
    try { value = JSON.parse(fs.readFileSync(indexFile(), 'utf8')); }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
        throw new Error('Cannot read client user index. Run ads login again.');
    }
    const userId = (value as { userId?: unknown } | null)?.userId;
    if (typeof userId !== 'string' || !userId.trim() || userId.length > 256 || userId === '1.0.0') throw new Error('Invalid client user index. Run ads login again.');
    return userId;
}
function readMetadata(userId: string): SessionMetadata {
    let value;
    try { value = JSON.parse(fs.readFileSync(userFile(userId), 'utf8')); }
    catch { throw new Error('Cannot read client connection metadata. Run ads login again.'); }
    if (value && Object.prototype.hasOwnProperty.call(value, 'apiKey')) {
        throw new Error('Legacy plaintext credentials detected. Run ads login to replace them with system credentials, or ads logout to remove them. Plaintext credentials will not be used.');
    }
    if (!value || value.version !== 2 || value.userId !== userId || !validPort(value.apiPort)
        || !validPort(value.rpaPort) || value.credentialAccount !== credentialAccount(userId)) {
        throw new Error('Invalid client connection metadata. Run ads login again.');
    }
    return value;
}
export function saveClientSession(session: ClientSession): void {
    if (!isClientSession(session)) throw new Error('Incomplete client connection');
    const { apiKey, userId, apiPort, rpaPort } = session;
    const account = credentialAccount(userId);
    // Store and verify via a separate non-interactive process BEFORE replacing any metadata.
    credentialVault.write(account, apiKey);
    if (credentialVault.read(account) !== apiKey) throw new Error('System credential verification failed. No plaintext credentials were saved.');
    getPidFileDir();
    writePrivateJson(userFile(userId), { version: 2, userId, apiPort, rpaPort, credentialAccount: account });
    writePrivateJson(indexFile(), { userId });
}
export function hasClientSession(): boolean {
    const userId = readUserId();
    if (!userId) return false;
    readMetadata(userId);
    return true;
}
export function readClientSession(): ClientSession | undefined {
    const userId = readUserId();
    if (!userId) return;
    const metadata = readMetadata(userId);
    // Locked/missing/inaccessible vault entries are errors, never "logged out" or fallback.
    const apiKey = credentialVault.read(metadata.credentialAccount);
    const session = { apiKey, userId, apiPort: metadata.apiPort, rpaPort: metadata.rpaPort };
    if (!isClientSession(session)) throw new Error('Invalid system credential. Run ads login again.');
    return session;
}
export function removeClientSession(): void {
    const userId = readUserId();
    if (!userId) return;
    // Delete only this user's namespaced OS credential. Native "not found" is idempotent.
    // Keep the index/files on failure, so logout can be retried rather than orphaning a key.
    credentialVault.remove(credentialAccount(userId));
    fs.rmSync(userFile(userId), { force: true });
    fs.rmSync(indexFile(), { force: true });
}
