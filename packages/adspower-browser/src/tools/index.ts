import { credentialVault } from '../credentialVault';
import { readRuntimeKey } from '../runtimeCredentials';
import * as readline from 'node:readline/promises';
import { getPidFileDir } from "./paths";
import { isClientMode, readClientSession, hasClientSession } from "../clientSession";
import * as path from "node:path";
import * as fs from "node:fs";
import * as crypto from "node:crypto";
import * as util from "node:util";
import { exec } from "node:child_process";
import { red, green, yellow } from 'colors';
import { ensureDirSync, readJsonSync, outputJsonSync, removeSync, copySync } from "fs-extra2";

export const VERSION = readJsonSync(path.join(__dirname, "../package.json")).version as string;
const VERSION_FILE = "1.0.0";

export const toTerminalLink = (url: string, label?: string) => {
    const text = label || url;
    // OSC 8 hyperlink sequence; unsupported terminals will show plain text.
    return `\u001B]8;;${url}\u0007${text}\u001B]8;;\u0007`;
};

export const logError = (message: string) => {
    console.error(red(message));
}

export const logSuccess = (message: string) => {
    console.log(green(message));
}

export const logWarning = (message: string) => {
    console.log(yellow(message));
}

export const logInfo = (message: string) => {
    console.log(message);
}
export const sleepTime = (time: number) =>
    new Promise<void>((resolve) => {
        setTimeout(() => {
            resolve();
        }, time);
    });

export const browsersKill = async () => {
    await taskKillBrowser();
    await taskKillFlowser();
};

const taskKillBrowser = () =>
    new Promise<void>((resolve) => {
        const cmd = ["linux", "darwin"].includes(process.platform) ? 'pkill -u `whoami` -f "SunBrowser"' : "taskkill -PID SunBrowser.exe";
        exec(cmd, { windowsHide: true }, (err) => {
            if (err) {
                // logError(`[!] Kill SunBrowser进程失败: ${err.message}`);
            }
            resolve();
        });
    });
const taskKillFlowser = () =>
    new Promise<void>((resolve) => {
        const cmd = ["linux", "darwin"].includes(process.platform) ? 'pkill -u `whoami` -f "FlowerBrowser"' : "taskkill -PID FlowerBrowser.exe";
        exec(cmd, { windowsHide: true }, (err) => {
            if (err) {
                // logError(`[!] Kill FlowerBrowser进程失败: ${err.message}`);
            }
            resolve();
        });
    });

const pidFileName = () => {
    const md5 = crypto.createHash("md5").update(VERSION_FILE).digest("hex");
    return md5;
};

export const writePidFile = (config: any) => {
    const filePath = path.join(getPidFileDir(), pidFileName());
    const { apiKey: _discard, ...metadata } = config;
    outputJsonSync(filePath, metadata, { mode: 0o600 });
    if (process.platform !== 'win32') fs.chmodSync(filePath, 0o600);
};

export const readPidFile = () => {
    const filePath = path.join(getPidFileDir(false), pidFileName());
    if (fs.existsSync(filePath)) {
        const metadata = readJsonSync(filePath);
        // Strip legacy plaintext without ever using it as a credential.
        if (Object.hasOwn(metadata, 'apiKey')) {
            delete metadata.apiKey;
            writePidFile(metadata);
        }
        return metadata;
    }
    return {};
};

export const removePidFile = (expectedAccount?: string, deleteCredential = true) => {
    const { credentialAccount } = readPidFile();
    if (expectedAccount && expectedAccount !== credentialAccount) return;
    if (deleteCredential && credentialAccount) credentialVault.remove(credentialAccount);
    const filePath = path.join(getPidFileDir(), pidFileName());
    if (fs.existsSync(filePath)) {
        removeSync(filePath);
    }
}

export const isRunning = (pid: string) => {
    return new Promise<boolean>((resolve) => {
        if (pid) {
            exec(util.format(process.platform === 'win32' ? 
                'tasklist /fi "PID eq %s" | findstr /i "node.exe"'
                : 'ps -f -p %s | grep "node"', pid), 
                { windowsHide: true },
                function (err, stdout, stderr) {
                    resolve(!err && !!stdout.toString().trim());
                });
        } else {
            resolve(false);
        }
    });
}

export const ensureBrowserPath = () => {
    const dir = path.join(__dirname, '../cwd/source', '.browser');
    if (!fs.existsSync(dir)) {
        ensureDirSync(dir);
    }
}

export const getApiKeyAndPort = (options: any) => {
    if (isClientMode()) {
        const session = readClientSession();
        if (!session) throw new Error('No saved client connection. Run ads login first.');
        return { apiKey: session.apiKey, port: String(session.apiPort), rpaPort: String(session.rpaPort) };
    }
    const apiKey = options.apiKey;
    const port = options.port;
    if (port) {
        return {
            apiKey: apiKey || '',
            port, rpaPort: options.rpaPort
        };
    }
    const result = {
        apiKey: apiKey,
        port: port,
        rpaPort: options.rpaPort,
    };
    const processInstance = readPidFile();
    if (!apiKey) {
        if (processInstance.pid) {
            result.apiKey = readRuntimeKey(processInstance.credentialAccount);
        } else if (process.env.ADS_API_KEY) {
            result.apiKey = process.env.ADS_API_KEY;
        }
    }
    if (!port && processInstance.apiPort) {
        result.port = processInstance.apiPort;
    }
    return result;
}

export const hasRunning = async (options: any) => {
    if (isClientMode()) return hasClientSession();
    const { port } = options;
    if (port) {
        return true;
    }
    const processInstance = readPidFile();
    if (processInstance.pid) {
        return await isRunning(processInstance.pid);
    }
    return false;
}

const loadingFramesList = {
    default: ['|', '/', '-', '\\'],
    frames: ['▖', '▗', '▘', '▙', '▚', '▛', '▜', '▝', '▞', '▟'],
    dotFrames: ['⡀', '⡄', '⡆', '⡇', '⡏', '⡟', '⡿', '⣿', '⣷', '⣶', '⣦', '⣤', '⣠', '⢀'],
};
export const createLoading = (text: string) => {
    if (!process.stdout.isTTY) {
        return {
            stop() {
                //
            }
        };
    }

    let index = 0;
    const frames = loadingFramesList.default;
    process.stdout.write(`${frames[index]} ${text}`);
    const timer = setInterval(() => {
        index = (index + 1) % frames.length;
        process.stdout.write(`\r${frames[index]} ${text}`);
    }, 120);

    return {
        stop() {
            clearInterval(timer);
            process.stdout.write(`\r${' '.repeat(text.length + 2)}\r`);
        }
    };
};

export const initSqlite3 = () => {
    const sqliteFile = path.join(__dirname, '../cwd/lib', 'node_sqlite3.node');
    if (fs.existsSync(sqliteFile)) {
        return;
    }
    const isMac = process.platform === 'darwin';
    const isLinux = process.platform === 'linux';
    const is32 = process.arch === 'ia32';
    const isArm = process.arch === 'arm64';
    const isX64 = process.arch === 'x64';
    const macFolder = isArm ? 'arm64' : 'mac';
    const winFolder = is32 ? 'ia32' : 'x64';
    const linuxFolder = isLinux && isX64 && 'linux';
    const sqliteFolder = isMac ? macFolder : (isLinux ? linuxFolder : winFolder);
    const dir = path.join(__dirname, `../sqlite/${sqliteFolder}`);
    if (!fs.existsSync(dir)) {
        throw new Error(`SQLite folder not found: ${dir}`);
    } else {
        const sqliteFile = path.join(dir, 'node_sqlite3.node');
        const cwdPath = path.join(__dirname, '../cwd/lib');
        // 将sqliteFile复制到cwdPath
        copySync(sqliteFile, path.join(cwdPath, 'node_sqlite3.node'));
        logSuccess(`[i] SQLite file initialized successfully!`);
    }
}

export async function promptYesNo(question: string): Promise<'y' | 'n' | null> {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
        logWarning('[!] Interactive prompt is unavailable in non-interactive mode.');
        return null;
    }

    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    try {
        while (true) {
            const answer = (await rl.question(`${question} [y/N]: `)).trim().toLowerCase();
            if (answer === 'y' || answer === 'yes') {
                return 'y';
            }
            if (answer === 'n' || answer === 'no' || answer === '') {
                return 'n';
            }
            logWarning('[!] Please enter y or n.');
        }
    } finally {
        rl.close();
    }
}