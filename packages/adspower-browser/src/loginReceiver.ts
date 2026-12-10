import { isClientSession, type ClientSession } from './clientSession';
import { createServer, type IncomingMessage } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';

export async function createLoginReceiver(origin: string, onKey: (session: ClientSession) => Promise<void>, onAccepted?: () => void): Promise<{ url: string; close: () => void }> {
    const allowedOrigins = new Set([origin, 'https://app.adspower.com', 'https://app.adspower.net']);
    const state = randomBytes(32).toString('base64url');
    let consumed = false;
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
                || !timingSafeEqual(Buffer.from(body.state), Buffer.from(state)) || consumed) {
                res.writeHead(403).end(); return;
            }
            if (!isClientSession(body)) {
                res.writeHead(400).end(); return;
            }
            consumed = true;
            await onKey(body);
            if (onAccepted) res.once('finish', onAccepted);
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ accepted: true }));
        } catch {
            res.writeHead(400).end();
        }
    });
    server.requestTimeout = 10000;
    server.headersTimeout = 10000;
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Invalid receiver address');
    const url = new URL('/auth-cli.html', origin);
    url.searchParams.set('source', 'workbuddy');
    // Fragment is not sent to the website server or in HTTP Referer headers.
    url.hash = new URLSearchParams({ workbuddy_port: String(address.port), workbuddy_state: state, workbuddy_expires: String(Date.now() + 300000) }).toString();
    return { url: url.href, close: () => { server.close(); server.closeAllConnections(); } };
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
    let body = '';
    for await (const chunk of req) {
        body += chunk.toString();
        if (Buffer.byteLength(body) > 8192) throw new Error('Body too large');
    }
    return JSON.parse(body);
}
