import { randomBytes } from 'node:crypto';
import { credentialVault, CredentialStoreError } from './credentialVault';

export function saveRuntimeKey(key: string): string {
    const account = randomBytes(32).toString('hex');
    try {
        credentialVault.write(account, key);
        if (credentialVault.read(account) !== key) throw new CredentialStoreError('VERIFICATION_FAILED');
        return account;
    } catch (error) {
        try { credentialVault.remove(account); } catch { /* Preserve the original vault error. */ }
        throw error;
    }
}

export function readRuntimeKey(account?: string): string {
    if (!account) throw new Error('Missing runtime credentials. Run ads start with a new API key.');
    return credentialVault.read(account);
}
