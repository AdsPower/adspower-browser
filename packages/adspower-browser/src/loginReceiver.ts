import { LOGIN_TTL, WEB_PORTS } from './loginConfig';
import { homedir } from 'node:os';
import { isClientSession, type ClientSession } from './clientSession';
import { createServer, type ServerResponse, type IncomingMessage } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export async function createLoginReceiver(origin: string, onKey: (session: ClientSession) => Promise<void>, onFinished?: () => void, installed = false): Promise<{ url: string; close: () => void }> {
    const allowedOrigins = new Set([origin, 'https://app.adspower.com', 'https://app.adspower.net']);
    const state = randomBytes(32).toString('base64url');
    const expiresAt = Date.now() + LOGIN_TTL;
    let busy = false;
    let finished = false;
    const observers = new Set<ServerResponse>();
    const complete = (accepted: boolean): void => {
        finished = true;
        for (const observer of observers) observer.writeHead(accepted ? 204 : 410).end();
        observers.clear();
        onFinished?.();
    };
    const server = createServer(async (req, res) => {
        const address = server.address();
        if (!address || typeof address === 'string' || req.headers.host !== `127.0.0.1:${address.port}` || !allowedOrigins.has(req.headers.origin || '') || req.url !== '/callback') {
            res.writeHead(403).end(); return;
        }
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin!);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Cache-Control', 'no-store');
        if (req.method === 'OPTIONS') {
            res.setHeader('Access-Control-Allow-Methods', 'POST');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.setHeader('Access-Control-Allow-Private-Network', 'true');
            res.writeHead(204).end(); return;
        }
        if (req.method !== 'POST' || req.headers['content-type']?.split(';')[0] !== 'application/json') {
            res.writeHead(405).end(); return;
        }
        try {
            const body = await readBody(req);
            if (typeof body.state !== 'string' || Buffer.byteLength(body.state) !== Buffer.byteLength(state)
                || !timingSafeEqual(Buffer.from(body.state), Buffer.from(state)) || finished || Date.now() >= expiresAt) {
                res.writeHead(403).end(); return;
            }
            if (body.action === 'wait') {
                if (observers.size >= 8) { res.writeHead(429).end(); return; }
                observers.add(res);
                res.once('close', () => observers.delete(res));
                return;
            }
            if (busy) { res.writeHead(409).end(); return; }
            if (body.action === 'cancel') {
                res.writeHead(204).end();
                complete(false);
                return;
            }
            if (body.action !== undefined) { res.writeHead(400).end(); return; }
            // A local slot identifies this OS user's connection. No AdsPower user ID crosses the callback.
            const web = !('apiPort' in body || 'rpaPort' in body);
            const session = {
                userId: 'local-' + createHash('sha256').update(homedir()).digest('hex'),
                apiKey: body.apiKey,
                apiPort: web ? WEB_PORTS.apiPort : body.apiPort,
                rpaPort: web ? WEB_PORTS.rpaPort : body.rpaPort,
            };
            if (!isClientSession(session)) {
                res.writeHead(400).end(); return;
            }
            busy = true;
            try { await onKey(session); }
            catch {
                res.writeHead(500).end();
                complete(false);
                return;
            } finally { busy = false; }
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ accepted: true }));
            complete(true);
        } catch {
            res.writeHead(400).end();
        }
    });
    server.requestTimeout = 10000;
    server.headersTimeout = 10000;
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Invalid receiver address');
    const url = new URL('/login', origin);
    url.searchParams.set('source', 'workbuddy');
    // Fragment is not sent to the website server or in HTTP Referer headers.
    url.hash = new URLSearchParams({ workbuddy_client: installed ? '1' : '0', workbuddy_port: String(address.port), workbuddy_state: state, workbuddy_expires: String(expiresAt) }).toString();
    const close = (): void => {
        finished = true;
        for (const observer of observers) observer.writeHead(410).end();
        observers.clear();
        server.close();
        server.closeIdleConnections();
        setTimeout(() => server.closeAllConnections(), 1000).unref();
    };
    return { url: url.href, close };
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
    let body = '';
    for await (const chunk of req) {
        body += chunk.toString();
        if (Buffer.byteLength(body) > 8192) throw new Error('Body too large');
    }
    return JSON.parse(body);
}
