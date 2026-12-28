import { LOGIN_LOCK_PORT } from './loginConfig';
import { fork, type ForkOptions } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createConnection } from 'node:net';
interface LoginOptions { loginhost?: string }

export const pendingPath = path.join(os.homedir(), '.adspowerCli', 'workbuddy-login.json');

export async function cancelLogin(): Promise<void> {
    await fs.rm(pendingPath, { force: true });
    // Wait until the receiver releases ownership before deleting saved credentials.
    const deadline = Date.now() + 20000;
    while (await loginWorkerIsRunning()) {
        if (Date.now() >= deadline) throw new Error('Login cancellation timed out; retry ads logout');
        // Also cancel a worker that acquired the lock just before writing its pending file.
        await fs.rm(pendingPath, { force: true });
        await new Promise(resolve => setTimeout(resolve, 100));
    }
}

async function loginWorkerIsRunning(): Promise<boolean> {
    return new Promise(resolve => {
        const socket = createConnection({ host: '127.0.0.1', port: LOGIN_LOCK_PORT });
        const done = (running: boolean): void => { socket.destroy(); resolve(running); };
        socket.once('connect', () => done(true));
        socket.once('error', () => done(false));
        socket.setTimeout(500, () => done(true));
    });
}

export async function login(input: LoginOptions = {}): Promise<void> {
    // Replace a pending authorization without deleting the active connection.
    const site = new URL(input.loginhost || 'https://app.adspower.com');
    if (site.protocol !== 'https:' && !(site.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(site.hostname))) {
        throw new Error('Use an HTTPS authorization site or local development server.');
    }
    if (await fs.stat(pendingPath).then(() => true, () => false)) await cancelLogin();
    const options: ForkOptions & { windowsHide: boolean } = {
        detached: true, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    };
    const child = fork(path.join(__dirname, 'authWorker.js'), [site.origin], options);
    await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => { child.kill(); reject(new Error('Login receiver startup timed out')); }, 8000);
        child.once('error', () => { clearTimeout(timer); reject(new Error('Unable to start login receiver')); });
        child.once('exit', () => { clearTimeout(timer); reject(new Error('Login receiver exited before becoming ready')); });
        child.once('message', (message: { url?: string; error?: string }) => {
            clearTimeout(timer);
            if (!message.url) { child.kill(); reject(new Error(message.error || 'Unable to prepare login')); return; }
            // Detach before exposing the URL: WorkBuddy may immediately kill this parent.
            child.disconnect();
            child.unref();
            console.log(message.url);
            resolve();
        });
    });
}
