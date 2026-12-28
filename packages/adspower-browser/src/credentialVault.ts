import { execFileSync } from 'node:child_process';
import path from 'node:path';

export class CredentialStoreError extends Error {
    constructor(code: string) {
        super(`System credential store unavailable (${code}). Use the same OS account and an accessible credential store, then retry the command. No plaintext fallback is permitted.`);
        this.name = 'CredentialStoreError';
    }
}
export type CredentialOperation = 'write' | 'read' | 'delete';
type Scope = 'runtime' | 'workbuddy';
function invoke(scope: Scope, operation: CredentialOperation, account: string, secret?: string): string | undefined {
    if (!['darwin', 'win32', 'linux'].includes(process.platform)) throw new CredentialStoreError('UNSUPPORTED_PLATFORM');
    if (!/^[a-f0-9]{64}$/.test(account)) throw new CredentialStoreError('INVALID_ACCOUNT');
    let output: Buffer;
    try {
        // Secrets travel through private pipes, never argv, shell commands or temporary files.
        output = execFileSync(process.execPath, [path.join(__dirname, 'credentialWorker.js')], {
            input: JSON.stringify({ scope, operation, account, secret }), windowsHide: true,
            timeout: 5000, killSignal: 'SIGKILL', maxBuffer: 32768,
            stdio: ['pipe', 'pipe', 'pipe'],
        });
    } catch {
        // Child-process errors may contain stdout/input: never surface them or their cause.
        throw new CredentialStoreError('HELPER_FAILED_OR_TIMED_OUT');
    }
    try {
        const result = JSON.parse(output.toString('utf8'));
        if (result.ok !== true) {
            const code = typeof result.code === 'string' && /^[A-Z0-9_-]{1,64}$/.test(result.code) ? result.code : 'NATIVE_FAILURE';
            throw new CredentialStoreError(code);
        }
        if (operation === 'read' && (typeof result.secret !== 'string' || !result.secret.trim()
            || result.secret.length > 4096 || /[\r\n]/.test(result.secret))) throw new CredentialStoreError('INVALID_SECRET');
        return result.secret;
    } catch (error) {
        if (error instanceof CredentialStoreError) throw error;
        throw new CredentialStoreError('INVALID_HELPER_RESPONSE');
    } finally { output.fill(0); }
}
const createVault = (scope: Scope) => ({
    write: (account: string, secret: string): void => { invoke(scope, 'write', account, secret); },
    read: (account: string): string => invoke(scope, 'read', account)!,
    remove: (account: string): void => { invoke(scope, 'delete', account); },
});
export const credentialVault = createVault('runtime');
export const workBuddyVault = createVault('workbuddy');
