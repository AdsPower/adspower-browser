import { LOGIN_LOCK_PORT, LOGIN_TTL } from './loginConfig';
import { hasAdsPowerProtocol } from './clientProtocol';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { pendingPath } from './auth';
import { createLoginReceiver } from './loginReceiver';
import { saveClientSession } from './clientSession';

async function main(): Promise<void> {
    const origin = new URL(process.argv[2] || 'https://app.adspower.com').origin;
    const lock = createServer(socket => socket.destroy());
    await new Promise<void>((resolve, reject) => {
        lock.once('error', reject);
        lock.listen({ host: '127.0.0.1', port: LOGIN_LOCK_PORT, exclusive: true }, resolve);
    });
    const id = randomUUID();
    const ownsSession = async (): Promise<boolean> => {
        try { return JSON.parse(await fs.readFile(pendingPath, 'utf8')).id === id; } catch { return false; }
    };
    let finishing = false;
    let receiver: Awaited<ReturnType<typeof createLoginReceiver>> | undefined;
    let expiry: NodeJS.Timeout | undefined;
    let cancellation: NodeJS.Timeout | undefined;
    const finish = async (): Promise<void> => {
        if (finishing) return;
        finishing = true;
        clearTimeout(expiry);
        clearInterval(cancellation);
        receiver?.close();
        try { if (await ownsSession()) await fs.rm(pendingPath, { force: true }); }
        finally { lock.close(); }
    };
    try {
        await fs.mkdir(path.dirname(pendingPath), { recursive: true, mode: 0o700 });
        await fs.writeFile(pendingPath, JSON.stringify({ id }), { mode: 0o600 });
        const installed = hasAdsPowerProtocol();
        receiver = await createLoginReceiver(origin, async session => {
            if (finishing || !await ownsSession()) throw new Error('Login cancelled');
            saveClientSession(session);
        }, () => { void finish(); }, installed);
        expiry = setTimeout(() => { void finish(); }, LOGIN_TTL);
        cancellation = setInterval(() => { void ownsSession().then(owns => { if (!owns) void finish(); }); }, 500);
        process.send?.({ url: receiver.url });
    } catch {
        await finish();
        throw new Error('Unable to initialize login receiver');
    }
}
main().catch(() => {
    process.send?.({ error: 'Unable to start login. Check port 59753, or run ads logout to cancel a pending login.' });
    process.exitCode = 1;
});
