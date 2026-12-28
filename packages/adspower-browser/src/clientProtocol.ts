import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function hasLinuxHandler(name: string): boolean {
    if (!/^[a-z0-9._-]*adspower[a-z0-9._-]*\.desktop$/i.test(name)) return false;
    const roots = [process.env.XDG_DATA_HOME || join(homedir(), '.local/share'),
        ...(process.env.XDG_DATA_DIRS || '/usr/local/share:/usr/share').split(':')];
    for (const root of roots) {
        if (!root.startsWith('/')) continue;
        const file = join(root, 'applications', name);
        if (!existsSync(file)) continue;
        const entry = readFileSync(file, 'utf8').split(/^\[Desktop Action /m)[0];
        if (/^Hidden=true\s*$/mi.test(entry)) return false;
        const match = /^Exec=(?:"([^"]+)"|(\S+))/m.exec(entry);
        const executable = match?.[1] || match?.[2];
        if (!executable) return false;
        if (executable.startsWith('/')) return existsSync(executable);
        return (process.env.PATH || '').split(':').some(dir => dir.startsWith('/') && existsSync(join(dir, executable)));
    }
    return false;
}

// Query the handler without launching it. Missing desktop utilities must not block Web login.
export function hasAdsPowerProtocol(platform = process.platform): boolean {
    const run = (command: string, args: string[]) => execFileSync(command, args, {
        encoding: 'utf8', timeout: 2000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    try {
        if (platform === 'darwin') {
            const app = run('/usr/bin/osascript', ['-l', 'JavaScript', '-e',
                'ObjC.import("AppKit"); const app = $.NSWorkspace.sharedWorkspace.URLForApplicationToOpenURL($.NSURL.URLWithString("adspowerglobal://auth")); app.isNil() ? "" : ObjC.unwrap(app.path)']);
            return !app.startsWith('/Volumes/') && !app.includes('/.Trash/') && /adspower[^/]*\.app$/i.test(app) && existsSync(app);
        }
        if (platform === 'win32') {
            const handler = run('reg.exe', ['query', 'HKCR\\adsPowerGlobal\\shell\\open\\command', '/ve']);
            const exe = handler.match(/REG_(?:EXPAND_)?SZ\s+"?([^"]+?\.exe)"?(?:\s|$)/i)?.[1];
            return !!exe && /adspower/i.test(exe) && existsSync(exe);
        }
        if (platform === 'linux') {
            return hasLinuxHandler(run('xdg-mime', ['query', 'default', 'x-scheme-handler/adspowerglobal']));
        }
    } catch { return false; }
    return false;
}
