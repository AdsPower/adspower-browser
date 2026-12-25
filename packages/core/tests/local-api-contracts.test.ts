import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { z } from 'zod';
import * as apiModule from '../src/constants/api.js';
import { API_ENDPOINTS } from '../src/constants/api.js';
import { LOCAL_API_CONTRACTS } from '../src/constants/localApiContracts.js';
import { browserHandlers } from '../src/handlers/browser.js';
import { groupHandlers } from '../src/handlers/group.js';
import { memberHandlers } from '../src/handlers/member.js';
import { proxyHandlers } from '../src/handlers/proxy.js';
import type { GetBrowserActiveParams } from '../src/types/browser.js';
import type { CreateGroupParams, GetGroupListParams, UpdateGroupParams } from '../src/types/group.js';
import type {
    CreateMemberParams,
    DeleteMemberParams,
    GetMemberGroupListParams,
    GetMemberListParams,
    ResetMemberPasswordParams,
    UpdateMemberParams
} from '../src/types/member.js';
import { buildQueryParamsFor, buildRequestBodyFor } from '../src/utils/requestBuilder.js';
import { schemas } from '../src/types/schemas.js';

/**
 * Browser-profile external / wire contract: parameter names use AdsPower Postman spellings.
 * These tests intentionally stay within Task 4 scope.
 */

function mustParse<T extends z.ZodTypeAny>(schema: T, payload: unknown, message: string): void {
    const result = schema.safeParse(payload);
    expect(result.success, message + (result.success ? '' : `: ${JSON.stringify(result.error.flatten())}`)).toBe(
        true
    );
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('random_fingerprint profile parameter', () => {
    const cases = [
        { command: 'create-browser', schema: schemas.createBrowserSchema, required: { group_id: '0' } },
        { command: 'update-browser', schema: schemas.updateBrowserSchema, required: { profile_id: 'abc' } },
    ] as const;

    for (const { command, schema, required } of cases) {
        it.each(['0', '1'])(`${command}: sends random_fingerprint=%s at the top level`, (value) => {
            const parsed = schema.parse({ ...required, random_fingerprint: value });
            const body = buildRequestBodyFor(command, parsed);
            expect(body.random_fingerprint).toBe(value);
            expect(body.fingerprint_config ?? {}).not.toHaveProperty('random_fingerprint');
        });

        it(`${command}: leaves omitted random_fingerprint out of the request`, () => {
            const parsed = schema.parse(required);
            expect(buildRequestBodyFor(command, parsed)).not.toHaveProperty('random_fingerprint');
        });

        it.each([0, 1, true, false, '2', '', null])(`${command}: rejects invalid random_fingerprint=%s`, (value) => {
            expect(schema.safeParse({ ...required, random_fingerprint: value }).success).toBe(false);
        });
    }
});

describe('Zod schemas accept Postman-style external keys', () => {
    it('open-browser: supports documented Postman field names', () => {
        mustParse(
            schemas.openBrowserSchema,
            {
                profile_id: 'h1yynkm',
                profile_no: '123',
                ip_tab: '0',
                launch_args: ['--foo'],
                headless: '0',
                last_opened_tabs: '1',
                proxy_detection: '0',
                password_filling: '1',
                password_saving: '0',
                cdp_mask: '1',
                delete_cache: '0',
                device_scale: '1',
            },
            'openBrowserSchema must accept documented Postman keys for browser-profile/start'
        );
    });

    it('open-browser: allows profile_no without profile_id and rejects missing both', () => {
        mustParse(
            schemas.openBrowserSchema,
            {
                profile_no: '123',
                ip_tab: '0',
            },
            'openBrowserSchema must accept profile_no without requiring profile_id'
        );

        expect(
            schemas.openBrowserSchema.safeParse({ ip_tab: '0' }).success,
            'openBrowserSchema must require at least one of profile_id or profile_no'
        ).toBe(false);
    });

    it('close-browser: profile_id | profile_no', () => {
        mustParse(
            schemas.closeBrowserSchema,
            { profile_id: 'h1yynkm' },
            'closeBrowserSchema must accept profile_id'
        );
        mustParse(schemas.closeBrowserSchema, { profile_no: '99' }, 'closeBrowserSchema must accept profile_no');
    });

    it('create-browser: group_id、category_id、user_proxy_config、repeat_config、ignore_cookie_error、profile_tag_ids、platform_account', () => {
        mustParse(
            schemas.createBrowserSchema,
            {
                group_id: '0',
                category_id: 'cat1',
                user_proxy_config: { proxy_soft: 'no_proxy' },
                repeat_config: '0',
                ignore_cookie_error: '0',
                profile_tag_ids: ['t1'],
                ipchecker: 'ipapi',
                platform_account: {
                    domain_name: 'facebook.com',
                    login_user: 'shop-user',
                    password: 'secret',
                    fakey: 'otp-secret',
                },
                fingerprint_config: { browser_kernel_config: { version: 'latest' } },
                name: 'n',
            },
            'createBrowserSchema must accept updated ipchecker values, structured platform_account, and latest kernel version'
        );
    });

    it('update-browser: profile_id 与 Postman 对齐的可选字段及收紧后的 platform_account', () => {
        mustParse(
            schemas.updateBrowserSchema,
            {
                profile_id: 'abc',
                launch_args: '--disable-gpu',
                tags_update_type: '1',
                group_id: '1',
                ipchecker: 'ipfoxy',
                fingerprint_config: { browser_kernel_config: { version: 'latest' } },
                platform_account: {
                    domain_name: 'facebook.com',
                    login_user: 'shop-user',
                },
            },
            'updateBrowserSchema must accept profile_id, updated ipchecker values, latest kernel version, and tightened platform_account'
        );

        expect(
            schemas.updateBrowserSchema.safeParse({
                profile_id: 'abc',
                platform_account: { arbitrary: true },
            }).success,
            'updateBrowserSchema must reject arbitrary platform_account objects'
        ).toBe(false);
    });

    it('get-recycle-bin-list: page and limit bounds', () => {
        mustParse(schemas.getRecycleBinListSchema, {}, 'getRecycleBinListSchema must allow an empty query');
        mustParse(
            schemas.getRecycleBinListSchema,
            { page: 2, limit: 100 },
            'getRecycleBinListSchema must accept page and limit within 1-100'
        );
        expect(schemas.getRecycleBinListSchema.safeParse({ page: 0 }).success).toBe(false);
        expect(schemas.getRecycleBinListSchema.safeParse({ limit: 101 }).success).toBe(false);
    });

    it('restore-recycle-bin: profile_id or profile_no plus group_id', () => {
        mustParse(
            schemas.restoreRecycleBinSchema,
            { profile_id: ['k1gx0oue'], group_id: '123456' },
            'restoreRecycleBinSchema must accept profile_id and group_id'
        );
        mustParse(
            schemas.restoreRecycleBinSchema,
            { profile_no: ['338'], group_id: '123456' },
            'restoreRecycleBinSchema must accept profile_no and group_id'
        );
        expect(schemas.restoreRecycleBinSchema.safeParse({ group_id: '123456' }).success).toBe(false);
        expect(schemas.restoreRecycleBinSchema.safeParse({ profile_id: ['k1gx0oue'] }).success).toBe(false);
        expect(schemas.restoreRecycleBinSchema.safeParse({ profile_no: ['abc'], group_id: '1' }).success).toBe(false);
    });

    it('delete-browser: profile_id as array', () => {
        mustParse(
            schemas.deleteBrowserSchema,
            { profile_id: ['a', 'b'] },
            'deleteBrowserSchema must accept profile_id[] per Postman'
        );
    });

    it('get-browser-list: group_id, profile_id[], profile_no[], sort_type, sort_order', () => {
        mustParse(
            schemas.getBrowserListSchema,
            {
                group_id: '1',
                page: 1,
                limit: 50,
                profile_id: ['p1'],
                profile_no: ['1'],
                sort_type: 'created_time',
                sort_order: 'desc',
                tag_ids: ['x'],
                tags_filter: 'include',
                name: 'foo',
                name_filter: 'exclude',
            },
            'getBrowserListSchema must use Postman key names for list filters'
        );
    });

    it('get-browser-list: enforces documented page and limit bounds', () => {
        expect(
            schemas.getBrowserListSchema.safeParse({ page: 0 }).success,
            'getBrowserListSchema must reject page values below 1'
        ).toBe(false);
        expect(
            schemas.getBrowserListSchema.safeParse({ limit: 0 }).success,
            'getBrowserListSchema must reject limit values below 1'
        ).toBe(false);
        expect(
            schemas.getBrowserListSchema.safeParse({ limit: 201 }).success,
            'getBrowserListSchema must reject limit values above 200'
        ).toBe(false);
    });

    it('get-browser-list: rejects empty filter arrays so they are not serialized downstream', () => {
        expect(
            schemas.getBrowserListSchema.safeParse({ profile_id: [] }).success,
            'getBrowserListSchema must reject empty profile_id arrays'
        ).toBe(false);
        expect(
            schemas.getBrowserListSchema.safeParse({ profile_no: [] }).success,
            'getBrowserListSchema must reject empty profile_no arrays'
        ).toBe(false);
        expect(
            schemas.getBrowserListSchema.safeParse({ tag_ids: [] }).success,
            'getBrowserListSchema must reject empty tag_ids arrays'
        ).toBe(false);
    });

    it('get-profile-cookies: profile_id | profile_no (query)', () => {
        mustParse(
            schemas.getProfileCookiesSchema,
            { profile_id: 'p' },
            'getProfileCookiesSchema must accept profile_id'
        );
    });

    it('get-profile-ua: profile_id[] | profile_no[]', () => {
        mustParse(
            schemas.getProfileUaSchema,
            { profile_id: ['a'] },
            'getProfileUaSchema must accept profile_id array'
        );
    });

    it('get-profile-ua: rejects empty arrays even when another selector is present', () => {
        expect(
            schemas.getProfileUaSchema.safeParse({ profile_id: [], profile_no: ['1'] }).success,
            'getProfileUaSchema must reject empty profile_id arrays'
        ).toBe(false);
        expect(
            schemas.getProfileUaSchema.safeParse({ profile_id: ['1'], profile_no: [] }).success,
            'getProfileUaSchema must reject empty profile_no arrays'
        ).toBe(false);
    });

    it('new-fingerprint: profile_id[] | profile_no[]', () => {
        mustParse(
            schemas.newFingerprintSchema,
            { profile_id: ['a'] },
            'newFingerprintSchema must accept profile_id array'
        );
    });

    it('new-fingerprint: rejects empty selector arrays', () => {
        expect(
            schemas.newFingerprintSchema.safeParse({ profile_id: [] }).success,
            'newFingerprintSchema must reject empty profile_id arrays'
        ).toBe(false);
        expect(
            schemas.newFingerprintSchema.safeParse({ profile_no: [] }).success,
            'newFingerprintSchema must reject empty profile_no arrays'
        ).toBe(false);
    });

    it('new-fingerprint: rejects empty object when no selectors are provided', () => {
        expect(
            schemas.newFingerprintSchema.safeParse({}).success,
            'newFingerprintSchema must reject empty objects without profile selectors'
        ).toBe(false);
    });

    it('delete-cache-v2: profile_id[], type[]', () => {
        mustParse(
            schemas.deleteCacheV2Schema,
            { profile_id: ['a'], type: ['cookie'] },
            'deleteCacheV2Schema must accept profile_id and type'
        );
    });

    it('share-profile: profile_id[], share_type, content', () => {
        mustParse(
            schemas.shareProfileSchema,
            {
                profile_id: ['a'],
                receiver: 'a@b.com',
                share_type: 1,
                content: ['name'],
            },
            'shareProfileSchema must accept profile_id, share_type, content'
        );
    });

    it('get-browser-active: profile_id | profile_no', () => {
        mustParse(
            schemas.getBrowserActiveSchema,
            { profile_id: 'p' },
            'getBrowserActiveSchema must accept profile_id'
        );
    });

});

describe('browser open mode', () => {
    const runningCloudProfile = {
        profile_id: 'abc123',
        runtime_id: 'r001',
        status: 'running',
        started_at: 1760000000,
        duration_seconds: 120,
        connect_url: 'https://viewer.example/r001?token=a%2Bb%3D&tab=1',
        ws: { puppeteer: 'wss://cdp.example/r001?token=x%2Fy%3D&v=2' },
    };

    describe('get-opened-browser', () => {
        const local = {
            user_id: 'def456',
            ws: { puppeteer: 'ws://127.0.0.1:9222/devtools/browser/local', selenium: '127.0.0.1:9222' },
            debug_port: '9222',
            webdriver: '/path/to/geckodriver',
            marionette_port: '24567',
        };
        const { profile_id, ...session } = runningCloudProfile;
        const cloud = { ...session, user_id: profile_id, type: 'cloud' };

        it.each([
            { filter: {}, list: [local] },
            { filter: { type: 'local' }, list: [local] },
            { filter: { type: 'cloud' }, list: [cloud] },
            { filter: { type: 'all' }, list: [{ ...local, type: 'local' }, cloud] },
            { filter: { type: 'cloud' }, list: [] },
            { filter: { type: 'all' }, list: [] },
            { filter: { type: 'cloud' }, error: 'Access denied' },
            { filter: { type: 'all' }, error: 'Cloud browser list failed: Access denied' },
            { filter: { type: 'all' }, error: 'Local browser list failed: List unavailable' },
        ])('requests $filter once and preserves the client result (%#)', async ({ filter, list, error }) => {
            const client = apiModule.getApiClient();
            const response = error ? { code: -1, msg: error } : { code: 0, data: { list: structuredClone(list) } };
            const get = vi.spyOn(client, 'get').mockResolvedValue({ data: response });
            vi.spyOn(apiModule, 'getApiClient').mockReturnValue(client);
            const output = browserHandlers.getOpenedBrowser(schemas.getOpenedBrowserSchema.parse(filter));
            if (error) {
                await expect(output).rejects.toThrow(new Error(error));
            } else {
                expect(JSON.parse(await output)).toEqual({ list });
            }
            expect(get).toHaveBeenCalledTimes(1);
            expect(get).toHaveBeenCalledWith(`${apiModule.getLocalApiBase()}/api/v1/browser/local-active`, {
                params: expect.any(URLSearchParams),
            });
            expect(Object.fromEntries(get.mock.calls[0][1]?.params)).toEqual(filter);
        });
    });

    it.each([schemas.openBrowserSchema, schemas.getBrowserActiveSchema, schemas.closeBrowserSchema])(
        'accepts only local and cloud and preserves an omitted mode (%#)', (schema) => {
            const profile = { profile_no: '00123' };
            expect(schema.parse(profile)).toEqual(profile);
            const local = { profile_id: 'abc123', profile_no: '' };
            expect(schema.parse(local)).toEqual(local);
            for (const open_mode of ['local', 'cloud']) {
                expect(schema.parse({ ...profile, open_mode })).toEqual({ ...profile, open_mode });
            }
            expect(schema.safeParse({ ...profile, open_mode: 'remote' }).success).toBe(false);
            expect(schema.safeParse({ ...profile, open_mode: 'all' }).success).toBe(false);
        },
    );

    it.each([
        { profile_id: 'abc123', profile_no: '' },
        { profile_id: '', profile_no: '00123' },
        { profile_id: 'abc123', profile_no: '00123' },
    ])('preserves cloud profile identifiers when at least one is provided: %j', profile => {
        const args = { ...profile, open_mode: 'cloud' };
        expect(buildRequestBodyFor('open-browser', schemas.openBrowserSchema.parse(args))).toEqual(args);
        expect(buildRequestBodyFor('close-browser', schemas.closeBrowserSchema.parse(args))).toEqual(args);
        const query = buildQueryParamsFor('get-browser-active', schemas.getBrowserActiveSchema.parse(args));
        expect(Object.fromEntries(query)).toEqual(args);
    });

    it.each([schemas.openBrowserSchema, schemas.getBrowserActiveSchema, schemas.closeBrowserSchema])(
        'rejects missing or whitespace-only cloud identifiers without changing local validation (%#)', schema => {
            for (const profile of [
                {},
                { profile_id: '', profile_no: '' },
                { profile_id: ' ' },
                { profile_no: '\t' },
                { profile_id: ' ', profile_no: '00123' },
                { profile_id: 'abc123', profile_no: ' ' },
            ]) {
                expect(schema.safeParse({ ...profile, open_mode: 'cloud' }).success).toBe(false);
            }
            for (const profile of [{ profile_id: ' ' }, { profile_no: '\t', open_mode: 'local' }]) {
                expect(schema.parse(profile)).toEqual(profile);
            }
        },
    );

    const unmatchedCloudProfile = { profile_id: 'def456', status: null };

    async function expectCloudQuery(args: GetBrowserActiveParams, data: unknown): Promise<void> {
        const client = apiModule.getApiClient();
        const get = vi.spyOn(client, 'get').mockResolvedValue({
            data: { code: 0, msg: 'success', data: structuredClone(data) },
        });
        vi.spyOn(apiModule, 'getApiClient').mockReturnValue(client);
        const output = await browserHandlers.getBrowserActive(schemas.getBrowserActiveSchema.parse(args));
        expect(get).toHaveBeenCalledTimes(1);
        expect(get).toHaveBeenCalledWith(`${apiModule.getLocalApiBase()}/api/v2/browser-profile/active`, {
            params: expect.any(URLSearchParams),
        });
        expect(Object.fromEntries(get.mock.calls[0][1]?.params)).toEqual(args);
        expect(JSON.parse(output)).toEqual(data);
    }

    it.each([
        { profile_id: 'abc123', data: runningCloudProfile },
        { profile_id: 'def456', data: unmatchedCloudProfile },
        { profile_id: 'def456,abc123', data: { list: [unmatchedCloudProfile, runningCloudProfile] } },
        { profile_id: 'abc123,def456', data: { list: [{ profile_id: 'abc123', status: null }, unmatchedCloudProfile] } },
    ])('get-browser-active preserves the cloud result for $profile_id', async ({ profile_id, data }) => {
        await expectCloudQuery({ profile_id, open_mode: 'cloud' }, data);
    });

    it('preserves an unresolved profile number and its position in a cloud batch', async () => {
        await expectCloudQuery({ profile_no: '00456,00123', open_mode: 'cloud' }, {
            list: [{ profile_no: '00456', status: null }, runningCloudProfile],
        });
    });

    it.each([
        { profile_id: 'abc123,def456' },
        { profile_no: '00123,00456' },
        { profile_id: 'abc123,def456', profile_no: '' },
        { profile_id: '', profile_no: '00123,00456' },
    ])(
        'sends comma-separated values in one query parameter only in cloud mode: %j', async (profile) => {
            const data = {
                list: [
                    runningCloudProfile,
                    {
                        ...runningCloudProfile,
                        profile_id: 'def456',
                        runtime_id: 'r002',
                        connect_url: 'https://viewer.example/r002?token=c%2Bd',
                        ws: { puppeteer: 'wss://cdp.example/r002?token=z%2Fw' },
                    },
                ],
            };
            const args = { ...profile, open_mode: 'cloud' } as const;
            await expectCloudQuery(args, data);
            expect(schemas.getBrowserActiveSchema.safeParse(profile).success).toBe(false);
            expect(schemas.getBrowserActiveSchema.safeParse({ ...profile, open_mode: 'local' }).success).toBe(false);
            expect(schemas.openBrowserSchema.safeParse(args).success).toBe(false);
            expect(schemas.closeBrowserSchema.safeParse(args).success).toBe(false);
        },
    );

    it.each([' ', ',', 'abc123,', ',abc123', 'abc123,,def456', 'abc123, ,def456'])(
        'rejects empty items in cloud queries: %s', value => {
            for (const field of ['profile_id', 'profile_no']) {
                const args = { [field]: value, open_mode: 'cloud' };
                expect(schemas.getBrowserActiveSchema.safeParse(args).success).toBe(false);
                const both = { profile_id: 'abc123', profile_no: '00123', ...args };
                expect(schemas.getBrowserActiveSchema.safeParse(both).success).toBe(false);
            }
        }
    );

    it('keeps the legacy cross-device schema and local stop-all contract', () => {
        expect(schemas.getCloudActiveSchema.parse({ user_ids: 'abc123', extra: true })).toEqual({ user_ids: 'abc123' });
        expect(schemas.closeAllProfilesSchema.safeParse({ open_mode: 'cloud' }).success).toBe(false);
    });

    it.each([
        { profile: { profile_id: 'abc123' }, response: { code: 0, msg: 'success', data: {} } },
        { profile: { profile_no: '00123' }, response: { code: 0, msg: 'success', data: { accepted: true } } },
        {
            profile: { profile_id: 'abc123' },
            response: { code: 0, msg: 'success', data: { profile_id: 'abc123', runtime_id: 'r001', status: 'closing' } },
        },
        { profile: { profile_no: '00123' }, response: { code: -1, msg: 'Profile is not open' } },
    ])('close-browser sends one cloud stop and preserves $response', async ({ profile, response }) => {
        const client = apiModule.getApiClient();
        const get = vi.spyOn(client, 'get').mockRejectedValue(new Error('Unexpected status request'));
        const post = vi.spyOn(client, 'post').mockResolvedValue({ data: structuredClone(response) });
        vi.spyOn(apiModule, 'getApiClient').mockReturnValue(client);
        const args = { ...profile, open_mode: 'cloud' };
        const output = browserHandlers.closeBrowser(schemas.closeBrowserSchema.parse(args));
        if (response.code === 0) {
            expect(JSON.parse(await output)).toEqual(response.data);
        } else {
            await expect(output).rejects.toThrow(response.msg);
        }
        expect(get).not.toHaveBeenCalled();
        expect(post).toHaveBeenCalledTimes(1);
        expect(post).toHaveBeenCalledWith(`${apiModule.getLocalApiBase()}/api/v2/browser-profile/stop`, args);
    });

    it.each(['session_id', 'runtime_id'])('close-browser rejects a caller-supplied %s in cloud mode', field => {
        const args = { profile_no: '00123', open_mode: 'cloud', [field]: 'r001' };
        expect(schemas.closeBrowserSchema.safeParse(args).success).toBe(false);
    });
});

describe('shared contract metadata and serializers', () => {
    it('maps open-browser to the documented v2 body contract', () => {
        const parsed = schemas.openBrowserSchema.parse({
            profile_id: 'h1yynkm',
            profile_no: '123',
            ip_tab: '1',
            launch_args: ['--start-maximized'],
            headless: '0',
            last_opened_tabs: '1',
            proxy_detection: '0',
            password_filling: '1',
            password_saving: '0',
            delete_cache: '0',
            cdp_mask: '1',
            device_scale: '1',
        });

        expect(API_ENDPOINTS.START_BROWSER).toBe('/api/v2/browser-profile/start');
        expect(buildRequestBodyFor('open-browser', parsed)).toEqual({
            profile_id: 'h1yynkm',
            profile_no: '123',
            ip_tab: '1',
            launch_args: ['--start-maximized'],
            headless: '0',
            last_opened_tabs: '1',
            proxy_detection: '0',
            password_filling: '1',
            password_saving: '0',
            delete_cache: '0',
            cdp_mask: '1',
            device_scale: '1',
        });
    });

    it('serializes recycle bin list and restore bodies', () => {
        expect(API_ENDPOINTS.GET_RECYCLE_BIN_LIST).toBe('/api/v2/browser-profile/recycle-bin/list');
        expect(API_ENDPOINTS.RESTORE_RECYCLE_BIN).toBe('/api/v2/browser-profile/recycle-bin/restore');
        expect(buildRequestBodyFor('get-recycle-bin-list', schemas.getRecycleBinListSchema.parse({}))).toEqual({});
        expect(buildRequestBodyFor('get-recycle-bin-list', schemas.getRecycleBinListSchema.parse({
            page: 2,
            limit: 50,
        }))).toEqual({
            page: 2,
            limit: 50,
        });
        expect(buildRequestBodyFor('restore-recycle-bin', schemas.restoreRecycleBinSchema.parse({
            profile_id: ['k1gx0oue'],
            profile_no: ['338'],
            group_id: '123456',
        }))).toEqual({
            profile_id: 'k1gx0oue',
            profile_no: '338',
            group_id: '123456',
        });
    });

    it('serializes get-browser-list body with documented API field names', () => {
        const parsed = schemas.getBrowserListSchema.parse({
            group_id: '0',
            limit: 50,
            page: 1,
            profile_id: ['abc'],
            sort_type: 'profile_no',
            sort_order: 'desc',
            tag_ids: ['tag-1'],
            tags_filter: 'include',
            name: 'shop',
            name_filter: 'include',
        });

        expect(buildRequestBodyFor('get-browser-list', parsed)).toEqual({
            group_id: '0',
            limit: 50,
            page: 1,
            profile_id: ['abc'],
            sort_type: 'profile_no',
            sort_order: 'desc',
            tag_ids: ['tag-1'],
            tags_filter: 'include',
            name: 'shop',
            name_filter: 'include',
        });
    });

    it('serializes get-browser-list with CLI pagination defaults when omitted', () => {
        const parsed = schemas.getBrowserListSchema.parse({});

        expect(buildRequestBodyFor('get-browser-list', parsed)).toEqual({
            limit: 200,
            page: 1,
        });
    });

    it('serializes create-browser body with platform_account', () => {
        const parsed = schemas.createBrowserSchema.parse({
            group_id: '0',
            name: 'shop',
            ipchecker: 'ipapi',
            user_proxy_config: { proxy_soft: 'no_proxy' },
            platform_account: {
                domain_name: 'facebook.com',
                login_user: 'shop-user',
                password: 'secret',
            },
            fingerprint_config: { browser_kernel_config: { version: 'latest' } },
        });

        expect(buildRequestBodyFor('create-browser', parsed)).toEqual({
            group_id: '0',
            name: 'shop',
            ipchecker: 'ipapi',
            user_proxy_config: { proxy_soft: 'no_proxy' },
            fingerprint_config: { browser_kernel_config: { version: 'latest' } },
            platform_account: {
                domain_name: 'facebook.com',
                login_user: 'shop-user',
                password: 'secret',
            },
        });
    });

    it('serializes update-browser body with platform_account', () => {
        const parsed = schemas.updateBrowserSchema.parse({
            profile_id: 'abc',
            ipchecker: 'ipfoxy',
            fingerprint_config: { browser_kernel_config: { version: 'latest' } },
            platform_account: {
                domain_name: 'facebook.com',
                login_user: 'shop-user',
            },
        });

        expect(buildRequestBodyFor('update-browser', parsed)).toEqual({
            profile_id: 'abc',
            ipchecker: 'ipfoxy',
            fingerprint_config: { browser_kernel_config: { version: 'latest' } },
            platform_account: {
                domain_name: 'facebook.com',
                login_user: 'shop-user',
            },
        });
    });

    it('serializes get-application-list query using category_id on the wire', () => {
        const parsed = schemas.getApplicationListSchema.parse({
            category_id: 'cate-1',
            page: 2,
            limit: 20,
        });

        expect(buildQueryParamsFor('get-application-list', parsed).toString()).toBe(
            'category_id=cate-1&page=2&limit=20',
        );
    });

    it('serializes create-group body using group_name on the wire', () => {
        const parsed = schemas.createGroupSchema.parse({
            group_name: 'Ops',
            remark: 'team',
        });

        expect(buildRequestBodyFor('create-group', parsed)).toEqual({
            group_name: 'Ops',
            remark: 'team',
        });
    });

    it('serializes update-group body using group_id and group_name on the wire', () => {
        const parsed = schemas.updateGroupSchema.parse({
            group_id: '12',
            group_name: 'Ops',
            remark: null,
        });

        expect(buildRequestBodyFor('update-group', parsed)).toEqual({
            group_id: '12',
            group_name: 'Ops',
            remark: null,
        });
    });

    it('serializes get-group-list query using page_size on the wire', () => {
        const parsed = schemas.getGroupListSchema.parse({
            group_name: 'Ops',
            page_size: 25,
            page: 3,
        });

        expect(buildQueryParamsFor('get-group-list', parsed).toString()).toBe(
            'group_name=Ops&page=3&page_size=25',
        );
    });

    it('group schemas reject legacy camelCase external keys', () => {
        expect(
            schemas.createGroupSchema.safeParse({ groupName: 'Ops' }).success,
            'createGroupSchema should reject groupName in favor of group_name',
        ).toBe(false);
        expect(
            schemas.updateGroupSchema.safeParse({ groupId: '12', groupName: 'Ops' }).success,
            'updateGroupSchema should reject camelCase group fields',
        ).toBe(false);
        expect(
            schemas.getGroupListSchema.safeParse({ groupName: 'Ops', size: 10 }).success,
            'getGroupListSchema should reject groupName and size in favor of group_name/page_size',
        ).toBe(false);
    });

    it('group exported parameter types stay aligned with the public schema contract', () => {
        const createGroupParams: CreateGroupParams = { group_name: 'Ops' };
        const updateGroupParams: UpdateGroupParams = { group_id: '12', group_name: 'Ops' };
        const getGroupListParams: GetGroupListParams = { group_name: 'Ops', page_size: 10, page: 1 };

        expectTypeOf(createGroupParams).toEqualTypeOf<z.infer<typeof schemas.createGroupSchema>>();
        expectTypeOf(updateGroupParams).toEqualTypeOf<z.infer<typeof schemas.updateGroupSchema>>();
        expectTypeOf(getGroupListParams).toEqualTypeOf<z.infer<typeof schemas.getGroupListSchema>>();
        expectTypeOf<CreateGroupParams>().toEqualTypeOf<z.infer<typeof schemas.createGroupSchema>>();
        expectTypeOf<UpdateGroupParams>().toEqualTypeOf<z.infer<typeof schemas.updateGroupSchema>>();
        expectTypeOf<GetGroupListParams>().toEqualTypeOf<z.infer<typeof schemas.getGroupListSchema>>();
    });

    it('serializes update-proxy body using proxy_url on the wire', () => {
        const parsed = schemas.updateProxySchema.parse({
            proxy_id: 'proxy-1',
            proxy_url: 'https://refresh.example.com',
        });

        expect(buildRequestBodyFor('update-proxy', parsed)).toEqual({
            proxy_id: 'proxy-1',
            proxy_url: 'https://refresh.example.com',
        });
    });

    it('serializes get-proxy-list body using proxy_id on the wire', () => {
        const parsed = schemas.getProxyListSchema.parse({
            proxy_id: ['proxy-1', 'proxy-2'],
            page: 1,
            limit: 10,
        });

        expect(buildRequestBodyFor('get-proxy-list', parsed)).toEqual({
            proxy_id: ['proxy-1', 'proxy-2'],
            page: 1,
            limit: 10,
        });
    });

    it('serializes delete-proxy body using proxy_id array on the wire', () => {
        const parsed = schemas.deleteProxySchema.parse({
            proxy_id: ['proxy-1', 'proxy-2'],
        });

        expect(buildRequestBodyFor('delete-proxy', parsed)).toEqual({
            proxy_id: ['proxy-1', 'proxy-2'],
        });
    });

    it('accepts create-proxy as a top-level proxy array', () => {
        const parsed = schemas.createProxySchema.parse([
            {
                type: 'http',
                host: '127.0.0.1',
                port: '8080',
                proxy_url: 'https://refresh.example.com',
            },
        ]);

        expect(parsed).toEqual([
            {
                type: 'http',
                host: '127.0.0.1',
                port: '8080',
                proxy_url: 'https://refresh.example.com',
            },
        ]);
    });

    it('marks create-proxy contract metadata as a top-level body array', () => {
        expect(LOCAL_API_CONTRACTS['create-proxy']).toMatchObject({
            bodyShape: 'array',
            params: {},
        });
    });

    it('rejects legacy create-proxy wrapper objects', () => {
        expect(
            schemas.createProxySchema.safeParse({
                proxies: [
                    {
                        type: 'http',
                        host: '127.0.0.1',
                        port: '8080',
                    },
                ],
            }).success,
            'createProxySchema should reject the legacy proxies wrapper in favor of a top-level array',
        ).toBe(false);
    });

    it('proxy schemas reject legacy camelCase external keys', () => {
        expect(
            schemas.updateProxySchema.safeParse({ proxyId: 'proxy-1' }).success,
            'updateProxySchema should reject proxyId in favor of proxy_id',
        ).toBe(false);
        expect(
            schemas.getProxyListSchema.safeParse({ proxyId: ['proxy-1'] }).success,
            'getProxyListSchema should reject proxyId in favor of proxy_id',
        ).toBe(false);
        expect(
            schemas.deleteProxySchema.safeParse({ proxyIds: ['proxy-1'] }).success,
            'deleteProxySchema should reject proxyIds in favor of proxy_id',
        ).toBe(false);
    });

    it('getProxyListSchema rejects empty proxy_id arrays so they are not serialized downstream', () => {
        expect(
            schemas.getProxyListSchema.safeParse({ proxy_id: [] }).success,
            'getProxyListSchema must reject empty proxy_id arrays',
        ).toBe(false);
    });

    it('update-proxy schema rejects ipinfo and accepts the narrowed ipchecker set', () => {
        expect(
            schemas.updateProxySchema.safeParse({
                proxy_id: 'proxy-1',
                ipchecker: 'ipinfo',
            }).success,
            'updateProxySchema must reject ipinfo after schema narrowing',
        ).toBe(false);
        mustParse(
            schemas.updateProxySchema,
            {
                proxy_id: 'proxy-1',
                ipchecker: 'ipapi',
            },
            'updateProxySchema must accept narrowed ipchecker values',
        );
    });

    it('serializes get-tag-list body using ids on the wire', () => {
        const parsed = schemas.getTagListSchema.parse({
            ids: ['tag-1'],
            page: 2,
            limit: 10,
        });

        expect(buildRequestBodyFor('get-tag-list', parsed)).toEqual({
            ids: ['tag-1'],
            page: 2,
            limit: 10,
        });
    });

    it('serializes download-kernel body using kernel_type on the wire', () => {
        const parsed = schemas.downloadKernelSchema.parse({
            kernel_type: 'Chrome',
            kernel_version: '141',
        });

        expect(buildRequestBodyFor('download-kernel', parsed)).toEqual({
            kernel_type: 'Chrome',
            kernel_version: '141',
        });
    });

    it('serializes get-kernel-list query using kernel_type on the wire', () => {
        const parsed = schemas.getKernelListSchema.parse({
            kernel_type: 'Firefox',
        });

        expect(buildQueryParamsFor('get-kernel-list', parsed).toString()).toBe(
            'kernel_type=Firefox',
        );
    });

    it('serializes update-patch body using version_type on the wire', () => {
        const parsed = schemas.updatePatchSchema.parse({
            version_type: 'beta',
        });

        expect(buildRequestBodyFor('update-patch', parsed)).toEqual({
            version_type: 'beta',
        });
    });

    it('move-browser handler sends user_ids and group_id on the wire', async () => {
        const parsed = schemas.moveBrowserSchema.parse({
            user_ids: ['profile-1', 'profile-2'],
            group_id: '12',
        });
        const post = vi.fn().mockResolvedValue({
            data: {
                code: 0,
                data: {},
            },
        });

        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ post } as any);

        await browserHandlers.moveBrowser(parsed as any);

        expect(post).toHaveBeenCalledWith(
            `${apiModule.getLocalApiBase()}${API_ENDPOINTS.MOVE_BROWSER}`,
            {
                group_id: '12',
                user_ids: ['profile-1', 'profile-2'],
            },
        );
    });

    it('get-cloud-active handler sends user_ids on the wire', async () => {
        const parsed = schemas.getCloudActiveSchema.parse({
            user_ids: 'profile-1,profile-2',
        });
        const post = vi.fn().mockResolvedValue({
            data: {
                code: 0,
                data: {},
            },
        });

        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ post } as any);

        await browserHandlers.getCloudActive(parsed as any);

        expect(post).toHaveBeenCalledWith(
            `${apiModule.getLocalApiBase()}${API_ENDPOINTS.GET_CLOUD_ACTIVE}`,
            {
                user_ids: 'profile-1,profile-2',
            },
        );
    });

    it('create-proxy handler sends a top-level proxy array on the wire', async () => {
        const parsed = schemas.createProxySchema.parse([
            {
                type: 'http',
                host: '127.0.0.1',
                port: '8080',
                proxy_url: 'https://refresh.example.com',
            },
        ]);
        const post = vi.fn().mockResolvedValue({
            data: {
                code: 0,
                data: {},
            },
        });

        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ post } as any);

        await proxyHandlers.createProxy(parsed as any);

        expect(post).toHaveBeenCalledWith(
            `${apiModule.getLocalApiBase()}${API_ENDPOINTS.CREATE_PROXY}`,
            [
                {
                    type: 'http',
                    host: '127.0.0.1',
                    port: '8080',
                    proxy_url: 'https://refresh.example.com',
                },
            ],
        );
    });

    it('get-group-list handler returns the list only when response code is 0', async () => {
        const parsed = schemas.getGroupListSchema.parse({
            group_name: 'Ops',
            page: 1,
            page_size: 10,
        });
        const get = vi.fn().mockResolvedValue({
            data: {
                code: 0,
                data: {
                    list: [{ group_id: '1', group_name: 'Ops' }],
                },
            },
        });

        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ get } as any);

        await expect(groupHandlers.getGroupList(parsed as any)).resolves.toBe(
            'Group list: [\n  {\n    "group_id": "1",\n    "group_name": "Ops"\n  }\n]'
        );
    });

    it('get-group-list handler throws when response code is not 0', async () => {
        const parsed = schemas.getGroupListSchema.parse({
            group_name: 'Ops',
        });
        const get = vi.fn().mockResolvedValue({
            data: {
                code: 1,
                msg: 'group list failed',
                data: {
                    list: [],
                },
            },
        });

        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ get } as any);

        await expect(groupHandlers.getGroupList(parsed as any)).rejects.toThrow(
            'Failed to get group list: group list failed'
        );
    });

    it('serializes create-member body using Local API v2 user fields', () => {
        const parsed = schemas.createMemberSchema.parse({
            user_group_id: 'role-1',
            name: 'Alice',
            email: 'alice@example.com',
            password: 'password1',
            identity: 4,
            manager: '1001',
            member: [],
            authorized_group: ['g1'],
            profile_limit: 10,
            remark: 'ops',
        });

        expect(API_ENDPOINTS.CREATE_MEMBER).toBe('/api/v2/user/create');
        expect(buildRequestBodyFor('create-member', parsed)).toEqual({
            user_group_id: 'role-1',
            name: 'Alice',
            email: 'alice@example.com',
            password: 'password1',
            identity: 4,
            manager: '1001',
            member: [],
            authorized_group: ['g1'],
            profile_limit: 10,
            remark: 'ops',
        });
    });

    it('create-member schema allows staff without manager', () => {
        expect(
            schemas.createMemberSchema.safeParse({
                user_group_id: 'role-1',
                email: 'alice@example.com',
                password: 'password1',
                identity: 4,
            }).success,
            'createMemberSchema must allow identity 4 without manager',
        ).toBe(true);
    });

    it('create-member schema requires identity and rejects a 7-character password', () => {
        expect(
            schemas.createMemberSchema.safeParse({
                user_group_id: 'role-1',
                email: 'alice@example.com',
                password: 'password1',
            }).success,
            'createMemberSchema must require identity',
        ).toBe(false);
        expect(
            schemas.createMemberSchema.safeParse({
                user_group_id: 'role-1',
                email: 'alice@example.com',
                password: '1234567',
                identity: 4,
            }).success,
            'createMemberSchema must reject passwords shorter than 8 characters',
        ).toBe(false);
    });

    it('serializes update-member body including empty authorized_group', () => {
        const parsed = schemas.updateMemberSchema.parse({
            user_id: '1001',
            authorized_group: [],
            group_update_type: 1,
        });

        expect(buildRequestBodyFor('update-member', parsed)).toEqual({
            user_id: '1001',
            authorized_group: [],
            group_update_type: 1,
        });
    });

    it('serializes reset-member-password and delete-member bodies using user_id', () => {
        expect(
            buildRequestBodyFor(
                'reset-member-password',
                schemas.resetMemberPasswordSchema.parse({ user_id: '1001', unbind_phone: 1 }),
            ),
        ).toEqual({
            user_id: '1001',
            unbind_phone: 1,
        });
        expect(
            buildRequestBodyFor('delete-member', schemas.deleteMemberSchema.parse({ user_id: '1001' })),
        ).toEqual({
            user_id: '1001',
        });
    });

    it('serializes get-member-list query using JSON arrays for user_id and email', () => {
        const parsed = schemas.getMemberListSchema.parse({
            user_group_id: 'role-1',
            user_id: ['1001', '1002'],
            email: ['alice@example.com'],
            page: 1,
            limit: 20,
        });

        expect(buildQueryParamsFor('get-member-list', {
            ...parsed,
            user_id: JSON.stringify(parsed.user_id),
            email: JSON.stringify(parsed.email),
        }).toString()).toBe(
            'user_group_id=role-1&user_id=%5B%221001%22%2C%221002%22%5D&email=%5B%22alice%40example.com%22%5D&page=1&limit=20',
        );
    });

    it('get-member-list schema rejects more than 50 ids and limit above 200', () => {
        expect(
            schemas.getMemberListSchema.safeParse({ user_id: Array.from({ length: 51 }, (_, i) => String(i)) }).success,
            'getMemberListSchema must reject more than 50 user_id values',
        ).toBe(false);
        expect(
            schemas.getMemberListSchema.safeParse({ limit: 201 }).success,
            'getMemberListSchema must reject limit values above 200',
        ).toBe(false);
    });

    it('serializes get-member-group-list query using page and limit', () => {
        const parsed = schemas.getMemberGroupListSchema.parse({
            page: 2,
            limit: 20,
        });

        expect(API_ENDPOINTS.GET_MEMBER_GROUP_LIST).toBe('/api/v2/user-group/list');
        expect(buildQueryParamsFor('get-member-group-list', parsed).toString()).toBe('page=2&limit=20');
    });

    it('member exported parameter types stay aligned with the public schema contract', () => {
        const createMemberParams: CreateMemberParams = {
            user_group_id: 'role-1',
            email: 'alice@example.com',
            password: 'password1',
            identity: 4,
        };
        const updateMemberParams: UpdateMemberParams = { user_id: '1001' };
        const resetMemberPasswordParams: ResetMemberPasswordParams = { user_id: '1001' };
        const deleteMemberParams: DeleteMemberParams = { user_id: '1001' };
        const getMemberListParams: GetMemberListParams = { page: 1, limit: 1 };
        const getMemberGroupListParams: GetMemberGroupListParams = { page: 1, limit: 1 };

        expectTypeOf(createMemberParams).toEqualTypeOf<z.infer<typeof schemas.createMemberSchema>>();
        expectTypeOf(updateMemberParams).toEqualTypeOf<z.infer<typeof schemas.updateMemberSchema>>();
        expectTypeOf(resetMemberPasswordParams).toEqualTypeOf<z.infer<typeof schemas.resetMemberPasswordSchema>>();
        expectTypeOf(deleteMemberParams).toEqualTypeOf<z.infer<typeof schemas.deleteMemberSchema>>();
        expectTypeOf(getMemberListParams).toEqualTypeOf<z.infer<typeof schemas.getMemberListSchema>>();
        expectTypeOf(getMemberGroupListParams).toEqualTypeOf<z.infer<typeof schemas.getMemberGroupListSchema>>();
    });

    it('create-member handler sends Local API v2 fields on the wire', async () => {
        const parsed = schemas.createMemberSchema.parse({
            user_group_id: 'role-1',
            email: 'alice@example.com',
            password: 'password1',
            identity: 4,
        });
        const post = vi.fn().mockResolvedValue({
            data: {
                code: 0,
                data: { user_id: '1001' },
            },
        });

        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ post } as any);

        await memberHandlers.createMember(parsed as any);

        expect(post).toHaveBeenCalledWith(
            `${apiModule.getLocalApiBase()}${API_ENDPOINTS.CREATE_MEMBER}`,
            {
                user_group_id: 'role-1',
                email: 'alice@example.com',
                password: 'password1',
                identity: 4,
            },
        );
    });

    it('get-member-list handler JSON-serializes array filters on the query string', async () => {
        const parsed = schemas.getMemberListSchema.parse({
            user_id: ['1001'],
            page: 1,
            limit: 1,
        });
        const get = vi.fn().mockResolvedValue({
            data: {
                code: 0,
                data: { list: [] },
            },
        });

        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ get } as any);

        await memberHandlers.getMemberList(parsed as any);

        const [, options] = get.mock.calls[0];
        expect(get).toHaveBeenCalledWith(
            `${apiModule.getLocalApiBase()}${API_ENDPOINTS.GET_MEMBER_LIST}`,
            expect.objectContaining({ params: expect.any(URLSearchParams) }),
        );
        expect(options.params.get('user_id')).toBe('["1001"]');
        expect(options.params.get('page')).toBe('1');
        expect(options.params.get('limit')).toBe('1');
    });

    it('update-member handler sends authorized_group and group_update_type on the wire', async () => {
        const parsed = schemas.updateMemberSchema.parse({
            user_id: '1001',
            authorized_group: [],
            group_update_type: 1,
        });
        const post = vi.fn().mockResolvedValue({
            data: { code: 0, data: {} },
        });
        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ post } as any);

        await memberHandlers.updateMember(parsed as any);

        expect(post).toHaveBeenCalledWith(
            `${apiModule.getLocalApiBase()}${API_ENDPOINTS.UPDATE_MEMBER}`,
            {
                user_id: '1001',
                authorized_group: [],
                group_update_type: 1,
            },
        );
    });

    it('reset-member-password and delete-member handlers post user_id to v2 paths', async () => {
        const post = vi.fn().mockResolvedValue({
            data: { code: 0, data: { new_password: 'secret' } },
        });
        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ post } as any);

        await memberHandlers.resetMemberPassword(
            schemas.resetMemberPasswordSchema.parse({ user_id: '1001', unbind_phone: 1 }) as any,
        );
        await memberHandlers.deleteMember(
            schemas.deleteMemberSchema.parse({ user_id: '1001' }) as any,
        );

        expect(post).toHaveBeenNthCalledWith(
            1,
            `${apiModule.getLocalApiBase()}${API_ENDPOINTS.RESET_MEMBER_PASSWORD}`,
            { user_id: '1001', unbind_phone: 1 },
        );
        expect(post).toHaveBeenNthCalledWith(
            2,
            `${apiModule.getLocalApiBase()}${API_ENDPOINTS.DELETE_MEMBER}`,
            { user_id: '1001' },
        );
        expect(API_ENDPOINTS.RESET_MEMBER_PASSWORD).toBe('/api/v2/user/reset_password');
        expect(API_ENDPOINTS.DELETE_MEMBER).toBe('/api/v2/user/delete');
        expect(API_ENDPOINTS.CREATE_MEMBER).toBe('/api/v2/user/create');
        expect(API_ENDPOINTS.UPDATE_MEMBER).toBe('/api/v2/user/update');
        expect(API_ENDPOINTS.GET_MEMBER_LIST).toBe('/api/v2/user/list');
        expect(API_ENDPOINTS.GET_MEMBER_GROUP_LIST).toBe('/api/v2/user-group/list');
    });

    it('get-member-group-list handler sends page and limit as query params', async () => {
        const parsed = schemas.getMemberGroupListSchema.parse({
            page: 2,
            limit: 20,
        });
        const get = vi.fn().mockResolvedValue({
            data: { code: 0, data: { list: [] } },
        });
        vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ get } as any);

        await memberHandlers.getMemberGroupList(parsed as any);

        const [, options] = get.mock.calls[0];
        expect(get).toHaveBeenCalledWith(
            `${apiModule.getLocalApiBase()}${API_ENDPOINTS.GET_MEMBER_GROUP_LIST}`,
            expect.objectContaining({ params: expect.any(URLSearchParams) }),
        );
        expect(options.params.get('page')).toBe('2');
        expect(options.params.get('limit')).toBe('20');
    });

});
