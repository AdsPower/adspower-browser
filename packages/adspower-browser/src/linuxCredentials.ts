import { createCipheriv, createDecipheriv, getDiffieHellman, hkdfSync, randomBytes } from 'node:crypto';
import { Message, sessionBus, Variant, type MessageBus } from 'dbus-next';
import { NativeCredentialError, type NativeCredentialRequest } from './nativeCredentials';

const SERVICE = 'org.freedesktop.secrets';
const ROOT = '/org/freedesktop/secrets';
const PREFIX = 'org.freedesktop.Secret';
const NAMESPACE = 'com.adspower.cli.runtime.v1';
const ALGORITHM = 'dh-ietf1024-sha256-aes128-cbc-pkcs7';
const fail = (code: string): never => { throw new NativeCredentialError(`LINUX_${code}`); };

// Raw D-Bus calls deliberately never invoke Unlock, CreateCollection or Prompt.
// High-level password helpers can otherwise start an interactive unlock dialog.
export async function linuxCredentials(request: NativeCredentialRequest): Promise<string | undefined> {
    const address = process.env.DBUS_SESSION_BUS_ADDRESS;
    // Require the user's existing local session bus; no X11 discovery, shell or TCP.
    // Filesystem sockets use Node's transport without the optional native usocket addon.
    if (!address || !/^unix:(?:path|socket)=[^;,]+(?:,guid=[a-f0-9]+)?$/.test(address)) {
        return fail('SESSION_BUS_UNAVAILABLE');
    }
    let bus: MessageBus | undefined;
    let session: string | undefined;
    let key: Buffer | undefined;
    let destination = SERVICE;
    let rejectConnection: (error: NativeCredentialError) => void = () => {};
    const connectionFailure = new Promise<never>((_, reject) => { rejectConnection = reject; });
    // Handle errors even if emitted between calls or while closing the connection.
    void connectionFailure.catch(() => {});
    const call = async (path: string, iface: string, member: string, signature = '', body: unknown[] = [], target = destination): Promise<any[]> => {
        const reply = await Promise.race([bus!.call(new Message({
            destination: target, path, interface: iface, member, signature, body,
            flags: 2, // D-Bus NO_AUTO_START: never start a service or its setup UI.
        })), connectionFailure]);
        if (!reply) return fail('INVALID_RESPONSE');
        return reply.body;
    };
    const checkPrompt = async (prompt: string): Promise<void> => {
        if (prompt === '/') return;
        // Dismiss without ever calling Prompt. The operation has not been authorized.
        try { await call(prompt, `${PREFIX}.Prompt`, 'Dismiss'); } catch { /* fail closed below */ }
        fail('INTERACTION_REQUIRED');
    };
    const assertUnlocked = async (path: string, iface: string): Promise<void> => {
        const [locked] = await call(path, 'org.freedesktop.DBus.Properties', 'Get', 'ss', [iface, 'Locked']);
        if (locked?.signature !== 'b' || locked.value !== false) fail('LOCKED');
    };
    const openSession = async (): Promise<void> => {
        const dh = getDiffieHellman('modp2');
        const [peer, sessionPath] = await call(ROOT, `${PREFIX}.Service`, 'OpenSession', 'sv', [ALGORITHM, new Variant('ay', dh.generateKeys())]);
        if (peer?.signature !== 'ay' || !sessionPath || sessionPath === '/') fail('INVALID_SESSION');
        session = sessionPath;
        const shared = dh.computeSecret(Buffer.from(peer.value));
        try { key = Buffer.from(hkdfSync('sha256', shared, Buffer.alloc(0), Buffer.alloc(0), 16)); }
        finally { shared.fill(0); }
    };
    try {
        bus = sessionBus({ busAddress: address, authMethods: ['EXTERNAL'] });
        bus.on('error', () => rejectConnection(new NativeCredentialError('LINUX_SESSION_BUS_UNAVAILABLE')));
        // Pin all subsequent calls to this owner, avoiding a mid-operation service switch.
        [destination] = await call('/org/freedesktop/DBus', 'org.freedesktop.DBus', 'GetNameOwner', 's', [SERVICE], 'org.freedesktop.DBus');
        const attributes = { service: NAMESPACE, account: request.account };
        const [items, locked] = await call(ROOT, `${PREFIX}.Service`, 'SearchItems', 'a{ss}', [attributes]);
        if (locked.length) fail('LOCKED');
        if (items.length > 1) fail('AMBIGUOUS_CREDENTIAL');
        const item: string | undefined = items[0];
        if (item?.startsWith(`${ROOT}/collection/session/`)) fail('PERSISTENT_COLLECTION_REQUIRED');
        if (item) await assertUnlocked(item, `${PREFIX}.Item`);
        if (request.operation === 'delete') {
            if (item) {
                const [prompt] = await call(item, `${PREFIX}.Item`, 'Delete');
                await checkPrompt(prompt);
            }
            return;
        }
        if (request.operation === 'read' && !item) fail('NOT_FOUND');
        let collection: string | undefined;
        if (request.operation === 'write' && !item) {
            [collection] = await call(ROOT, `${PREFIX}.Service`, 'ReadAlias', 's', ['default']);
            if (!collection || collection === '/' || collection === `${ROOT}/collection/session`) fail('PERSISTENT_COLLECTION_REQUIRED');
            await assertUnlocked(collection!, `${PREFIX}.Collection`);
        }
        // Only the encrypted protocol is accepted; never retry with a plain session.
        await openSession();
        if (request.operation === 'read') {
            const [value] = await call(item!, `${PREFIX}.Item`, 'GetSecret', 'o', [session]);
            if (!Array.isArray(value) || value.length !== 4 || value[0] !== session) fail('INVALID_SECRET');
            const iv = Buffer.from(value[1]);
            const ciphertext = Buffer.from(value[2]);
            if (iv.length !== 16 || !ciphertext.length || ciphertext.length > 16400 || ciphertext.length % 16) fail('INVALID_SECRET');
            const decipher = createDecipheriv('aes-128-cbc', key!, iv);
            const chunks = [decipher.update(ciphertext)];
            let bytes: Buffer | undefined;
            try {
                chunks.push(decipher.final());
                bytes = Buffer.concat(chunks);
                return bytes.toString('utf8');
            } finally { chunks.forEach(chunk => chunk.fill(0)); bytes?.fill(0); }
        }
        const bytes = Buffer.from(request.secret!, 'utf8');
        try {
            const iv = randomBytes(16);
            const cipher = createCipheriv('aes-128-cbc', key!, iv);
            const value = [session, iv, Buffer.concat([cipher.update(bytes), cipher.final()]), 'text/plain; charset=utf-8'];
            if (item) {
                await call(item, `${PREFIX}.Item`, 'SetSecret', '(oayays)', [value]);
            } else {
                const [created, prompt] = await call(collection!, `${PREFIX}.Collection`, 'CreateItem', 'a{sv}(oayays)b', [{
                    [`${PREFIX}.Item.Label`]: new Variant('s', 'AdsPower CLI client connection'),
                    [`${PREFIX}.Item.Attributes`]: new Variant('a{ss}', attributes),
                }, value, true]);
                await checkPrompt(prompt);
                if (!created || created === '/') fail('WRITE_FAILED');
            }
        } finally { bytes.fill(0); }
    } catch (error) {
        if (error instanceof NativeCredentialError) throw error;
        // Do not surface D-Bus error messages: a provider may include secret data.
        fail('SECRET_SERVICE_UNAVAILABLE');
    } finally {
        key?.fill(0);
        if (bus) {
            if (session) { try { await call(session, `${PREFIX}.Session`, 'Close'); } catch { /* disconnect also closes sessions */ } }
            bus.disconnect();
        }
    }
}
