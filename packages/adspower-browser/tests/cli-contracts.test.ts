import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserHandlers } from '@adspower/local-api-core';
import {
    resolveStatelessCommandArgs,
    SINGLE_PROFILE_ID_ARRAY_COMMANDS,
    SINGLE_PROFILE_ID_COMMANDS,
    STATELESS_HANDLERS
} from '../src/cli';

/**
 * CLI contract: shorthand expansion and SINGLE_PROFILE_ID_COMMANDS must use Postman external names
 * (profile_id, profile_no), matching JSON users would send to the Local API.
 */

describe('SINGLE_PROFILE_ID_COMMANDS targets profile_id for string-token shorthand', () => {
    it('documents shorthand-only commands separately from JSON-only commands', () => {
        expect(SINGLE_PROFILE_ID_COMMANDS).toEqual({
            'open-browser': 'profile_id',
            'close-browser': 'profile_id',
            'get-profile-cookies': 'profile_id',
            'get-browser-active': 'profile_id',
        });

        expect(SINGLE_PROFILE_ID_ARRAY_COMMANDS).toEqual(['get-profile-ua', 'new-fingerprint']);
    });

    it('maps each command to the Postman query/body key profile_id', () => {
        for (const [cmd, key] of Object.entries(SINGLE_PROFILE_ID_COMMANDS)) {
            expect(key, `command ${cmd} must use Postman key profile_id`).toBe('profile_id');
        }
    });
});

describe('CLI shorthand resolution uses Postman parameter names', () => {
    it('uses profile_id for non-numeric single token', () => {
        const result = resolveStatelessCommandArgs('open-browser', 'abc123');
        expect(result.ok).toBe(true);
        expect(result.ok && result.args, 'string shorthand should resolve to profile_id').toEqual({
            profile_id: 'abc123'
        });
    });

    it('uses profile_no string for numeric single token', () => {
        const result = resolveStatelessCommandArgs('open-browser', '123');
        expect(result.ok).toBe(true);
        expect(result.ok && result.args, 'numeric shorthand should resolve to profile_no string').toEqual({
            profile_no: '123'
        });
    });

    it('preserves numeric shorthand text when mapping to profile_no', () => {
        const result = resolveStatelessCommandArgs('open-browser', '00123');
        expect(result.ok).toBe(true);
        expect(result.ok && result.args, 'numeric shorthand should preserve the original profile_no text').toEqual({
            profile_no: '00123'
        });
    });

    it('array shorthand uses profile_id list for profile list commands', () => {
        const result = resolveStatelessCommandArgs('get-profile-ua', 'abc123');
        expect(result.ok).toBe(true);
        expect(result.ok && result.args, 'array shorthand should resolve to profile_id[]').toEqual({
            profile_id: ['abc123']
        });
    });

    it('array shorthand uses profile_no list for numeric token', () => {
        const result = resolveStatelessCommandArgs('get-profile-ua', '123');
        expect(result.ok).toBe(true);
        expect(result.ok && result.args, 'numeric array shorthand should resolve to profile_no[]').toEqual({
            profile_no: ['123']
        });
    });

    it('array shorthand preserves numeric text when mapping to profile_no list', () => {
        const result = resolveStatelessCommandArgs('new-fingerprint', '00123');
        expect(result.ok).toBe(true);
        expect(result.ok && result.args, 'numeric array shorthand should preserve profile_no text').toEqual({
            profile_no: ['00123']
        });
    });
});

describe('Local API commands remain registered for CLI', () => {
    afterEach(() => { vi.restoreAllMocks(); });

    it.each([
        ['open-browser', 'openBrowser'],
        ['get-browser-active', 'getBrowserActive'],
        ['close-browser', 'closeBrowser'],
    ] as const)('%s documents and forwards cloud mode', async (name, method) => {
        const handler = vi.spyOn(browserHandlers, method).mockResolvedValue('ok');
        const args = { profile_id: 'abc123', open_mode: 'cloud' };
        expect(STATELESS_HANDLERS[name].paramsDescription).toContain('"open_mode":"cloud"');
        expect(resolveStatelessCommandArgs(name, JSON.stringify(args))).toEqual({ ok: true, args });
        expect(resolveStatelessCommandArgs(name, '{"profile_no":1974}')).toEqual({ ok: true, args: { profile_no: 1974 } });
        await STATELESS_HANDLERS[name].fn(args);
        expect(handler).toHaveBeenCalledWith(args);
        await STATELESS_HANDLERS[name].fn({ profile_no: '00123' });
        expect(handler).toHaveBeenLastCalledWith({ profile_no: '00123' });
        expect(() => STATELESS_HANDLERS[name].fn({ ...args, open_mode: 'remote' })).toThrow(/open_mode/);
        for (const key of ['openMode', 'open-mode', 'mode', 'open_mode ']) {
            expect(() => STATELESS_HANDLERS[name].fn({ profile_id: 'abc123', [key]: 'cloud' })).toThrow(key);
        }
        expect(() => STATELESS_HANDLERS[name].fn({ profile_id: 'abc123', session_id: 's1' })).toThrow(/session_id/);
        expect(() => STATELESS_HANDLERS[name].fn({ profile_id: 'abc123', runtime_id: 's1' })).toThrow(/runtime_id/);
        expect(() => STATELESS_HANDLERS[name].fn({ profile_id: 'abc123,def456' })).toThrow();
        expect(() => STATELESS_HANDLERS[name].fn({ profile_id: 'abc123', type: 'cloud' })).toThrow(/type/);
        expect(handler).toHaveBeenCalledTimes(2);
    });

    it.each(['close-all-profiles', 'get-opened-browser', 'get-cloud-active', 'delete-browser'])(
        'rejects open_mode before dispatching %s', name => {
            expect(resolveStatelessCommandArgs(name, '{"open_mode":"cloud"}')).toMatchObject({
                ok: false, error: expect.stringContaining('open_mode')
            });
        }
    );

    it('preserves the default local list request and accepts local, cloud or all', async () => {
        const list = vi.spyOn(browserHandlers, 'getOpenedBrowser').mockResolvedValue('{"list":[]}');
        const command = STATELESS_HANDLERS['get-opened-browser'];
        for (const args of [{}, { type: 'local' }, { type: 'cloud' }, { type: 'all' }]) {
            await command.fn(args);
            expect(list).toHaveBeenLastCalledWith(args);
        }
        expect(() => command.fn({ type: 'remote' })).toThrow(/type/);
        expect(() => command.fn({ open_mode: 'cloud' })).toThrow(/open_mode/);
        expect(list).toHaveBeenCalledTimes(4);
    });

    it.each([
        { profile_id: 'abc123', headless: '0', launch_args: ['--start-maximized'] },
        { profile_id: 'abc123', headless: '2', extra: true },
        { profile_no: 1974, headless: '2', device_scale: 1.5 },
        { profile_no: 1974, open_mode: 'local', headless: 1 },
    ])('preserves local CLI launch values %j', async args => {
        const open = vi.spyOn(browserHandlers, 'openBrowser').mockResolvedValue('ok');
        expect(resolveStatelessCommandArgs('open-browser', JSON.stringify(args))).toEqual({ ok: true, args });
        await STATELESS_HANDLERS['open-browser'].fn(args);
        expect(open).toHaveBeenCalledWith(args);
    });

    it('open-browser CLI description includes Chinese intent from metadata (打开 or 环境)', () => {
        const desc = STATELESS_HANDLERS['open-browser'].description;
        expect(desc).toMatch(/打开|环境/);
    });

    it('includes handlers that the contract matrix tracks', () => {
        expect(STATELESS_HANDLERS['open-browser']).toBeDefined();
        expect(STATELESS_HANDLERS['update-proxy']).toBeDefined();
        expect(STATELESS_HANDLERS['get-proxy-list']).toBeDefined();
        expect(STATELESS_HANDLERS['get-dynamic-proxy-traffic'].paramsDescription).toContain('start_date');
        expect(resolveStatelessCommandArgs('get-dynamic-proxy-traffic', undefined)).toEqual({ ok: true, args: {} });
        expect(STATELESS_HANDLERS['delete-proxy']).toBeDefined();
        expect(STATELESS_HANDLERS['create-group']).toBeDefined();
        expect(STATELESS_HANDLERS['get-group-list']).toBeDefined();
        expect(STATELESS_HANDLERS['create-member']).toBeDefined();
        expect(STATELESS_HANDLERS['update-member']).toBeDefined();
        expect(STATELESS_HANDLERS['reset-member-password']).toBeDefined();
        expect(STATELESS_HANDLERS['delete-member']).toBeDefined();
        expect(STATELESS_HANDLERS['get-member-list']).toBeDefined();
        expect(STATELESS_HANDLERS['get-member-group-list']).toBeDefined();
    });

    it('array shorthand command list is stable', () => {
        expect([...SINGLE_PROFILE_ID_ARRAY_COMMANDS].sort()).toEqual([...['get-profile-ua', 'new-fingerprint']].sort());
    });
});
