import { afterEach, expect, it, vi } from 'vitest';
import { browserHandlers } from '@adspower/local-api-core';
import { STATELESS_HANDLERS } from '../src/cli';
import { handleAction } from '../src/handleAction';
import { hasRunning, promptYesNo } from '../src/tools';

vi.mock('../src/core/start', () => ({}));
vi.mock('../src/clientSession', () => ({ isClientMode: () => false }));
vi.mock('../src/tools', () => ({
    hasRunning: vi.fn(async () => true),
    getApiKeyAndPort: () => ({}),
    createLoading: () => ({ stop: vi.fn() }),
    logError: vi.fn(), logSuccess: vi.fn(), logInfo: vi.fn(),
    promptYesNo: vi.fn(async () => 'y'),
}));

const originalExitCode = process.exitCode;
const close = { name: () => 'close-browser' };

afterEach(() => {
    process.exitCode = originalExitCode;
    vi.restoreAllMocks();
    vi.clearAllMocks();
});

it.each([
    ['abc123', originalExitCode],
    ['{"profile_id":"abc123","open_mode":"cloud"}', 1],
] as const)('preserves the local exit code and signals cloud failure without a runtime for %s', async (args, expected) => {
    vi.mocked(hasRunning).mockResolvedValueOnce(false);
    const handler = vi.fn();
    await handleAction(args, {}, close, handler);
    expect(handler).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(expected);
});

it('rejects unsupported modes before dispatching a local close-all', async () => {
    const handler = vi.fn();
    await handleAction('{"open_mode":"cloud"}', {}, { name: () => 'close-all-profiles' }, handler);
    expect(handler).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
});

it('never prompts to download a local kernel after a cloud launch failure', async () => {
    const handler = vi.fn().mockRejectedValue(new Error('SunBrowser 141 is not ready,please to download!'));
    await handleAction('{"profile_id":"abc123","open_mode":"cloud"}', {}, { name: () => 'open-browser' }, handler);
    expect(promptYesNo).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
});

it('never prompts to close local profiles on a cloud error', async () => {
    const handler = vi.fn().mockRejectedValue(new Error('Profile does not exist'));
    await handleAction('{"profile_id":"abc123","open_mode":"cloud"}', {}, close, handler);
    expect(promptYesNo).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
});

it.each([
    ['{}', originalExitCode],
    ['{"type":"local"}', originalExitCode],
    ['{"type":"cloud"}', 1],
    ['{"type":"all"}', 1],
] as const)('sets the exit code only for list failures involving cloud sessions for %s', async (args, expected) => {
    const handler = vi.fn().mockRejectedValue(new Error('List unavailable'));
    await handleAction(args, {}, { name: () => 'get-opened-browser' }, handler);
    expect(process.exitCode).toBe(expected);
});

it('still lets a local user confirm closing the only opened profile', async () => {
    const list = vi.spyOn(STATELESS_HANDLERS['get-opened-browser'], 'fn').mockResolvedValue('{"list":[{"user_id":"abc123"}]}');
    const stop = vi.spyOn(browserHandlers, 'closeBrowser').mockResolvedValue('{}');
    await handleAction('missing', {}, close, vi.fn().mockRejectedValue(new Error('Profile does not exist')));
    expect(promptYesNo).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenCalledWith({});
    expect(stop).toHaveBeenCalledWith({ profile_id: ['abc123'] });
});
