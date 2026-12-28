import { describe, expect, it, vi } from 'vitest';
import { hasAdsPowerProtocol } from '../src/clientProtocol';

const run = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', () => ({ execFileSync: run }));
vi.mock('node:fs', () => ({ existsSync: (file: string) => !file.includes('Missing'),
    readFileSync: (file: string) => file.includes('stale') ? 'Exec=/Missing/AdsPower' : 'Exec="/opt/AdsPower Global/adspower" %u' }));

describe('AdsPower protocol detection', () => {
    it.each([
        ['darwin', '/Applications/AdsPower Global.app', true],
        ['darwin', '/Volumes/AdsPower Global 8.12/AdsPower Global.app', false],
        ['darwin', '/Applications/Other.app', false],
        ['win32', 'REG_SZ    "C:\\Apps\\AdsPower Global.exe" "%1"', true],
        ['win32', 'REG_SZ    "C:\\Missing\\AdsPower.exe" "%1"', false],
        ['linux', 'adspower-global.desktop', true],
        ['linux', 'adspower-stale.desktop', false],
        ['linux', '', false],
    ] as const)('%s %s', (platform, output, expected) => {
        run.mockReturnValueOnce(output);
        expect(hasAdsPowerProtocol(platform)).toBe(expected);
    });
    it('falls back to web when the query fails', () => {
        run.mockImplementationOnce(() => { throw new Error('timeout'); });
        expect(hasAdsPowerProtocol('darwin')).toBe(false);
    });
});
