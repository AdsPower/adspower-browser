import * as fs from 'node:fs';
import { nativeCredentials, NativeCredentialError, type NativeCredentialRequest } from './nativeCredentials';

async function main(): Promise<void> {
    try {
        const input = fs.readFileSync(0, 'utf8');
        if (Buffer.byteLength(input) > 32768) throw new Error('Invalid request');
        const request = JSON.parse(input) as NativeCredentialRequest;
        if (!['read', 'write', 'delete'].includes(request.operation) || !/^[a-f0-9]{64}$/.test(request.account)
            || (request.operation === 'write' && (typeof request.secret !== 'string' || !request.secret.trim()
                || request.secret.length > 4096 || /[\r\n]/.test(request.secret)))) throw new Error('Invalid request');
        const secret = await nativeCredentials(request);
        process.stdout.write(JSON.stringify({ ok: true, ...(request.operation === 'read' ? { secret } : {}) }));
    } catch (error) {
        // Never echo a native error object or request: either can contain credentials.
        const code = error instanceof NativeCredentialError ? error.message : 'NATIVE_FAILURE';
        process.stdout.write(JSON.stringify({ ok: false, code }));
    }

}
void main();
