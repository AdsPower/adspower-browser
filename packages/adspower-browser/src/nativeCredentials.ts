import koffi from 'koffi';

export function credentialService(request: NativeCredentialRequest): string {
    return request.scope === 'workbuddy' ? 'com.adspower.cli.client.v1' : 'com.adspower.cli.runtime.v1';
}
export interface NativeCredentialRequest { scope?: 'runtime' | 'workbuddy'; operation: 'read' | 'write' | 'delete'; account: string; secret?: string }
export class NativeCredentialError extends Error {}
const fail = (platform: string, code: number): never => { throw new NativeCredentialError(`${platform}_${code}`); };

function macCredentials(request: NativeCredentialRequest): string | undefined {
    // File-based login Keychain APIs support unsigned CLI hosts. Explicitly disable
    // their UI for ALL operations; a locked/untrusted item fails instead of prompting.
    const SERVICE = credentialService(request);
    const security = koffi.load('/System/Library/Frameworks/Security.framework/Security');
    const core = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation');
    const getInteraction = security.func('int32_t SecKeychainGetUserInteractionAllowed(_Out_ uint8_t *allowed)');
    const setInteraction = security.func('int32_t SecKeychainSetUserInteractionAllowed(uint8_t allowed)');
    const find = security.func('int32_t SecKeychainFindGenericPassword(void *keychain, uint32_t serviceLength, const char *service, uint32_t accountLength, const char *account, _Out_ uint32_t *length, _Out_ void **data, _Out_ void **item)');
    const add = security.func('int32_t SecKeychainAddGenericPassword(void *keychain, uint32_t serviceLength, const char *service, uint32_t accountLength, const char *account, uint32_t length, const void *data, _Out_ void **item)');
    const modify = security.func('int32_t SecKeychainItemModifyAttributesAndData(void *item, void *attributes, uint32_t length, const void *data)');
    const remove = security.func('int32_t SecKeychainItemDelete(void *item)');
    const free = security.func('int32_t SecKeychainItemFreeContent(void *attributes, void *data)');
    const release = core.func('void CFRelease(void *value)');
    const previous = [0];
    let status = getInteraction(previous);
    if (status) fail('MACOS', status);
    status = setInteraction(0);
    if (status) fail('MACOS', status);
    const data = [null], item = [null], length = [0];
    try {
        status = find(null, Buffer.byteLength(SERVICE), SERVICE, request.account.length, request.account,
            request.operation === 'read' ? length : null, request.operation === 'read' ? data : null, item);
        const missing = status === -25300;
        if (status && !missing) fail('MACOS', status);
        if (request.operation === 'delete') {
            if (missing) return;
            status = remove(item[0]);
        } else if (request.operation === 'write') {
            const bytes = Buffer.from(request.secret!, 'utf8');
            try {
                status = missing
                    ? add(null, Buffer.byteLength(SERVICE), SERVICE, request.account.length, request.account, bytes.length, bytes, null)
                    : modify(item[0], null, bytes.length, bytes);
            } finally { bytes.fill(0); }
        } else {
            if (missing) fail('MACOS', status);
            if (!data[0] || length[0] < 1 || length[0] > 16384) throw new NativeCredentialError('INVALID_SECRET');
            const bytes = Buffer.from(koffi.decode(data[0], 'uint8_t', length[0]));
            try { return bytes.toString('utf8'); } finally { bytes.fill(0); }
        }
        if (status) fail('MACOS', status);
    } finally {
        if (data[0]) free(null, data[0]);
        if (item[0]) release(item[0]);
        const restored = setInteraction(previous[0]);
        if (restored) fail('MACOS', restored);
    }
}

function windowsCredentials(request: NativeCredentialRequest): string | undefined {
    const advapi = koffi.load('advapi32.dll');
    const kernel = koffi.load('kernel32.dll');
    const credential = koffi.struct('AdsCredentialW', {
        Flags: 'uint32_t', Type: 'uint32_t', TargetName: 'str16', Comment: 'str16',
        LastWritten: koffi.struct({ low: 'uint32_t', high: 'uint32_t' }),
        CredentialBlobSize: 'uint32_t', CredentialBlob: 'void *', Persist: 'uint32_t',
        AttributeCount: 'uint32_t', Attributes: 'void *', TargetAlias: 'str16', UserName: 'str16',
    });
    const read = advapi.func('int __stdcall CredReadW(const char16_t *target, uint32_t type, uint32_t flags, _Out_ void **result)');
    const write = advapi.func('int __stdcall CredWriteW(const AdsCredentialW *credential, uint32_t flags)');
    const remove = advapi.func('int __stdcall CredDeleteW(const char16_t *target, uint32_t type, uint32_t flags)');
    const free = advapi.func('void __stdcall CredFree(void *buffer)');
    const lastError = kernel.func('uint32_t __stdcall GetLastError()');
    const target = `${credentialService(request)}/${request.account}`;
    // Generic credentials: no CredUI or interactive authentication APIs are used.
    if (request.operation === 'delete') {
        if (!remove(target, 1, 0)) { const code = lastError(); if (code !== 1168) fail('WINDOWS', code); }
        return;
    }
    if (request.operation === 'write') {
        const bytes = Buffer.from(request.secret!, 'utf8');
        try {
            if (bytes.length > 2560) throw new NativeCredentialError('WINDOWS_SECRET_TOO_LARGE');
            if (!write({ Flags: 0, Type: 1, TargetName: target, Comment: 'AdsPower CLI client connection',
                LastWritten: { low: 0, high: 0 }, CredentialBlobSize: bytes.length, CredentialBlob: bytes,
                Persist: 2, AttributeCount: 0, Attributes: null, TargetAlias: null, UserName: request.account }, 0)) fail('WINDOWS', lastError());
        } finally { bytes.fill(0); }
        return;
    }
    const result = [null];
    if (!read(target, 1, 0, result)) fail('WINDOWS', lastError());
    try {
        const value = koffi.decode(result[0], credential);
        if (!value.CredentialBlob || value.CredentialBlobSize < 1 || value.CredentialBlobSize > 2560) throw new NativeCredentialError('INVALID_SECRET');
        const bytes = Buffer.from(koffi.decode(value.CredentialBlob, 'uint8_t', value.CredentialBlobSize));
        try { return bytes.toString('utf8'); } finally { bytes.fill(0); }
    } finally { free(result[0]); }
}
export function nativeCredentials(request: NativeCredentialRequest): string | undefined | Promise<string | undefined> {
    if (process.platform === 'linux') return import('./linuxCredentials').then(module => module.linuxCredentials(request));
    if (process.platform === 'darwin') return macCredentials(request);
    if (process.platform === 'win32') return windowsCredentials(request);
    throw new NativeCredentialError('UNSUPPORTED_PLATFORM');
}
