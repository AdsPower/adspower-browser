import { saveRuntimeKey, readRuntimeKey } from '../runtimeCredentials';
import { credentialVault } from '../credentialVault';
import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ChildProcess, fork } from 'node:child_process';
import { store } from '../store';
import { browsersKill, ensureBrowserPath, initSqlite3, isRunning, logError, logInfo, logSuccess, logWarning, promptYesNo, readPidFile, removePidFile, sleepTime, toTerminalLink, writePidFile } from '../tools';
import { checkUpdates, updateNpmPackage } from './check';
import { handleAction } from '../handleAction';
import { STATELESS_HANDLERS } from '../cli';

type ForkOptionsWithWindowsHide = Parameters<typeof fork>[2] & {
    windowsHide?: boolean;
};

/** Windows 下通过 --require 注入 preload，按进程类型隐藏 cmd 窗口 */
const getRuntimeExecArgv = (): string[] => {
    if (process.platform !== 'win32') {
        return [];
    }
    const preload = path.join(__dirname, 'core/winHideChildProcess.js');
    if (!fs.existsSync(preload)) {
        return [];
    }
    return ['--require', preload];
};

const getEnv = (): Record<string, string | boolean | undefined> => {
    const env: Record<string, string | boolean | undefined> = {
        ...process.env, // 系统的环境变量信息
        AUTH: randomBytes(32).toString('hex'),
        API_KEY: store.getStoreValue('apiKey'),
        IS_CLOUD_BROWSER: true,                         // 云浏览器场景预留标识
    };
    if (store.getStoreValue('baseUrl')) {
        env.BASE_URL = store.getStoreValue('baseUrl');
    }
    if (store.getStoreValue('nodeEnv')) {
        env.NODE_ENV = store.getStoreValue('nodeEnv');
    }
    return env;
};
export const startChild = async (type?: string) => {
    let timer: NodeJS.Timeout | undefined;
    let child: ChildProcess | null = null;
    initSqlite3();
    const processInstance = readPidFile();
    const credentialAccount = saveRuntimeKey(store.getStoreValue('apiKey'));
    const persist = () => writePidFile({ ...store.getAllStoreValue(), credentialAccount });
    try {
        if (processInstance.pid) {
            const isRun = await isRunning(processInstance.pid);
            if (isRun) {
                process.kill(Number(processInstance.pid), 'SIGKILL');
                await sleepTime(1000);
            }
            removePidFile(processInstance.credentialAccount);
        }
        const env = Object.fromEntries(
            Object.entries(getEnv()).map(([key, value]) => [key, value == null ? value : String(value)])
        ) as NodeJS.ProcessEnv;
        return await new Promise<void>((resolve, reject) => {
            const mainJs = path.join(__dirname, '../cwd/lib', 'main.min.js');
            const forkOptions: ForkOptionsWithWindowsHide = {
                env,
                detached: true,
                windowsHide: true, // 隐藏子进程的控制台窗口
                stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
                execArgv: getRuntimeExecArgv(),
            };
            child = fork(mainJs, [], forkOptions);
            ensureBrowserPath();
            store.setStoreValue('status', 'starting');
            logSuccess(`[i] Adspower program is starting...`);
            store.setStoreValue('pid', child?.pid?.toString() || '');
            let isAppPortOk = false;
            persist();
            child.on('message', async (msg) => {
                const text = String(msg);
                if (text.indexOf('SERVER_PORT_$$_') === 0 && !isAppPortOk) {
                    const port = text.replace('SERVER_PORT_$$_', '').trim();
                    store.setStoreValue('appPort', port);
                    isAppPortOk = true;
                }
                if (text.indexOf('START_API_SERVER_SUCCESS_$$_') === 0) {
                    const port = text.replace('START_API_SERVER_SUCCESS_$$_', '').trim();
                    store.setStoreValue('apiPort', port);
                    persist();
                    if (child) {
                        child.disconnect();
                        child.unref();
                    }
                    // 检查是否需要更新JS和npm包，如果检查到需要更新，就使用promptYesNo询问用户是否需要更新
                    const updates = await checkUpdates(store.getStoreValue('apiKey'), store.getStoreValue('baseUrl'));
                    if (updates.js || updates.npm) {
                        const answer = await promptYesNo(`[?] A new update is available. Update now?`);
                        if (answer === 'y') {
                            if (updates.npm) {
                                try {
                                    logInfo(`[i] Updating adspower-browser npm package${updates.npmLatestVersion ? ` to ${updates.npmLatestVersion}` : ''}...`);
                                    await updateNpmPackage();
                                    logSuccess(`[i] adspower-browser npm package updated. Please use the next command execution for the new CLI version.`);
                                    if (!updates.js) {
                                        // 因为更新JS就会自动重启，所以如果不需要更新JS，就重启一下程序
                                        await restartChild();
                                    }
                                } catch (error) {
                                    logWarning(`[!] Failed to update adspower-browser npm package: ${error instanceof Error ? error.message : JSON.stringify(error)}`);
                                }
                            }
                            if (updates.js) {
                                await handleAction(
                                    JSON.stringify({"version_type":"beta"}), 
                                    {}, 
                                    {name: () => 'update-patch'}, 
                                    STATELESS_HANDLERS['update-patch'].fn
                                );
                            }
                            return;
                        }
                    }
                    const localUrl = `http://local.adspower.net:${port}`;
                    logSuccess(`Server running at:`);
                    logSuccess(` - local: ${toTerminalLink(localUrl)}`);
                }
                if (text.includes('CACHE_FOLDER_$$_')) {
                    const cacheFolder = text.replace('CACHE_FOLDER_$$_', '').trim();
                    logSuccess(`[i] Cache folder: ${cacheFolder}`);
                }
                if (text.indexOf('START_API_SERVER_FAIL_$$_') === 0) {
                    const serverMsg = text.replace('START_API_SERVER_FAIL_$$_', '').split('_').filter(Boolean);
                    if (serverMsg[0]) {
                        logError(`ERROR - ${serverMsg[0]}`);
                    }
                    if (serverMsg[1]) {
                        logError(`ERROR - ${serverMsg[1]}`);
                    }
                    removePidFile(credentialAccount);
                    process.exit(1);
                }
                if (text === 'start') {
                    clearTimeout(timer);
                    resolve();
                    store.setStoreValue('status', 'doing');
                    persist();
                }
                if (text === 'restart') {
                    child && child.kill('SIGKILL');
                }
                if (text.indexOf('INTRANET_$$_') > -1) {
                    const arr = text.split('_$$_');
                    if (arr && arr[1]) {
                        store.setStoreValue('intranet', arr[1]);
                    }
                }
                if (text === 'browser-kill') {
                    // 强制kill掉浏览器进程
                    await browsersKill();
                }
                if (text.indexOf('RPA_PROCESS_PID_') > -1) {
                    const rpaPid = text.replace('RPA_PROCESS_PID_', '');
                    store.setStoreValue('rpaPid', rpaPid);
                }
                if (text.indexOf('RPA_PLUS_PROCESS_PID_') > -1) {
                    const rpaPlusPid = text.replace('RPA_PLUS_PROCESS_PID_', '');
                    store.setStoreValue('rpaPlusPid', rpaPlusPid);
                }
                if (text.indexOf('AI_PROCESS_PID_') > -1) {
                    const aiPid = text.replace('AI_PROCESS_PID_', '');
                    store.setStoreValue('aiPid', aiPid);
                }
            });
            child.on('error', (err) => {
                logError(`[!] Node启动失败: ${err.message}`);
                store.setStoreValue('status', 'stop');
                store.clear();
                removePidFile(credentialAccount);
                process.exit(1);
            });
            child.on('exit', async (code, signal) => {
                await browsersKill();
                store.clear();
                removePidFile(credentialAccount);
            });
            // 启动超时
            timer = setTimeout(() => {
                child && child.kill('SIGKILL');
                child = null;
                store.setStoreValue('status', 'stop');
                logError('[!] Start Timeout');
                reject('Start Timeout');
            }, 30 * 1000);
        });
    } catch (error) {
        clearTimeout(timer);
        store.clear();
        credentialVault.remove(credentialAccount);
        removePidFile(credentialAccount, false);
        throw error;
    }
};

export const stopChild = async () => {
    const processInstance = readPidFile();
    if (processInstance.pid) {
        const isRun = await isRunning(processInstance.pid);
        if (!isRun) {
            removePidFile(processInstance.credentialAccount);
            logInfo('[i] No running adspower program');
            return;
        }
        try {
            process.kill(Number(processInstance.pid), 'SIGKILL');
        } catch (error) {
            try {
                await sleepTime(2000);
                process.kill(Number(processInstance.pid), 'SIGKILL');
            } catch (error) {
                logError(`[!] Stop child fail: ${error instanceof Error ? error.message : JSON.stringify(error)}`);
                process.exitCode = 1;
                if (isRun) {
                    logWarning(`[!] Please manually close the browser process: ${processInstance.pid}`);
                }
                return;
            }
        }
        removePidFile(processInstance.credentialAccount);
        logSuccess('[i] Adspower program is stopped');
    } else {
        removePidFile();
        logInfo('[i] No running adspower program');
    }
}

export const restartChild = async () => {
    const processInstance = readPidFile();
    if (processInstance.pid) {
        const apiKey = readRuntimeKey(processInstance.credentialAccount);
        const baseUrl = processInstance.baseUrl;
        const nodeEnv = processInstance.nodeEnv;
        await stopChild();
        if (process.exitCode) return;
        await sleepTime(1000);
        store.setStoreValue('apiKey', apiKey);
        store.setStoreValue('baseUrl', baseUrl);
        store.setStoreValue('nodeEnv', nodeEnv);
        await startChild().then(() => {
            logSuccess('[i] Adspower program is restarted');
        }).catch((error) => {
            logError(`[!] Restart failed: ${error.message}`);
        });
    } else {
        logInfo('[i] No running adspower program');
    }
}

export const getChildStatus = async () => {
    const processInstance = readPidFile();
    if (processInstance.pid) {
        const isRun = await isRunning(processInstance.pid);
        if (!isRun) {
            removePidFile();
            logInfo('[i] Adspower program is not running');
            return false;
        }
        const status = processInstance.status;
        if (status === 'starting') {
            logSuccess('[i] Adspower program is starting...');
            return true;
        } else if (status === 'doing' && processInstance.apiPort) {
            logSuccess('[i] Adspower program is running at:');
            logSuccess(` - http://local.adspower.net:${ processInstance.apiPort }`);
            return true;
        } else if (status === 'stop') {
            logInfo('[i] Adspower program is stopped');
        } else {
            logInfo('[i] Adspower program is not started');
        }
    } else {
        logInfo('[i] Adspower program is not running');
    }
    return false;
}
