#!/usr/bin/env node
import { isClientMode, readClientSession, removeClientSession } from "./clientSession";
import { login, cancelLogin } from "./auth";
import { Command, Option } from "commander";
import { store } from "./store";
import { getChildStatus, restartChild, startChild, stopChild } from "./core/start";
import { logError, VERSION } from "./tools";
import { STATELESS_HANDLERS } from "./cli";
import { resolveStartApiKey } from "./startConfig";
import { isShellCompletionRequest, setupShellCompletion, wrapShellScriptOutput } from "./completion";
import { handleAction } from "./handleAction";

const program = new Command();
program.description("CLI and runtime for adspower-browser").version(VERSION);

if (isClientMode()) {
    program.command("login")
        .description("Authorize AdsPower CLI from WorkBuddy in your browser")
        .option('--loginhost <loginhost>', 'Set the authorization site origin (or /login URL)')
        .action(login);

    program.command("logstatus")
        .description("Check the saved client connection")
        .action(async () => {
            const authenticated = !!readClientSession();
            console.log(JSON.stringify({ authenticated, state: authenticated ? 'ready' : 'logged_out' }));
            process.exitCode = authenticated ? 0 : 1;
        });

    program.command("logout")
        .description("Remove the saved WorkBuddy client connection")
        .action(async () => { await cancelLogin(); removeClientSession(); });
} else {
    // 设置API Key
    program.command("start")
        .description("Start the adspower runtime")
        .option("-k, --api-key <apiKey>", "Set the API key for the adspower runtime")
        .addOption(new Option("--base-url <baseUrl>", "Set the base URL for the adspower runtime").hideHelp())
        .addOption(new Option("--node-env <nodeEnv>", "Set the node environment for the adspower runtime").hideHelp())
        .action(async (options) => {
            const resolvedApiKey = resolveStartApiKey(options.apiKey, process.env);
            if (!resolvedApiKey.ok) {
                logError(resolvedApiKey.error);
                process.exit(1);
            }
            store.setStoreValue('apiKey', resolvedApiKey.apiKey);
            if (options.baseUrl) {
                store.setStoreValue('baseUrl', options.baseUrl);
            }
            if (options.nodeEnv) {
                store.setStoreValue('nodeEnv', options.nodeEnv);
            }
            await startChild();
        });

    program.command("stop")
        .description("Stop the adspower runtime")
        .action(async () => {
            await stopChild();
        });

    program.command("restart")
        .description("Restart the adspower runtime")
        .action(async () => {
            await restartChild();
        });

    program.command("status")
        .description("Get the status of the adspower runtime")
        .action(async () => {
            await getChildStatus();
        });
}

for (const cmd of Object.keys(STATELESS_HANDLERS)) {
    const fnc = STATELESS_HANDLERS[cmd].fn;
    program.command(`${cmd}`)
        .description(STATELESS_HANDLERS[cmd].description)
        .option("-k, --api-key <apiKey>", "Set the API key for the adspower runtime")
        .option("-p, --port <port>", "Set the port for the adspower runtime")
        // Commander only accepts one-character short flags in its constructor.
        .addOption(Object.assign(new Option("--rpa-port <port>", "Set the port for the local RPA Plus service"), {
            short: "-rp", flags: "-rp, --rpa-port <port>",
        }))
        .argument("[params]", STATELESS_HANDLERS[cmd].paramsDescription)
        .action(async (params, options, command) => {
            await handleAction(params, options, command, fnc);
        });
}

setupShellCompletion(program);

const shellScriptArg = process.argv[2] === 'complete' ? process.argv[3] : undefined;
const restoreStdout = wrapShellScriptOutput(shellScriptArg);

if (isShellCompletionRequest()) {
    program.parse(process.argv);
    restoreStdout();
} else {
    program.parseAsync(process.argv).catch((error) => {
        console.error(error);
        process.exit(1);
    }).finally(restoreStdout);
}
