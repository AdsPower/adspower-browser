import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ readPidFile: vi.fn(), isRunning: vi.fn(), removePidFile: vi.fn(), logInfo: vi.fn(), logSuccess: vi.fn() }));
vi.mock('../src/tools', () => mocks);
vi.mock('../src/core/check', () => ({}));
vi.mock('../src/handleAction', () => ({}));
vi.mock('../src/cli', () => ({}));
import { getChildStatus } from '../src/core/start';
beforeEach(() => { vi.resetAllMocks(); });
describe('normal runtime status compatibility', () => {
    it.each(['starting', 'doing'])('accepts a live %s runtime without checking a key', async status => {
        mocks.readPidFile.mockReturnValue({ pid: '1', status, apiPort: '12345' });
        mocks.isRunning.mockResolvedValue(true);
        expect(await getChildStatus()).toBe(true);
    });
    it('rejects a dead process and cleans stale state', async () => {
        mocks.readPidFile.mockReturnValue({ pid: '1', status: 'doing', apiPort: '12345' });
        mocks.isRunning.mockResolvedValue(false);
        expect(await getChildStatus()).toBe(false);
        expect(mocks.removePidFile).toHaveBeenCalledOnce();
    });
    it.each([{}, { pid: '1', status: 'stop' }, { pid: '1', status: 'doing' }])('rejects non-running state %j', async state => {
        mocks.readPidFile.mockReturnValue(state);
        mocks.isRunning.mockResolvedValue(true);
        expect(await getChildStatus()).toBe(false);
    });
    it('preserves the regular status command messages', async () => {
        mocks.readPidFile.mockReturnValue({ pid: '1', status: 'starting' });
        mocks.isRunning.mockResolvedValue(true);
        expect(await getChildStatus()).toBe(true);
        expect(mocks.logSuccess).toHaveBeenCalledWith('[i] Adspower program is starting...');
    });
});
