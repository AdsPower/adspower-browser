import * as fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { workBuddyVault as credentialVault } from './credentialVault';
import { getPidFileDir } from './tools/paths';

export interface ClientSession { apiKey: string; userId: string; apiPort: number; rpaPort: number }
export const isClientMode = (): boolean => process.env.IS_WORKBUDDY !== undefined;
const userFile = (userId: string): string => path.join(getPidFileDir(false), createHash('md5').update(userId).digest('hex'));
const indexFile = (): string => path.join(getPidFileDir(false), 'client-user.json');
interface SessionMetadata { version: 2 | 3; userId: string; apiPort: number; rpaPort: number; credentialAccount: string }
const credentialAccount = (userId: string, alternate = false): string =>
    createHash('sha256').update(alternate ? 'workbuddy-alt:' + userId : userId).digest('hex');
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
function readMetadata(removing = false): SessionMetadata | undefined {
    let value;
    try { value = JSON.parse(fs.readFileSync(indexFile(), 'utf8')); }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
        throw new Error('Cannot read client connection metadata. Run ads login again.');
    }
    const userId = value?.userId;
    if (typeof userId !== 'string' || !userId.trim() || userId.length > 256 || userId === '1.0.0') {
        throw new Error('Invalid client user index. Run ads login again.');
    }
    // Older versions kept the selected connection in a separate file.
    const legacy = value.version === undefined;
    if (legacy) {
        if (removing) return { version: 2, userId, apiPort: 0, rpaPort: 0, credentialAccount: credentialAccount(userId) };
        try { value = JSON.parse(fs.readFileSync(userFile(userId), 'utf8')); }
        catch { throw new Error('Cannot read client connection metadata. Run ads login again.'); }
    }
    if (value && Object.prototype.hasOwnProperty.call(value, 'apiKey')) {
        if (!removing) throw new Error('Legacy plaintext credentials detected. Run ads logout to remove them.');
    }
    if (!value || value.version !== (legacy ? 2 : 3) || value.userId !== userId
        || !validPort(value.apiPort) || !validPort(value.rpaPort)
        || (value.credentialAccount !== credentialAccount(userId)
            && (legacy || value.credentialAccount !== credentialAccount(userId, true)))) {
        throw new Error('Invalid client connection metadata. Run ads login again.');
    }
    return value;
}

export function saveClientSession(session: ClientSession): void {
    if (!isClientSession(session)) throw new Error('Incomplete client connection');
    const { apiKey, userId, apiPort, rpaPort } = session;
    const previous = readMetadata(true);
    // Never overwrite the active secret. Rename is the single commit point for key and ports.
    const account = credentialAccount(userId, previous?.credentialAccount === credentialAccount(userId));
    getPidFileDir();
    try {
        credentialVault.write(account, apiKey);
        if (credentialVault.read(account) !== apiKey) throw new Error('System credential verification failed.');
        writePrivateJson(indexFile(), { version: 3, userId, apiPort, rpaPort, credentialAccount: account });
    } catch (error) {
        try { credentialVault.remove(account); } catch { /* The active slot is untouched. */ }
        throw error;
    }
    if (previous) {
        try {
            credentialVault.remove(previous.credentialAccount);
            if (previous.version === 2) fs.rmSync(userFile(previous.userId), { force: true });
        } catch { /* Already committed. Inactive slots are cleaned up on logout. */ }
    }
}
export function hasClientSession(): boolean {
    return !!readMetadata();
}
export function readClientSession(): ClientSession | undefined {
    const metadata = readMetadata();
    if (!metadata) return;
    const { userId, apiPort, rpaPort } = metadata;
    const session = { userId, apiPort, rpaPort, apiKey: credentialVault.read(metadata.credentialAccount) };
    if (!isClientSession(session)) throw new Error('Invalid system credential. Run ads login again.');
    return session;
}
export function removeClientSession(): void {
    const metadata = readMetadata(true);
    if (!metadata) return;
    const { userId } = metadata;
    if (metadata.version === 3) credentialVault.remove(credentialAccount(userId, metadata.credentialAccount === credentialAccount(userId)));
    credentialVault.remove(metadata.credentialAccount);
    if (metadata.version === 2) fs.rmSync(userFile(userId), { force: true });
    fs.rmSync(indexFile(), { force: true });
}
